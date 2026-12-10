import { LoginForm } from "@bookcar/ui";
import { useAuth } from "../contexts/AuthContext";
import { repo } from "../lib/repo";

export function LoginPage() {
  const { signIn } = useAuth();

  return (
    <LoginForm
      portalBadge="Cổng Tài Xế Lái Hộ • Mobile PWA"
      portalTitle="BookCar Tài Xế"
      portalSubtitle="Đăng nhập bằng số điện thoại để nhận cuốc lái hộ và bàn giao xe khách"
      accent="blue"
      configWarning={
        repo.isConfigured
          ? null
          : "Chưa cấu hình kết nối Supabase (VITE_SUPABASE_URL và VITE_SUPABASE_ANON_KEY)."
      }
      onSubmit={signIn}
    />
  );
}
