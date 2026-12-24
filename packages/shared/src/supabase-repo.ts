import type { SupabaseClient } from "@supabase/supabase-js";
import { phoneToInternalEmail } from "./phone-auth";
import type { BookingRepository } from "./repository";
import type {
  AuthSession,
  CreateDriverInput,
  CreateRideInput,
  DeleteDriversResult,
  DriverStatus,
  LicenseClass,
  PoolRide,
  Profile,
  RealtimeChangeEvent,
  RealtimeConnectionStatus,
  Ride,
  RideEvent,
  RideFilters,
  RideStatus,
  RoutePreset,
  RoutePresetInput,
  ServiceType,
  TransmissionType,
  UpdateDriverInput,
  UpdateRideInput
} from "./types";

interface DbProfile {
  id: string;
  phone: string;
  full_name: string;
  role: Profile["role"];
  is_active: boolean;
  license_class: LicenseClass | null;
  license_number: string | null;
  experience_years: number | null;
  home_area: string | null;
  cccd_url: string | null;
  driver_status: DriverStatus;
  deleted_at: string | null;
  created_at: string;
  updated_at: string;
}

interface DbRoutePreset {
  id: string;
  name: string;
  service_type: ServiceType;
  pickup_default: string;
  dropoff_default: string;
  vehicle_type: RoutePreset["vehicleType"];
  transmission: TransmissionType;
  default_fare: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

interface DbRideEvent {
  id: string;
  ride_id: string;
  actor_id: string;
  action: RideEvent["action"];
  from_status: RideStatus | null;
  to_status: RideStatus | null;
  note: string | null;
  created_at: string;
  actor?: Pick<DbProfile, "id" | "full_name" | "role" | "phone"> | null;
}

interface DbRide {
  id: string;
  code: string;
  status: RideStatus;
  dispatch_mode: Ride["dispatchMode"];
  service_type: ServiceType;
  is_scheduled: boolean;
  scheduled_at: string | null;
  customer_name: string;
  customer_phone: string;
  pickup_address: string;
  dropoff_address: string;
  note: string | null;
  vehicle_type: Ride["vehicleType"];
  transmission: TransmissionType;
  customer_vehicle_model: string | null;
  customer_license_plate: string | null;
  fare_amount: number;
  payment_method: Ride["paymentMethod"];
  route_preset_id: string | null;
  created_by: string;
  driver_id: string | null;
  assigned_at: string | null;
  en_route_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  cancelled_at: string | null;
  cancel_reason: string | null;
  vehicle_condition_note: string | null;
  driver_note: string | null;
  created_at: string;
  updated_at: string;
  driver?: DbProfile | null;
  creator?: Pick<DbProfile, "id" | "full_name" | "role" | "phone"> | null;
  route_preset?: DbRoutePreset | null;
  ride_events?: DbRideEvent[];
}

function mapProfile(row: DbProfile): Profile {
  return {
    id: row.id,
    phone: row.phone,
    fullName: row.full_name,
    role: row.role,
    isActive: row.is_active,
    licenseClass: row.license_class ?? null,
    licenseNumber: row.license_number ?? null,
    experienceYears: row.experience_years ?? null,
    homeArea: row.home_area ?? null,
    cccdUrl: row.cccd_url ?? null,
    driverStatus: row.driver_status,
    deletedAt: row.deleted_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapRoutePreset(row: DbRoutePreset): RoutePreset {
  return {
    id: row.id,
    name: row.name,
    serviceType: row.service_type || "AFTER_PARTY",
    pickupDefault: row.pickup_default,
    dropoffDefault: row.dropoff_default,
    vehicleType: row.vehicle_type,
    transmission: row.transmission || "AUTOMATIC",
    defaultFare: row.default_fare,
    isActive: row.is_active,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function mapRideEvent(row: DbRideEvent): RideEvent {
  return {
    id: row.id,
    rideId: row.ride_id,
    actorId: row.actor_id,
    action: row.action,
    fromStatus: row.from_status,
    toStatus: row.to_status,
    note: row.note,
    createdAt: row.created_at,
    actor: row.actor
      ? {
          id: row.actor.id,
          fullName: row.actor.full_name,
          role: row.actor.role,
          phone: row.actor.phone
        }
      : null
  };
}

function mapRide(row: DbRide): Ride {
  return {
    id: row.id,
    code: row.code,
    status: row.status,
    dispatchMode: row.dispatch_mode,
    serviceType: row.service_type || "AFTER_PARTY",
    isScheduled: row.is_scheduled,
    scheduledAt: row.scheduled_at,
    customerName: row.customer_name,
    customerPhone: row.customer_phone,
    pickupAddress: row.pickup_address,
    dropoffAddress: row.dropoff_address,
    note: row.note,
    vehicleType: row.vehicle_type,
    transmission: row.transmission || "AUTOMATIC",
    customerVehicleModel: row.customer_vehicle_model ?? null,
    customerLicensePlate: row.customer_license_plate ?? null,
    fareAmount: row.fare_amount,
    paymentMethod: row.payment_method,
    routePresetId: row.route_preset_id,
    createdBy: row.created_by,
    driverId: row.driver_id,
    assignedAt: row.assigned_at,
    enRouteAt: row.en_route_at,
    startedAt: row.started_at,
    completedAt: row.completed_at,
    cancelledAt: row.cancelled_at,
    cancelReason: row.cancel_reason,
    vehicleConditionNote: row.vehicle_condition_note ?? null,
    driverNote: row.driver_note,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    driver: row.driver ? mapProfile(row.driver) : null,
    creator: row.creator
      ? {
          id: row.creator.id,
          fullName: row.creator.full_name,
          role: row.creator.role,
          phone: row.creator.phone
        }
      : null,
    routePreset: row.route_preset ? mapRoutePreset(row.route_preset) : null,
    events: row.ride_events
      ? [...row.ride_events]
          .sort(
            (a, b) =>
              new Date(a.created_at).getTime() -
              new Date(b.created_at).getTime()
          )
          .map(mapRideEvent)
      : undefined
  };
}

function translateSupabaseError(message: string): Error {
  if (message.includes("RIDE_ALREADY_TAKEN")) {
    return new Error("Cuốc này vừa có tài xế khác nhận rồi!");
  }
  if (message.includes("LICENSE_INCOMPATIBLE")) {
    return new Error(
      "Hạng bằng lái của tài xế không phù hợp với loại xe hoặc hộp số của cuốc này."
    );
  }
  if (message.includes("DRIVER_OFFLINE")) {
    return new Error(
      "Bạn đang ở trạng thái Nghỉ. Hãy bật Sẵn sàng để nhận cuốc."
    );
  }
  if (message.includes("DRIVER_BUSY")) {
    return new Error(
      "Bạn đang thực hiện một cuốc lái hộ khác. Hãy hoàn thành chuyến hiện tại trước."
    );
  }
  if (message.includes("DRIVER_HAS_ACTIVE_RIDE")) {
    return new Error(
      "Không thể tắt trạng thái khi đang đến nhận xe hoặc đang lái hộ xe khách."
    );
  }
  if (message.includes("INVALID_TRANSITION")) {
    return new Error("Bước chuyển trạng thái không hợp lệ.");
  }
  if (message.includes("REASON_REQUIRED")) {
    return new Error("Vui lòng nhập lý do trước khi xác nhận.");
  }
  if (message.includes("FORBIDDEN")) {
    return new Error("Bạn không có quyền thực hiện thao tác này.");
  }
  if (message.includes("Invalid login credentials")) {
    return new Error("Số điện thoại hoặc mật khẩu không đúng.");
  }
  return new Error("Không thể hoàn tất thao tác với Supabase.");
}

const RIDE_SELECT = `
  *,
  driver:profiles!rides_driver_id_fkey(*),
  creator:profiles!rides_created_by_fkey(id, full_name, role, phone),
  route_preset:route_presets(*)
`;

const RIDE_DETAIL_SELECT = `
  ${RIDE_SELECT},
  ride_events(
    *,
    actor:profiles!ride_events_actor_id_fkey(id, full_name, role, phone)
  )
`;

export class SupabaseRepository implements BookingRepository {
  readonly isConfigured = true;

  constructor(
    private readonly client: SupabaseClient,
    private readonly adminApiBaseUrl: string = ""
  ) {}

  private async fetchProfile(userId: string): Promise<Profile> {
    const { data, error } = await this.client
      .from("profiles")
      .select("*")
      .eq("id", userId)
      .single();

    if (error || !data) {
      throw new Error(
        "Không tìm thấy hồ sơ tài khoản. Vui lòng liên hệ quản trị."
      );
    }
    const profile = mapProfile(data as DbProfile);
    if (profile.deletedAt != null) {
      throw new Error("Tài khoản đã bị xóa. Vui lòng liên hệ quản trị viên.");
    }
    if (!profile.isActive) {
      throw new Error("Tài khoản đã bị khóa. Vui lòng liên hệ quản trị viên.");
    }
    return profile;
  }

  async getSession(): Promise<AuthSession | null> {
    const { data, error } = await this.client.auth.getSession();
    if (error || !data.session) return null;
    try {
      const profile = await this.fetchProfile(data.session.user.id);
      return { accessToken: data.session.access_token, user: profile };
    } catch {
      return null;
    }
  }

  async signInWithPhone(phone: string, password: string): Promise<AuthSession> {
    const email = phoneToInternalEmail(phone);
    const { data, error } = await this.client.auth.signInWithPassword({
      email,
      password
    });
    if (error || !data.session || !data.user) {
      throw translateSupabaseError(
        error?.message || "Đăng nhập không thành công."
      );
    }
    try {
      const profile = await this.fetchProfile(data.user.id);
      return { accessToken: data.session.access_token, user: profile };
    } catch (error) {
      await this.client.auth.signOut({ scope: "local" });
      throw error;
    }
  }

  async signOut(): Promise<void> {
    await this.client.auth.signOut();
  }

  async changePassword(newPassword: string): Promise<void> {
    const { error } = await this.client.auth.updateUser({
      password: newPassword
    });
    if (error) throw translateSupabaseError(error.message);
  }

  onAuthStateChange(
    callback: (session: AuthSession | null) => void
  ): () => void {
    let revision = 0;
    let pending: ReturnType<typeof setTimeout> | undefined;
    const { data } = this.client.auth.onAuthStateChange(
      (_event, supaSession) => {
        const current = ++revision;
        clearTimeout(pending);
        if (!supaSession) {
          callback(null);
          return;
        }
        // Supabase holds its auth lock while notifying subscribers.
        pending = setTimeout(async () => {
          const user = await this.fetchProfile(supaSession.user.id).catch(() => null);
          if (current === revision) {
            callback(user ? { accessToken: supaSession.access_token, user } : null);
          }
        }, 0);
      }
    );
    return () => {
      revision++;
      clearTimeout(pending);
      data.subscription.unsubscribe();
    };
  }

  async listRidePool(): Promise<PoolRide[]> {
    const { data, error } = await this.client.rpc("list_ride_pool");
    if (error) throw translateSupabaseError(error.message);
    const rows = data as Pick<DbRide,
      "id" | "code" | "service_type" | "is_scheduled" | "scheduled_at" |
      "pickup_address" | "dropoff_address" | "vehicle_type" | "transmission" |
      "customer_vehicle_model" | "fare_amount" | "payment_method"
    >[];
    return rows.map((row) => ({
      id: row.id,
      code: row.code,
      serviceType: row.service_type,
      isScheduled: row.is_scheduled,
      scheduledAt: row.scheduled_at,
      pickupAddress: row.pickup_address,
      dropoffAddress: row.dropoff_address,
      vehicleType: row.vehicle_type,
      transmission: row.transmission,
      customerVehicleModel: row.customer_vehicle_model,
      fareAmount: row.fare_amount,
      paymentMethod: row.payment_method
    }));
  }

  async listRides(filters: RideFilters = {}): Promise<Ride[]> {
    let query = this.client
      .from("rides")
      .select(RIDE_SELECT)
      .order("created_at", { ascending: false });

    if (filters.scope === "mine") {
      const { data: sessionData } = await this.client.auth.getSession();
      if (!sessionData.session?.user.id) return [];
      query = query.eq("driver_id", sessionData.session.user.id);
    }

    if (filters.status && filters.status !== "ALL") {
      if (filters.status === "ACTIVE_GROUP") {
        query = query.in("status", [
          "OPEN",
          "ASSIGNED",
          "EN_ROUTE_PICKUP",
          "IN_PROGRESS"
        ]);
      } else {
        query = query.eq("status", filters.status);
      }
    }

    if (filters.scheduled === "now") {
      query = query.eq("is_scheduled", false);
    } else if (filters.scheduled === "scheduled") {
      query = query.eq("is_scheduled", true);
    }

    if (filters.driverId) {
      query = query.eq("driver_id", filters.driverId);
    }

    if (filters.vehicleType && filters.vehicleType !== "ALL") {
      query = query.eq("vehicle_type", filters.vehicleType);
    }

    if (filters.transmission && filters.transmission !== "ALL") {
      query = query.eq("transmission", filters.transmission);
    }

    if (filters.serviceType && filters.serviceType !== "ALL") {
      query = query.eq("service_type", filters.serviceType);
    }

    if (filters.dateFrom) {
      query = query.gte("created_at", filters.dateFrom);
    }
    if (filters.dateTo) {
      query = query.lte("created_at", filters.dateTo);
    }

    const { data, error } = await query;
    if (error) throw translateSupabaseError(error.message);

    let rides = ((data as DbRide[]) || []).map(mapRide);
    if (filters.search?.trim()) {
      const q = filters.search.trim().toLowerCase();
      rides = rides.filter(
        (r) =>
          r.code.toLowerCase().includes(q) ||
          r.customerName.toLowerCase().includes(q) ||
          r.customerPhone.toLowerCase().includes(q) ||
          r.pickupAddress.toLowerCase().includes(q) ||
          r.dropoffAddress.toLowerCase().includes(q) ||
          (r.customerLicensePlate?.toLowerCase().includes(q) ?? false) ||
          (r.customerVehicleModel?.toLowerCase().includes(q) ?? false) ||
          (r.driver?.fullName.toLowerCase().includes(q) ?? false) ||
          (r.driver?.homeArea?.toLowerCase().includes(q) ?? false)
      );
    }

    return rides;
  }

  async getRideById(id: string): Promise<Ride> {
    const { data, error } = await this.client
      .from("rides")
      .select(RIDE_DETAIL_SELECT)
      .eq("id", id)
      .single();

    if (error || !data) {
      throw translateSupabaseError(error?.message || "Không tìm thấy cuốc xe.");
    }
    return mapRide(data as DbRide);
  }

  async createRide(input: CreateRideInput): Promise<Ride> {
    const { data, error } = await this.client.rpc("create_ride", {
      p_customer_name: input.customerName,
      p_customer_phone: input.customerPhone,
      p_pickup_address: input.pickupAddress,
      p_dropoff_address: input.dropoffAddress,
      p_note: input.note ?? null,
      p_vehicle_type: input.vehicleType,
      p_fare_amount: input.fareAmount,
      p_payment_method: input.paymentMethod,
      p_is_scheduled: input.isScheduled,
      p_scheduled_at: input.isScheduled ? input.scheduledAt ?? null : null,
      p_dispatch_mode: input.dispatchMode,
      p_driver_id:
        input.dispatchMode === "DIRECT" ? input.driverId ?? null : null,
      p_route_preset_id: input.routePresetId ?? null,
      p_service_type: input.serviceType,
      p_transmission: input.transmission,
      p_customer_vehicle_model: input.customerVehicleModel ?? null,
      p_customer_license_plate: input.customerLicensePlate ?? null
    });

    if (error) throw translateSupabaseError(error.message);
    return this.getRideById((data as DbRide).id);
  }

  async updateRide(id: string, input: UpdateRideInput): Promise<Ride> {
    const { error } = await this.client.rpc("update_ride", {
      p_ride_id: id,
      p_customer_name: input.customerName ?? null,
      p_customer_phone: input.customerPhone ?? null,
      p_pickup_address: input.pickupAddress ?? null,
      p_dropoff_address: input.dropoffAddress ?? null,
      p_note: input.note ?? null,
      p_vehicle_type: input.vehicleType ?? null,
      p_fare_amount: input.fareAmount ?? null,
      p_payment_method: input.paymentMethod ?? null,
      p_is_scheduled: input.isScheduled ?? null,
      p_scheduled_at: input.scheduledAt ?? null,
      p_route_preset_id: input.routePresetId ?? null,
      p_service_type: input.serviceType ?? null,
      p_transmission: input.transmission ?? null,
      p_customer_vehicle_model: input.customerVehicleModel ?? null,
      p_customer_license_plate: input.customerLicensePlate ?? null
    });
    if (error) throw translateSupabaseError(error.message);
    return this.getRideById(id);
  }

  async claimRide(id: string): Promise<Ride> {
    const { error } = await this.client.rpc("claim_ride", { p_ride_id: id });
    if (error) throw translateSupabaseError(error.message);
    return this.getRideById(id);
  }

  async assignRide(id: string, driverId: string | null): Promise<Ride> {
    const { error } = await this.client.rpc("assign_ride", {
      p_ride_id: id,
      p_driver_id: driverId
    });
    if (error) throw translateSupabaseError(error.message);
    return this.getRideById(id);
  }

  async releaseRide(id: string, reason: string): Promise<Ride> {
    const { data, error } = await this.client.rpc("release_ride", {
      p_ride_id: id,
      p_reason: reason
    });
    if (error) throw translateSupabaseError(error.message);
    return mapRide(data as DbRide);
  }

  async advanceRideStatus(
    id: string,
    nextStatus: RideStatus,
    driverNote?: string | null,
    vehicleConditionNote?: string | null
  ): Promise<Ride> {
    const { error } = await this.client.rpc("advance_ride_status", {
      p_ride_id: id,
      p_next_status: nextStatus,
      p_driver_note: driverNote ?? null,
      p_vehicle_condition_note: vehicleConditionNote ?? null
    });
    if (error) throw translateSupabaseError(error.message);
    return this.getRideById(id);
  }

  async cancelRide(id: string, reason: string): Promise<Ride> {
    const { error } = await this.client.rpc("cancel_ride", {
      p_ride_id: id,
      p_reason: reason
    });
    if (error) throw translateSupabaseError(error.message);
    return this.getRideById(id);
  }

  async listDrivers(): Promise<Profile[]> {
    const { data, error } = await this.client
      .from("profiles")
      .select("*")
      .eq("role", "DRIVER")
      .is("deleted_at", null)
      .order("full_name", { ascending: true });

    if (error) throw translateSupabaseError(error.message);
    return ((data as DbProfile[]) || []).map(mapProfile);
  }

  private async callAdminDriversApi<T>(
    method: "POST" | "PATCH" | "DELETE",
    body: unknown
  ): Promise<T> {
    const { data } = await this.client.auth.getSession();
    const token = data.session?.access_token;
    if (!token) throw new Error("Phiên đăng nhập đã hết hạn.");

    const res = await fetch(`${this.adminApiBaseUrl}/api/admin/drivers`, {
      method,
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`
      },
      body: JSON.stringify(body)
    });
    const payload = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(
        payload.error || "Không thể xử lý yêu cầu quản lý tài xế."
      );
    }
    return payload as T;
  }

  async createDriver(input: CreateDriverInput): Promise<Profile> {
    const data = await this.callAdminDriversApi<{ driver: DbProfile }>(
      "POST",
      input
    );
    return mapProfile(data.driver);
  }

  async updateDriver(id: string, input: UpdateDriverInput): Promise<Profile> {
    const data = await this.callAdminDriversApi<{ driver: DbProfile }>(
      "PATCH",
      { id, ...input }
    );
    return mapProfile(data.driver);
  }

  async deleteDrivers(ids: string[]): Promise<DeleteDriversResult> {
    return this.callAdminDriversApi<DeleteDriversResult>("DELETE", { ids });
  }

  async setMyDriverStatus(
    status: Extract<DriverStatus, "AVAILABLE" | "OFFLINE">
  ): Promise<Profile> {
    const { data, error } = await this.client.rpc("set_driver_status", {
      p_status: status
    });
    if (error) throw translateSupabaseError(error.message);
    return mapProfile(data as DbProfile);
  }

  async listRoutePresets(includeInactive = false): Promise<RoutePreset[]> {
    let query = this.client
      .from("route_presets")
      .select("*")
      .order("name", { ascending: true });
    if (!includeInactive) {
      query = query.eq("is_active", true);
    }
    const { data, error } = await query;
    if (error) throw translateSupabaseError(error.message);
    return ((data as DbRoutePreset[]) || []).map(mapRoutePreset);
  }

  async createRoutePreset(input: RoutePresetInput): Promise<RoutePreset> {
    const { data, error } = await this.client
      .from("route_presets")
      .insert({
        name: input.name,
        service_type: input.serviceType,
        pickup_default: input.pickupDefault,
        dropoff_default: input.dropoffDefault,
        vehicle_type: input.vehicleType,
        transmission: input.transmission,
        default_fare: input.defaultFare,
        is_active: input.isActive ?? true
      })
      .select("*")
      .single();
    if (error) throw translateSupabaseError(error.message);
    return mapRoutePreset(data as DbRoutePreset);
  }

  async updateRoutePreset(
    id: string,
    input: Partial<RoutePresetInput>
  ): Promise<RoutePreset> {
    const updates: Record<string, unknown> = {};
    if (input.name !== undefined) updates.name = input.name;
    if (input.serviceType !== undefined)
      updates.service_type = input.serviceType;
    if (input.pickupDefault !== undefined)
      updates.pickup_default = input.pickupDefault;
    if (input.dropoffDefault !== undefined)
      updates.dropoff_default = input.dropoffDefault;
    if (input.vehicleType !== undefined)
      updates.vehicle_type = input.vehicleType;
    if (input.transmission !== undefined)
      updates.transmission = input.transmission;
    if (input.defaultFare !== undefined)
      updates.default_fare = input.defaultFare;
    if (input.isActive !== undefined) updates.is_active = input.isActive;

    const { data, error } = await this.client
      .from("route_presets")
      .update(updates)
      .eq("id", id)
      .select("*")
      .single();
    if (error) throw translateSupabaseError(error.message);
    return mapRoutePreset(data as DbRoutePreset);
  }

  async deleteRoutePreset(id: string): Promise<void> {
    const { error } = await this.client
      .from("route_presets")
      .delete()
      .eq("id", id);
    if (error) throw translateSupabaseError(error.message);
  }

  subscribe(
    onEvent: (event: RealtimeChangeEvent) => void,
    onStatusChange?: (status: RealtimeConnectionStatus) => void
  ): () => void {
    onStatusChange?.("connecting");
    const channel = this.client
      .channel("bookcar-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "rides" },
        (payload) => {
          const row = (payload.new || payload.old) as Partial<DbRide> | undefined;
          onEvent({
            type: "ride:changed",
            action: payload.eventType,
            rideId: row?.id,
            status: row?.status,
            driverId: row?.driver_id ?? null,
            code: row?.code
          });
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "profiles" },
        () => {
          onEvent({ type: "driver:changed" });
        }
      )
      .subscribe((status) => {
        if (status === "SUBSCRIBED") onStatusChange?.("connected");
        else if (status === "CLOSED" || status === "CHANNEL_ERROR")
          onStatusChange?.("disconnected");
        else onStatusChange?.("connecting");
      });

    return () => {
      void this.client.removeChannel(channel);
    };
  }
}
