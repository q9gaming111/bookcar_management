-- ============================================================================
-- BookCar Lái Hộ — PostgreSQL Schema, RLS, Atomic RPCs & Realtime
-- Business Model: Designated Driver / Chauffeur-on-Demand (Driver has NO own car)
-- Target: Supabase PostgreSQL (Region recommended: ap-southeast-1 / Singapore)
-- ============================================================================

create extension if not exists "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. TABLES
-- ----------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  phone text not null unique,
  full_name text not null,
  role text not null check (role in ('ADMIN', 'DISPATCHER', 'DRIVER')),
  is_active boolean not null default true,
  license_class text check (license_class in ('B1', 'B2', 'C', 'D')),
  license_number text,
  experience_years integer check (experience_years >= 0 and experience_years <= 50),
  home_area text,
  driver_status text not null default 'OFFLINE'
    check (driver_status in ('AVAILABLE', 'ON_TRIP', 'OFFLINE')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.route_presets (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  service_type text not null default 'AFTER_PARTY'
    check (service_type in ('AFTER_PARTY', 'CITY_TRIP', 'LONG_DISTANCE', 'CAR_DELIVERY')),
  pickup_default text not null,
  dropoff_default text not null,
  vehicle_type text not null check (vehicle_type in ('SEDAN_4', 'SUV_7', 'VAN_16')),
  transmission text not null default 'AUTOMATIC'
    check (transmission in ('AUTOMATIC', 'MANUAL')),
  default_fare integer not null check (default_fare >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ride_daily_counters (
  day_key text primary key,
  last_seq integer not null default 0
);

create table if not exists public.rides (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  status text not null default 'OPEN'
    check (status in ('OPEN', 'ASSIGNED', 'EN_ROUTE_PICKUP', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED')),
  dispatch_mode text not null default 'POOL'
    check (dispatch_mode in ('POOL', 'DIRECT')),
  service_type text not null default 'AFTER_PARTY'
    check (service_type in ('AFTER_PARTY', 'CITY_TRIP', 'LONG_DISTANCE', 'CAR_DELIVERY')),
  is_scheduled boolean not null default false,
  scheduled_at timestamptz,

  customer_name text not null,
  customer_phone text not null,
  pickup_address text not null,
  dropoff_address text not null,
  note text,

  -- Customer's own vehicle (to be driven by the designated driver)
  vehicle_type text not null check (vehicle_type in ('SEDAN_4', 'SUV_7', 'VAN_16')),
  transmission text not null default 'AUTOMATIC'
    check (transmission in ('AUTOMATIC', 'MANUAL')),
  customer_vehicle_model text,
  customer_license_plate text,

  fare_amount integer not null check (fare_amount >= 0),
  payment_method text not null default 'CASH'
    check (payment_method in ('CASH', 'BANK_TRANSFER', 'COMPANY_ACCOUNT')),

  route_preset_id uuid references public.route_presets(id) on delete set null,
  created_by uuid not null references public.profiles(id),
  driver_id uuid references public.profiles(id) on delete set null,

  assigned_at timestamptz,
  en_route_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  cancelled_at timestamptz,
  cancel_reason text,
  vehicle_condition_note text,
  driver_note text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ride_events (
  id uuid primary key default gen_random_uuid(),
  ride_id uuid not null references public.rides(id) on delete cascade,
  actor_id uuid not null references public.profiles(id),
  action text not null
    check (action in ('CREATED', 'CLAIMED', 'ASSIGNED', 'RELEASED', 'STATUS_CHANGED', 'UPDATED', 'CANCELLED')),
  from_status text,
  to_status text,
  note text,
  created_at timestamptz not null default now()
);

-- Indexes
create index if not exists idx_rides_status_scheduled on public.rides (status, scheduled_at);
create index if not exists idx_rides_driver_status on public.rides (driver_id, status);
create index if not exists idx_rides_created_at on public.rides (created_at desc);
create index if not exists idx_ride_events_ride on public.ride_events (ride_id, created_at asc);

-- ----------------------------------------------------------------------------
-- 2. UTILITY TRIGGERS & HELPER FUNCTIONS
-- ----------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_route_presets_updated_at on public.route_presets;
create trigger trg_route_presets_updated_at
  before update on public.route_presets
  for each row execute function public.set_updated_at();

drop trigger if exists trg_rides_updated_at on public.rides;
create trigger trg_rides_updated_at
  before update on public.rides
  for each row execute function public.set_updated_at();

create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role
  from public.profiles
  where id = auth.uid() and is_active = true;
$$;

create or replace function public.is_dispatcher_or_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.profiles
    where id = auth.uid()
      and is_active = true
      and role in ('ADMIN', 'DISPATCHER')
  );
$$;

create or replace function public.can_driver_operate_vehicle(
  p_license_class text,
  p_vehicle_type text,
  p_transmission text
)
returns boolean
language plpgsql
immutable
as $$
begin
  if p_license_class is null then
    return false;
  end if;
  if p_vehicle_type = 'VAN_16' and p_license_class <> 'D' then
    return false;
  end if;
  if p_transmission = 'MANUAL' and p_license_class = 'B1' then
    return false;
  end if;
  return p_license_class in ('B1', 'B2', 'C', 'D');
end;
$$;

create or replace function public.generate_ride_code()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_day_key text := to_char(now() at time zone 'Asia/Ho_Chi_Minh', 'YYMMDD');
  v_seq integer;
begin
  insert into public.ride_daily_counters (day_key, last_seq)
  values (v_day_key, 1)
  on conflict (day_key)
  do update set last_seq = public.ride_daily_counters.last_seq + 1
  returning last_seq into v_seq;

  return 'BC-' || v_day_key || '-' || lpad(v_seq::text, 3, '0');
end;
$$;

create or replace function public.sync_driver_status(p_driver_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_active_count integer;
begin
  if p_driver_id is null then
    return;
  end if;

  select count(*) into v_active_count
  from public.rides
  where driver_id = p_driver_id
    and status in ('EN_ROUTE_PICKUP', 'IN_PROGRESS');

  if v_active_count > 0 then
    update public.profiles
    set driver_status = 'ON_TRIP'
    where id = p_driver_id;
  else
    update public.profiles
    set driver_status = 'AVAILABLE'
    where id = p_driver_id
      and driver_status = 'ON_TRIP';
  end if;
end;
$$;

-- ----------------------------------------------------------------------------
-- 3. ROW LEVEL SECURITY (RLS)
-- ----------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.route_presets enable row level security;
alter table public.ride_daily_counters enable row level security;
alter table public.rides enable row level security;
alter table public.ride_events enable row level security;

-- Profiles policies
drop policy if exists "profiles_select_admin" on public.profiles;
create policy "profiles_select_admin"
  on public.profiles for select
  using (public.is_dispatcher_or_admin());

drop policy if exists "profiles_select_driver" on public.profiles;
create policy "profiles_select_driver"
  on public.profiles for select
  using (
    id = auth.uid()
    or (public.current_user_role() = 'DRIVER' and role = 'DRIVER' and is_active = true)
  );

-- Route Presets policies
drop policy if exists "route_presets_select_authenticated" on public.route_presets;
create policy "route_presets_select_authenticated"
  on public.route_presets for select
  using (
    public.is_dispatcher_or_admin()
    or (public.current_user_role() is not null and is_active = true)
  );

drop policy if exists "route_presets_manage_admin" on public.route_presets;
create policy "route_presets_manage_admin"
  on public.route_presets for all
  using (public.is_dispatcher_or_admin())
  with check (public.is_dispatcher_or_admin());

-- Rides policies (SELECT only; all writes MUST go through RPC functions)
drop policy if exists "rides_select_admin" on public.rides;
create policy "rides_select_admin"
  on public.rides for select
  using (public.is_dispatcher_or_admin());

drop policy if exists "rides_select_driver" on public.rides;
create policy "rides_select_driver"
  on public.rides for select
  using (
    public.current_user_role() = 'DRIVER'
    and (status = 'OPEN' or driver_id = auth.uid())
  );

-- Ride Events policies (SELECT only; all inserts via RPC functions)
drop policy if exists "ride_events_select_admin" on public.ride_events;
create policy "ride_events_select_admin"
  on public.ride_events for select
  using (public.is_dispatcher_or_admin());

drop policy if exists "ride_events_select_driver" on public.ride_events;
create policy "ride_events_select_driver"
  on public.ride_events for select
  using (
    public.current_user_role() = 'DRIVER'
    and exists (
      select 1 from public.rides r
      where r.id = ride_events.ride_id
        and (r.status = 'OPEN' or r.driver_id = auth.uid())
    )
  );

-- ----------------------------------------------------------------------------
-- 4. ATOMIC RPC FUNCTIONS (SECURITY DEFINER)
-- ----------------------------------------------------------------------------

-- 4.1 create_ride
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
set search_path = public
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
    where id = p_driver_id and role = 'DRIVER' and is_active = true;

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

-- 4.2 update_ride
create or replace function public.update_ride(
  p_ride_id uuid,
  p_customer_name text default null,
  p_customer_phone text default null,
  p_pickup_address text default null,
  p_dropoff_address text default null,
  p_note text default null,
  p_vehicle_type text default null,
  p_fare_amount integer default null,
  p_payment_method text default null,
  p_is_scheduled boolean default null,
  p_scheduled_at timestamptz default null,
  p_route_preset_id uuid default null,
  p_service_type text default null,
  p_transmission text default null,
  p_customer_vehicle_model text default null,
  p_customer_license_plate text default null
)
returns public.rides
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ride public.rides;
  v_driver_license text;
  v_next_vehicle text;
  v_next_transmission text;
begin
  if not public.is_dispatcher_or_admin() then
    raise exception 'FORBIDDEN';
  end if;

  select * into v_ride from public.rides where id = p_ride_id for update;
  if not found then
    raise exception 'RIDE_NOT_FOUND';
  end if;
  if v_ride.status in ('COMPLETED', 'CANCELLED') then
    raise exception 'INVALID_TRANSITION';
  end if;

  v_next_vehicle := coalesce(p_vehicle_type, v_ride.vehicle_type);
  v_next_transmission := coalesce(p_transmission, v_ride.transmission);

  if v_ride.driver_id is not null then
    select license_class into v_driver_license
    from public.profiles
    where id = v_ride.driver_id;

    if not public.can_driver_operate_vehicle(v_driver_license, v_next_vehicle, v_next_transmission) then
      raise exception 'LICENSE_INCOMPATIBLE';
    end if;
  end if;

  update public.rides
  set
    service_type = coalesce(p_service_type, service_type),
    customer_name = coalesce(nullif(trim(p_customer_name), ''), customer_name),
    customer_phone = coalesce(nullif(trim(p_customer_phone), ''), customer_phone),
    pickup_address = coalesce(nullif(trim(p_pickup_address), ''), pickup_address),
    dropoff_address = coalesce(nullif(trim(p_dropoff_address), ''), dropoff_address),
    note = case when p_note is not null then nullif(trim(p_note), '') else note end,
    vehicle_type = v_next_vehicle,
    transmission = v_next_transmission,
    customer_vehicle_model = case when p_customer_vehicle_model is not null then nullif(trim(p_customer_vehicle_model), '') else customer_vehicle_model end,
    customer_license_plate = case when p_customer_license_plate is not null then upper(nullif(trim(p_customer_license_plate), '')) else customer_license_plate end,
    fare_amount = coalesce(p_fare_amount, fare_amount),
    payment_method = coalesce(p_payment_method, payment_method),
    is_scheduled = coalesce(p_is_scheduled, is_scheduled),
    scheduled_at = case
      when coalesce(p_is_scheduled, is_scheduled) = false then null
      when p_scheduled_at is not null then p_scheduled_at
      else scheduled_at
    end,
    route_preset_id = coalesce(p_route_preset_id, route_preset_id)
  where id = p_ride_id
  returning * into v_ride;

  insert into public.ride_events (ride_id, actor_id, action, from_status, to_status, note)
  values (v_ride.id, auth.uid(), 'UPDATED', v_ride.status, v_ride.status, 'Điều phối cập nhật thông tin cuốc lái hộ');

  return v_ride;
end;
$$;

-- 4.3 claim_ride (Atomic concurrency & license compatibility protection)
create or replace function public.claim_ride(p_ride_id uuid)
returns public.rides
language plpgsql
security definer
set search_path = public
as $$
declare
  v_driver public.profiles;
  v_ride public.rides;
begin
  select * into v_driver
  from public.profiles
  where id = auth.uid() and role = 'DRIVER' and is_active = true;

  if not found then
    raise exception 'FORBIDDEN';
  end if;

  if v_driver.driver_status = 'OFFLINE' then
    raise exception 'DRIVER_OFFLINE';
  end if;

  select * into v_ride
  from public.rides
  where id = p_ride_id
  for update;

  if not found then
    raise exception 'RIDE_NOT_FOUND';
  end if;

  if v_ride.status <> 'OPEN' or v_ride.driver_id is not null then
    raise exception 'RIDE_ALREADY_TAKEN';
  end if;

  if not public.can_driver_operate_vehicle(v_driver.license_class, v_ride.vehicle_type, v_ride.transmission) then
    raise exception 'LICENSE_INCOMPATIBLE';
  end if;

  update public.rides
  set
    driver_id = auth.uid(),
    status = 'ASSIGNED',
    assigned_at = now()
  where id = p_ride_id
    and status = 'OPEN'
    and driver_id is null
  returning * into v_ride;

  if not found then
    raise exception 'RIDE_ALREADY_TAKEN';
  end if;

  insert into public.ride_events (ride_id, actor_id, action, from_status, to_status, note)
  values (v_ride.id, auth.uid(), 'CLAIMED', 'OPEN', 'ASSIGNED', 'Tài xế tự nhận cuốc từ sàn chung');

  return v_ride;
end;
$$;

-- 4.4 assign_ride (Assign / Reassign / Unassign back to OPEN)
create or replace function public.assign_ride(
  p_ride_id uuid,
  p_driver_id uuid default null
)
returns public.rides
language plpgsql
security definer
set search_path = public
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
    where id = p_driver_id and role = 'DRIVER' and is_active = true;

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

-- 4.5 release_ride (Driver releases ASSIGNED ride back to OPEN with reason)
create or replace function public.release_ride(
  p_ride_id uuid,
  p_reason text
)
returns public.rides
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ride public.rides;
begin
  if nullif(trim(coalesce(p_reason, '')), '') is null then
    raise exception 'REASON_REQUIRED';
  end if;

  select * into v_ride from public.rides where id = p_ride_id for update;
  if not found then
    raise exception 'RIDE_NOT_FOUND';
  end if;

  if v_ride.driver_id is distinct from auth.uid() then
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

-- 4.6 advance_ride_status
create or replace function public.advance_ride_status(
  p_ride_id uuid,
  p_next_status text,
  p_driver_note text default null,
  p_vehicle_condition_note text default null
)
returns public.rides
language plpgsql
security definer
set search_path = public
as $$
declare
  v_ride public.rides;
  v_is_admin boolean := public.is_dispatcher_or_admin();
  v_prev_status text;
  v_active_other integer;
  v_event_note text;
begin
  select * into v_ride from public.rides where id = p_ride_id for update;
  if not found then
    raise exception 'RIDE_NOT_FOUND';
  end if;

  if not v_is_admin and v_ride.driver_id is distinct from auth.uid() then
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

-- 4.7 cancel_ride
create or replace function public.cancel_ride(
  p_ride_id uuid,
  p_reason text
)
returns public.rides
language plpgsql
security definer
set search_path = public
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

-- 4.8 set_driver_status
create or replace function public.set_driver_status(p_status text)
returns public.profiles
language plpgsql
security definer
set search_path = public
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
  where id = auth.uid() and role = 'DRIVER' and is_active = true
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

-- Grant execute permissions to authenticated users
grant execute on function public.can_driver_operate_vehicle(text, text, text) to authenticated;
grant execute on function public.create_ride(text, text, text, text, text, text, integer, text, boolean, timestamptz, text, uuid, uuid, text, text, text, text) to authenticated;
grant execute on function public.update_ride(uuid, text, text, text, text, text, text, integer, text, boolean, timestamptz, uuid, text, text, text, text) to authenticated;
grant execute on function public.claim_ride(uuid) to authenticated;
grant execute on function public.assign_ride(uuid, uuid) to authenticated;
grant execute on function public.release_ride(uuid, text) to authenticated;
grant execute on function public.advance_ride_status(uuid, text, text, text) to authenticated;
grant execute on function public.cancel_ride(uuid, text) to authenticated;
grant execute on function public.set_driver_status(text) to authenticated;

-- ----------------------------------------------------------------------------
-- 5. SUPABASE REALTIME PUBLICATION
-- ----------------------------------------------------------------------------

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'rides'
  ) then
    alter publication supabase_realtime add table public.rides;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime'
      and schemaname = 'public'
      and tablename = 'profiles'
  ) then
    alter publication supabase_realtime add table public.profiles;
  end if;
end $$;
