const { cleanSvgLocally, formatBytes } = window.DesignSanitizeUtils;
const ENABLE_BACKEND = Boolean(window.DS_CONFIG?.ENABLE_BACKEND && window.DS_CONFIG?.API_URL);
const API_URL = ENABLE_BACKEND ? window.DS_CONFIG.API_URL.replace(/\/+$/, "") : "";

function t(key, substitutions, fallback = "") {
  const msg = chrome.i18n.getMessage(key, substitutions);
  return msg || fallback || key;
}

function applyI18n() {
  document.documentElement.lang = chrome.i18n.getUILanguage().startsWith("vi") ? "vi" : "en";
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const val = chrome.i18n.getMessage(el.dataset.i18n);
    if (val) el.textContent = val;
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    const val = chrome.i18n.getMessage(el.dataset.i18nPlaceholder);
    if (val) el.setAttribute("placeholder", val);
  });
}

applyI18n();

const projectEl = document.getElementById("project");
const modeFieldEl = document.getElementById("modeField");
const localFeatureGridEl = document.getElementById("localFeatureGrid");
const settingsQualityEl = document.getElementById("settingsQuality");
const settingsQualityValEl = document.getElementById("settingsQualityVal");
const statusEl = document.getElementById("status");

const svgDropCardEl = document.getElementById("svgDropCard");
const svgInputEl = document.getElementById("svgInput");
const svgOutputEl = document.getElementById("svgOutput");
const svgFileInputEl = document.getElementById("svgFileInput");
const svgBatchBarEl = document.getElementById("svgBatchBar");
const svgBatchHintTextEl = document.getElementById("svgBatchHintText");
const cleanSvgBtnTextEl = document.getElementById("cleanSvgBtnText");
const clearSvgBtn = document.getElementById("clearSvgBtn");
const svgSavedBadgeEl = document.getElementById("svgSavedBadge");
const svgSizeTextEl = document.getElementById("svgSizeText");
const svgEngineTextEl = document.getElementById("svgEngineText");
const svgPreviewImgEl = document.getElementById("svgPreviewImg");
const svgPreviewEmptyEl = document.getElementById("svgPreviewEmpty");
const copySvgBtn = document.getElementById("copySvgBtn");
const downloadSvgBtn = document.getElementById("downloadSvgBtn");

const imageDropzoneEl = document.getElementById("imageDropzone");
const imageFileInputEl = document.getElementById("imageFileInput");
const imageQueueWrapEl = document.getElementById("imageQueueWrap");
const queueTitleTextEl = document.getElementById("queueTitleText");
const imageQueueListEl = document.getElementById("imageQueueList");
const uploadQualityFieldEl = document.getElementById("uploadQualityField");
const uploadQualityEl = document.getElementById("uploadQuality");
const uploadQualityValEl = document.getElementById("uploadQualityVal");
const processImageBtn = document.getElementById("processImageBtn");
const processImageBtnTextEl = document.getElementById("processImageBtnText");
const uploadStatsEl = document.getElementById("uploadStats");
const uploadSizeTextEl = document.getElementById("uploadSizeText");
const uploadEngineTextEl = document.getElementById("uploadEngineText");

let currentMode = "local";
let currentFormat = "png";
let currentQuality = 88;
let currentMaxWidth = 0;
let imageQueue = []; // { id, file, thumbUrl, status, statusText, isError }
let svgBatchFiles = [];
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

function buildDownloadPath(ext, baseName = "") {
  const project = getCleanProject();
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const suffix = Math.random().toString(36).slice(2, 6);
  const safeBase = baseName
    ? baseName.replace(/\.[^.]+$/, "").replace(/[^a-zA-Z0-9-_]/g, "-").slice(0, 36)
    : project;
  return `DesignSanitize/${project}/${safeBase || project}-${timestamp}-${suffix}.${ext}`;
}

function applyModeUI(mode) {
  currentMode = ENABLE_BACKEND && mode === "backend" ? "backend" : "local";
  modeFieldEl.classList.toggle("hidden", !ENABLE_BACKEND);
  localFeatureGridEl.classList.toggle("hidden", ENABLE_BACKEND);
  document.querySelectorAll(".mode-card").forEach((card) => {
    card.classList.toggle("active", card.dataset.mode === currentMode);
  });
}

function applyQualityUI(val) {
  currentQuality = Math.min(100, Math.max(60, Number(val) || 88));
  settingsQualityEl.value = String(currentQuality);
  uploadQualityEl.value = String(currentQuality);
  settingsQualityValEl.textContent = `${currentQuality}%`;
  uploadQualityValEl.textContent = `${currentQuality}%`;
}

function applyMaxWidthUI(val) {
  currentMaxWidth = Number(val) || 0;
  document.querySelectorAll("[data-resize-group] .chip-btn").forEach((btn) => {
    btn.classList.toggle("active", Number(btn.dataset.width) === currentMaxWidth);
  });
}

function applyFormatUI(format) {
  currentFormat = format === "jpg" || format === "webp" ? format : "png";
  document.querySelectorAll(".format-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.format === currentFormat);
  });
  uploadQualityFieldEl.classList.toggle("hidden", currentFormat === "png");
}

function blobToDataUrl(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(reader.result);
    reader.onerror = () => reject(new Error("Could not read file data"));
    reader.readAsDataURL(blob);
  });
}

function computeTargetDimensions(srcWidth, srcHeight, maxWidth) {
  const targetMax = Number(maxWidth) || 0;
  if (targetMax <= 0 || srcWidth <= targetMax) {
    return { width: srcWidth, height: srcHeight };
  }
  const scale = targetMax / srcWidth;
  return {
    width: Math.max(1, Math.round(srcWidth * scale)),
    height: Math.max(1, Math.round(srcHeight * scale)),
  };
}

async function convertFileLocally(file, format, qualityPct, maxWidth) {
  let source;
  let srcWidth;
  let srcHeight;
  let cleanup;

  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    source = bitmap;
    srcWidth = bitmap.width;
    srcHeight = bitmap.height;
    cleanup = () => bitmap.close();
  } catch {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error("Decode failed"));
      img.src = objectUrl;
    });
    source = img;
    srcWidth = img.naturalWidth || 1024;
    srcHeight = img.naturalHeight || 1024;
    cleanup = () => URL.revokeObjectURL(objectUrl);
  }

  try {
    const { width, height } = computeTargetDimensions(srcWidth, srcHeight, maxWidth);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    const mimeType = format === "jpg" ? "image/jpeg" : format === "webp" ? "image/webp" : "image/png";
    const quality = Math.min(1, Math.max(0.6, qualityPct / 100));

    if (format === "jpg") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
    }

    ctx.drawImage(source, 0, 0, width, height);
    return await new Promise((resolve, reject) => {
      canvas.toBlob(
        (result) => (result ? resolve(result) : reject(new Error("Export failed"))),
        mimeType,
        format === "png" ? undefined : quality
      );
    });
  } finally {
    cleanup();
  }
}

// Tabs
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

// Mode / Format / Quality / Resize listeners
document.querySelectorAll(".mode-card").forEach((card) => {
  card.addEventListener("click", () => applyModeUI(card.dataset.mode));
});

document.querySelectorAll(".format-btn").forEach((btn) => {
  btn.addEventListener("click", () => applyFormatUI(btn.dataset.format));
});

[settingsQualityEl, uploadQualityEl].forEach((slider) => {
  slider.addEventListener("input", () => {
    applyQualityUI(slider.value);
    chrome.storage.local.set({ quality: currentQuality });
  });
});

document.querySelectorAll("[data-resize-group] .chip-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    applyMaxWidthUI(btn.dataset.width);
    chrome.storage.local.set({ maxWidth: currentMaxWidth });
  });
});

// Load saved settings
chrome.storage.local.get(["project", "mode", "quality", "maxWidth"], (data) => {
  projectEl.value = data.project || "default-project";
  applyModeUI(data.mode || "local");
  applyQualityUI(data.quality ?? 88);
  applyMaxWidthUI(data.maxWidth ?? 0);
  applyFormatUI("png");
});

// Save settings
document.getElementById("saveBtn").addEventListener("click", () => {
  const settings = {
    project: getCleanProject(),
    mode: currentMode,
    quality: currentQuality,
    maxWidth: currentMaxWidth,
  };
  projectEl.value = settings.project;
  applyModeUI(settings.mode);
  chrome.storage.local.set(settings, () => {
    setStatus(t("savedSettingsMsg", undefined, "Settings saved!"));
  });
});

// ================= SVG (Single + Batch) =================
function syncSvgClearButton() {
  clearSvgBtn.classList.toggle("hidden", !svgInputEl.value.trim());
}

function resetSvgOutput() {
  svgOutputEl.value = "";
  copySvgBtn.disabled = true;
  downloadSvgBtn.disabled = true;
  svgSavedBadgeEl.classList.add("hidden");
  svgEngineTextEl.classList.add("hidden");
  svgSizeTextEl.textContent = t("svgNotProcessed", undefined, "Not processed yet");
  svgPreviewImgEl.src = "";
  svgPreviewImgEl.classList.add("hidden");
  svgPreviewEmptyEl.classList.remove("hidden");
}

function updateSvgBatchUI() {
  const count = svgBatchFiles.length;
  svgBatchBarEl.classList.toggle("hidden", count === 0);
  if (count > 0) {
    svgBatchHintTextEl.textContent = t("svgBatchHint", [String(count)], `${count} SVG files queued`);
    cleanSvgBtnTextEl.textContent = t("svgBatchCleanBtn", [String(count)], `Clean & download all (${count} SVG)`);
  } else {
    cleanSvgBtnTextEl.textContent = t("svgCleanBtn", undefined, "Clean & optimize SVG");
  }
}

async function optimizeSvgCode(rawSvg) {
  let cleaned = "";
  let engine = t("engineLocal", undefined, "Local");

  if (ENABLE_BACKEND && currentMode === "backend") {
    try {
      const res = await fetch(`${API_URL}/sanitize-svg`, {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: rawSvg,
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      cleaned = await res.text();
      engine = t("enginePro", undefined, "SVGO");
    } catch {
      // Fallback sang local
    }
  }

  if (!cleaned) {
    cleaned = cleanSvgLocally(rawSvg);
  }
  return { cleaned, engine };
}

async function handleSvgFiles(fileList) {
  const files = Array.from(fileList || []).filter(
    (f) => f.name.toLowerCase().endsWith(".svg") || f.type === "image/svg+xml"
  );
  if (files.length === 0) {
    setStatus(t("svgDropError", undefined, "Please drop valid .svg files!"), "error");
    return;
  }

  if (files.length === 1) {
    svgBatchFiles = [];
    updateSvgBatchUI();
    svgInputEl.value = await files[0].text();
    syncSvgClearButton();
    setStatus(t("loadedFileMsg", [files[0].name, formatBytes(files[0].size)]));
  } else {
    svgBatchFiles = files;
    updateSvgBatchUI();
  }
}

svgInputEl.addEventListener("input", () => {
  syncSvgClearButton();
  if (svgBatchFiles.length > 0 && svgInputEl.value.trim()) {
    svgBatchFiles = [];
    updateSvgBatchUI();
  }
});

clearSvgBtn.addEventListener("click", () => {
  svgInputEl.value = "";
  syncSvgClearButton();
  resetSvgOutput();
  setStatus("");
});

document.getElementById("clearSvgBatchBtn").addEventListener("click", () => {
  svgBatchFiles = [];
  updateSvgBatchUI();
});

document.getElementById("pickSvgBtn").addEventListener("click", () => svgFileInputEl.click());
svgFileInputEl.addEventListener("change", async () => {
  await handleSvgFiles(svgFileInputEl.files);
  svgFileInputEl.value = "";
});

["dragenter", "dragover"].forEach((ev) => {
  svgDropCardEl.addEventListener(ev, (e) => {
    e.preventDefault();
    svgDropCardEl.classList.add("dragover");
  });
});

["dragleave", "drop"].forEach((ev) => {
  svgDropCardEl.addEventListener(ev, (e) => {
    e.preventDefault();
    svgDropCardEl.classList.remove("dragover");
  });
});

svgDropCardEl.addEventListener("drop", async (e) => {
  await handleSvgFiles(e.dataTransfer?.files);
});

document.getElementById("cleanSvgBtn").addEventListener("click", async () => {
  // Batch SVG mode
  if (svgBatchFiles.length > 0) {
    let okCount = 0;
    let totalBefore = 0;
    let totalAfter = 0;
    const total = svgBatchFiles.length;
    let lastCleaned = "";
    let lastEngine = t("engineLocal", undefined, "Local");

    for (let i = 0; i < total; i++) {
      const file = svgBatchFiles[i];
      setStatus(t("processingProgress", [String(i + 1), String(total)]), "warning", 0);
      try {
        const raw = await file.text();
        totalBefore += new Blob([raw]).size;
        const { cleaned, engine } = await optimizeSvgCode(raw);
        totalAfter += new Blob([cleaned]).size;
        lastCleaned = cleaned;
        lastEngine = engine;
        const dataUrl = await blobToDataUrl(new Blob([cleaned], { type: "image/svg+xml" }));
        await chrome.downloads.download({
          url: dataUrl,
          filename: buildDownloadPath("svg", file.name),
          saveAs: false,
        });
        okCount++;
      } catch (err) {
        console.warn("SVG batch item failed:", file.name, err);
      }
    }

    if (lastCleaned) {
      const savedPct = totalBefore > 0 ? Math.max(0, Math.round((1 - totalAfter / totalBefore) * 100)) : 0;
      svgOutputEl.value = lastCleaned;
      copySvgBtn.disabled = false;
      downloadSvgBtn.disabled = false;
      svgPreviewImgEl.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(lastCleaned)}`;
      svgPreviewImgEl.classList.remove("hidden");
      svgPreviewEmptyEl.classList.add("hidden");
      svgSizeTextEl.textContent = `${formatBytes(totalBefore)} → ${formatBytes(totalAfter)}`;
      svgSavedBadgeEl.textContent = `-${savedPct}%`;
      svgSavedBadgeEl.classList.remove("hidden");
      svgEngineTextEl.textContent = lastEngine;
      svgEngineTextEl.classList.remove("hidden");
    }

    svgBatchFiles = [];
    updateSvgBatchUI();
    setStatus(t("svgBatchDone", [String(okCount), String(total)]), okCount === total ? "success" : "warning");
    return;
  }

  // Single SVG mode
  const rawSvg = svgInputEl.value.trim();
  if (!rawSvg) {
    setStatus(t("svgEmptyWarn", undefined, "Please paste SVG code"), "warning");
    return;
  }

  try {
    const originalBytes = new Blob([rawSvg]).size;
    const { cleaned, engine } = await optimizeSvgCode(rawSvg);
    const cleanedBytes = new Blob([cleaned]).size;
    const savedPct = originalBytes > 0 ? Math.max(0, Math.round((1 - cleanedBytes / originalBytes) * 100)) : 0;

    svgOutputEl.value = cleaned;
    copySvgBtn.disabled = false;
    downloadSvgBtn.disabled = false;

    svgPreviewImgEl.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(cleaned)}`;
    svgPreviewImgEl.classList.remove("hidden");
    svgPreviewEmptyEl.classList.add("hidden");

    svgSizeTextEl.textContent = `${formatBytes(originalBytes)} → ${formatBytes(cleanedBytes)}`;
    svgSavedBadgeEl.textContent = `-${savedPct}%`;
    svgSavedBadgeEl.classList.remove("hidden");
    svgEngineTextEl.textContent = engine;
    svgEngineTextEl.classList.remove("hidden");

    setStatus(t("svgCleanSuccess", undefined, "SVG cleaned successfully!"));
  } catch (err) {
    setStatus(err.message, "error", 4500);
  }
});

copySvgBtn.addEventListener("click", async () => {
  if (!svgOutputEl.value) return;
  try {
    await navigator.clipboard.writeText(svgOutputEl.value);
  } catch {
    svgOutputEl.select();
    document.execCommand("copy");
  }
  setStatus(t("svgCopied", undefined, "Copied!"));
});

downloadSvgBtn.addEventListener("click", async () => {
  if (!svgOutputEl.value) return;
  const dataUrl = await blobToDataUrl(new Blob([svgOutputEl.value], { type: "image/svg+xml" }));
  chrome.downloads.download({
    url: dataUrl,
    filename: buildDownloadPath("svg"),
    saveAs: false,
  });
  setStatus(t("svgSaved", undefined, "Saved!"));
});

// ================= Image Batch Queue =================
function renderImageQueue() {
  const count = imageQueue.length;
  imageQueueWrapEl.classList.toggle("hidden", count === 0);
  processImageBtn.disabled = count === 0;

  if (count === 0) {
    processImageBtnTextEl.textContent = t("processImagesBtn", undefined, "Convert & download clean images");
    imageQueueListEl.innerHTML = "";
    return;
  }

  queueTitleTextEl.textContent = t("queueTitle", [String(count)], `${count} file(s) queued`);
  processImageBtnTextEl.textContent = count > 1
    ? t("processBatchBtn", [String(count)], `Process & download all (${count})`)
    : t("processImagesBtn", undefined, "Convert & download clean images");

  imageQueueListEl.innerHTML = "";
  for (const item of imageQueue) {
    const row = document.createElement("div");
    row.className = "queue-item";

    const thumb = document.createElement("img");
    thumb.className = "queue-thumb";
    thumb.src = item.thumbUrl;
    thumb.alt = "";

    const info = document.createElement("div");
    info.className = "queue-info";

    const name = document.createElement("span");
    name.className = "queue-name";
    name.textContent = item.file.name;

    const meta = document.createElement("span");
    meta.className = "queue-meta";
    meta.textContent = `${(item.file.type.split("/")[1] || "img").toUpperCase()} • ${formatBytes(item.file.size)}`;

    info.appendChild(name);
    info.appendChild(meta);
    row.appendChild(thumb);
    row.appendChild(info);

    if (item.statusText) {
      const state = document.createElement("span");
      state.className = `queue-state${item.isError ? " err" : ""}`;
      state.textContent = item.statusText;
      row.appendChild(state);
    }

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "queue-remove";
    removeBtn.textContent = "×";
    removeBtn.addEventListener("click", () => {
      URL.revokeObjectURL(item.thumbUrl);
      imageQueue = imageQueue.filter((q) => q.id !== item.id);
      renderImageQueue();
    });
    row.appendChild(removeBtn);

    imageQueueListEl.appendChild(row);
  }
}

function addImageFiles(fileList) {
  const incoming = Array.from(fileList || []).filter((f) => f.type.startsWith("image/"));
  if (incoming.length === 0) {
    setStatus(t("imageTypeError", undefined, "Please select valid image files!"), "error");
    return;
  }

  for (const file of incoming) {
    imageQueue.push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      file,
      thumbUrl: URL.createObjectURL(file),
      statusText: "",
      isError: false,
    });
  }
  uploadStatsEl.classList.add("hidden");
  renderImageQueue();
}

imageDropzoneEl.addEventListener("click", () => imageFileInputEl.click());
imageDropzoneEl.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    imageFileInputEl.click();
  }
});

imageFileInputEl.addEventListener("change", () => {
  addImageFiles(imageFileInputEl.files);
  imageFileInputEl.value = "";
});

["dragenter", "dragover"].forEach((ev) => {
  imageDropzoneEl.addEventListener(ev, (e) => {
    e.preventDefault();
    imageDropzoneEl.classList.add("dragover");
  });
});

["dragleave", "drop"].forEach((ev) => {
  imageDropzoneEl.addEventListener(ev, (e) => {
    e.preventDefault();
    imageDropzoneEl.classList.remove("dragover");
  });
});

imageDropzoneEl.addEventListener("drop", (e) => addImageFiles(e.dataTransfer?.files));

document.getElementById("clearImageQueueBtn").addEventListener("click", () => {
  for (const item of imageQueue) URL.revokeObjectURL(item.thumbUrl);
  imageQueue = [];
  uploadStatsEl.classList.add("hidden");
  renderImageQueue();
});

processImageBtn.addEventListener("click", async () => {
  if (imageQueue.length === 0) return;

  const total = imageQueue.length;
  let okCount = 0;
  let totalBefore = 0;
  let totalAfter = 0;
  let engineLabel = t("engineLocal", undefined, "Local");

  processImageBtn.disabled = true;

  try {
    for (let i = 0; i < total; i++) {
      const item = imageQueue[i];
      totalBefore += item.file.size;
      setStatus(t("processingProgress", [String(i + 1), String(total)]), "warning", 0);

      try {
        let outputBlob = null;

        if (ENABLE_BACKEND && currentMode === "backend" && currentFormat !== "webp" && currentMaxWidth === 0) {
          try {
            const formData = new FormData();
            formData.append("file", item.file);
            formData.append("format", currentFormat);
            const res = await fetch(`${API_URL}/sanitize-file`, {
              method: "POST",
              body: formData,
              signal: AbortSignal.timeout(20000),
            });
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            outputBlob = await res.blob();
            engineLabel = t("engineSharp", undefined, "Sharp");
          } catch {
            // fallback local
          }
        }

        if (!outputBlob) {
          outputBlob = await convertFileLocally(item.file, currentFormat, currentQuality, currentMaxWidth);
        }

        totalAfter += outputBlob.size;
        const dataUrl = await blobToDataUrl(outputBlob);
        await chrome.downloads.download({
          url: dataUrl,
          filename: buildDownloadPath(currentFormat, item.file.name),
          saveAs: false,
        });

        const diff = outputBlob.size - item.file.size;
        const pct = item.file.size > 0
          ? diff <= 0
            ? `-${Math.round((Math.abs(diff) / item.file.size) * 100)}%`
            : `+${Math.round((diff / item.file.size) * 100)}%`
          : "✓";
        item.statusText = `✓ ${pct}`;
        item.isError = false;
        okCount++;
      } catch (err) {
        item.statusText = "✕";
        item.isError = true;
        console.warn("Image item failed:", item.file.name, err);
      }
      renderImageQueue();
    }

    const totalDiff = totalAfter - totalBefore;
    const totalPct = totalBefore > 0
      ? totalDiff <= 0
        ? `(-${Math.round((Math.abs(totalDiff) / totalBefore) * 100)}%)`
        : `(+${Math.round((totalDiff / totalBefore) * 100)}%)`
      : "";

    uploadSizeTextEl.textContent = `${formatBytes(totalBefore)} → ${formatBytes(totalAfter)} ${totalPct}`.trim();
    uploadEngineTextEl.textContent = engineLabel;
    uploadStatsEl.classList.remove("hidden");

    setStatus(
      t("batchDoneMsg", [String(okCount), String(total), currentFormat.toUpperCase()]),
      okCount === total ? "success" : "warning"
    );
  } finally {
    processImageBtn.disabled = imageQueue.length === 0;
  }
});

window.addEventListener("unload", () => {
  for (const item of imageQueue) URL.revokeObjectURL(item.thumbUrl);
});
