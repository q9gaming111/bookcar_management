import { useState, type FormEvent } from "react";
import { Car, Lock, Phone, Sparkles } from "lucide-react";
import { loginSchema } from "@bookcar/shared";

export interface DemoAccountPreset {
  label: string;
  phone: string;
  password: string;
  sublabel?: string;
}

export interface LoginFormProps {
  portalTitle: string;
  portalSubtitle: string;
  portalBadge: string;
  accent?: "blue" | "indigo";
  isDemoMode: boolean;
  demoAccounts?: DemoAccountPreset[];
  onSubmit: (phone: string, password: string) => Promise<void>;
}

export function LoginForm({
  portalTitle,
  portalSubtitle,
  portalBadge,
  accent = "blue",
  isDemoMode,
  demoAccounts = [],
  onSubmit
}: LoginFormProps) {
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const badgeBg =
    accent === "indigo"
      ? "bg-indigo-50 text-indigo-700 border-indigo-200"
      : "bg-blue-50 text-blue-700 border-blue-200";
  const btnBg =
    accent === "indigo"
      ? "bg-indigo-600 hover:bg-indigo-700"
      : "bg-blue-600 hover:bg-blue-700";
  const iconBg = accent === "indigo" ? "bg-indigo-600" : "bg-blue-600";

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const parsed = loginSchema.safeParse({ phone, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || "Thông tin chưa hợp lệ");
      return;
    }

    setError(null);
    setSubmitting(true);
    try {
      await onSubmit(parsed.data.phone, parsed.data.password);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Đăng nhập không thành công."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-dvh items-center justify-center bg-slate-50 px-4 py-8">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center">
          <div
            className={`mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl text-white shadow-md ${iconBg}`}
          >
            <Car className="h-6 w-6" />
          </div>
          <span
            className={`inline-block rounded-full border px-3 py-0.5 text-xs font-semibold ${badgeBg}`}
          >
            {portalBadge}
          </span>
          <h1 className="mt-2.5 text-xl font-bold text-slate-900">
            {portalTitle}
          </h1>
          <p className="mt-1 text-xs text-slate-500">{portalSubtitle}</p>
        </div>

        <form
          onSubmit={handleSubmit}
          className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
        >
          <div className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Số điện thoại
              </label>
              <div className="relative">
                <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="tel"
                  autoComplete="tel"
                  placeholder="0900000011"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="h-11 w-full rounded-xl border border-slate-300 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold text-slate-700">
                Mật khẩu
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="password"
                  autoComplete="current-password"
                  placeholder="••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-11 w-full rounded-xl border border-slate-300 pl-9 pr-3 text-sm text-slate-900 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500/20"
                />
              </div>
            </div>

            {error ? (
              <div className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700">
                {error}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={submitting}
              className={`h-11 w-full rounded-xl text-sm font-semibold text-white shadow-sm transition-colors disabled:opacity-60 ${btnBg}`}
            >
              {submitting ? "Đang đăng nhập..." : "Đăng nhập"}
            </button>
          </div>
        </form>

        {isDemoMode && demoAccounts.length > 0 ? (
          <div className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
            <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-amber-900">
              <Sparkles className="h-3.5 w-3.5 text-amber-600" />
              Chế độ Demo cục bộ • Điền nhanh tài khoản
            </p>
            <div className="space-y-1.5">
              {demoAccounts.map((acc) => (
                <button
                  key={acc.phone}
                  type="button"
                  onClick={() => {
                    setPhone(acc.phone);
                    setPassword(acc.password);
                    setError(null);
                  }}
                  className="flex w-full items-center justify-between rounded-xl border border-amber-200/80 bg-white px-3 py-2 text-left text-xs hover:bg-amber-50"
                >
                  <div>
                    <p className="font-semibold text-slate-900">{acc.label}</p>
                    {acc.sublabel ? (
                      <p className="text-[11px] text-slate-500">
                        {acc.sublabel}
                      </p>
                    ) : null}
                  </div>
                  <span className="font-mono text-[11px] font-medium text-slate-600">
                    {acc.phone}
                  </span>
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
