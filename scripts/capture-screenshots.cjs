const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const browserCandidates = [
  process.env.PLAYWRIGHT_EXECUTABLE_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
].filter(Boolean);

async function main() {
  const executablePath = browserCandidates.find((candidate) => fs.existsSync(candidate));
  const outDir = path.resolve("docs", "screenshots");
  fs.mkdirSync(outDir, { recursive: true });

  const browser = await chromium.launch({ headless: true, executablePath });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 }, deviceScaleFactor: 1 });

  await page.goto("http://127.0.0.1:3000", { waitUntil: "networkidle", timeout: 60000 });
  await page.screenshot({ path: path.join(outDir, "command-center.png"), fullPage: true });

  await page.getByRole("button", { name: "Operations Map" }).click();
  await page.waitForTimeout(2500);
  await page.getByText("Open live CCTV").first().click();
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(outDir, "operations-map-cctv.png"), fullPage: true });

  await browser.close();
  console.log(JSON.stringify({ outDir, files: fs.readdirSync(outDir) }, null, 2));
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
