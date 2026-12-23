const { cleanSvgLocally, formatBytes } = window.DesignSanitizeUtils;
const ENABLE_BACKEND = Boolean(window.DS_CONFIG?.ENABLE_BACKEND && window.DS_CONFIG?.API_URL);
const API_URL = ENABLE_BACKEND ? window.DS_CONFIG.API_URL.replace(/\/+$/, "") : "";

const projectEl = document.getElementById("project");
const modeFieldEl = document.getElementById("modeField");
const localFeatureGridEl = document.getElementById("localFeatureGrid");
const statusEl = document.getElementById("status");

const svgDropCardEl = document.getElementById("svgDropCard");
const svgInputEl = document.getElementById("svgInput");
const svgOutputEl = document.getElementById("svgOutput");
const svgFileInputEl = document.getElementById("svgFileInput");
const clearSvgBtn = document.getElementById("clearSvgBtn");
const svgSavedBadgeEl = document.getElementById("svgSavedBadge");
const svgSizeTextEl = document.getElementById("svgSizeText");
const svgEngineTextEl = document.getElementById("svgEngineText");
const svgPreviewImgEl = document.getElementById("svgPreviewImg");
const svgPreviewEmptyEl = document.getElementById("svgPreviewEmpty");
const copySvgBtn = document.getElementById("copySvgBtn");
const downloadSvgBtn = document.getElementById("downloadSvgBtn");

const imageDropzoneEl = document.getElementById("imageDropzone");
const imagePreviewEl = document.getElementById("imagePreview");
const imageFileInputEl = document.getElementById("imageFileInput");
const selectedImageNameEl = document.getElementById("selectedImageName");
const selectedImageMetaEl = document.getElementById("selectedImageMeta");
const processImageBtn = document.getElementById("processImageBtn");
const uploadStatsEl = document.getElementById("uploadStats");
const uploadSizeTextEl = document.getElementById("uploadSizeText");
const uploadEngineTextEl = document.getElementById("uploadEngineText");

let currentMode = "local";
let currentFormat = "png";
let selectedImageFile = null;
let previewObjectUrl = null;
let statusTimer = null;

function setStatus(message, type = "success", duration = 3000) {
  clearTimeout(statusTimer);
  statusEl.textContent = message;
  if (!message) {
    statusEl.className = "status";
    return;
  }

  const cls = type === "success" ? "is-success" : type;
  statusEl.className = `status ${cls}`;

  if (duration > 0) {
    statusTimer = setTimeout(() => {
      statusEl.textContent = "";
      statusEl.className = "status";
    }, duration);
  }
}

function getCleanProject() {
  return (projectEl.value.trim() || "default-project").replace(/[^a-zA-Z0-9-_]/g, "-") || "default-project";
}

function buildDownloadPath(ext) {
  const project = getCleanProject();
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  return `DesignSanitize/${project}/${project}-${timestamp}.${ext}`;
}

function applyModeUI(mode) {
  currentMode = ENABLE_BACKEND && mode === "backend" ? "backend" : "local";

  modeFieldEl.classList.toggle("hidden", !ENABLE_BACKEND);
  localFeatureGridEl.classList.toggle("hidden", ENABLE_BACKEND);

  document.querySelectorAll(".mode-card").forEach((card) => {
    card.classList.toggle("active", card.dataset.mode === currentMode);
  });
}

function applyFormatUI(format) {
  currentFormat = format === "jpg" ? "jpg" : "png";
  document.querySelectorAll(".format-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.format === currentFormat);
  });
}

function syncSvgClearButton() {
  clearSvgBtn.classList.toggle("hidden", !svgInputEl.value.trim());
}

function resetSvgOutput() {
  svgOutputEl.value = "";
  copySvgBtn.disabled = true;
  downloadSvgBtn.disabled = true;
  svgSavedBadgeEl.classList.add("hidden");
  svgEngineTextEl.classList.add("hidden");
  svgSizeTextEl.textContent = "Chưa xử lý";
  svgPreviewImgEl.src = "";
  svgPreviewImgEl.classList.add("hidden");
  svgPreviewEmptyEl.classList.remove("hidden");
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Không đọc được dữ liệu file"));
    reader.readAsDataURL(blob);
  });
}

async function convertFileLocally(file, format) {
  let source;
  let width;
  let height;
  let cleanup;

  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    source = bitmap;
    width = bitmap.width;
    height = bitmap.height;
    cleanup = () => bitmap.close();
  } catch {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error("Không đọc được file ảnh này"));
      img.src = objectUrl;
    });
    source = img;
    width = img.naturalWidth || 1024;
    height = img.naturalHeight || 1024;
    cleanup = () => URL.revokeObjectURL(objectUrl);
  }

  try {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    const isJpg = format === "jpg";

    if (isJpg) {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
    }

    ctx.drawImage(source, 0, 0, width, height);
    const mimeType = isJpg ? "image/jpeg" : "image/png";
    return await new Promise((resolve, reject) => {
      canvas.toBlob(
        (result) => (result ? resolve(result) : reject(new Error("Không xuất được ảnh"))),
        mimeType,
        isJpg ? 0.88 : undefined
      );
    });
  } finally {
    cleanup();
  }
}

// Chuyển tab
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    const target = btn.dataset.tab;
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.toggle("active", b === btn));
    document.querySelectorAll(".tab-panel").forEach((panel) => {
      panel.classList.toggle("active", panel.id === `tab-${target}`);
    });
    setStatus("");
  });
});

// Chọn mode qua thẻ
document.querySelectorAll(".mode-card").forEach((card) => {
  card.addEventListener("click", () => {
    applyModeUI(card.dataset.mode);
  });
});

// Chọn định dạng ảnh xuất
document.querySelectorAll(".format-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    applyFormatUI(btn.dataset.format);
  });
});

// Nạp cấu hình đã lưu
chrome.storage.local.get(["project", "mode"], (data) => {
  projectEl.value = data.project || "default-project";
  applyModeUI(data.mode || "local");
});

// Lưu cấu hình
document.getElementById("saveBtn").addEventListener("click", () => {
  const settings = {
    project: getCleanProject(),
    mode: currentMode,
  };

  projectEl.value = settings.project;
  applyModeUI(settings.mode);

  chrome.storage.local.set(settings, () => {
    setStatus("Đã lưu cấu hình thành công!");
  });
});

// Chọn / kéo-thả / xóa file .svg
svgInputEl.addEventListener("input", syncSvgClearButton);

clearSvgBtn.addEventListener("click", () => {
  svgInputEl.value = "";
  syncSvgClearButton();
  resetSvgOutput();
  setStatus("");
});

document.getElementById("pickSvgBtn").addEventListener("click", () => {
  svgFileInputEl.click();
});

async function loadSvgFile(file) {
  if (!file) return;
  svgInputEl.value = await file.text();
  syncSvgClearButton();
  setStatus(`Đã nạp ${file.name} (${formatBytes(file.size)})`);
}

svgFileInputEl.addEventListener("change", async () => {
  await loadSvgFile(svgFileInputEl.files?.[0]);
  svgFileInputEl.value = "";
});

["dragenter", "dragover"].forEach((eventName) => {
  svgDropCardEl.addEventListener(eventName, (e) => {
    e.preventDefault();
    svgDropCardEl.classList.add("dragover");
  });
});

["dragleave", "drop"].forEach((eventName) => {
  svgDropCardEl.addEventListener(eventName, (e) => {
    e.preventDefault();
    svgDropCardEl.classList.remove("dragover");
  });
});

svgDropCardEl.addEventListener("drop", async (e) => {
  const file = e.dataTransfer?.files?.[0];
  if (!file) return;
  if (!file.name.toLowerCase().endsWith(".svg") && file.type !== "image/svg+xml") {
    setStatus("Vui lòng thả đúng file .svg!", "error");
    return;
  }
  await loadSvgFile(file);
});

// Làm sạch SVG
document.getElementById("cleanSvgBtn").addEventListener("click", async () => {
  const rawSvg = svgInputEl.value.trim();
  if (!rawSvg) {
    setStatus("Vui lòng dán mã SVG hoặc chọn file .svg", "warning");
    return;
  }

  const originalBytes = new Blob([rawSvg]).size;
  let cleaned = "";
  let engine = "Nhanh";
  let usedFallback = false;

  if (ENABLE_BACKEND && currentMode === "backend") {
    try {
      setStatus("Đang tối ưu bằng SVGO...", "warning", 0);
      const res = await fetch(`${API_URL}/sanitize-svg`, {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: rawSvg,
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) {
        const errText = await res.text();
        throw new Error(errText || `HTTP ${res.status}`);
      }
      cleaned = await res.text();
      engine = "SVGO";
    } catch (err) {
      console.warn("Server SVGO lỗi, chuyển sang chế độ nhanh:", err);
      usedFallback = true;
    }
  }

  if (!cleaned) {
    try {
      cleaned = cleanSvgLocally(rawSvg);
      engine = "Nhanh";
    } catch (err) {
      setStatus(err.message, "error", 4500);
      return;
    }
  }

  const cleanedBytes = new Blob([cleaned]).size;
  const savedPct = originalBytes > 0
    ? Math.max(0, Math.round((1 - cleanedBytes / originalBytes) * 100))
    : 0;

  svgOutputEl.value = cleaned;
  copySvgBtn.disabled = false;
  downloadSvgBtn.disabled = false;

  // Xem trước an toàn qua thẻ <img> (không chạy script nhúng trong SVG)
  svgPreviewImgEl.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(cleaned)}`;
  svgPreviewImgEl.classList.remove("hidden");
  svgPreviewEmptyEl.classList.add("hidden");

  svgSizeTextEl.textContent = `${formatBytes(originalBytes)} → ${formatBytes(cleanedBytes)}`;
  svgSavedBadgeEl.textContent = `-${savedPct}%`;
  svgSavedBadgeEl.classList.remove("hidden");
  svgEngineTextEl.textContent = engine;
  svgEngineTextEl.classList.remove("hidden");

  setStatus(
    usedFallback
      ? "Đã tối ưu nhanh trên trình duyệt!"
      : "Làm sạch SVG thành công!",
    "success"
  );
});

copySvgBtn.addEventListener("click", async () => {
  if (!svgOutputEl.value) return;
  try {
    await navigator.clipboard.writeText(svgOutputEl.value);
    setStatus("Đã copy mã SVG sạch!");
  } catch {
    svgOutputEl.select();
    document.execCommand("copy");
    setStatus("Đã copy mã SVG sạch!");
  }
});

downloadSvgBtn.addEventListener("click", async () => {
  if (!svgOutputEl.value) return;
  const blob = new Blob([svgOutputEl.value], { type: "image/svg+xml" });
  const dataUrl = await blobToDataUrl(blob);
  chrome.downloads.download({
    url: dataUrl,
    filename: buildDownloadPath("svg"),
    saveAs: false,
  });
  setStatus("Đã lưu file SVG vào thư mục dự án!");
});

// Upload ảnh từ máy
function handleSelectedImage(file) {
  if (!file) return;
  if (!file.type.startsWith("image/")) {
    setStatus("Vui lòng chọn đúng file ảnh!", "error");
    return;
  }

  if (previewObjectUrl) {
    URL.revokeObjectURL(previewObjectUrl);
  }
  previewObjectUrl = URL.createObjectURL(file);
  imagePreviewEl.src = previewObjectUrl;
  imageDropzoneEl.classList.add("has-file");

  selectedImageFile = file;
  selectedImageNameEl.textContent = file.name;
  selectedImageMetaEl.textContent = `${(file.type.split("/")[1] || "image").toUpperCase()} • ${formatBytes(file.size)}`;
  processImageBtn.disabled = false;
  uploadStatsEl.classList.add("hidden");
}

imageDropzoneEl.addEventListener("click", () => imageFileInputEl.click());
imageDropzoneEl.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    imageFileInputEl.click();
  }
});

imageFileInputEl.addEventListener("change", () => {
  handleSelectedImage(imageFileInputEl.files?.[0]);
  imageFileInputEl.value = "";
});

["dragenter", "dragover"].forEach((eventName) => {
  imageDropzoneEl.addEventListener(eventName, (e) => {
    e.preventDefault();
    imageDropzoneEl.classList.add("dragover");
  });
});

["dragleave", "drop"].forEach((eventName) => {
  imageDropzoneEl.addEventListener(eventName, (e) => {
    e.preventDefault();
    imageDropzoneEl.classList.remove("dragover");
  });
});

imageDropzoneEl.addEventListener("drop", (e) => {
  handleSelectedImage(e.dataTransfer?.files?.[0]);
});

processImageBtn.addEventListener("click", async () => {
  if (!selectedImageFile) return;

  const format = currentFormat;
  const originalBytes = selectedImageFile.size;
  let outputBlob = null;
  let engine = "Nhanh";
  let usedFallback = false;

  processImageBtn.disabled = true;

  try {
    if (ENABLE_BACKEND && currentMode === "backend") {
      try {
        setStatus("Đang xử lý ảnh nâng cao...", "warning", 0);
        const formData = new FormData();
        formData.append("file", selectedImageFile);
        formData.append("format", format);

        const res = await fetch(`${API_URL}/sanitize-file`, {
          method: "POST",
          body: formData,
          signal: AbortSignal.timeout(20000),
        });

        if (!res.ok) {
          let errMsg = `HTTP ${res.status}`;
          try {
            const errJson = await res.json();
            if (errJson?.error) errMsg = errJson.error;
          } catch {
            // giữ nguyên
          }
          throw new Error(errMsg);
        }

        outputBlob = await res.blob();
        engine = "Sharp";
      } catch (err) {
        console.warn("Server xử lý lỗi, chuyển sang chế độ nhanh:", err);
        usedFallback = true;
      }
    }

    if (!outputBlob) {
      setStatus("Đang chuyển đổi ảnh...", "warning", 0);
      outputBlob = await convertFileLocally(selectedImageFile, format);
      engine = usedFallback ? "Nhanh (tự động)" : "Nhanh";
    }

    const dataUrl = await blobToDataUrl(outputBlob);
    const filename = buildDownloadPath(format);
    await chrome.downloads.download({ url: dataUrl, filename, saveAs: false });

    const diff = outputBlob.size - originalBytes;
    const diffLabel =
      originalBytes > 0
        ? diff <= 0
          ? `(-${Math.round((Math.abs(diff) / originalBytes) * 100)}%)`
          : `(+${Math.round((diff / originalBytes) * 100)}%)`
        : "";

    uploadSizeTextEl.textContent = `${formatBytes(originalBytes)} → ${formatBytes(outputBlob.size)} ${diffLabel}`.trim();
    uploadEngineTextEl.textContent = engine;
    uploadStatsEl.classList.remove("hidden");

    setStatus(
      usedFallback
        ? `Đã xử lý & lưu ảnh sạch (${format.toUpperCase()})!`
        : `Đã lưu ảnh sạch (${format.toUpperCase()}) thành công!`,
      "success"
    );
  } catch (err) {
    setStatus(`Lỗi xử lý ảnh: ${err.message}`, "error", 4500);
  } finally {
    processImageBtn.disabled = false;
  }
});

window.addEventListener("unload", () => {
  if (previewObjectUrl) {
    URL.revokeObjectURL(previewObjectUrl);
  }
});
