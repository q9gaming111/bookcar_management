import { LoginForm } from "@bookcar/ui";
import { useAuth } from "../contexts/AuthContext";
import { repo } from "../lib/repo";

const DEMO_DRIVERS = [
  {
    label: "Trần Văn Hùng (Bằng B2 • Sẵn sàng)",
    sublabel: "Số sàn & AT (4–7 chỗ) • 6 năm KN • Q1, Bình Thạnh",
    phone: "0900000011",
    password: "123456"
  },
  {
    label: "Lê Quốc Bảo (Bằng B1 • Đang lái hộ)",
    sublabel: "Chỉ số tự động (AT) • 4 năm KN • Q7, Nhà Bè",
    phone: "0900000012",
    password: "123456"
  },
  {
    label: "Phạm Hoàng Nam (Bằng D • Nghỉ)",
    sublabel: "4–16 chỗ (MT & AT) • 10 năm KN • Tân Bình, Gò Vấp",
    phone: "0900000013",
    password: "123456"
  }
];

export function LoginPage() {
  const { signIn } = useAuth();

  return (
    <LoginForm
      portalBadge="Cổng Tài Xế Lái Hộ • Mobile PWA"
      portalTitle="BookCar Tài Xế"
      portalSubtitle="Đăng nhập bằng số điện thoại để nhận cuốc lái hộ và bàn giao xe khách"
      accent="blue"
      isDemoMode={repo.isDemoMode}
      demoAccounts={DEMO_DRIVERS}
      onSubmit={signIn}
    />
  );
}
