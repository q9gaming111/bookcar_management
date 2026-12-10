import type { BookingRepository } from "./repository";
import type {
  AuthSession,
  CreateDriverInput,
  CreateRideInput,
  DriverStatus,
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

const TOKEN_STORAGE_KEY = "bookcar_demo_token";

export class DemoHttpRepository implements BookingRepository {
  readonly isDemoMode = true;
  private listeners = new Set<(session: AuthSession | null) => void>();

  constructor(private readonly baseUrl: string = "http://localhost:4000") {}

  private getToken(): string | null {
    if (typeof window === "undefined") return null;
    return window.localStorage.getItem(TOKEN_STORAGE_KEY);
  }

  private setToken(token: string | null): void {
    if (typeof window === "undefined") return;
    if (token) window.localStorage.setItem(TOKEN_STORAGE_KEY, token);
    else window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  }

  private notifyAuth(session: AuthSession | null): void {
    for (const cb of this.listeners) cb(session);
  }

  private async request<T>(
    path: string,
    init: RequestInit = {}
  ): Promise<T> {
    const token = this.getToken();
    const headers: Record<string, string> = {
      "Content-Type": "application/json",
      ...(init.headers as Record<string, string> | undefined)
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    let res: Response;
    try {
      res = await fetch(`${this.baseUrl}${path}`, { ...init, headers });
    } catch {
      throw new Error(
        `Không thể kết nối Demo Server (${this.baseUrl}). Hãy chạy "npm run dev" ở thư mục gốc.`
      );
    }

    if (res.status === 204) {
      return undefined as T;
    }

    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(data.error || `Lỗi hệ thống (${res.status})`);
    }
    return data as T;
  }

  async getSession(): Promise<AuthSession | null> {
    const token = this.getToken();
    if (!token) return null;
    try {
      const data = await this.request<{ user: Profile }>("/auth/me");
      return { accessToken: token, user: data.user };
    } catch {
      this.setToken(null);
      return null;
    }
  }

  async signInWithPhone(phone: string, password: string): Promise<AuthSession> {
    const session = await this.request<AuthSession>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ phone, password })
    });
    this.setToken(session.accessToken);
    this.notifyAuth(session);
    return session;
  }

  async signOut(): Promise<void> {
    try {
      await this.request("/auth/logout", { method: "POST" });
    } catch {
      // Ignore network errors on sign out
    }
    this.setToken(null);
    this.notifyAuth(null);
  }

  async changePassword(newPassword: string): Promise<void> {
    await this.request("/auth/change-password", {
      method: "POST",
      body: JSON.stringify({ newPassword })
    });
  }

  onAuthStateChange(
    callback: (session: AuthSession | null) => void
  ): () => void {
    this.listeners.add(callback);
    return () => {
      this.listeners.delete(callback);
    };
  }

  async listRides(filters: RideFilters = {}): Promise<Ride[]> {
    const params = new URLSearchParams();
    if (filters.scope) params.set("scope", filters.scope);
    if (filters.status) params.set("status", filters.status);
    if (filters.scheduled) params.set("scheduled", filters.scheduled);
    if (filters.driverId) params.set("driverId", filters.driverId);
    if (filters.vehicleType) params.set("vehicleType", filters.vehicleType);
    if (filters.transmission) params.set("transmission", filters.transmission);
    if (filters.serviceType) params.set("serviceType", filters.serviceType);
    if (filters.search) params.set("search", filters.search);
    if (filters.dateFrom) params.set("dateFrom", filters.dateFrom);
    if (filters.dateTo) params.set("dateTo", filters.dateTo);
    const qs = params.toString();
    const data = await this.request<{ rides: Ride[] }>(
      `/rides${qs ? `?${qs}` : ""}`
    );
    return data.rides;
  }

  async getRideById(id: string): Promise<Ride> {
    const data = await this.request<{ ride: Ride }>(`/rides/${id}`);
    return data.ride;
  }

  async createRide(input: CreateRideInput): Promise<Ride> {
    const data = await this.request<{ ride: Ride }>("/rides", {
      method: "POST",
      body: JSON.stringify(input)
    });
    return data.ride;
  }

  async updateRide(id: string, input: UpdateRideInput): Promise<Ride> {
    const data = await this.request<{ ride: Ride }>(`/rides/${id}`, {
      method: "PATCH",
      body: JSON.stringify(input)
    });
    return data.ride;
  }

  async claimRide(id: string): Promise<Ride> {
    const data = await this.request<{ ride: Ride }>(`/rides/${id}/claim`, {
      method: "POST"
    });
    return data.ride;
  }

  async assignRide(id: string, driverId: string | null): Promise<Ride> {
    const data = await this.request<{ ride: Ride }>(`/rides/${id}/assign`, {
      method: "POST",
      body: JSON.stringify({ driverId })
    });
    return data.ride;
  }

  async releaseRide(id: string, reason: string): Promise<Ride> {
    const data = await this.request<{ ride: Ride }>(`/rides/${id}/release`, {
      method: "POST",
      body: JSON.stringify({ reason })
    });
    return data.ride;
  }

  async advanceRideStatus(
    id: string,
    nextStatus: RideStatus,
    driverNote?: string | null,
    vehicleConditionNote?: string | null
  ): Promise<Ride> {
    const data = await this.request<{ ride: Ride }>(`/rides/${id}/status`, {
      method: "POST",
      body: JSON.stringify({
        nextStatus,
        driverNote: driverNote ?? null,
        vehicleConditionNote: vehicleConditionNote ?? null
      })
    });
    return data.ride;
  }

  async cancelRide(id: string, reason: string): Promise<Ride> {
    const data = await this.request<{ ride: Ride }>(`/rides/${id}/cancel`, {
      method: "POST",
      body: JSON.stringify({ reason })
    });
    return data.ride;
  }

  async listDrivers(): Promise<Profile[]> {
    const data = await this.request<{ drivers: Profile[] }>("/drivers");
    return data.drivers;
  }

  async createDriver(input: CreateDriverInput): Promise<Profile> {
    const data = await this.request<{ driver: Profile }>("/drivers", {
      method: "POST",
      body: JSON.stringify(input)
    });
    return data.driver;
  }

  async updateDriver(id: string, input: UpdateDriverInput): Promise<Profile> {
    const data = await this.request<{ driver: Profile }>(`/drivers/${id}`, {
      method: "PATCH",
      body: JSON.stringify(input)
    });
    return data.driver;
  }

  async setMyDriverStatus(
    status: Extract<DriverStatus, "AVAILABLE" | "OFFLINE">
  ): Promise<Profile> {
    const data = await this.request<{ driver: Profile }>("/drivers/me/status", {
      method: "PATCH",
      body: JSON.stringify({ status })
    });
    return data.driver;
  }

  async listRoutePresets(includeInactive = false): Promise<RoutePreset[]> {
    const data = await this.request<{ routes: RoutePreset[] }>(
      `/routes${includeInactive ? "?includeInactive=true" : ""}`
    );
    return data.routes;
  }

  async createRoutePreset(input: RoutePresetInput): Promise<RoutePreset> {
    const data = await this.request<{ route: RoutePreset }>("/routes", {
      method: "POST",
      body: JSON.stringify(input)
    });
    return data.route;
  }

  async updateRoutePreset(
    id: string,
    input: Partial<RoutePresetInput>
  ): Promise<RoutePreset> {
    const data = await this.request<{ route: RoutePreset }>(`/routes/${id}`, {
      method: "PATCH",
      body: JSON.stringify(input)
    });
    return data.route;
  }

  async deleteRoutePreset(id: string): Promise<void> {
    await this.request(`/routes/${id}`, { method: "DELETE" });
  }

  subscribe(
    onEvent: (event: RealtimeChangeEvent) => void,
    onStatusChange?: (status: RealtimeConnectionStatus) => void
  ): () => void {
    if (typeof window === "undefined" || typeof EventSource === "undefined") {
      return () => {};
    }
    onStatusChange?.("connecting");
    const es = new EventSource(`${this.baseUrl}/events`);
    es.onopen = () => onStatusChange?.("connected");
    es.onerror = () => onStatusChange?.("disconnected");
    es.onmessage = (msg) => {
      try {
        const parsed = JSON.parse(msg.data) as RealtimeChangeEvent;
        if (parsed.type) {
          onEvent(parsed);
        }
      } catch {
        // ignore heartbeat / non-json
      }
    };
    return () => {
      es.close();
      onStatusChange?.("disconnected");
    };
  }
}
