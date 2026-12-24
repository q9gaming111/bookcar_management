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
│       ├── 002_designated_driver.sql  # Nâng cấp schema đội xe cũ
│       ├── 003_security_hardening.sql # RLS, quyền RPC và giới hạn dữ liệu sàn
│       └── 004_driver_delete_and_cccd.sql # Xóa mềm tài xế, link CCCD, SĐT duy nhất theo hồ sơ chưa xóa
└── scripts/
    └── bootstrap-admin.ts # Khởi tạo tài khoản quản trị
```

---

## 3. Kết nối Supabase & Chạy cục bộ

1. Tạo một project trên [Supabase](https://supabase.com) (khuyên chọn region **Singapore — `ap-southeast-1`**).
2. Trong **Authentication**, tắt đăng ký công khai và đăng nhập ẩn danh. Giữ xác nhận email bật. API quản trị và lệnh bootstrap xác nhận tài khoản khi tạo vì hệ thống ánh xạ SĐT thành `<phone>@bookcar.internal`. Mỗi tài khoản cần hồ sơ đang hoạt động và đúng vai trò.
3. Mở **SQL Editor** trên Supabase:
   - Project mới chạy `001_init.sql` rồi `003_security_hardening.sql`.
   - Project còn dùng schema đội xe cũ chạy `002_designated_driver.sql` rồi `003_security_hardening.sql`.
   - Project đã dùng schema lái hộ chỉ cần áp dụng `003_security_hardening.sql`. Với project từng chạy seed, khóa hoặc thay thông tin đăng nhập các tài khoản mẫu trong Supabase Auth và vô hiệu hóa hồ sơ mẫu trước khi đưa dữ liệu thật vào.
   - Sau `003_security_hardening.sql`, mọi project đều chạy tiếp `004_driver_delete_and_cccd.sql`. Nếu chạy lại 001, 002 hoặc 003 thì phải chạy lại 004.
4. Sao chép `.env.example` thành `.env.local` và điền thông tin project của bạn:
   ```env
   VITE_SUPABASE_URL=
   VITE_SUPABASE_ANON_KEY=
   SUPABASE_SERVICE_ROLE_KEY=
   ```
   Điền khóa publishable hoặc khóa JWT `anon` vào `VITE_SUPABASE_ANON_KEY`. Chỉ đặt khóa đặc quyền ở môi trường server của dự án Vercel Admin hoặc trên máy chạy bootstrap.
5. Dùng Node.js 22 LTS (22.12 trở lên) hoặc 24 LTS. Cài dependencies, điền ba biến `BOOTSTRAP_ADMIN_*` trong `.env.local` và tạo tài khoản quản trị bằng mật khẩu riêng tối thiểu 12 ký tự.
   ```bash
   npm install
   npm run supabase:bootstrap-admin
   npm run dev
   ```
   Lệnh bootstrap yêu cầu số điện thoại chưa dùng. Bỏ các biến `BOOTSTRAP_ADMIN_*` khỏi môi trường sau khi tạo tài khoản.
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

Landing page đã có sẵn domain mặc định `https://www.xeho247.com`, hai hotline và liên kết Zalo, Facebook, TikTok mặc định. Để ghi đè khi chạy cục bộ, sao chép `apps/landing-page/.env.example` thành `apps/landing-page/.env.local` rồi đặt các biến cần đổi trong số `VITE_SITE_URL`, `VITE_HOTLINE`, `VITE_SECONDARY_HOTLINE`, `VITE_ZALO_URL`, `VITE_FACEBOOK_URL` và `VITE_TIKTOK_URL`. Mỗi liên kết Zalo được tạo từ hotline tương ứng. Có thể ghi đè liên kết của hotline chính bằng `VITE_ZALO_URL`.

Lệnh `npm run build:landing` thực hiện build client, prerender HTML tĩnh (SSG) vào `apps/landing-page/dist/index.html` và tự động sinh `robots.txt`, `sitemap.xml`, `site.webmanifest` cùng dữ liệu cấu trúc JSON-LD (`WebSite`, `Organization`, `FAQPage`).

### Deploy riêng lên Vercel

1. Tạo một Vercel Project riêng từ cùng Git repository và chọn **Root Directory** là `apps/landing-page`.
2. Bật **Include source files outside of the Root Directory in the Build Step** để Vercel đọc workspace và lockfile ở thư mục gốc. Giữ cơ chế cài đặt tự động của Vercel cho npm workspaces. [Tài liệu Vercel Monorepos](https://vercel.com/docs/monorepos).
3. Trước khi deploy, kiểm tra **Environment Variables** trên Vercel và cập nhật hoặc xóa các biến ghi đè cũ. Chỉ đặt biến cho thông tin cần thay đổi vì Vite đưa các giá trị ghi đè vào bản build.
4. Trong **Vercel Project Settings → Domains**, gắn domain chính `www.xeho247.com` và bật chuyển hướng 301 từ apex domain `xeho247.com` về `https://www.xeho247.com`.
5. Deploy project. `apps/landing-page/vercel.json` cấu hình Vite, đầu ra `dist`, mã vùng `sin1`, cache headers cho tài nguyên tĩnh và trả HTTP `404` kèm `public/404.html` cho đường dẫn không tồn tại. [Tài liệu Vite trên Vercel](https://vercel.com/docs/frameworks/frontend/vite).
