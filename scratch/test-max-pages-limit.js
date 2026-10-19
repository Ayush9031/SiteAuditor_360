import puppeteer from 'puppeteer';

async function verifyMaxPagesLimit() {
  console.log("=================================================");
  console.log("🔍 TESTING MAX CRAWL PAGES LIMIT (10,000)");
  console.log("=================================================\n");

  const browser = await puppeteer.launch({
    headless: "new",
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1400, height: 900 });

  await page.goto("http://localhost:3000/", { waitUntil: "networkidle0" });

  // Switch to Tab 10: Image Extractor
  await page.click("#tabImageExtractor");

  // Open Advanced Settings panel
  await page.click("#ieAdvancedToggle");

  // Verify attributes on #ieMaxPages
  const maxAttr = await page.evaluate(() => {
    const el = document.getElementById("ieMaxPages");
    return {
      min: el.getAttribute("min"),
      max: el.getAttribute("max"),
      value: el.value,
      step: el.getAttribute("step")
    };
  });

  console.log("Input attributes for #ieMaxPages:", maxAttr);
  if (maxAttr.max !== "10000") {
    throw new Error(`Expected max="10000", found max="${maxAttr.max}"`);
  }

  // Set input to 10000 and verify validity
  await page.evaluate(() => {
    const el = document.getElementById("ieMaxPages");
    el.value = "10000";
    el.dispatchEvent(new Event("change"));
  });

  const validity = await page.evaluate(() => {
    const el = document.getElementById("ieMaxPages");
    return {
      value: el.value,
      valid: el.checkValidity(),
      rangeOverflow: el.validity.rangeOverflow
    };
  });

  console.log("Validity check with value 10000:", validity);
  if (!validity.valid || validity.rangeOverflow) {
    throw new Error(`Value 10000 is invalid or has rangeOverflow!`);
  }

  // Intercept the stream request to ensure maxPages=10000 is passed to backend
  let requestedMaxPages = null;
  page.on('request', req => {
    if (req.url().includes('/api/image-extractor/stream')) {
      const u = new URL(req.url());
      requestedMaxPages = u.searchParams.get('maxPages');
    }
  });

  // Enter a target URL and trigger
  await page.evaluate(() => {
    document.getElementById("ieTargetUrl").value = "https://example.com";
  });

  await page.click("#ieBtnStart");
  await new Promise(r => setTimeout(r, 1200));

  console.log("Stream request param maxPages received:", requestedMaxPages);
  if (requestedMaxPages !== "10000") {
    throw new Error(`Expected requestedMaxPages="10000", found "${requestedMaxPages}"`);
  }

  // Capture screenshot of the Advanced Settings showing 10000
  const advancedPanel = await page.$("#ieAdvancedPanel");
  if (advancedPanel) {
    await advancedPanel.screenshot({ path: "scratch/max_pages_10000_verified.png" });
    console.log("Saved screenshot to scratch/max_pages_10000_verified.png");
  }

  await browser.close();
  console.log("\n✔ SUCCESS: Max Crawl Pages limit 10,000 fully verified!");
}

verifyMaxPagesLimit().catch(err => {
  console.error("Test failed:", err);
  process.exit(1);
});
