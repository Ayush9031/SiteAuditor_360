import puppeteer from 'puppeteer';

async function takeSeoScreenshot() {
  const browser = await puppeteer.launch({
    headless: "new",
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1400, height: 1100 });

  await page.goto("http://localhost:3000/", { waitUntil: "networkidle0" });
  await page.click("#tabSeo");

  await page.evaluate(() => {
    const input = document.getElementById("singleSeoUrl");
    if (input) input.value = "https://example.com";
  });
  await page.click("#btnRunSeo");

  await page.waitForFunction(() => {
    const el = document.getElementById("seoResults");
    return el && !el.classList.contains("hidden");
  }, { timeout: 15000 });

  // Take screenshot of summary view
  await page.screenshot({ path: "scratch/seo_summary_view.png" });

  // Switch to Links view and screenshot
  await page.click("#btnSeoSubLinks");
  await page.screenshot({ path: "scratch/seo_links_view.png" });

  // Switch to Social view and screenshot
  await page.click("#btnSeoSubSocial");
  await page.screenshot({ path: "scratch/seo_social_view.png" });

  await browser.close();
  console.log("Captured SEO screenshots!");
}

takeSeoScreenshot().catch(console.error);
