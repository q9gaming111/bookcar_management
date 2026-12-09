import { LoginForm } from "@bookcar/ui";
import { useAuth } from "../contexts/AuthContext";
import { repo } from "../lib/repo";

const DEMO_DRIVERS = [
  {
    label: "Trần Văn Hùng (4 chỗ • Sẵn sàng)",
    sublabel: "Toyota Vios • 51K-123.45",
    phone: "0900000011",
    password: "123456"
  },
  {
    label: "Lê Quốc Bảo (7 chỗ • Đang chạy)",
    sublabel: "Mitsubishi Xpander • 51G-678.90",
    phone: "0900000012",
    password: "123456"
  },
  {
    label: "Phạm Hoàng Nam (16 chỗ • Nghỉ)",
    sublabel: "Ford Transit • 51B-456.78",
    phone: "0900000013",
    password: "123456"
  }
];

export function LoginPage() {
  const { signIn } = useAuth();

  return (
    <LoginForm
      portalBadge="Cổng Tài Xế • Mobile PWA"
      portalTitle="BookCar Tài Xế"
      portalSubtitle="Đăng nhập bằng số điện thoại để nhận cuốc và cập nhật hành trình"
      accent="blue"
      isDemoMode={repo.isDemoMode}
      demoAccounts={DEMO_DRIVERS}
      onSubmit={signIn}
    />
  );
}
