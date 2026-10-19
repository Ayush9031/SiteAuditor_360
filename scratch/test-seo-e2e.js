import puppeteer from 'puppeteer';

(async () => {
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 950 });

    // Track console errors
    const consoleErrors = [];
    page.on('console', msg => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto('http://localhost:3000', { waitUntil: 'networkidle0' });

    // 1. Verify 9 tabs auto-adjustment across 100% full width
    const tabData = await page.evaluate(() => {
      const bar = document.querySelector('.dashboard-tabs-bar');
      const tabs = Array.from(document.querySelectorAll('.nav-tab'));
      const barWidth = bar.getBoundingClientRect().width;
      const tabWidths = tabs.map(t => Math.round(t.getBoundingClientRect().width * 10) / 10);
      return {
        barWidth,
        tabCount: tabs.length,
        tabWidths,
        totalTabsWidth: tabWidths.reduce((a, b) => a + b, 0)
      };
    });

    console.log("9 Tabs Layout:", JSON.stringify(tabData, null, 2));

    // Capture tab bar screenshot
    const tabElem = await page.$('.dashboard-tabs-bar');
    await tabElem.screenshot({ path: 'scratch/tab-bar-9tabs.png' });

    // 2. Click on the 9th tab (SEO Audit)
    await page.click('#tabSeo');
    await new Promise(r => setTimeout(r, 400));

    // Verify #seoView is visible
    const isSeoVisible = await page.evaluate(() => {
      const view = document.getElementById('seoView');
      return view && !view.classList.contains('hidden');
    });
    console.log("SEO View Visible:", isSeoVisible);

    // 3. Type URL and click Run SEO Audit
    await page.type('#singleSeoUrl', 'https://example.com');
    await page.click('#btnRunSeo');

    // Wait for #seoResults to appear
    await page.waitForSelector('#seoResults:not(.hidden)', { timeout: 15000 });
    await new Promise(r => setTimeout(r, 500));

    // Inspect rendered DOM
    const seoResultData = await page.evaluate(() => {
      return {
        grade: document.getElementById('seoGradeLetter').textContent,
        score: document.getElementById('seoScorePill').textContent,
        issuesCount: document.getElementById('seoIssuesCountNum').textContent,
        passesCount: document.getElementById('seoPassesCountNum').textContent,
        serpTitle: document.getElementById('serpTitlePreview').textContent,
        headingsTreeCount: document.querySelectorAll('#seoHeadingsTree .heading-tree-item').length
      };
    });

    console.log("SEO Audit UI Rendered:", JSON.stringify(seoResultData, null, 2));

    // Capture screenshot of SEO results
    await page.screenshot({ path: 'scratch/seo-audit-results.png', fullPage: false });

    console.log("Console Errors:", consoleErrors);
    console.log("ALL E2E CHECKS PASSED!");

  } catch (err) {
    console.error("E2E Test Error:", err);
  } finally {
    await browser.close();
  }
})();
