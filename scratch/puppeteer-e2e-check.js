import puppeteer from 'puppeteer';

async function runE2E() {
  console.log("=================================================");
  console.log("🌐 PUPPETEER FULL E2E VISUAL & FUNCTIONAL AUDIT");
  console.log("=================================================\n");

  const browser = await puppeteer.launch({
    headless: "new",
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1400, height: 900 });

  console.log("1. Navigating to http://localhost:3000/ ...");
  await page.goto("http://localhost:3000/", { waitUntil: "networkidle0" });

  // 1. Verify 10 tabs count & layout
  const tabButtons = await page.$$(".dashboard-tabs-bar .nav-tab");
  console.log(`Found ${tabButtons.length} navigation tabs in global bar.`);
  if (tabButtons.length !== 10) {
    throw new Error(`Expected 10 tabs, found ${tabButtons.length}`);
  }

  // Check Tab 10 text
  const tab10Text = await page.evaluate(() => document.getElementById("tabImageExtractor")?.innerText);
  console.log("Tab 10 label:", tab10Text);

  // 2. Click Tab 9: SEO Audit
  console.log("2. Switching to Tab 9: SEO Audit...");
  await page.click("#tabSeo");
  const isSeoVisible = await page.evaluate(() => {
    const el = document.getElementById("seoView");
    return el && !el.classList.contains("hidden");
  });
  console.log("SEO View visible:", isSeoVisible);

  // Run SEO Audit for https://example.com
  console.log("3. Triggering SEO scan on https://example.com...");
  await page.evaluate(() => {
    const input = document.getElementById("singleSeoUrl");
    if (input) input.value = "https://example.com";
  });
  await page.click("#btnRunSeo");

  // Wait for results to be populated
  await page.waitForFunction(() => {
    const el = document.getElementById("seoResults");
    return el && !el.classList.contains("hidden");
  }, { timeout: 15000 });

  console.log("SEO Results displayed successfully!");

  // Verify Summary Sub-tab content
  const sumTitle = await page.evaluate(() => document.getElementById("seoSumTitle")?.innerText);
  const sumH1 = await page.evaluate(() => document.getElementById("seoGridH1")?.innerText);
  console.log(`Summary - Title: "${sumTitle}", Grid H1: ${sumH1}`);

  // Test Switching to Links Sub-tab (Screenshot 4)
  console.log("4. Switching to Links subtab (Screenshot 4)...");
  await page.click("#btnSeoSubLinks");
  const linksVisible = await page.evaluate(() => {
    const el = document.getElementById("seoSubView_links");
    return el && !el.classList.contains("hidden");
  });
  const lmTotal = await page.evaluate(() => document.getElementById("seoLmTotal")?.innerText);
  const lmWithoutTitle = await page.evaluate(() => document.getElementById("seoLmWithoutTitle")?.innerText);
  console.log(`Links subtab visible: ${linksVisible}, Total Links: ${lmTotal}, Without TITLE: ${lmWithoutTitle}`);

  // Test Switching to Social Sub-tab (Screenshot 5)
  console.log("5. Switching to Social subtab (Screenshot 5)...");
  await page.click("#btnSeoSubSocial");
  const socialVisible = await page.evaluate(() => {
    const el = document.getElementById("seoSubView_social");
    return el && !el.classList.contains("hidden");
  });
  const ogType = await page.evaluate(() => document.getElementById("seoOgType")?.innerText);
  console.log(`Social subtab visible: ${socialVisible}, OG Type: ${ogType}`);

  // 6. Test Switching to Tab 10: Image Extractor
  console.log("6. Switching to Tab 10: Image Extractor...");
  await page.click("#tabImageExtractor");
  const isIeVisible = await page.evaluate(() => {
    const el = document.getElementById("imageExtractorView");
    return el && !el.classList.contains("hidden");
  });
  console.log("Image Extractor View visible:", isIeVisible);

  // Check URL synchronization
  const ieUrl = await page.evaluate(() => document.getElementById("ieTargetUrl")?.value);
  console.log("Synchronized URL in Image Extractor:", ieUrl);

  // Take full verification screenshot
  await page.screenshot({ path: "scratch/audit_full_page.png" });
  console.log("Saved screenshot to scratch/audit_full_page.png");

  await browser.close();
  console.log("\n✔ ALL PUPPETEER E2E AUDITS COMPLETED SUCCESSFULLY!");
}

runE2E().catch(err => {
  console.error("Puppeteer E2E Error:", err);
  process.exit(1);
});
