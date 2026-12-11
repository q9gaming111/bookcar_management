-- ============================================================================
-- BookCar Lái Hộ — Security Hardening Migration (003)
-- Run AFTER 001_init.sql (fresh DB) or after 002_designated_driver.sql (upgrade).
-- Idempotent: safe to re-run.
--
-- Fixes:
--   1. Function EXECUTE was granted to PUBLIC/anon by default -> anon could call
--      SECURITY DEFINER internals (sync_driver_status, generate_ride_code) and
--      every RPC via /rest/v1/rpc/*. Now: anon has no EXECUTE; internal helpers
--      are not callable by any client role.
--   2. Table privileges: anon fully revoked; authenticated keeps SELECT only on
--      profiles / rides / ride_events (writes go through RPCs), no access to
--      ride_daily_counters, CRUD on route_presets still gated by RLS.
--   3. profiles_select_driver let any DRIVER read every active driver's phone,
--      license number and home area. Drivers now read only their own profile.
--   4. All policies scoped TO authenticated.
--   5. Trigger guard: client roles (anon / authenticated) can never INSERT
--      profiles or change role / is_active / phone / license / driver_status,
--      even if a permissive policy is added later (privilege-escalation guard).
--   6. release_ride / advance_ride_status: driver path now requires an ACTIVE
--      DRIVER profile (deactivated drivers can no longer mutate rides with a
--      still-valid access token).
--   7. search_path pinned to "public, pg_temp" for every function.
--   8. Drivers read full rides and events only when assigned to them. The pool
--      RPC exposes only the fields needed to decide whether to claim a job.
-- ============================================================================

begin;

-- ----------------------------------------------------------------------------
-- 1. TABLE PRIVILEGES
-- ----------------------------------------------------------------------------

revoke all on table
  public.profiles,
  public.route_presets,
  public.ride_daily_counters,
  public.rides,
  public.ride_events
from public, anon, authenticated;

grant select on table public.profiles, public.rides, public.ride_events to authenticated;
grant select, insert, update, delete on table public.route_presets to authenticated;

grant usage on schema public to service_role;
grant select, insert, update, delete on table
  public.profiles,
  public.route_presets,
  public.ride_daily_counters,
  public.rides,
  public.ride_events
to service_role;

-- Schema-specific revocations do not remove PostgreSQL's global PUBLIC
-- default or global grants configured by Supabase for the migration role.
alter default privileges revoke execute on functions from public, anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
alter default privileges revoke all on tables from public, anon, authenticated;
alter default privileges in schema public revoke all on tables from public, anon, authenticated;
revoke create on schema public from public, anon, authenticated;

-- ----------------------------------------------------------------------------
-- 2. RLS POLICIES (re-declared, scoped TO authenticated)
-- ----------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.route_presets enable row level security;
alter table public.ride_daily_counters enable row level security;
alter table public.rides enable row level security;
alter table public.ride_events enable row level security;

-- profiles
drop policy if exists "profiles_select_admin" on public.profiles;
create policy "profiles_select_admin"
  on public.profiles for select
  to authenticated
  using (public.is_dispatcher_or_admin());

drop policy if exists "profiles_select_driver" on public.profiles;
drop policy if exists "profiles_select_self" on public.profiles;
create policy "profiles_select_self"
  on public.profiles for select
  to authenticated
  using (id = auth.uid() and is_active);

-- route_presets
drop policy if exists "route_presets_select_authenticated" on public.route_presets;
create policy "route_presets_select_authenticated"
  on public.route_presets for select
  to authenticated
  using (public.is_dispatcher_or_admin());

drop policy if exists "route_presets_manage_admin" on public.route_presets;
create policy "route_presets_manage_admin"
  on public.route_presets for all
  to authenticated
  using (public.is_dispatcher_or_admin())
  with check (public.is_dispatcher_or_admin());

-- rides (SELECT only; writes via SECURITY DEFINER RPCs)
drop policy if exists "rides_select_admin" on public.rides;
create policy "rides_select_admin"
  on public.rides for select
  to authenticated
  using (public.is_dispatcher_or_admin());

drop policy if exists "rides_select_driver" on public.rides;
create policy "rides_select_driver"
  on public.rides for select
  to authenticated
  using (
    public.current_user_role() = 'DRIVER'
    and driver_id = auth.uid()
  );

-- ride_events (SELECT only; inserts via RPCs)
drop policy if exists "ride_events_select_admin" on public.ride_events;
create policy "ride_events_select_admin"
  on public.ride_events for select
  to authenticated
  using (public.is_dispatcher_or_admin());

drop policy if exists "ride_events_select_driver" on public.ride_events;
create policy "ride_events_select_driver"
  on public.ride_events for select
  to authenticated
  using (
    public.current_user_role() = 'DRIVER'
    and exists (
      select 1 from public.rides r
      where r.id = ride_events.ride_id
        and r.driver_id = auth.uid()
    )
  );

-- ride_daily_counters: RLS on, no policy -> only SECURITY DEFINER generate_ride_code writes.

-- ----------------------------------------------------------------------------
-- 3. PROFILES PRIVILEGE-ESCALATION GUARD
-- ----------------------------------------------------------------------------
-- Runs with the caller's privileges (NOT security definer): inside SECURITY
-- DEFINER RPCs current_user is the function owner, for PostgREST direct writes
-- it is anon / authenticated.

create or replace function public.guard_profiles_client_writes()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      raise exception 'FORBIDDEN';
    end if;

    if new.id is distinct from old.id
      or new.role is distinct from old.role
      or new.is_active is distinct from old.is_active
      or new.phone is distinct from old.phone
      or new.license_class is distinct from old.license_class
      or new.license_number is distinct from old.license_number
      or new.driver_status is distinct from old.driver_status
    then
      raise exception 'FORBIDDEN';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists trg_profiles_guard_client_writes on public.profiles;
create trigger trg_profiles_guard_client_writes
  before insert or update on public.profiles
  for each row execute function public.guard_profiles_client_writes();

-- ----------------------------------------------------------------------------
-- 4. DRIVER RPCs: require ACTIVE DRIVER profile
-- ----------------------------------------------------------------------------

create or replace function public.list_ride_pool()
returns table (
  id uuid,
  code text,
  service_type text,
  is_scheduled boolean,
  scheduled_at timestamptz,
  pickup_address text,
  dropoff_address text,
  vehicle_type text,
  transmission text,
  customer_vehicle_model text,
  fare_amount integer,
  payment_method text
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select r.id, r.code, r.service_type, r.is_scheduled, r.scheduled_at,
    r.pickup_address, r.dropoff_address, r.vehicle_type, r.transmission,
    r.customer_vehicle_model, r.fare_amount, r.payment_method
  from public.rides r
  where public.current_user_role() = 'DRIVER'
    and r.status = 'OPEN'
    and r.dispatch_mode = 'POOL'
    and r.driver_id is null
  order by r.created_at desc, r.id;
$$;

create or replace function public.claim_ride(p_ride_id uuid)
returns public.rides
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_driver public.profiles;
  v_ride public.rides;
begin
  select * into v_driver from public.profiles
  where id = auth.uid() and role = 'DRIVER' and is_active;
  if not found then
    raise exception 'FORBIDDEN';
  end if;
  if v_driver.driver_status = 'OFFLINE' then
    raise exception 'DRIVER_OFFLINE';
  end if;

  select * into v_ride from public.rides
  where id = p_ride_id and status = 'OPEN' and dispatch_mode = 'POOL'
    and driver_id is null
  for update;
  if not found then
    raise exception 'RIDE_ALREADY_TAKEN';
  end if;
  if not public.can_driver_operate_vehicle(v_driver.license_class, v_ride.vehicle_type, v_ride.transmission) then
    raise exception 'LICENSE_INCOMPATIBLE';
  end if;

  update public.rides
  set driver_id = auth.uid(), status = 'ASSIGNED', assigned_at = now()
  where id = v_ride.id
  returning * into v_ride;

  insert into public.ride_events (ride_id, actor_id, action, from_status, to_status, note)
  values (v_ride.id, auth.uid(), 'CLAIMED', 'OPEN', 'ASSIGNED', 'Tài xế tự nhận cuốc từ sàn chung');

  return v_ride;
end;
$$;

create or replace function public.release_ride(
  p_ride_id uuid,
  p_reason text
)
returns public.rides
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_ride public.rides;
begin
  if auth.uid() is null or public.current_user_role() is distinct from 'DRIVER' then
    raise exception 'FORBIDDEN';
  end if;

  if nullif(trim(coalesce(p_reason, '')), '') is null then
    raise exception 'REASON_REQUIRED';
  end if;

  select * into v_ride from public.rides
  where id = p_ride_id and driver_id = auth.uid()
  for update;
  if not found then
    raise exception 'FORBIDDEN';
  end if;

  if v_ride.status <> 'ASSIGNED' then
    raise exception 'INVALID_TRANSITION';
  end if;

  update public.rides
  set
    driver_id = null,
    status = 'OPEN',
    dispatch_mode = 'POOL',
    assigned_at = null
  where id = p_ride_id
  returning * into v_ride;

  insert into public.ride_events (ride_id, actor_id, action, from_status, to_status, note)
  values (v_ride.id, auth.uid(), 'RELEASED', 'ASSIGNED', 'OPEN', 'Tài xế nhả cuốc: ' || trim(p_reason));

  return v_ride;
end;
$$;

create or replace function public.advance_ride_status(
  p_ride_id uuid,
  p_next_status text,
  p_driver_note text default null,
  p_vehicle_condition_note text default null
)
returns public.rides
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_ride public.rides;
  v_is_admin boolean := public.is_dispatcher_or_admin();
  v_prev_status text;
  v_active_other integer;
  v_event_note text;
begin
  if not v_is_admin and public.current_user_role() is distinct from 'DRIVER' then
    raise exception 'FORBIDDEN';
  end if;

  select * into v_ride from public.rides
  where id = p_ride_id and (v_is_admin or driver_id = auth.uid())
  for update;
  if not found then
    if v_is_admin then
      raise exception 'RIDE_NOT_FOUND';
    end if;
    raise exception 'FORBIDDEN';
  end if;

  v_prev_status := v_ride.status;

  if not (
    (v_prev_status = 'ASSIGNED' and p_next_status = 'EN_ROUTE_PICKUP')
    or (v_prev_status = 'EN_ROUTE_PICKUP' and p_next_status = 'IN_PROGRESS')
    or (v_prev_status = 'IN_PROGRESS' and p_next_status = 'COMPLETED')
  ) then
    raise exception 'INVALID_TRANSITION';
  end if;

  if p_next_status = 'EN_ROUTE_PICKUP' and v_ride.driver_id is not null then
    -- Serialize starts for the same driver before checking other active rides.
    perform 1 from public.profiles where id = v_ride.driver_id for no key update;

    select count(*) into v_active_other
    from public.rides
    where driver_id = v_ride.driver_id
      and id <> v_ride.id
      and status in ('EN_ROUTE_PICKUP', 'IN_PROGRESS');

    if v_active_other > 0 then
      raise exception 'DRIVER_BUSY';
    end if;
  end if;

  update public.rides
  set
    status = p_next_status,
    en_route_at = case when p_next_status = 'EN_ROUTE_PICKUP' then now() else en_route_at end,
    started_at = case when p_next_status = 'IN_PROGRESS' then now() else started_at end,
    completed_at = case when p_next_status = 'COMPLETED' then now() else completed_at end,
    vehicle_condition_note = case
      when p_vehicle_condition_note is not null then nullif(trim(p_vehicle_condition_note), '')
      else vehicle_condition_note
    end,
    driver_note = case
      when p_driver_note is not null then nullif(trim(p_driver_note), '')
      else driver_note
    end
  where id = p_ride_id
  returning * into v_ride;

  perform public.sync_driver_status(v_ride.driver_id);

  if p_next_status = 'IN_PROGRESS' then
    v_event_note := coalesce(
      nullif(trim(coalesce(p_vehicle_condition_note, '')), ''),
      nullif(trim(coalesce(p_driver_note, '')), ''),
      'Đã nhận xe khách và bắt đầu lái hộ'
    );
  elsif p_next_status = 'COMPLETED' then
    v_event_note := coalesce(
      nullif(trim(coalesce(p_driver_note, '')), ''),
      'Đã bàn giao xe khách và hoàn thành chuyến'
    );
  else
    v_event_note := coalesce(
      nullif(trim(coalesce(p_driver_note, '')), ''),
      'Tài xế bắt đầu di chuyển đến điểm nhận xe khách'
    );
  end if;

  insert into public.ride_events (ride_id, actor_id, action, from_status, to_status, note)
  values (v_ride.id, auth.uid(), 'STATUS_CHANGED', v_prev_status, p_next_status, v_event_note);

  return v_ride;
end;
$$;

-- ----------------------------------------------------------------------------
-- 5. FUNCTION search_path PINNING
-- ----------------------------------------------------------------------------

alter function public.set_updated_at() set search_path = public, pg_temp;
alter function public.current_user_role() set search_path = public, pg_temp;
alter function public.is_dispatcher_or_admin() set search_path = public, pg_temp;
alter function public.can_driver_operate_vehicle(text, text, text) set search_path = public, pg_temp;
alter function public.generate_ride_code() set search_path = public, pg_temp;
alter function public.sync_driver_status(uuid) set search_path = public, pg_temp;
alter function public.create_ride(text, text, text, text, text, text, integer, text, boolean, timestamptz, text, uuid, uuid, text, text, text, text) set search_path = public, pg_temp;
alter function public.update_ride(uuid, text, text, text, text, text, text, integer, text, boolean, timestamptz, uuid, text, text, text, text) set search_path = public, pg_temp;
alter function public.claim_ride(uuid) set search_path = public, pg_temp;
alter function public.assign_ride(uuid, uuid) set search_path = public, pg_temp;
alter function public.cancel_ride(uuid, text) set search_path = public, pg_temp;
alter function public.set_driver_status(text) set search_path = public, pg_temp;

-- ----------------------------------------------------------------------------
-- 6. FUNCTION EXECUTE PRIVILEGES
-- ----------------------------------------------------------------------------

-- Reset privileges on application functions, including any older grants.
revoke execute on function
  public.set_updated_at(),
  public.guard_profiles_client_writes(),
  public.current_user_role(),
  public.is_dispatcher_or_admin(),
  public.can_driver_operate_vehicle(text, text, text),
  public.generate_ride_code(),
  public.sync_driver_status(uuid),
  public.list_ride_pool(),
  public.create_ride(text, text, text, text, text, text, integer, text, boolean, timestamptz, text, uuid, uuid, text, text, text, text),
  public.update_ride(uuid, text, text, text, text, text, text, integer, text, boolean, timestamptz, uuid, text, text, text, text),
  public.claim_ride(uuid),
  public.assign_ride(uuid, uuid),
  public.release_ride(uuid, text),
  public.advance_ride_status(uuid, text, text, text),
  public.cancel_ride(uuid, text),
  public.set_driver_status(text)
from public, anon, authenticated;

-- RLS helpers (evaluated inside policies as the calling role).
grant execute on function public.current_user_role() to authenticated;
grant execute on function public.is_dispatcher_or_admin() to authenticated;

-- Client RPCs (each enforces role / ownership internally).
grant execute on function public.create_ride(text, text, text, text, text, text, integer, text, boolean, timestamptz, text, uuid, uuid, text, text, text, text) to authenticated;
grant execute on function public.update_ride(uuid, text, text, text, text, text, text, integer, text, boolean, timestamptz, uuid, text, text, text, text) to authenticated;
grant execute on function public.claim_ride(uuid) to authenticated;
grant execute on function public.assign_ride(uuid, uuid) to authenticated;
grant execute on function public.release_ride(uuid, text) to authenticated;
grant execute on function public.advance_ride_status(uuid, text, text, text) to authenticated;
grant execute on function public.cancel_ride(uuid, text) to authenticated;
grant execute on function public.set_driver_status(text) to authenticated;
grant execute on function public.list_ride_pool() to authenticated;

-- ----------------------------------------------------------------------------
-- 7. REALTIME
-- ----------------------------------------------------------------------------
-- supabase_realtime publishes public.rides and public.profiles (001_init.sql).
-- Postgres Changes applies SELECT policies to inserts and updates. DELETE
-- bypasses RLS even for restricted rows, so omit it at the publication.
alter publication supabase_realtime set (publish = 'insert, update');

commit;
