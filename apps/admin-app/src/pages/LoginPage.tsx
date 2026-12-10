import { LoginForm } from "@bookcar/ui";
import { useAuth } from "../contexts/AuthContext";
import { repo } from "../lib/repo";

const DEMO_ADMINS = [
  {
    label: "Nguyễn Minh Điều Phối (Admin)",
    sublabel: "Toàn quyền điều phối lái hộ, quản lý tài xế & bảng giá",
    phone: "0900000001",
    password: "123456"
  }
];

export function LoginPage() {
  const { signIn } = useAuth();

  return (
    <LoginForm
      portalBadge="Cổng Điều Phối • Admin Portal"
      portalTitle="BookCar Lái Hộ"
      portalSubtitle="Đăng nhập để tạo cuốc lái hộ, phân công tài xế theo bằng lái và theo dõi trực tuyến"
      accent="indigo"
      isDemoMode={repo.isDemoMode}
      demoAccounts={DEMO_ADMINS}
      onSubmit={signIn}
    />
  );
}
