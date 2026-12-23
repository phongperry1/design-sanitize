// Cấu hình chế độ chạy cho Extension.
// Bản phát hành công khai mặc định chạy 100% trên trình duyệt ($0 chi phí server).
// Khi deploy backend HTTPS thật sau này, đổi ENABLE_BACKEND thành true và điền API_URL.
self.DS_CONFIG = {
  ENABLE_BACKEND: false,
  API_URL: "",
};
