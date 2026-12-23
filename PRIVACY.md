# Privacy Policy — DesignSanitize

*Last updated: December 23, 2026*

## English

**DesignSanitize — Image Converter & SVG Cleaner** ("DesignSanitize", "the Extension") is designed with privacy as a core principle.

### 1. Data Collection
DesignSanitize **does not collect, transmit, store, or sell** any personal information, browsing history, analytics, cookies, or usage telemetry.

### 2. Local Processing
All features in the public release operate **100% locally inside your browser**:
- **Image conversion & metadata stripping** (WebP / AVIF / PNG / JPG / GIF / SVG → PNG / JPG) is performed locally using the browser's Canvas API inside a temporary Offscreen Document.
- **SVG cleaning & optimization** is performed locally using your browser's built-in XML/DOM parser.
- **Downloaded files** are saved directly to your device's Downloads folder under `DesignSanitize/<project>/`.
- No images, SVGs, or file contents are uploaded to any external server.

### 3. Permissions Usage
- `contextMenus`: Adds right-click menu actions on web images so you can convert and save them directly as clean PNG or JPG files.
- `downloads`: Saves converted images and cleaned SVGs to your chosen project subfolder inside your Downloads directory.
- `storage`: Saves your local preferences (such as your active project folder name) inside `chrome.storage.local` on your device only.
- `offscreen`: Runs an isolated, short-lived Offscreen Document to decode and re-encode images with Canvas API (required by Manifest V3 service workers).
- `host_permissions (<all_urls>)`: Fetches the exact image URL you choose to save via the right-click menu on any website, allowing Canvas conversion without CORS errors. The extension does **not** read page content, inject scripts into websites, or track visited URLs.

### 4. Third-Party Services & Advertising
DesignSanitize contains **no ads, no trackers, no third-party SDKs, and no analytics scripts**.

### 5. Children's Privacy
DesignSanitize does not knowingly collect any data from anyone, including children under 13.

### 6. Changes to This Policy
Any future updates to this policy (for example, if optional cloud processing is introduced in a future version) will be clearly documented on this page prior to release.

### 7. Contact
If you have questions about this Privacy Policy, please open an issue on the project's GitHub repository.

---

## Tiếng Việt

**DesignSanitize — Image Converter & SVG Cleaner** được xây dựng với nguyên tắc tôn trọng tuyệt đối quyền riêng tư của người dùng.

### 1. Thu thập dữ liệu
DesignSanitize **không thu thập, không gửi đi, không lưu trữ và không bán** bất kỳ dữ liệu cá nhân, lịch sử duyệt web, cookie hay dữ liệu theo dõi nào.

### 2. Xử lý cục bộ 100% trên trình duyệt
Toàn bộ tính năng ở bản phát hành công khai chạy **100% trực tiếp trên trình duyệt của bạn**:
- **Chuyển đổi ảnh & xóa metadata** (WebP / AVIF / PNG / JPG / GIF / SVG → PNG / JPG) được thực hiện cục bộ bằng Canvas API trong Offscreen Document tạm thời.
- **Làm sạch & tối ưu SVG** được xử lý trực tiếp bằng bộ phân tích XML/DOM có sẵn của trình duyệt.
- **File tải về** được lưu thẳng vào thư mục `Downloads/DesignSanitize/<project>/` trên máy của bạn.
- Không có ảnh hay mã SVG nào được tải lên server bên ngoài.

### 3. Mục đích sử dụng các quyền
- `contextMenus`: Thêm tùy chọn chuột phải trên ảnh web để chuyển đổi và lưu nhanh sang PNG/JPG sạch.
- `downloads`: Lưu ảnh đã chuyển đổi và file SVG sạch vào đúng thư mục dự án trong Downloads.
- `storage`: Lưu cài đặt cá nhân (tên thư mục dự án) cục bộ trên máy thông qua `chrome.storage.local`.
- `offscreen`: Tạo Offscreen Document tạm thời để xử lý ảnh bằng Canvas API (chuẩn bắt buộc của Manifest V3).
- `host_permissions (<all_urls>)`: Tải đúng URL ảnh mà người dùng chủ động chuột phải lưu trên bất kỳ trang web nào để chuyển đổi bằng Canvas mà không bị lỗi CORS. Extension **không** đọc nội dung trang web, **không** chèn script, và **không** theo dõi lịch sử duyệt web.

### 4. Bên thứ ba & Quảng cáo
DesignSanitize **không chứa quảng cáo, không có tracker, không có SDK bên thứ ba và không thu thập analytics**.

### 5. Thay đổi chính sách
Mọi cập nhật trong tương lai (nếu bổ sung tùy chọn xử lý đám mây) sẽ được cập nhật rõ ràng tại trang này trước khi phát hành.
