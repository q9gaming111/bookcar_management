import type { BookingRepository } from "./repository";
import { createSupabaseClient } from "./supabase-client";
import { SupabaseRepository } from "./supabase-repo";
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

export interface RepositoryEnvConfig {
  supabaseUrl?: string;
  supabaseAnonKey?: string;
  adminApiBaseUrl?: string;
}

const UNCONFIGURED_SUPABASE_MESSAGE =
  "Chưa cấu hình kết nối Supabase (VITE_SUPABASE_URL và VITE_SUPABASE_ANON_KEY).";

export class UnconfiguredRepository implements BookingRepository {
  readonly isConfigured = false;

  private fail(): never {
    throw new Error(UNCONFIGURED_SUPABASE_MESSAGE);
  }

  async getSession(): Promise<AuthSession | null> {
    return null;
  }

  async signInWithPhone(_phone: string, _password: string): Promise<AuthSession> {
    return this.fail();
  }

  async signOut(): Promise<void> {
    return;
  }

  async changePassword(_newPassword: string): Promise<void> {
    return this.fail();
  }

  onAuthStateChange(
    callback: (session: AuthSession | null) => void
  ): () => void {
    callback(null);
    return () => {};
  }

  async listRides(_filters?: RideFilters): Promise<Ride[]> {
    return [];
  }

  async listRidePool(): Promise<PoolRide[]> {
    return [];
  }

  async getRideById(_id: string): Promise<Ride> {
    return this.fail();
  }

  async createRide(_input: CreateRideInput): Promise<Ride> {
    return this.fail();
  }

  async updateRide(_id: string, _input: UpdateRideInput): Promise<Ride> {
    return this.fail();
  }

  async claimRide(_id: string): Promise<Ride> {
    return this.fail();
  }

  async assignRide(_id: string, _driverId: string | null): Promise<Ride> {
    return this.fail();
  }

  async releaseRide(_id: string, _reason: string): Promise<Ride> {
    return this.fail();
  }

  async advanceRideStatus(
    _id: string,
    _nextStatus: RideStatus,
    _driverNote?: string | null,
    _vehicleConditionNote?: string | null
  ): Promise<Ride> {
    return this.fail();
  }

  async cancelRide(_id: string, _reason: string): Promise<Ride> {
    return this.fail();
  }

  async listDrivers(): Promise<Profile[]> {
    return [];
  }

  async createDriver(_input: CreateDriverInput): Promise<Profile> {
    return this.fail();
  }

  async updateDriver(_id: string, _input: UpdateDriverInput): Promise<Profile> {
    return this.fail();
  }

  async deleteDrivers(_ids: string[]): Promise<DeleteDriversResult> {
    return this.fail();
  }

  async setMyDriverStatus(
    _status: Extract<DriverStatus, "AVAILABLE" | "OFFLINE">
  ): Promise<Profile> {
    return this.fail();
  }

  async listRoutePresets(_includeInactive?: boolean): Promise<RoutePreset[]> {
    return [];
  }

  async createRoutePreset(_input: RoutePresetInput): Promise<RoutePreset> {
    return this.fail();
  }

  async updateRoutePreset(
    _id: string,
    _input: Partial<RoutePresetInput>
  ): Promise<RoutePreset> {
    return this.fail();
  }

  async deleteRoutePreset(_id: string): Promise<void> {
    return this.fail();
  }

  subscribe(
    _onEvent: (event: RealtimeChangeEvent) => void,
    onStatusChange?: (status: RealtimeConnectionStatus) => void
  ): () => void {
    onStatusChange?.("disconnected");
    return () => {};
  }
}

export function createRepository(config: RepositoryEnvConfig): BookingRepository {
  const url = config.supabaseUrl?.trim();
  const anonKey = config.supabaseAnonKey?.trim();

  if (url && anonKey) {
    const client = createSupabaseClient(url, anonKey);
    return new SupabaseRepository(client, config.adminApiBaseUrl ?? "");
  }

  return new UnconfiguredRepository();
}
