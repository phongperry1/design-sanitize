# DevOps Runbook — DesignSanitize

Tài liệu vận hành đầy đủ cho **Extension (Manifest V3)** và **Backend (Node.js / Sharp / SVGO)** của **DesignSanitize**.

---

## 1. Kiến trúc CI/CD & Production

```mermaid
flowchart LR
  Dev["Developer (git push / tag v*)"] --> GH["GitHub Repository"]
  GH -->|"extension/**"| EXT["Workflow: extension-release.yml"]
  EXT --> CHECK["Validate manifest, JS, i18n parity"]
  CHECK --> ZIP["Build designsanitize-vX.Y.Z.zip"]
  ZIP --> REL["Artifact / GitHub Release"]
  REL --> STORE["Chrome Web Store & Edge Add-ons"]

  GH -->|"backend/**"| BE["Workflow: ci-cd.yml"]
  BE --> TEST["npm ci + smoke & SSRF tests"]
  TEST --> BUILD["Docker Buildx (cache GHA)"]
  BUILD --> GHCR["GHCR (ghcr.io/<owner>/designsanitize-backend)"]
  GHCR --> PROD["VPS: docker-compose.prod.yml + Caddy HTTPS"]
```

---

## 2. Thành phần DevOps đã triển khai

| Hạng mục | File | Vai trò |
| :--- | :--- | :--- |
| Extension CI & Release | [.github/workflows/extension-release.yml](.github/workflows/extension-release.yml) | Kiểm tra `manifest.json`, cú pháp JS, khớp key EN/VI, giới hạn ký tự Store, build `.zip` và tạo GitHub Release theo tag `v*` |
| Backend CI/CD | [.github/workflows/ci-cd.yml](.github/workflows/ci-cd.yml) | Chạy `npm test` (smoke + SSRF) trước khi build, cache Buildx qua GHA, push image GHCR khi lên `main`/tag `v*` |
| Cập nhật phụ thuộc | [.github/dependabot.yml](.github/dependabot.yml) | Tự động mở PR cập nhật hàng tuần cho `npm`, `github-actions`, và `docker` |
| Smoke & Security Tests | [backend/test/smoke.test.js](backend/test/smoke.test.js) | Test `/health`, ẩn `x-powered-by`, chặn SSRF, tối ưu SVG, upload chuyển PNG → JPG |
| Dockerfile Hardened | [backend/Dockerfile](backend/Dockerfile) | `npm ci --omit=dev`, chạy bằng non-root `USER node`, `NODE_ENV=production`, có sẵn `HEALTHCHECK` |
| Local Stack | [docker-compose.yml](docker-compose.yml) | Backend + Nginx (`8080:80`), `no-new-privileges:true`, chờ `service_healthy`, xoay log `10m x 3` |
| Production Stack | [docker-compose.prod.yml](docker-compose.prod.yml) | Pull image từ GHCR + Caddy HTTPS tự động, `read_only: true` + `tmpfs /tmp`, giới hạn `1 CPU / 512MB RAM` |
| Reverse Proxy HTTPS | [nginx/Caddyfile](nginx/Caddyfile) | Tự cấp SSL Let's Encrypt, giới hạn `15MB`, header `HSTS`, `nosniff`, `Referrer-Policy`, ẩn header `Server` |
| Env Template | [.env.example](.env.example) | Mẫu biến môi trường (`GHCR_OWNER`, `IMAGE_TAG`, `API_DOMAIN`, `CORS_ORIGIN`, `RATE_LIMIT_MAX`) |

---

## 3. Quy trình phát hành phiên bản mới (Extension)

1. Sửa code trong `extension/` và tăng `version` trong `extension/manifest.json` (vd `1.2.1`).
2. Chạy kiểm tra & đóng gói cục bộ (tùy chọn):
   ```powershell
   powershell -ExecutionPolicy Bypass -File d:\ToolExtension\scripts\build-store-zip.ps1
   ```
3. Commit, gắn tag khớp đúng version trong `manifest.json` và push:
   ```bash
   git add .
   git commit -m "Release v1.2.1"
   git push origin main
   git tag v1.2.1
   git push origin v1.2.1
   ```
4. Vào GitHub → **Releases** → tải file `designsanitize-v1.2.1.zip` được build tự động → upload lên **Chrome Web Store** & **Microsoft Edge Add-ons**.

---

## 4. Quy trình chạy & kiểm thử Backend

### Chạy local bằng Node
```bash
cd backend
npm ci
npm test
npm start
```

### Chạy local bằng Docker Compose
```bash
docker compose up -d --build
docker compose ps
curl.exe http://localhost:8080/health
```

### Deploy Production trên VPS (HTTPS tự động với Caddy)
1. Trỏ DNS bản ghi `A` của `api.yourdomain.com` về IP VPS (mở cổng `80` và `443`).
2. Copy repo (hoặc chỉ 3 file `docker-compose.prod.yml`, `nginx/Caddyfile`, `.env.example`) lên VPS.
3. Tạo file `.env` từ mẫu:
   ```bash
   cp .env.example .env
   nano .env
   ```
   *(Điền `GHCR_OWNER`, `API_DOMAIN`, `CORS_ORIGIN=chrome-extension://<EXTENSION_ID>`, `IMAGE_TAG=v1.2.0`.)*
4. Khởi chạy stack production:
   ```bash
   docker compose -f docker-compose.prod.yml pull
   docker compose -f docker-compose.prod.yml up -d
   docker compose -f docker-compose.prod.yml ps
   ```
5. Kiểm tra HTTPS:
   ```bash
   curl https://api.yourdomain.com/health
   ```
6. Khi muốn bật chế độ backend trên Extension, mở `extension/scripts/config.js`:
   ```js
   self.DS_CONFIG = {
     ENABLE_BACKEND: true,
     API_URL: "https://api.yourdomain.com/api",
   };
   ```

---

## 5. Vận hành & Rollback

- **Xem log realtime:**
  ```bash
  docker compose -f docker-compose.prod.yml logs -f --tail=100 backend
  docker compose -f docker-compose.prod.yml logs -f --tail=100 caddy
  ```
- **Rollback nhanh về phiên bản cũ:** đổi `IMAGE_TAG` trong `.env` sang SHA/tag ổn định trước đó (vd `sha-a1b2c3d` hoặc `v1.2.0`) rồi chạy:
  ```bash
  docker compose -f docker-compose.prod.yml pull backend
  docker compose -f docker-compose.prod.yml up -d backend
  ```
- **Dọn image cũ tránh đầy ổ cứng VPS:**
  ```bash
  docker image prune -f
  ```
