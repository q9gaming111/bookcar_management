-- ============================================================================
-- BookCar Lái Hộ — Driver Soft Delete & CCCD Link Migration (004)
-- Run AFTER 003_security_hardening.sql. Idempotent: safe to re-run.
-- Re-running 001, 002 or 003 restores their older function and policy bodies,
-- so always re-run this file after any of them.
--
-- Changes:
--   1. profiles.cccd_url (optional http/https link) and profiles.deleted_at.
--   2. Phone is unique among non-deleted profiles only, so the phone number of
--      a soft-deleted driver can be reused.
--   3. Client roles can never change cccd_url / deleted_at.
--   4. Soft-deleted profiles lose every role check, their own profile row and
--      all driver RPCs, and can no longer be assigned rides. Admins and
--      dispatchers still read them (profiles_select_admin) for ride history.
--   5. soft_delete_drivers (service_role only) checks active rides and deletes
--      in one transaction. Every RPC that locks a ride locks the driver profile
--      first, so assigning cannot race with deleting and lock order stays the same.
-- ============================================================================

begin;

-- ----------------------------------------------------------------------------
-- 1. COLUMNS
-- ----------------------------------------------------------------------------

alter table public.profiles
  add column if not exists cccd_url text,
  add column if not exists deleted_at timestamptz;

alter table public.profiles drop constraint if exists profiles_cccd_url_check;
alter table public.profiles add constraint profiles_cccd_url_check
  check (cccd_url is null or (char_length(cccd_url) <= 2048 and cccd_url ~* '^https?://'));

-- ----------------------------------------------------------------------------
-- 2. PHONE UNIQUENESS (non-deleted profiles only)
-- ----------------------------------------------------------------------------

alter table public.profiles drop constraint if exists profiles_phone_key;

create unique index if not exists idx_profiles_phone_active_unique
  on public.profiles (phone)
  where deleted_at is null;

-- ----------------------------------------------------------------------------
-- 3. RLS HELPERS & POLICY
-- ----------------------------------------------------------------------------

create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select role
  from public.profiles
  where id = auth.uid() and is_active = true and deleted_at is null;
$$;

create or replace function public.is_dispatcher_or_admin()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and is_active = true
      and deleted_at is null
      and role in ('ADMIN', 'DISPATCHER')
  );
$$;

drop policy if exists "profiles_select_self" on public.profiles;
create policy "profiles_select_self"
  on public.profiles for select
  to authenticated
  using (id = auth.uid() and is_active and deleted_at is null);

-- ----------------------------------------------------------------------------
-- 4. CLIENT WRITE GUARD (trigger created in 003)
-- ----------------------------------------------------------------------------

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
      or new.cccd_url is distinct from old.cccd_url
      or new.deleted_at is distinct from old.deleted_at
    then
      raise exception 'FORBIDDEN';
    end if;
  end if;

  return new;
end;
$$;

-- ----------------------------------------------------------------------------
-- 5. RPCs: require a non-deleted DRIVER profile
-- ----------------------------------------------------------------------------

create or replace function public.create_ride(
  p_customer_name text,
  p_customer_phone text,
  p_pickup_address text,
  p_dropoff_address text,
  p_note text,
  p_vehicle_type text,
  p_fare_amount integer,
  p_payment_method text,
  p_is_scheduled boolean,
  p_scheduled_at timestamptz,
  p_dispatch_mode text,
  p_driver_id uuid,
  p_route_preset_id uuid,
  p_service_type text default 'AFTER_PARTY',
  p_transmission text default 'AUTOMATIC',
  p_customer_vehicle_model text default null,
  p_customer_license_plate text default null
)
returns public.rides
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_code text;
  v_status text;
  v_assigned_at timestamptz := null;
  v_driver uuid := null;
  v_driver_license text;
  v_service text := coalesce(p_service_type, 'AFTER_PARTY');
  v_trans text := coalesce(p_transmission, 'AUTOMATIC');
  v_ride public.rides;
begin
  if not public.is_dispatcher_or_admin() then
    raise exception 'FORBIDDEN';
  end if;

  if p_dispatch_mode = 'DIRECT' then
    if p_driver_id is null then
      raise exception 'DRIVER_REQUIRED';
    end if;
    select license_class into v_driver_license
    from public.profiles
    where id = p_driver_id and role = 'DRIVER' and is_active = true and deleted_at is null
    for update;

    if not found then
      raise exception 'DRIVER_NOT_FOUND';
    end if;

    if not public.can_driver_operate_vehicle(v_driver_license, p_vehicle_type, v_trans) then
      raise exception 'LICENSE_INCOMPATIBLE';
    end if;

    v_status := 'ASSIGNED';
    v_assigned_at := now();
    v_driver := p_driver_id;
  else
    v_status := 'OPEN';
  end if;

  v_code := public.generate_ride_code();

  insert into public.rides (
    code, status, dispatch_mode, service_type, is_scheduled, scheduled_at,
    customer_name, customer_phone, pickup_address, dropoff_address, note,
    vehicle_type, transmission, customer_vehicle_model, customer_license_plate,
    fare_amount, payment_method, route_preset_id,
    created_by, driver_id, assigned_at
  )
  values (
    v_code, v_status, p_dispatch_mode, v_service, coalesce(p_is_scheduled, false),
    case when coalesce(p_is_scheduled, false) then p_scheduled_at else null end,
    trim(p_customer_name), trim(p_customer_phone),
    trim(p_pickup_address), trim(p_dropoff_address), nullif(trim(coalesce(p_note, '')), ''),
    p_vehicle_type, v_trans,
    nullif(trim(coalesce(p_customer_vehicle_model, '')), ''),
    upper(nullif(trim(coalesce(p_customer_license_plate, '')), '')),
    p_fare_amount, coalesce(p_payment_method, 'CASH'), p_route_preset_id,
    auth.uid(), v_driver, v_assigned_at
  )
  returning * into v_ride;

  insert into public.ride_events (ride_id, actor_id, action, from_status, to_status, note)
  values (
    v_ride.id, auth.uid(), 'CREATED', null, v_ride.status,
    case when v_ride.driver_id is not null then 'Tạo cuốc lái hộ và gán đích danh tài xế' else 'Tạo cuốc lái hộ và đẩy lên sàn chung' end
  );

  return v_ride;
end;
$$;

create or replace function public.assign_ride(
  p_ride_id uuid,
  p_driver_id uuid default null
)
returns public.rides
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_ride public.rides;
  v_prev_driver uuid;
  v_prev_status text;
  v_target_name text;
  v_target_license text;
begin
  if not public.is_dispatcher_or_admin() then
    raise exception 'FORBIDDEN';
  end if;

  -- Lock order: driver profile(s) by id, then the ride.
  -- The current driver is locked too because sync_driver_status updates it.
  perform 1
  from public.profiles
  where id in (p_driver_id, (select r.driver_id from public.rides r where r.id = p_ride_id))
  order by id
  for update;

  select * into v_ride from public.rides where id = p_ride_id for update;
  if not found then
    raise exception 'RIDE_NOT_FOUND';
  end if;
  if v_ride.status in ('COMPLETED', 'CANCELLED') then
    raise exception 'INVALID_TRANSITION';
  end if;

  v_prev_driver := v_ride.driver_id;
  v_prev_status := v_ride.status;

  if p_driver_id is null then
    update public.rides
    set
      driver_id = null,
      status = 'OPEN',
      dispatch_mode = 'POOL',
      assigned_at = null,
      en_route_at = null,
      started_at = null
    where id = p_ride_id
    returning * into v_ride;

    perform public.sync_driver_status(v_prev_driver);

    insert into public.ride_events (ride_id, actor_id, action, from_status, to_status, note)
    values (v_ride.id, auth.uid(), 'RELEASED', v_prev_status, 'OPEN', 'Điều phối rút cuốc về sàn chung');
  else
    select full_name, license_class into v_target_name, v_target_license
    from public.profiles
    where id = p_driver_id and role = 'DRIVER' and is_active = true and deleted_at is null;

    if not found then
      raise exception 'DRIVER_NOT_FOUND';
    end if;

    if not public.can_driver_operate_vehicle(v_target_license, v_ride.vehicle_type, v_ride.transmission) then
      raise exception 'LICENSE_INCOMPATIBLE';
    end if;

    update public.rides
    set
      driver_id = p_driver_id,
      status = 'ASSIGNED',
      dispatch_mode = 'DIRECT',
      assigned_at = now(),
      en_route_at = null,
      started_at = null
    where id = p_ride_id
    returning * into v_ride;

    if v_prev_driver is distinct from p_driver_id then
      perform public.sync_driver_status(v_prev_driver);
    end if;

    insert into public.ride_events (ride_id, actor_id, action, from_status, to_status, note)
    values (v_ride.id, auth.uid(), 'ASSIGNED', v_prev_status, 'ASSIGNED', 'Điều phối gán cho tài xế ' || v_target_name);
  end if;

  return v_ride;
end;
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
  where id = auth.uid() and role = 'DRIVER' and is_active and deleted_at is null
  for update;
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

create or replace function public.set_driver_status(p_status text)
returns public.profiles
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_profile public.profiles;
  v_active_count integer;
begin
  if p_status not in ('AVAILABLE', 'OFFLINE') then
    raise exception 'INVALID_TRANSITION';
  end if;

  select * into v_profile
  from public.profiles
  where id = auth.uid() and role = 'DRIVER' and is_active = true and deleted_at is null
  for update;

  if not found then
    raise exception 'FORBIDDEN';
  end if;

  if p_status = 'OFFLINE' then
    select count(*) into v_active_count
    from public.rides
    where driver_id = auth.uid()
      and status in ('EN_ROUTE_PICKUP', 'IN_PROGRESS');

    if v_active_count > 0 then
      raise exception 'DRIVER_HAS_ACTIVE_RIDE';
    end if;
  end if;

  update public.profiles
  set driver_status = p_status
  where id = auth.uid()
  returning * into v_profile;

  return v_profile;
end;
$$;

-- ----------------------------------------------------------------------------
-- 6. RIDE RPCs: same lock order as section 5 (logic unchanged)
-- ----------------------------------------------------------------------------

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

  -- Lock order: driver profile(s) by id, then the ride.
  perform 1 from public.profiles where id = auth.uid() for update;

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

  -- Lock order: driver profile(s) by id, then the ride.
  perform 1
  from public.profiles
  where id = (select r.driver_id from public.rides r where r.id = p_ride_id)
    and (v_is_admin or id = auth.uid())
  for update;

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

create or replace function public.cancel_ride(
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
  v_prev_status text;
  v_driver_id uuid;
begin
  if not public.is_dispatcher_or_admin() then
    raise exception 'FORBIDDEN';
  end if;

  if nullif(trim(coalesce(p_reason, '')), '') is null then
    raise exception 'REASON_REQUIRED';
  end if;

  -- Lock order: driver profile(s) by id, then the ride.
  perform 1
  from public.profiles
  where id = (select r.driver_id from public.rides r where r.id = p_ride_id)
  for update;

  select * into v_ride from public.rides where id = p_ride_id for update;
  if not found then
    raise exception 'RIDE_NOT_FOUND';
  end if;

  if v_ride.status in ('COMPLETED', 'CANCELLED') then
    raise exception 'INVALID_TRANSITION';
  end if;

  v_prev_status := v_ride.status;
  v_driver_id := v_ride.driver_id;

  update public.rides
  set
    status = 'CANCELLED',
    cancelled_at = now(),
    cancel_reason = trim(p_reason)
  where id = p_ride_id
  returning * into v_ride;

  perform public.sync_driver_status(v_driver_id);

  insert into public.ride_events (ride_id, actor_id, action, from_status, to_status, note)
  values (v_ride.id, auth.uid(), 'CANCELLED', v_prev_status, 'CANCELLED', 'Lý do hủy: ' || trim(p_reason));

  return v_ride;
end;
$$;

-- ----------------------------------------------------------------------------
-- 7. ATOMIC SOFT DELETE (service_role only)
-- ----------------------------------------------------------------------------

-- Locks the target profiles, then checks and soft-deletes them all or none.
-- Returns the previous state so the API can restore it if the Auth update fails.
-- Errors: DRIVER_NOT_FOUND, or DRIVER_HAS_ACTIVE_RIDE with DETAIL set to a JSON
-- array of the blocked drivers: [{"id": "...", "fullName": "..."}].
create or replace function public.soft_delete_drivers(p_driver_ids uuid[])
returns table (
  deleted_driver_id uuid,
  previous_is_active boolean,
  previous_driver_status text
)
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_ids uuid[];
  v_valid_count integer;
  v_blocked jsonb;
begin
  select array_agg(distinct t.id) into v_ids from unnest(p_driver_ids) as t(id);
  if v_ids is null then
    raise exception 'DRIVER_NOT_FOUND';
  end if;

  perform 1 from public.profiles p where p.id = any(v_ids) order by p.id for update;

  select count(*) into v_valid_count
  from public.profiles p
  where p.id = any(v_ids) and p.role = 'DRIVER' and p.deleted_at is null;
  if v_valid_count <> cardinality(v_ids) then
    raise exception 'DRIVER_NOT_FOUND';
  end if;

  -- Separate statement: sees rides committed while waiting for the locks.
  select jsonb_agg(jsonb_build_object('id', p.id, 'fullName', p.full_name) order by p.full_name, p.id)
  into v_blocked
  from public.profiles p
  where p.id = any(v_ids)
    and exists (
      select 1 from public.rides r
      where r.driver_id = p.id
        and r.status in ('ASSIGNED', 'EN_ROUTE_PICKUP', 'IN_PROGRESS')
    );
  if v_blocked is not null then
    raise exception 'DRIVER_HAS_ACTIVE_RIDE' using detail = v_blocked::text;
  end if;

  return query
  with previous as (
    select p.id, p.is_active, p.driver_status
    from public.profiles p
    where p.id = any(v_ids)
  ), deleted as (
    update public.profiles p
    set deleted_at = now(), is_active = false, driver_status = 'OFFLINE'
    where p.id = any(v_ids)
    returning p.id
  )
  select previous.id, previous.is_active, previous.driver_status
  from previous
  join deleted on deleted.id = previous.id
  order by previous.id;
end;
$$;

-- ----------------------------------------------------------------------------
-- 8. FUNCTION EXECUTE PRIVILEGES (003 grants + service_role-only soft delete)
-- ----------------------------------------------------------------------------

revoke execute on function
  public.guard_profiles_client_writes(),
  public.soft_delete_drivers(uuid[]),
  public.current_user_role(),
  public.is_dispatcher_or_admin(),
  public.create_ride(text, text, text, text, text, text, integer, text, boolean, timestamptz, text, uuid, uuid, text, text, text, text),
  public.assign_ride(uuid, uuid),
  public.claim_ride(uuid),
  public.set_driver_status(text),
  public.release_ride(uuid, text),
  public.advance_ride_status(uuid, text, text, text),
  public.cancel_ride(uuid, text)
from public, anon, authenticated;

grant execute on function public.current_user_role() to authenticated;
grant execute on function public.is_dispatcher_or_admin() to authenticated;
grant execute on function public.create_ride(text, text, text, text, text, text, integer, text, boolean, timestamptz, text, uuid, uuid, text, text, text, text) to authenticated;
grant execute on function public.assign_ride(uuid, uuid) to authenticated;
grant execute on function public.claim_ride(uuid) to authenticated;
grant execute on function public.set_driver_status(text) to authenticated;
grant execute on function public.release_ride(uuid, text) to authenticated;
grant execute on function public.advance_ride_status(uuid, text, text, text) to authenticated;
grant execute on function public.cancel_ride(uuid, text) to authenticated;
grant execute on function public.soft_delete_drivers(uuid[]) to service_role;

commit;
