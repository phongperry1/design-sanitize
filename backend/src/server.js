const express = require("express");
const cors = require("cors");
const multer = require("multer");
const sharp = require("sharp");
const { optimize } = require("svgo");
const dns = require("node:dns").promises;
const net = require("node:net");

const app = express();

const MAX_FILE_BYTES = 15 * 1024 * 1024; // 15MB
const MAX_REDIRECTS = 3;
const FETCH_TIMEOUT_MS = 15_000;
const CORS_ORIGIN = process.env.CORS_ORIGIN || "*";
const RATE_LIMIT_WINDOW_MS = 60_000;
const RATE_LIMIT_MAX = Number(process.env.RATE_LIMIT_MAX) || 60;

app.set("trust proxy", 1);
app.disable("x-powered-by");
app.use(cors({ origin: CORS_ORIGIN }));
app.use(express.json({ limit: "2mb" }));

// Rate limiter gọn nhẹ trong RAM (bỏ qua /health)
const rateBuckets = new Map();
app.use((req, res, next) => {
  if (req.path === "/health") return next();
  const key = req.ip || "unknown";
  const now = Date.now();
  let bucket = rateBuckets.get(key);

  if (!bucket || now - bucket.start > RATE_LIMIT_WINDOW_MS) {
    bucket = { start: now, count: 0 };
    rateBuckets.set(key, bucket);
  }

  bucket.count += 1;
  if (bucket.count > RATE_LIMIT_MAX) {
    const retryAfterSec = Math.ceil((bucket.start + RATE_LIMIT_WINDOW_MS - now) / 1000);
    res.setHeader("Retry-After", String(Math.max(1, retryAfterSec)));
    return res.status(429).json({ error: "Quá nhiều yêu cầu, vui lòng thử lại sau." });
  }
  next();
});

// Dọn bộ nhớ rate limiter định kỳ để tránh rò rỉ RAM
setInterval(() => {
  const now = Date.now();
  for (const [key, bucket] of rateBuckets.entries()) {
    if (now - bucket.start > RATE_LIMIT_WINDOW_MS) {
      rateBuckets.delete(key);
    }
  }
}, RATE_LIMIT_WINDOW_MS).unref();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_BYTES },
});

function createHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

function ipv4ToInt(ip) {
  const parts = ip.split(".").map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
    return null;
  }
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
}

function isInIpv4Cidr(ipInt, baseIp, prefixLength) {
  const baseInt = ipv4ToInt(baseIp);
  if (baseInt === null) return false;
  const mask = prefixLength === 0 ? 0 : (0xffffffff << (32 - prefixLength)) >>> 0;
  return (ipInt & mask) === (baseInt & mask);
}

const BLOCKED_IPV4_CIDRS = [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 4],
  ["240.0.0.0", 4],
];

function isPrivateIp(rawIp) {
  const ip = rawIp.trim().toLowerCase();
  const version = net.isIP(ip);

  if (version === 4) {
    const ipInt = ipv4ToInt(ip);
    if (ipInt === null) return true;
    return BLOCKED_IPV4_CIDRS.some(([base, prefix]) => isInIpv4Cidr(ipInt, base, prefix));
  }

  if (version === 6) {
    if (ip === "::" || ip === "::1") return true;

    // Handle IPv4-mapped IPv6 addresses like ::ffff:127.0.0.1
    if (ip.startsWith("::ffff:")) {
      const mapped = ip.slice(7);
      if (net.isIP(mapped) === 4) {
        return isPrivateIp(mapped);
      }
      // Hex form like ::ffff:7f00:1
      const hexParts = mapped.split(":");
      if (hexParts.length === 2) {
        const hi = parseInt(hexParts[0], 16);
        const lo = parseInt(hexParts[1], 16);
        if (Number.isFinite(hi) && Number.isFinite(lo)) {
          const v4 = `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
          return isPrivateIp(v4);
        }
      }
      return true;
    }

    // fc00::/7 (unique local), fe80::/10 (link-local), ff00::/8 (multicast)
    const firstHextet = parseInt(ip.split(":")[0] || "0", 16);
    if ((firstHextet & 0xfe00) === 0xfc00) return true;
    if ((firstHextet & 0xffc0) === 0xfe80) return true;
    if ((firstHextet & 0xff00) === 0xff00) return true;
    return false;
  }

  return true;
}

async function validateRemoteUrl(rawUrl) {
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw createHttpError(400, "URL ảnh không hợp lệ");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw createHttpError(400, "Chỉ hỗ trợ URL giao thức http:// hoặc https://");
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (
    !hostname ||
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal")
  ) {
    throw createHttpError(403, "Không được phép truy cập địa chỉ nội bộ");
  }

  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) {
      throw createHttpError(403, "Không được phép truy cập IP nội bộ hoặc private");
    }
    return parsed;
  }

  let addresses;
  try {
    addresses = await dns.lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw createHttpError(400, "Không phân giải được tên miền của URL ảnh");
  }

  if (!addresses.length || addresses.some((entry) => isPrivateIp(entry.address))) {
    throw createHttpError(403, "Tên miền trỏ tới địa chỉ IP nội bộ bị chặn");
  }

  return parsed;
}

async function readResponseBufferWithLimit(response, maxBytes) {
  const contentLengthHeader = response.headers.get("content-length");
  if (contentLengthHeader) {
    const declaredSize = Number(contentLengthHeader);
    if (Number.isFinite(declaredSize) && declaredSize > maxBytes) {
      throw createHttpError(413, `Ảnh gốc vượt quá giới hạn ${maxBytes / (1024 * 1024)}MB`);
    }
  }

  if (!response.body) {
    const fallback = Buffer.from(await response.arrayBuffer());
    if (fallback.length > maxBytes) {
      throw createHttpError(413, `Ảnh gốc vượt quá giới hạn ${maxBytes / (1024 * 1024)}MB`);
    }
    return fallback;
  }

  const reader = response.body.getReader();
  const chunks = [];
  let total = 0;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel();
      throw createHttpError(413, `Ảnh gốc vượt quá giới hạn ${maxBytes / (1024 * 1024)}MB`);
    }
    chunks.push(Buffer.from(value));
  }

  return Buffer.concat(chunks, total);
}

async function fetchSafeImage(initialUrl) {
  let currentUrl = initialUrl;

  for (let attempt = 0; attempt <= MAX_REDIRECTS; attempt++) {
    const validatedUrl = await validateRemoteUrl(currentUrl);
    const response = await fetch(validatedUrl.toString(), {
      redirect: "manual",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: {
        "User-Agent": "DesignSanitize/1.0",
      },
    });

    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      if (!location || attempt === MAX_REDIRECTS) {
        throw createHttpError(400, "Quá nhiều chuyển hướng khi tải ảnh");
      }
      currentUrl = new URL(location, validatedUrl).toString();
      continue;
    }

    if (!response.ok) {
      throw createHttpError(400, `Không tải được ảnh gốc (HTTP ${response.status})`);
    }

    return readResponseBufferWithLimit(response, MAX_FILE_BYTES);
  }

  throw createHttpError(400, "Không tải được ảnh gốc");
}

async function sanitizeImageBuffer(inputBuffer, format) {
  const isJpg = format === "jpg" || format === "jpeg";
  let pipeline = sharp(inputBuffer).rotate();

  if (isJpg) {
    return {
      contentType: "image/jpeg",
      output: await pipeline
        .flatten({ background: { r: 255, g: 255, b: 255 } })
        .jpeg({ quality: 88 })
        .toBuffer(),
    };
  }

  return {
    contentType: "image/png",
    output: await pipeline.png({ compressionLevel: 8 }).toBuffer(),
  };
}

app.get("/health", (req, res) => {
  res.json({ status: "ok", service: "designsanitize-backend" });
});

app.post("/api/sanitize-url", async (req, res) => {
  try {
    const { url, format = "png" } = req.body || {};
    if (!url || typeof url !== "string") {
      return res.status(400).json({ error: "Thiếu URL ảnh" });
    }

    const inputBuffer = await fetchSafeImage(url);
    const { contentType, output } = await sanitizeImageBuffer(inputBuffer, format);

    res.setHeader("Content-Type", contentType);
    res.send(output);
  } catch (err) {
    const status = err.status || (err.name === "TimeoutError" ? 504 : 500);
    res.status(status).json({ error: err.message });
  }
});

app.post(
  "/api/sanitize-svg",
  express.text({ type: "*/*", limit: "5mb" }),
  (req, res) => {
    try {
      const svgCode = typeof req.body === "string" ? req.body : "";
      if (!svgCode.includes("<svg")) {
        return res.status(400).json({ error: "Mã SVG không hợp lệ" });
      }

      const result = optimize(svgCode, {
        multipass: true,
        plugins: ["preset-default", "removeDimensions"],
      });

      res.setHeader("Content-Type", "image/svg+xml");
      res.send(result.data);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  }
);

app.post("/api/sanitize-file", upload.single("file"), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ error: "Thiếu file upload" });
    }

    const format = req.body && (req.body.format === "jpg" || req.body.format === "jpeg")
      ? "jpg"
      : "png";
    const { contentType, output } = await sanitizeImageBuffer(req.file.buffer, format);

    res.setHeader("Content-Type", contentType);
    res.send(output);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

app.use((err, req, res, next) => {
  if (err && err.code === "LIMIT_FILE_SIZE") {
    return res.status(413).json({ error: "File upload vượt quá giới hạn 15MB" });
  }
  if (err && err.type === "entity.too.large") {
    return res.status(413).json({ error: "Dữ liệu gửi lên vượt quá giới hạn cho phép" });
  }
  next(err);
});

const PORT = process.env.PORT || 3000;
const server = app.listen(PORT, () =>
  console.log(`DesignSanitize Backend running on port ${PORT}`)
);

function shutdown(signal) {
  console.log(`Received ${signal}, shutting down gracefully...`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
