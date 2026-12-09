export type UserRole = "ADMIN" | "DISPATCHER" | "DRIVER";

export type VehicleType = "SEDAN_4" | "SUV_7" | "VAN_16";

export type DriverStatus = "AVAILABLE" | "ON_TRIP" | "OFFLINE";

export type RideStatus =
  | "OPEN"
  | "ASSIGNED"
  | "EN_ROUTE_PICKUP"
  | "IN_PROGRESS"
  | "COMPLETED"
  | "CANCELLED";

export type DispatchMode = "POOL" | "DIRECT";

export type PaymentMethod = "CASH" | "BANK_TRANSFER" | "COMPANY_ACCOUNT";

export type RideEventAction =
  | "CREATED"
  | "CLAIMED"
  | "ASSIGNED"
  | "RELEASED"
  | "STATUS_CHANGED"
  | "UPDATED"
  | "CANCELLED";

export interface Profile {
  id: string;
  phone: string;
  fullName: string;
  role: UserRole;
  isActive: boolean;
  vehicleType: VehicleType | null;
  vehicleModel: string | null;
  licensePlate: string | null;
  driverStatus: DriverStatus;
  createdAt: string;
  updatedAt: string;
}

export interface RoutePreset {
  id: string;
  name: string;
  pickupDefault: string;
  dropoffDefault: string;
  vehicleType: VehicleType;
  defaultFare: number;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RideEvent {
  id: string;
  rideId: string;
  actorId: string;
  action: RideEventAction;
  fromStatus: RideStatus | null;
  toStatus: RideStatus | null;
  note: string | null;
  createdAt: string;
  actor?: Pick<Profile, "id" | "fullName" | "role" | "phone"> | null;
}

export interface Ride {
  id: string;
  code: string;
  status: RideStatus;
  dispatchMode: DispatchMode;
  isScheduled: boolean;
  scheduledAt: string | null;
  customerName: string;
  customerPhone: string;
  pickupAddress: string;
  dropoffAddress: string;
  note: string | null;
  vehicleType: VehicleType;
  fareAmount: number;
  paymentMethod: PaymentMethod;
  routePresetId: string | null;
  createdBy: string;
  driverId: string | null;
  assignedAt: string | null;
  enRouteAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  driverNote: string | null;
  createdAt: string;
  updatedAt: string;
  driver?: Profile | null;
  creator?: Pick<Profile, "id" | "fullName" | "role" | "phone"> | null;
  routePreset?: RoutePreset | null;
  events?: RideEvent[];
}

export interface AuthSession {
  accessToken: string;
  user: Profile;
}

export interface RideFilters {
  scope?: "pool" | "mine" | "all";
  status?: RideStatus | "ACTIVE_GROUP" | "ALL";
  scheduled?: "all" | "now" | "scheduled";
  driverId?: string;
  vehicleType?: VehicleType | "ALL";
  search?: string;
  dateFrom?: string;
  dateTo?: string;
}

export interface CreateRideInput {
  customerName: string;
  customerPhone: string;
  pickupAddress: string;
  dropoffAddress: string;
  note?: string | null;
  vehicleType: VehicleType;
  fareAmount: number;
  paymentMethod: PaymentMethod;
  isScheduled: boolean;
  scheduledAt?: string | null;
  dispatchMode: DispatchMode;
  driverId?: string | null;
  routePresetId?: string | null;
}

export interface UpdateRideInput {
  customerName?: string;
  customerPhone?: string;
  pickupAddress?: string;
  dropoffAddress?: string;
  note?: string | null;
  vehicleType?: VehicleType;
  fareAmount?: number;
  paymentMethod?: PaymentMethod;
  isScheduled?: boolean;
  scheduledAt?: string | null;
  routePresetId?: string | null;
}

export interface CreateDriverInput {
  fullName: string;
  phone: string;
  password: string;
  vehicleType: VehicleType;
  vehicleModel: string;
  licensePlate: string;
}

export interface UpdateDriverInput {
  fullName?: string;
  phone?: string;
  vehicleType?: VehicleType;
  vehicleModel?: string;
  licensePlate?: string;
  isActive?: boolean;
  newPassword?: string;
}

export interface RoutePresetInput {
  name: string;
  pickupDefault: string;
  dropoffDefault: string;
  vehicleType: VehicleType;
  defaultFare: number;
  isActive?: boolean;
}

export interface RealtimeChangeEvent {
  type: "ride:changed" | "driver:changed" | "route:changed";
  action?: string;
  rideId?: string;
  status?: RideStatus;
  driverId?: string | null;
  code?: string;
}

export type RealtimeConnectionStatus = "connected" | "connecting" | "disconnected";
