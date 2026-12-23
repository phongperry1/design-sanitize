importScripts("scripts/config.js");

const OFFSCREEN_PATH = "offscreen.html";
const ENABLE_BACKEND = Boolean(self.DS_CONFIG?.ENABLE_BACKEND && self.DS_CONFIG?.API_URL);
const API_URL = ENABLE_BACKEND ? self.DS_CONFIG.API_URL.replace(/\/+$/, "") : "";
let creatingOffscreen = null;

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";

  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode.apply(null, chunk);
  }
  return btoa(binary);
}

function sanitizeProjectName(raw) {
  return (raw || "default-project").trim().replace(/[^a-zA-Z0-9-_]/g, "-") || "default-project";
}

function buildFilename(project, ext) {
  const safeProject = sanitizeProjectName(project);
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  return `DesignSanitize/${safeProject}/${safeProject}-${timestamp}.${ext}`;
}

function guessOriginalExtension(url, fallback) {
  try {
    const parsed = new URL(url);
    const match = parsed.pathname.match(/\.([a-zA-Z0-9]{3,4})$/);
    if (match) {
      const ext = match[1].toLowerCase();
      if (["png", "jpg", "jpeg", "webp", "avif", "gif", "svg"].includes(ext)) {
        return ext === "jpeg" ? "jpg" : ext;
      }
    }
  } catch {
    // Bỏ qua nếu là data: hoặc blob: URL
  }
  return fallback;
}

async function ensureOffscreenDocument() {
  const offscreenUrl = chrome.runtime.getURL(OFFSCREEN_PATH);

  if (chrome.runtime.getContexts) {
    const existing = await chrome.runtime.getContexts({
      contextTypes: ["OFFSCREEN_DOCUMENT"],
      documentUrls: [offscreenUrl],
    });
    if (existing.length > 0) return;
  }

  if (creatingOffscreen) {
    await creatingOffscreen;
    return;
  }

  creatingOffscreen = chrome.offscreen
    .createDocument({
      url: OFFSCREEN_PATH,
      reasons: ["BLOBS"],
      justification: "Chuyển đổi định dạng ảnh WebP/AVIF sang PNG/JPG và xóa metadata bằng Canvas API ở chế độ local.",
    })
    .catch((err) => {
      if (!String(err.message || err).includes("single offscreen document")) {
        throw err;
      }
    })
    .finally(() => {
      creatingOffscreen = null;
    });

  await creatingOffscreen;
}

async function convertImageLocally(url, format) {
  await ensureOffscreenDocument();
  const result = await chrome.runtime.sendMessage({
    target: "offscreen",
    type: "DS_CONVERT_IMAGE",
    url,
    format,
    quality: 0.88,
  });

  if (!result || !result.ok) {
    throw new Error(result?.error || "Chuyển đổi Canvas thất bại");
  }
  return result.dataUrl;
}

async function convertImageViaBackend(apiUrl, url, format) {
  const res = await fetch(`${apiUrl}/sanitize-url`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url, format }),
  });

  if (!res.ok) {
    let message = `Backend trả về HTTP ${res.status}`;
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {
      // Giữ nguyên thông báo mặc định
    }
    throw new Error(message);
  }

  const contentType =
    res.headers.get("content-type") ||
    (format === "jpg" ? "image/jpeg" : "image/png");
  const buffer = await res.arrayBuffer();
  return `data:${contentType};base64,${arrayBufferToBase64(buffer)}`;
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: "ds-save-png",
      title: "DesignSanitize: Tải ảnh sạch (PNG) theo Project",
      contexts: ["image"],
    });
    chrome.contextMenus.create({
      id: "ds-save-jpg",
      title: "DesignSanitize: Tải ảnh sạch (JPG) theo Project",
      contexts: ["image"],
    });
  });
});

chrome.contextMenus.onClicked.addListener(async (info) => {
  if (!info.srcUrl) return;

  const format = info.menuItemId === "ds-save-jpg" ? "jpg" : "png";
  const {
    project = "default-project",
    mode = "local",
  } = await chrome.storage.local.get(["project", "mode"]);

  const filename = buildFilename(project, format);

  // 1. Chỉ gọi backend khi đã bật ENABLE_BACKEND và cấu hình API_URL HTTPS thật
  if (ENABLE_BACKEND && mode === "backend") {
    try {
      const dataUrl = await convertImageViaBackend(API_URL, info.srcUrl, format);
      await chrome.downloads.download({ url: dataUrl, filename, saveAs: false });
      return;
    } catch (err) {
      console.warn("Server lỗi, chuyển sang xử lý Canvas local:", err);
    }
  }

  // 2. Xử lý local thật bằng Offscreen Document + Canvas API (chuyển WebP/AVIF + xóa EXIF)
  try {
    const dataUrl = await convertImageLocally(info.srcUrl, format);
    await chrome.downloads.download({ url: dataUrl, filename, saveAs: false });
    return;
  } catch (err) {
    console.warn("Canvas local lỗi, fallback tải trực tiếp file gốc:", err);
  }

  // 3. Fallback cuối cùng: tải nguyên bản với đuôi gốc để tránh file hỏng
  const fallbackExt = guessOriginalExtension(info.srcUrl, format);
  await chrome.downloads.download({
    url: info.srcUrl,
    filename: buildFilename(project, fallbackExt),
    saveAs: false,
  });
});