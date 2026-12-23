importScripts("scripts/config.js");

const OFFSCREEN_PATH = "offscreen.html";
const ENABLE_BACKEND = Boolean(self.DS_CONFIG?.ENABLE_BACKEND && self.DS_CONFIG?.API_URL);
const API_URL = ENABLE_BACKEND ? self.DS_CONFIG.API_URL.replace(/\/+$/, "") : "";
let creatingOffscreen = null;

function t(key, fallback) {
  return chrome.i18n.getMessage(key) || fallback;
}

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
  const suffix = Math.random().toString(36).slice(2, 6);
  return `DesignSanitize/${safeProject}/${safeProject}-${timestamp}-${suffix}.${ext}`;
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

function getFormatFromMenuId(menuItemId) {
  if (menuItemId === "ds-save-jpg") return "jpg";
  if (menuItemId === "ds-save-webp") return "webp";
  return "png";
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
      justification: "Convert images to PNG/JPG/WebP, resize, and strip EXIF metadata locally using Canvas API.",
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

async function convertImageLocally(url, format, quality, maxWidth) {
  await ensureOffscreenDocument();
  const result = await chrome.runtime.sendMessage({
    target: "offscreen",
    type: "DS_CONVERT_IMAGE",
    url,
    format,
    quality,
    maxWidth,
  });

  if (!result || !result.ok) {
    throw new Error(result?.error || "Canvas conversion failed");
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
    let message = `HTTP ${res.status}`;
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
    (format === "jpg" ? "image/jpeg" : format === "webp" ? "image/webp" : "image/png");
  const buffer = await res.arrayBuffer();
  return `data:${contentType};base64,${arrayBufferToBase64(buffer)}`;
}

function registerContextMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: "ds-save-png",
      title: t("ctxSavePng", "DesignSanitize: Save clean PNG to Project"),
      contexts: ["image"],
    });
    chrome.contextMenus.create({
      id: "ds-save-jpg",
      title: t("ctxSaveJpg", "DesignSanitize: Save clean JPG to Project"),
      contexts: ["image"],
    });
    chrome.contextMenus.create({
      id: "ds-save-webp",
      title: t("ctxSaveWebp", "DesignSanitize: Save clean WebP to Project"),
      contexts: ["image"],
    });
  });
}

chrome.runtime.onInstalled.addListener((details) => {
  registerContextMenus();

  // Chỉ mở trang chào mừng đúng 1 lần khi người dùng cài mới
  if (details.reason === "install") {
    chrome.tabs.create({ url: chrome.runtime.getURL("welcome/welcome.html") });
  }
});

chrome.contextMenus.onClicked.addListener(async (info) => {
  if (!info.srcUrl) return;

  const format = getFormatFromMenuId(info.menuItemId);
  const {
    project = "default-project",
    mode = "local",
    quality = 88,
    maxWidth = 0,
  } = await chrome.storage.local.get(["project", "mode", "quality", "maxWidth"]);

  const filename = buildFilename(project, format);
  const normalizedQuality = Math.min(1, Math.max(0.6, Number(quality) / 100 || 0.88));
  const normalizedMaxWidth = Number(maxWidth) || 0;

  // 1. Chỉ gọi backend khi bật ENABLE_BACKEND và cấu hình API_URL HTTPS thật
  if (ENABLE_BACKEND && mode === "backend" && format !== "webp" && normalizedMaxWidth === 0) {
    try {
      const dataUrl = await convertImageViaBackend(API_URL, info.srcUrl, format);
      await chrome.downloads.download({ url: dataUrl, filename, saveAs: false });
      return;
    } catch (err) {
      console.warn("Backend unavailable, switching to local Canvas:", err);
    }
  }

  // 2. Xử lý local thật bằng Offscreen Document + Canvas API (PNG/JPG/WebP + resize + xóa EXIF)
  try {
    const dataUrl = await convertImageLocally(
      info.srcUrl,
      format,
      normalizedQuality,
      normalizedMaxWidth
    );
    await chrome.downloads.download({ url: dataUrl, filename, saveAs: false });
    return;
  } catch (err) {
    console.warn("Local Canvas failed, falling back to direct download:", err);
  }

  // 3. Fallback cuối cùng: tải nguyên bản với đuôi gốc để tránh file hỏng
  const fallbackExt = guessOriginalExtension(info.srcUrl, format);
  await chrome.downloads.download({
    url: info.srcUrl,
    filename: buildFilename(project, fallbackExt),
    saveAs: false,
  });
});
