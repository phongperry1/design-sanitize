async function loadImageSource(blob) {
  try {
    const bitmap = await createImageBitmap(blob, {
      imageOrientation: "from-image",
    });
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      cleanup: () => bitmap.close(),
    };
  } catch {
    // Fallback cho SVG hoặc định dạng createImageBitmap chưa hỗ trợ
    const objectUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.decoding = "sync";

    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error("Could not decode image data"));
      img.src = objectUrl;
    });

    const width = img.naturalWidth || 1024;
    const height = img.naturalHeight || 1024;

    return {
      source: img,
      width,
      height,
      cleanup: () => URL.revokeObjectURL(objectUrl),
    };
  }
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

function normalizeFormat(raw) {
  if (raw === "jpg" || raw === "jpeg") return "jpg";
  if (raw === "webp") return "webp";
  return "png";
}

function getMimeType(format) {
  if (format === "jpg") return "image/jpeg";
  if (format === "webp") return "image/webp";
  return "image/png";
}

async function convertImageToDataUrl(url, rawFormat = "png", rawQuality = 0.88, maxWidth = 0) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Could not fetch image (HTTP ${response.status})`);
  }

  const blob = await response.blob();
  const { source, width: srcWidth, height: srcHeight, cleanup } = await loadImageSource(blob);

  try {
    const { width, height } = computeTargetDimensions(srcWidth, srcHeight, maxWidth);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    const format = normalizeFormat(rawFormat);
    const mimeType = getMimeType(format);
    const quality = Math.min(1, Math.max(0.6, Number(rawQuality) || 0.88));

    if (format === "jpg") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
    }

    ctx.drawImage(source, 0, 0, width, height);

    const dataUrl = format === "png"
      ? canvas.toDataURL(mimeType)
      : canvas.toDataURL(mimeType, quality);

    return { dataUrl, width, height, mimeType };
  } finally {
    cleanup();
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || message.target !== "offscreen" || message.type !== "DS_CONVERT_IMAGE") {
    return;
  }

  convertImageToDataUrl(message.url, message.format, message.quality, message.maxWidth)
    .then((result) => sendResponse({ ok: true, ...result }))
    .catch((err) => sendResponse({ ok: false, error: err.message }));

  return true;
});
