import type {
  AuthSession,
  CreateDriverInput,
  CreateRideInput,
  DeleteDriversResult,
  DriverStatus,
  PoolRide,
  Profile,
  RealtimeChangeEvent,
  RealtimeConnectionStatus,
  Ride,
  RideFilters,
  RideStatus,
  RoutePreset,
  RoutePresetInput,
  UpdateDriverInput,
  UpdateRideInput
} from "./types";

export interface BookingRepository {
  readonly isConfigured: boolean;

  // Auth
  getSession(): Promise<AuthSession | null>;
  signInWithPhone(phone: string, password: string): Promise<AuthSession>;
  signOut(): Promise<void>;
  changePassword(newPassword: string): Promise<void>;
  onAuthStateChange(
    callback: (session: AuthSession | null) => void
  ): () => void;

  // Rides
  listRides(filters?: RideFilters): Promise<Ride[]>;
  listRidePool(): Promise<PoolRide[]>;
  getRideById(id: string): Promise<Ride>;
  createRide(input: CreateRideInput): Promise<Ride>;
  updateRide(id: string, input: UpdateRideInput): Promise<Ride>;
  claimRide(id: string): Promise<Ride>;
  assignRide(id: string, driverId: string | null): Promise<Ride>;
  releaseRide(id: string, reason: string): Promise<Ride>;
  advanceRideStatus(
    id: string,
    nextStatus: RideStatus,
    driverNote?: string | null,
    vehicleConditionNote?: string | null
  ): Promise<Ride>;
  cancelRide(id: string, reason: string): Promise<Ride>;

  // Drivers
  listDrivers(): Promise<Profile[]>;
  createDriver(input: CreateDriverInput): Promise<Profile>;
  updateDriver(id: string, input: UpdateDriverInput): Promise<Profile>;
  deleteDrivers(ids: string[]): Promise<DeleteDriversResult>;
  setMyDriverStatus(
    status: Extract<DriverStatus, "AVAILABLE" | "OFFLINE">
  ): Promise<Profile>;

  // Route Presets
  listRoutePresets(includeInactive?: boolean): Promise<RoutePreset[]>;
  createRoutePreset(input: RoutePresetInput): Promise<RoutePreset>;
  updateRoutePreset(
    id: string,
    input: Partial<RoutePresetInput>
  ): Promise<RoutePreset>;
  deleteRoutePreset(id: string): Promise<void>;

  // Realtime
  subscribe(
    onEvent: (event: RealtimeChangeEvent) => void,
    onStatusChange?: (status: RealtimeConnectionStatus) => void
  ): () => void;
}
