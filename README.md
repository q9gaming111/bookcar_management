# BookCar Lái Hộ — Webapp Quản lý Dịch vụ Lái xe hộ (Designated Driver)

Hệ thống điều phối và nhận cuốc **dịch vụ lái xe hộ / lái xe dùm** (tài xế không có xe riêng, di chuyển tới vị trí khách hàng để lái **xe của khách**) xây dựng theo kiến trúc **Multi-App MicroFE Monorepo (Phương án Mức 2)** sử dụng **Vite + React + TypeScript + Tailwind CSS v4 + Vercel + Supabase**.

---

## 1. Nghiệp vụ cốt lõi (Lái xe hộ)

- **Tài xế không gắn xe riêng**: Hồ sơ tài xế quản lý **Hạng bằng lái (`B1`, `B2`, `C`, `D`)**, số GPLX, số năm kinh nghiệm, khu vực thường trực và trạng thái sẵn sàng (`AVAILABLE` / `ON_TRIP` / `OFFLINE`).
- **Thông tin xe của khách gắn trên từng cuốc**: Loại xe khách (`4–5 chỗ`, `7 chỗ / Bán tải`, `16 chỗ`), **Hộp số (`Số tự động AT` / `Số sàn MT`)**, dòng xe & màu sắc, biển số xe khách, và phân loại dịch vụ (`Lái hộ sau tiệc`, `Lái hộ nội thành`, `Lái hộ đi tỉnh`, `Giao nhận xe hộ`).
- **Kiểm tra tương thích bằng lái (End-to-End)**:
  - `B1`: chỉ được lái xe **Số tự động (AT)** từ 4–7 chỗ (chặn số sàn & xe 16 chỗ).
  - `B2` / `C`: lái được **Số sàn (MT) & Số tự động (AT)** từ 4–7 chỗ (chặn xe 16 chỗ).
  - `D`: lái được tất cả các loại xe từ 4–16 chỗ, cả số sàn & số tự động.
  - Kiểm tra đồng bộ ở UI (lọc sàn cuốc & gán tài xế) và PostgreSQL RPCs.
- **Biên bản bàn giao tình trạng xe khách**: Khi chuyển trạng thái `Đang đến nhận xe → Đang lái hộ`, tài xế có thể chọn nhanh hoặc nhập ghi chú tình trạng xe lúc nhận (trầy xước, ODO, chìa khóa, chụp 4 góc xe) lưu trực tiếp vào lịch sử cuốc.

---

## 2. Cấu trúc Monorepo

```text
bookcar_management/
├── apps/
│   ├── driver-app/        # Cổng Tài xế Lái Hộ — Mobile-first PWA (Port 5173)
│   ├── admin-app/         # Cổng Điều phối — Desktop Dashboard + Vercel API (Port 5174)
│   │   └── api/admin/drivers.ts
│   └── landing-page/      # Trang dịch vụ lái xe hộ Xeho247 (Port 5175)
├── packages/
│   ├── shared/            # @bookcar/shared: Types, Zod, State Machine, License Rules, Repos
│   └── ui/                # @bookcar/ui: StatusBadge, Transmission/License/Service Badges, RideDetailDrawer
├── supabase/
│   └── migrations/
│       ├── 001_init.sql               # Full schema, RLS Policies, Atomic RPCs, Realtime (fresh DB)
│       └── 002_designated_driver.sql  # Upgrade migration cho DB đã chạy bản cũ
└── scripts/
    └── seed-supabase.ts   # Script khởi tạo dữ liệu Supabase
```

---

## 3. Kết nối Supabase & Chạy cục bộ

1. Tạo một project trên [Supabase](https://supabase.com) (khuyên chọn region **Singapore — `ap-southeast-1`**).
2. Vào **Authentication → Providers → Email**, tắt **Confirm email** (hệ thống ánh xạ SĐT thành `<phone>@bookcar.internal`).
3. Mở **SQL Editor** trên Supabase:
   - Nếu tạo mới hoàn toàn: chạy toàn bộ `supabase/migrations/001_init.sql`.
   - Nếu nâng cấp từ database bản cũ: chạy `supabase/migrations/002_designated_driver.sql`.
4. Sao chép `.env.example` thành `.env.local` và điền thông tin project của bạn:
   ```env
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ...
   SUPABASE_SERVICE_ROLE_KEY=eyJ...
   ```
5. Cài dependencies và khởi chạy ứng dụng:
   ```bash
   npm install
   npm run dev
   ```
   - **Cổng Tài xế Lái Hộ (Driver PWA):** `http://localhost:5173`
   - **Cổng Điều phối (Admin Dashboard):** `http://localhost:5174`

---

## 4. Lệnh kiểm thử & Build

```bash
npm run typecheck   # Kiểm tra TypeScript cả 5 workspace
npm test            # Chạy unit tests
npm run build       # Build production driver-app (PWA), admin-app và landing-page
```

## 5. Landing page Xeho247

`apps/landing-page` (`@bookcar/landing-page`) là trang giới thiệu dịch vụ lái xe hộ và dẫn khách đến các kênh đặt tài xế. Ứng dụng chạy độc lập với Supabase.

```bash
npm install
npm run dev:landing    # http://localhost:5175
npm run build:landing  # apps/landing-page/dist
npm run preview -w @bookcar/landing-page  # http://localhost:4175
```

Sao chép `apps/landing-page/.env.example` thành `apps/landing-page/.env.local` để cấu hình `VITE_ZALO_URL`, `VITE_FACEBOOK_URL` và `VITE_HOTLINE`.

### Deploy riêng lên Vercel

1. Tạo một Vercel Project riêng từ cùng Git repository và chọn **Root Directory** là `apps/landing-page`.
2. Bật **Include source files outside of the Root Directory in the Build Step** để Vercel đọc workspace và lockfile ở thư mục gốc. Giữ cơ chế cài đặt tự động của Vercel cho npm workspaces. [Tài liệu Vercel Monorepos](https://vercel.com/docs/monorepos).
3. Thêm `VITE_ZALO_URL`, `VITE_FACEBOOK_URL` và `VITE_HOTLINE` trong **Environment Variables** cho môi trường cần deploy. Vite đưa các giá trị này vào bản build.
4. Deploy project. `apps/landing-page/vercel.json` cấu hình Vite, đầu ra `dist`, mã vùng `sin1` và rewrite SPA về `/index.html`. [Tài liệu Vite trên Vercel](https://vercel.com/docs/frameworks/frontend/vite).
