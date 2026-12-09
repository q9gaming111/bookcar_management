# BookCar Management — Webapp Quản lý Dịch vụ Gọi xe Nội bộ

Hệ thống quản lý điều phối và nhận cuốc xe nội bộ xây dựng theo kiến trúc **Multi-App MicroFE Monorepo (Phương án Mức 2)** sử dụng **Vite + React + TypeScript + Tailwind CSS v4 + Vercel + Supabase**.

---

## 1. Cấu trúc Monorepo

```text
bookcar_management/
├── apps/
│   ├── driver-app/        # Cổng Tài xế — Mobile-first PWA (Port 5173)
│   └── admin-app/         # Cổng Điều phối — Desktop Dashboard + Vercel API (Port 5174)
│       └── api/admin/drivers.ts
├── packages/
│   ├── shared/            # @bookcar/shared: Types, Zod, State Machine, Supabase & Demo Repo
│   └── ui/                # @bookcar/ui: StatusBadge, Toast, Modal, RideDetailDrawer, LoginForm
├── supabase/
│   └── migrations/001_init.sql  # Tables, RLS Policies, 8 Atomic RPCs, Realtime
└── scripts/
    ├── demo-server.ts     # Local Demo Bridge (:4000) đồng bộ realtime giữa :5173 và :5174
    └── seed-supabase.ts   # Script seed dữ liệu mẫu lên Supabase thật
```

---

## 2. Chạy thử ngay chế độ Demo cục bộ (không cần tạo Supabase trước)

```bash
npm install
npm run dev
```

Lệnh trên khởi động song song 3 tiến trình:
- **Local Demo Bridge (REST + SSE):** `http://localhost:4000`
- **Cổng Tài xế (Driver PWA):** `http://localhost:5173`
- **Cổng Điều phối (Admin Dashboard):** `http://localhost:5174`

### Tài khoản dùng thử sẵn (mật khẩu đều là `123456`)
| Vai trò | SĐT đăng nhập | Ghi chú |
|---|---|---|
| **Admin / Điều phối** | `0900000001` | Đăng nhập ở `:5174` |
| **Tài xế 4 chỗ (Sẵn sàng)** | `0900000011` | Đăng nhập ở `:5173` (`51K-123.45`) |
| **Tài xế 7 chỗ (Đang chạy)** | `0900000012` | Đăng nhập ở `:5173` (`51G-678.90`) |
| **Tài xế 16 chỗ (Nghỉ)** | `0900000013` | Đăng nhập ở `:5173` (`51B-456.78`) |

> Bạn có thể mở song song 2 cửa sổ trình duyệt (`:5174` và `:5173` khung điện thoại): tạo cuốc ở Admin sẽ đẩy realtime lập tức sang Sàn cuốc của Tài xế!

---

## 3. Kết nối Supabase Cloud (Production)

1. Tạo một project miễn phí trên [Supabase](https://supabase.com) (khuyên chọn region **Singapore — `ap-southeast-1`**).
2. Vào **Authentication → Providers → Email**, tắt **Confirm email** (hệ thống ánh xạ SĐT `0900000011` thành `0900000011@bookcar.internal` để đăng nhập bằng SĐT mà không tốn phí SMS).
3. Mở **SQL Editor** trên Supabase, dán toàn bộ nội dung file `supabase/migrations/001_init.sql` và bấm **Run**.
4. Sao chép `.env.example` thành `.env` và điền thông tin project của bạn:
   ```env
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ...
   SUPABASE_SERVICE_ROLE_KEY=eyJ...
   ```
   *(Lưu ý: đặt file `.env` hoặc copy các biến `VITE_*` vào `apps/driver-app/.env` và `apps/admin-app/.env` khi chạy local với Supabase thật).*
5. Chạy seed dữ liệu mẫu lên Supabase:
   ```bash
   npm run supabase:seed
   ```

---

## 4. Deploy độc lập 2 Micro-App trên Vercel

Tạo **2 Vercel Project** cùng kết nối tới 1 Git repository này:

1. **Project 1 — Cổng Tài xế (`driver.tenmien.vn`):**
   - **Root Directory:** `apps/driver-app`
   - **Environment Variables:** `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`
2. **Project 2 — Cổng Điều phối (`admin.tenmien.vn`):**
   - **Root Directory:** `apps/admin-app`
   - **Environment Variables:** `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
   - Vercel tự động triển khai Serverless Function tại `/api/admin/drivers` trong region Singapore (`sin1`).

### Tùy chọn: Gộp chung 1 domain với Vercel Multi-Zones
Nếu muốn dùng chung 1 tên miền duy nhất (VD `bookcar.vn/driver` và `bookcar.vn/admin`), bạn có thể cấu hình `base: "/driver/"` hoặc `base: "/admin/"` trong `vite.config.ts` tương ứng và thêm `rewrites` trỏ giữa 2 deployment trong `vercel.json` của zone chính.

---

## 5. Lệnh kiểm thử & Build

```bash
npm run typecheck   # Kiểm tra TypeScript cả 4 workspace
npm test            # Chạy unit & integration tests (bao gồm test chống nhận trùng cuốc)
npm run build       # Build production cả driver-app (PWA) và admin-app
```
