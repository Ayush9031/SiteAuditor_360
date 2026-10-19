import puppeteer from 'puppeteer';

(async () => {
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto('http://localhost:3000', { waitUntil: 'networkidle0' });

    // Capture the top header
    const header = await page.$('.app-header');
    await header.screenshot({ path: 'scratch/clean-header.png' });
    console.log("Header screenshot captured successfully at scratch/clean-header.png");

  } catch (err) {
    console.error("Test error:", err);
  } finally {
    await browser.close();
  }
})();
