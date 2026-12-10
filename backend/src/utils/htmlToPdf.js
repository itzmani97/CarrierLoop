import fs from "fs";
import path from "path";
import os from "os";
import { execFile } from "child_process";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

function findBrowserPath() {
  const possiblePaths = [
    // Edge on Windows
    "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
    "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
    // Chrome on Windows
    "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
    "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    // Linux / Mac
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge"
  ];

  for (const p of possiblePaths) {
    if (fs.existsSync(p)) return p;
  }
  return null;
}

export async function convertHtmlToPdf(html) {
  const browserPath = findBrowserPath();
  if (!browserPath) {
    throw new Error("No Chromium/Edge browser found for PDF generation");
  }

  const tmpId = `${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
  const tmpHtml = path.join(os.tmpdir(), `soa_${tmpId}.html`);
  const tmpPdf = path.join(os.tmpdir(), `soa_${tmpId}.pdf`);
  const tmpDir = path.join(os.tmpdir(), `browser_tmp_${tmpId}`);

  await fs.promises.writeFile(tmpHtml, html, "utf8");

  try {
    await execFileAsync(browserPath, [
      "--headless=new",
      "--disable-gpu",
      `--user-data-dir=${tmpDir}`,
      "--no-pdf-header-footer",
      `--print-to-pdf=${tmpPdf}`,
      `file:///${tmpHtml.replace(/\\/g, "/")}`
    ], { timeout: 20000 });

    const pdfBuffer = await fs.promises.readFile(tmpPdf);
    return pdfBuffer;
  } finally {
    try { await fs.promises.unlink(tmpHtml); } catch (e) {}
    try { await fs.promises.unlink(tmpPdf); } catch (e) {}
    try { await fs.promises.rm(tmpDir, { recursive: true, force: true }); } catch (e) {}
  }
}
