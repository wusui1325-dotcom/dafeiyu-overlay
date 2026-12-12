import { chromium } from "playwright";
import http from "http";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { FRAMES } from "./timeline.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);

function flag(name, fallback) {
  const i = args.indexOf(name);
  if (i < 0) return fallback;
  return args[i + 1];
}

const scale = Number(flag("--scale", "1"));
const stills = args.includes("--stills");
const only = flag("--frame", "");
const from = Number(flag("--from", "0"));
const to = Number(flag("--to", String(FRAMES)));
const W = Math.round(2560 * scale);
const H = Math.round(1440 * scale);

const STILLS = [180, 360, 420, 490, 600, 660, 780, 960, 1020, 1110, 1200, 1260, 1320, 1380, 1470, 1740];

function mime(file) {
  const ext = path.extname(file);
  return {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".woff2": "font/woff2",
    ".svg": "image/svg+xml",
  }[ext] || "application/octet-stream";
}

function serve() {
  const server = http.createServer((req, res) => {
    const url = decodeURIComponent(req.url.split("?")[0]);
    const rel = url === "/" ? "index.html" : url.replace(/^\/+/, "");
    const fp = path.normalize(path.join(__dirname, rel));
    if (!fp.startsWith(__dirname)) {
      res.writeHead(403);
      res.end();
      return;
    }
    fs.readFile(fp, (err, data) => {
      if (err) {
        res.writeHead(404);
        res.end("missing");
        return;
      }
      res.writeHead(200, { "content-type": mime(fp), "cache-control": "no-store" });
      res.end(data);
    });
  });
  return new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve(server));
  });
}

async function main() {
  const server = await serve();
  const port = server.address().port;
  const browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage", "--force-color-profile=srgb", "--font-render-hinting=none"],
  });
  const page = await browser.newPage({
    viewport: { width: W, height: H },
    deviceScaleFactor: 1,
  });
  page.on("pageerror", (err) => console.error("PAGE", err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") console.error("CONSOLE", msg.text());
  });
  await page.goto(`http://127.0.0.1:${port}/index.html?render=1`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__ready && window.seek);
  await page.evaluate(() => window.__ready);
  const fontsOk = await page.evaluate(() => window.__fontsOk);
  console.log("fonts", fontsOk, "viewport", W, H);

  if (scale !== 1) {
    await page.evaluate((s) => {
      document.body.style.zoom = String(s);
    }, scale);
  }

  const outDir = stills || only !== "" ? path.join(__dirname, "out", "stills") : path.join(__dirname, "frames");
  fs.mkdirSync(outDir, { recursive: true });

  const frames = only !== "" ? [Number(only)] : stills ? STILLS : range(from, to);
  const t0 = Date.now();
  for (let i = 0; i < frames.length; i++) {
    const frame = frames[i];
    await page.evaluate((f) => window.seek(f), frame);
    const name = `f${String(frame).padStart(5, "0")}.${stills || only !== "" ? "png" : "jpg"}`;
    const dest = path.join(outDir, name);
    if (stills || only !== "") {
      await page.screenshot({ path: dest, type: "png", animations: "disabled" });
    } else {
      await page.screenshot({ path: dest, type: "jpeg", quality: 93, animations: "disabled" });
    }
    if (i === 0 || i % 60 === 0 || i === frames.length - 1) {
      const elapsed = (Date.now() - t0) / 1000;
      const rate = (i + 1) / Math.max(elapsed, 0.001);
      const left = (frames.length - i - 1) / rate;
      console.log(`${i + 1}/${frames.length} frame ${frame}  ${rate.toFixed(2)} fps  eta ${left.toFixed(0)}s`);
    }
  }

  await browser.close();
  server.close();
  console.log("done", outDir);
}

function range(a, b) {
  const out = [];
  for (let i = a; i < b; i++) out.push(i);
  return out;
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
