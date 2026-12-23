const { spawn } = require("node:child_process");
const path = require("node:path");
const assert = require("node:assert/strict");
const sharp = require("sharp");

async function waitForServer(child, port) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Backend startup timeout")), 10_000);
    child.stdout.on("data", (chunk) => {
      if (chunk.toString().includes(`port ${port}`)) {
        clearTimeout(timer);
        resolve();
      }
    });
    child.stderr.on("data", (chunk) => process.stderr.write(chunk));
    child.on("exit", (code) => {
      clearTimeout(timer);
      reject(new Error(`Backend exited early with code ${code}`));
    });
  });
}

async function run() {
  const port = 3499;
  const serverPath = path.join(__dirname, "..", "src", "server.js");
  const child = spawn(process.execPath, [serverPath], {
    env: { ...process.env, PORT: String(port), RATE_LIMIT_MAX: "50" },
    stdio: ["ignore", "pipe", "pipe"],
  });

  await waitForServer(child, port);
  const base = `http://127.0.0.1:${port}`;

  try {
    // 1. Health endpoint
    const healthRes = await fetch(`${base}/health`);
    assert.equal(healthRes.status, 200);
    const health = await healthRes.json();
    assert.equal(health.status, "ok");
    console.log("PASS: GET /health");

    // 2. Security headers
    assert.equal(healthRes.headers.get("x-powered-by"), null);
    console.log("PASS: x-powered-by disabled");

    // 3. SSRF protections
    for (const [label, url, expectedStatus] of [
      ["localhost", `http://localhost:${port}/health`, 403],
      ["AWS metadata", "http://169.254.169.254/latest/meta-data/", 403],
      ["IPv4-mapped IPv6", `http://[::ffff:127.0.0.1]:${port}/health`, 403],
      ["file protocol", "file:///etc/passwd", 400],
      ["invalid URL", "not-a-url", 400],
    ]) {
      const res = await fetch(`${base}/api/sanitize-url`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      assert.equal(res.status, expectedStatus, `SSRF check failed for ${label}`);
      console.log(`PASS: SSRF blocked (${label} -> ${res.status})`);
    }

    // 4. SVG optimization
    const svgRes = await fetch(`${base}/api/sanitize-svg`, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24"><!-- note --><rect width="10" height="10"/></svg>',
    });
    assert.equal(svgRes.status, 200);
    const svgOut = await svgRes.text();
    assert.ok(svgOut.includes("<svg") && !svgOut.includes("note") && !svgOut.includes('width="24"'));
    console.log("PASS: POST /api/sanitize-svg");

    // 5. Invalid SVG rejected
    const badSvgRes = await fetch(`${base}/api/sanitize-svg`, {
      method: "POST",
      headers: { "Content-Type": "text/plain" },
      body: "<div>not svg</div>",
    });
    assert.equal(badSvgRes.status, 400);
    console.log("PASS: Invalid SVG rejected");

    // 6. File upload PNG -> JPG conversion
    const pngBuffer = await sharp({
      create: { width: 32, height: 32, channels: 4, background: { r: 59, g: 130, b: 246, alpha: 0.5 } },
    })
      .png()
      .toBuffer();

    const form = new FormData();
    form.append("file", new Blob([pngBuffer], { type: "image/png" }), "test.png");
    form.append("format", "jpg");
    const uploadRes = await fetch(`${base}/api/sanitize-file`, { method: "POST", body: form });
    assert.equal(uploadRes.status, 200);
    assert.match(uploadRes.headers.get("content-type") || "", /image\/jpeg/);
    const jpgBuffer = Buffer.from(await uploadRes.arrayBuffer());
    assert.equal(jpgBuffer[0], 0xff);
    assert.equal(jpgBuffer[1], 0xd8);
    assert.equal(jpgBuffer[2], 0xff);
    console.log("PASS: POST /api/sanitize-file (PNG -> JPG)");

    // 7. Missing file returns 400
    const emptyUpload = await fetch(`${base}/api/sanitize-file`, { method: "POST", body: new FormData() });
    assert.equal(emptyUpload.status, 400);
    console.log("PASS: Empty upload returns 400");

    console.log("ALL SMOKE TESTS PASSED!");
  } finally {
    child.kill("SIGTERM");
  }
}

run().catch((err) => {
  console.error("SMOKE TEST FAILED:", err);
  process.exit(1);
});
