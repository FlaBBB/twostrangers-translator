// Renders the 1280x640 GitHub social preview from the committed HTML source.
import { chromium } from "@playwright/test";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

const executablePath = `${process.env.HOME}/.cache/ms-playwright/chromium-1234/chrome-linux64/chrome`;
const browser = await chromium.launch({ executablePath, headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 640 }, deviceScaleFactor: 1 });
  await page.goto(pathToFileURL(resolve("design/social-preview.html")).href);
  await page.waitForFunction(() => [...document.images].every((img) => img.complete));
  await page.screenshot({ path: "design/github-social-preview.png" });
  console.log("wrote design/github-social-preview.png");
} finally {
  await browser.close();
}
