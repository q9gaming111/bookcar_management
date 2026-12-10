import { LoginForm } from "@bookcar/ui";
import { useAuth } from "../contexts/AuthContext";
import { repo } from "../lib/repo";

export function LoginPage() {
  const { signIn } = useAuth();

  return (
    <LoginForm
      portalBadge="Cổng Điều Phối • Admin Portal"
      portalTitle="BookCar Lái Hộ"
      portalSubtitle="Đăng nhập để tạo cuốc lái hộ, phân công tài xế theo bằng lái và theo dõi trực tuyến"
      accent="indigo"
      configWarning={
        repo.isConfigured
          ? null
          : "Chưa cấu hình kết nối Supabase (VITE_SUPABASE_URL và VITE_SUPABASE_ANON_KEY)."
      }
      onSubmit={signIn}
    />
  );
}
