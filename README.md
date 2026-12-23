# DesignSanitize

Công cụ **Browser Extension (Manifest V3) + Backend Docker (Node.js / Sharp / SVGO / Nginx)** giúp designer làm sạch ảnh, tối ưu mã SVG, chuyển đổi WebP/AVIF sang PNG/JPG, tự động đổi tên và phân loại thư mục theo dự án.

---

## Tính năng chính

- **Chế độ Local (chạy ngay trên trình duyệt, không cần Docker):**
  - Chuyển đổi **thật** WebP / AVIF / PNG / JPG / GIF sang **PNG / JPG** qua **Offscreen Document + Canvas API** (tự xoay theo EXIF, fill nền trắng khi xuất JPG, và xóa sạch EXIF/ICC metadata).
  - Làm sạch & rút gọn **SVG** ngay trên trình duyệt (bỏ comment, metadata, thẻ `<script>` / `<foreignObject>`, thuộc tính `on*`, namespace editor thừa, bỏ `width`/`height` khi có `viewBox`).
  - Upload / kéo-thả ảnh trực tiếp từ máy ngay trong Popup.
- **Chế độ Backend Docker (Sharp + SVGO):**
  - `POST /api/sanitize-url`: tải ảnh từ URL, chặn SSRF (`localhost`, IP private/link-local, kiểm tra cả redirect), giới hạn tối đa **15MB**, xử lý bằng **Sharp**.
  - `POST /api/sanitize-svg`: tối ưu sâu mã SVG bằng **SVGO** (`multipass`).
  - `POST /api/sanitize-file`: upload trực tiếp file ảnh (tối đa **15MB**) qua `multer` và xử lý bằng **Sharp**.
  - **Nginx Reverse Proxy** giới hạn upload `15M` và forward `/api/`, `/health`.
- **CI/CD:** GitHub Actions tự động build & push Docker image của `backend/` lên **GHCR** (`ghcr.io`) khi push lên nhánh `main`.

---

## Cấu trúc thư mục

```text
ToolExtension/
├── extension/                  # Chrome / Edge Extension (Manifest V3)
│   ├── manifest.json
│   ├── background.js           # Context Menu, Downloads & điều phối Backend / Offscreen
│   ├── offscreen.html          # Offscreen Document cho Canvas API (mode local)
│   ├── offscreen.js
│   ├── icons/                  # icon16.png, icon48.png, icon128.png
│   ├── scripts/
│   │   └── svg-clean.js        # Làm sạch SVG local + format dung lượng
│   └── popup/
│       ├── popup.html          # 3 tab: Cài đặt / SVG / Ảnh
│       ├── popup.css
│       └── popup.js
├── backend/                    # Node.js API (Express + Sharp + SVGO)
│   ├── Dockerfile
│   ├── .dockerignore
│   ├── package.json
│   └── src/
│       └── server.js           # Endpoints + bảo vệ SSRF + giới hạn 15MB
├── nginx/
│   └── nginx.conf              # Reverse Proxy + client_max_body_size 15M
├── docker-compose.yml          # Chạy Backend + Nginx + Healthcheck
├── .github/
│   └── workflows/
│       └── ci-cd.yml           # Tự động build & push image lên GHCR
├── .gitignore
└── README.md
```

---

## Hướng dẫn cài đặt Extension

1. Mở `chrome://extensions` (Chrome) hoặc `edge://extensions` (Edge).
2. Bật **Developer mode** (*Chế độ dành cho nhà phát triển*).
3. Bấm **Load unpacked** (*Tải tiện ích đã giải nén*).
4. Chọn thư mục **`extension/`** (thư mục chứa trực tiếp `manifest.json`).
5. Ghim icon **DesignSanitize** lên thanh công cụ.

> **Sau mỗi lần cập nhật code Extension:** quay lại `chrome://extensions` → bấm nút **Reload (↻)** trên thẻ DesignSanitize.

---

## Hướng dẫn chạy Backend bằng Docker

```bash
docker compose up -d --build
docker compose ps
```

Kiểm tra nhanh:
```bash
curl.exe http://localhost:8080/health
```

Kết quả mong đợi:
```json
{"status":"ok","service":"designsanitize-backend"}
```

Test làm sạch SVG qua Nginx:
```bash
curl.exe -X POST http://localhost:8080/api/sanitize-svg \
  -H "Content-Type: text/plain" \
  -d '<svg width="24" height="24"><!-- comment --><rect width="10" height="10"/></svg>'
```

Dừng hệ thống:
```bash
docker compose down
```

---

## Sử dụng Extension

1. **Tab `Cài đặt`:**
   - Nhập tên dự án (ví dụ: `brand-alpha`) → ảnh & SVG sẽ lưu tự động vào `Downloads/DesignSanitize/brand-alpha/`.
   - Chọn chế độ **Local (Canvas API)** hoặc **Backend Docker (Sharp + SVGO)**.
   - Nếu chọn Docker, bấm **Kiểm tra** để xác nhận backend đang online rồi bấm **Lưu cấu hình**.
2. **Chuột phải trên ảnh web:**
   - Chọn **DesignSanitize: Tải ảnh sạch (PNG) theo Project** hoặc **(JPG)**.
   - Nếu chọn chế độ Backend mà backend đang tắt, Extension sẽ tự động **fallback sang Canvas local** để vẫn xuất ảnh sạch đúng định dạng.
3. **Tab `SVG`:**
   - Dán mã `<svg>` hoặc chọn file `.svg` → bấm **Làm sạch SVG** → xem % dung lượng giảm được → **Copy SVG** hoặc **Tải `.svg`**.
4. **Tab `Ảnh`:**
   - Chọn hoặc kéo-thả ảnh (WebP, AVIF, PNG, JPG, GIF ≤ 15MB) → chọn `PNG` / `JPG` → **Xử lý & Tải ảnh sạch**.

---

## Triển khai VPS / Cloud + HTTPS (tùy chọn)

Khi deploy backend lên server công khai để dùng chung cho team:

1. **Dùng image từ GHCR** (tạo bởi `.github/workflows/ci-cd.yml`):
   ```yaml
   services:
     backend:
       image: ghcr.io/<github-owner-lowercase>/designsanitize-backend:latest
       restart: unless-stopped
       environment:
         - PORT=3000
         - CORS_ORIGIN=chrome-extension://<your-extension-id>
   ```
2. **Bật HTTPS tự động với Caddy (gọn nhất):**
   ```caddyfile
   api.yourdomain.com {
       request_body {
           max_size 15MB
       }
       reverse_proxy backend:3000
   }
   ```
3. Trong popup Extension → đổi **Backend API URL** thành `https://api.yourdomain.com/api` → **Lưu cấu hình**.

---

## API Endpoints & Bảo mật

| Method | Endpoint | Mô tả | Giới hạn |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` | Kiểm tra trạng thái service | - |
| `POST` | `/api/sanitize-url` | Tải ảnh từ URL, xóa metadata, xuất PNG/JPG (chặn SSRF: chỉ `http/https`, chặn `localhost`/IP nội bộ, kiểm tra redirect) | 15MB, timeout 15s, tối đa 3 redirect |
| `POST` | `/api/sanitize-svg` | Tối ưu mã SVG bằng SVGO (`preset-default`, `removeDimensions`) | 5MB |
| `POST` | `/api/sanitize-file` | Upload file ảnh `multipart/form-data` (`file`, `format`) | 15MB |
