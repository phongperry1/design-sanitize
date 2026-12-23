# Chrome Web Store Listing Kit — DesignSanitize

Tài liệu copy-paste sẵn để điền form đăng **Chrome Web Store** & **Microsoft Edge Add-ons**.

---

## 1. Thông tin cơ bản (Store Listing)

- **Name** *(≤ 75 ký tự, đã cập nhật trong `manifest.json`)*:
  `DesignSanitize — Image Converter & SVG Cleaner`
- **Summary / Short Description** *(≤ 132 ký tự, đã cập nhật trong `manifest.json`)*:
  `Convert WebP/AVIF to PNG/JPG, strip EXIF metadata, clean & optimize SVG, and auto-rename downloads by project — 100% private.`
- **Category:** `Productivity` *(hoặc `Developer Tools`)*
- **Language:** English *(có thể thêm mô tả tiếng Việt bên dưới phần Full Description)*

### Full Description (English — tối ưu từ khóa tìm kiếm)
```text
DesignSanitize helps designers, developers, and marketers convert, sanitize, and organize web assets in one click — 100% locally in your browser with zero uploads.

KEY FEATURES
• WebP to PNG & AVIF to JPG Converter: Right-click any image on the web to convert and download a real, properly re-encoded PNG or JPG file directly (not just a renamed file extension).
• Strip EXIF & ICC Metadata Automatically: Canvas re-encoding preserves visual orientation while removing hidden camera, GPS, and ICC metadata for cleaner, safer assets.
• Clean & Optimize SVG: Paste SVG code or drag & drop .svg files to remove comments, editor metadata, scripts, inline event handlers, and unnecessary dimensions — then preview live, copy clean SVG, or download.
• Drag & Drop Local Image Converter: Convert local WebP, AVIF, PNG, JPG, or GIF files with instant thumbnail preview and file size comparison.
• Auto Rename Downloads by Project: Every exported image and SVG is neatly timestamped and sorted into Downloads/DesignSanitize/<your-project>/.

PRIVACY FIRST
• 100% client-side processing in your browser.
• No accounts, no tracking, no ads, and no external servers.
• Your images and SVG files never leave your device.
```

### Mô tả ngắn tiếng Việt (tùy chọn bổ sung cuối Full Description)
```text
--- Tiếng Việt ---
Công cụ 1-click giúp designer chuyển đổi WebP/AVIF sang PNG/JPG thật, tự xóa metadata EXIF/ICC, làm sạch & tối ưu mã SVG kèm xem trước trực tiếp, và tự động đặt tên phân loại thư mục theo dự án. Xử lý 100% trực tiếp trên trình duyệt, không quảng cáo, không thu thập dữ liệu.
```

---

## 2. Privacy Practices Tab (Bắt buộc khi submit duyệt)

### Single Purpose Description
```text
DesignSanitize converts web and local images to clean PNG/JPG files (stripping metadata), optimizes SVG code, and organizes exported assets into user-named project subfolders inside the browser's Downloads directory.
```

### Permission Justifications (mỗi quyền 1 câu rõ ràng)

| Permission | Nội dung dán vào form duyệt |
| :--- | :--- |
| `contextMenus` | Adds two right-click menu items on images so users can convert and save them directly as clean PNG or JPG files into their active project folder. |
| `downloads` | Saves converted PNG/JPG images and cleaned SVG files into `Downloads/DesignSanitize/<project>/` with timestamped filenames. |
| `storage` | Stores the user's preferred project subfolder name locally in `chrome.storage.local` so downloads stay organized across sessions. |
| `offscreen` | Creates a temporary isolated Offscreen Document to decode and re-encode images via the Canvas API (required in Manifest V3 service workers). |
| `host_permissions` (`<all_urls>`) | Fetches only the specific image URL a user explicitly right-clicks to save on any website, allowing client-side Canvas conversion without CORS errors. No page content is read or tracked. |

### Data Usage Checkboxes
- **Do you collect any user data?** → **No** (không tick mục dữ liệu nào)
- **Certify all 3 disclosures** → Tick cả 3 cam kết không bán dữ liệu, không dùng sai mục đích, không chuyển giao tín dụng.

### Privacy Policy URL
Upload file [`PRIVACY.md`](../PRIVACY.md) lên GitHub repo công khai rồi điền link:
- Raw/Blob URL: `https://github.com/<username>/<repo>/blob/main/PRIVACY.md`
- *(Hoặc bật GitHub Pages để có link trang web đẹp hơn: `https://<username>.github.io/<repo>/PRIVACY.html`.)*

---

## 3. Checklist ảnh tải lên Store

| Asset | Kích thước bắt buộc | Trạng thái |
| :--- | :--- | :--- |
| Store Icon | `128 × 128` PNG | ✅ Có sẵn: `extension/icons/icon128.png` |
| Small Promo Tile | `440 × 280` PNG | ✅ Có sẵn: `store-assets/promo-tile-440x280.png` |
| Screenshot 1 (Tab Cài đặt) | `1280 × 800` PNG/JPG | ✅ Có sẵn: `store-assets/screenshots/01-settings-1280x800.png` |
| Screenshot 2 (Tab SVG + preview) | `1280 × 800` PNG/JPG | ✅ Có sẵn: `store-assets/screenshots/02-svg-cleaner-1280x800.png` |
| Screenshot 3 (Tab Ảnh + thumbnail) | `1280 × 800` PNG/JPG | ✅ Có sẵn: `store-assets/screenshots/03-image-converter-1280x800.png` |
| Screenshot 4 (Menu chuột phải web) | `1280 × 800` PNG/JPG | ✅ Có sẵn: `store-assets/screenshots/04-context-menu-1280x800.png` |
