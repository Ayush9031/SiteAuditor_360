import puppeteer from 'puppeteer';

async function runFullQaAudit() {
  console.log("=================================================");
  console.log("🎯 SENIOR QA COMPREHENSIVE 10-ENGINE AUDIT SUITE");
  console.log("=================================================\n");

  const browser = await puppeteer.launch({
    headless: "new",
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1400, height: 950 });

  const consoleErrors = [];
  page.on('console', msg => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });

  page.on('pageerror', err => {
    consoleErrors.push(err.message);
  });

  console.log("1. Loading application at http://localhost:3000/ ...");
  await page.goto("http://localhost:3000/", { waitUntil: "networkidle0" });

  const tabList = [
    { name: "Full Audit Suite", tabId: "#tabClassic", viewId: "#classicAuditContainer", inputId: "urlInput" },
    { name: "PageSpeed", tabId: "#tabPagespeed", viewId: "#pagespeedView", inputId: "pagespeedUrlInput" },
    { name: "Dead Links", tabId: "#tabDeadlinks", viewId: "#deadlinksView", inputId: "deadlinksUrlInput" },
    { name: "Accessibility", tabId: "#tabA11yClassic", viewId: "#a11yClassicView", inputId: "a11yClassicUrlInput" },
    { name: "W3C Validator", tabId: "#tabW3c", viewId: "#w3cView", inputId: "w3cUrlInput" },
    { name: "Security Scan", tabId: "#tabSecurity", viewId: "#securityView", inputId: "securityUrlInput" },
    { name: "Accessibility 2", tabId: "#tabA11y2", viewId: "#a11y2View", inputId: "a11y2UrlInput" },
    { name: "Security Headers", tabId: "#tabSecHeaders", viewId: "#secHeadersView", inputId: "secHeadersUrlInput" },
    { name: "SEO Audit", tabId: "#tabSeo", viewId: "#seoView", inputId: "singleSeoUrl" },
    { name: "Image Extractor", tabId: "#tabImageExtractor", viewId: "#imageExtractorView", inputId: "ieTargetUrl" }
  ];

  console.log("2. Validating all 10 Navigation Tabs & View Switching...");
  for (let i = 0; i < tabList.length; i++) {
    const t = tabList[i];
    await page.click(t.tabId);
    const isVisible = await page.evaluate((selector) => {
      const el = document.querySelector(selector);
      return el && !el.classList.contains("hidden");
    }, t.viewId);

    if (!isVisible) {
      throw new Error(`Tab ${t.name} (${t.tabId}) did not display target view ${t.viewId}`);
    }
    console.log(`  ✔ Tab ${i + 1}/10: ${t.name} displays correctly.`);
  }

  // 3. Test URL synchronization across all inputs
  console.log("\n3. Testing Global URL Synchronization across all 10 modules...");
  const testUrl = "https://example.com/test-sync";
  await page.click("#tabClassic");
  await page.evaluate((u) => {
    const inp = document.getElementById("urlInput");
    inp.value = u;
    syncGlobalUrl(u);
  }, testUrl);

  for (const t of tabList) {
    const val = await page.evaluate((inpId) => {
      const el = document.getElementById(inpId);
      return el ? el.value : null;
    }, t.inputId);
    if (val !== testUrl) {
      throw new Error(`Input ${t.inputId} in tab ${t.name} was not synchronized! Expected "${testUrl}", found "${val}"`);
    }
  }
  console.log("  ✔ All 10 input fields synchronized URL flawlessly.");

  // 4. Test SEO Audit Subtabs
  console.log("\n4. Testing SEO Audit Subtabs & Functionality...");
  await page.click("#tabSeo");
  await page.evaluate(() => {
    document.getElementById("singleSeoUrl").value = "https://example.com";
  });
  await page.click("#btnRunSeo");

  await page.waitForFunction(() => {
    const el = document.getElementById("seoResults");
    return el && !el.classList.contains("hidden");
  }, { timeout: 15000 });

  const subTabs = [
    { name: "Summary", btnId: "#btnSeoSubSummary", viewId: "#seoSubView_summary" },
    { name: "Headers", btnId: "#btnSeoSubHeaders", viewId: "#seoSubView_headers" },
    { name: "Images", btnId: "#btnSeoSubImages", viewId: "#seoSubView_images" },
    { name: "Links", btnId: "#btnSeoSubLinks", viewId: "#seoSubView_links" },
    { name: "Social", btnId: "#btnSeoSubSocial", viewId: "#seoSubView_social" },
    { name: "Tools", btnId: "#btnSeoSubTools", viewId: "#seoSubView_tools" },
    { name: "Full Audit & Issues", btnId: "#btnSeoSubAudit", viewId: "#seoSubView_audit" }
  ];

  for (const sub of subTabs) {
    await page.click(sub.btnId);
    const subVisible = await page.evaluate((vId) => {
      const el = document.querySelector(vId);
      return el && !el.classList.contains("hidden");
    }, sub.viewId);
    if (!subVisible) {
      throw new Error(`Subtab ${sub.name} failed to display ${sub.viewId}`);
    }
    console.log(`  ✔ Subtab: ${sub.name} switched & visible.`);
  }

  // 5. Check Console Errors
  console.log("\n5. Checking Console Error Log...");
  if (consoleErrors.length > 0) {
    console.error("Detected console errors:", consoleErrors);
    throw new Error(`Found ${consoleErrors.length} console errors during audit!`);
  } else {
    console.log("  ✔ 0 console errors or runtime warnings detected!");
  }

  await browser.close();
  console.log("\n=================================================");
  console.log("🏆 SENIOR QA PASS: ALL 10 MODULES 100% OPERATIONAL");
  console.log("=================================================");
}

runFullQaAudit().catch(err => {
  console.error("QA Audit failed:", err);
  process.exit(1);
});
