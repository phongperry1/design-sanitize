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
      img.onerror = () => reject(new Error("Không giải mã được dữ liệu ảnh"));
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

async function convertImageToDataUrl(url, format = "png", quality = 0.88) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Không tải được ảnh (HTTP ${response.status})`);
  }

  const blob = await response.blob();
  const { source, width, height, cleanup } = await loadImageSource(blob);

  try {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext("2d");
    const isJpg = format === "jpg" || format === "jpeg";

    if (isJpg) {
      // Nền trắng để tránh vùng trong suốt bị chuyển thành màu đen
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
    }

    ctx.drawImage(source, 0, 0, width, height);

    const mimeType = isJpg ? "image/jpeg" : "image/png";
    // Canvas re-encode tự động chuyển WebP/AVIF sang PNG/JPG và loại bỏ EXIF/ICC metadata
    const dataUrl = isJpg
      ? canvas.toDataURL(mimeType, quality)
      : canvas.toDataURL(mimeType);

    return { dataUrl, width, height, mimeType };
  } finally {
    cleanup();
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message || message.target !== "offscreen" || message.type !== "DS_CONVERT_IMAGE") {
    return;
  }

  convertImageToDataUrl(message.url, message.format, message.quality)
    .then((result) => sendResponse({ ok: true, ...result }))
    .catch((err) => sendResponse({ ok: false, error: err.message }));

  return true;
});
