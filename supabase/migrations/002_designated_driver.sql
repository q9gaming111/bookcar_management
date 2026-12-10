-- ============================================================================
-- BookCar Lái Hộ — Upgrade Migration (001 -> 002)
-- Migrates an existing Supabase database from internal fleet model to
-- Designated Driver / Chauffeur-on-Demand (drivers have no own vehicles).
-- Idempotent: safe to run on existing databases.
-- ============================================================================

-- 1. Profiles: add driver qualification fields & remove driver-owned vehicle columns
alter table public.profiles
  add column if not exists license_class text check (license_class in ('B1', 'B2', 'C', 'D')),
  add column if not exists license_number text,
  add column if not exists experience_years integer check (experience_years >= 0 and experience_years <= 50),
  add column if not exists home_area text;

-- Backfill sensible default license_class for existing DRIVER rows before dropping old columns
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'profiles' and column_name = 'vehicle_type'
  ) then
    update public.profiles
    set license_class = case
      when vehicle_type = 'VAN_16' then 'D'
      else 'B2'
    end
    where role = 'DRIVER' and license_class is null;
  else
    update public.profiles
    set license_class = 'B2'
    where role = 'DRIVER' and license_class is null;
  end if;
end $$;

alter table public.profiles
  drop column if exists vehicle_type,
  drop column if exists vehicle_model,
  drop column if exists license_plate;

-- 2. Route Presets: add service_type & transmission
alter table public.route_presets
  add column if not exists service_type text not null default 'AFTER_PARTY'
    check (service_type in ('AFTER_PARTY', 'CITY_TRIP', 'LONG_DISTANCE', 'CAR_DELIVERY')),
  add column if not exists transmission text not null default 'AUTOMATIC'
    check (transmission in ('AUTOMATIC', 'MANUAL'));

-- 3. Rides: add customer vehicle & service metadata + handover condition note
alter table public.rides
  add column if not exists service_type text not null default 'AFTER_PARTY'
    check (service_type in ('AFTER_PARTY', 'CITY_TRIP', 'LONG_DISTANCE', 'CAR_DELIVERY')),
  add column if not exists transmission text not null default 'AUTOMATIC'
    check (transmission in ('AUTOMATIC', 'MANUAL')),
  add column if not exists customer_vehicle_model text,
  add column if not exists customer_license_plate text,
  add column if not exists vehicle_condition_note text;

-- 4. License compatibility helper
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

-- 5. Drop old RPC signatures to prevent PostgREST overload ambiguity
drop function if exists public.create_ride(text, text, text, text, text, text, integer, text, boolean, timestamptz, text, uuid, uuid);
drop function if exists public.update_ride(uuid, text, text, text, text, text, text, integer, text, boolean, timestamptz, uuid);
drop function if exists public.advance_ride_status(uuid, text, text);

-- 6. Recreate updated atomic RPCs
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

grant execute on function public.can_driver_operate_vehicle(text, text, text) to authenticated;
grant execute on function public.create_ride(text, text, text, text, text, text, integer, text, boolean, timestamptz, text, uuid, uuid, text, text, text, text) to authenticated;
grant execute on function public.update_ride(uuid, text, text, text, text, text, text, integer, text, boolean, timestamptz, uuid, text, text, text, text) to authenticated;
grant execute on function public.claim_ride(uuid) to authenticated;
grant execute on function public.assign_ride(uuid, uuid) to authenticated;
grant execute on function public.advance_ride_status(uuid, text, text, text) to authenticated;
