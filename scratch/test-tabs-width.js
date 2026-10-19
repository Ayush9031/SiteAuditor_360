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

    // Check tabs with 8 tabs
    const data8 = await page.evaluate(() => {
      const bar = document.querySelector('.dashboard-tabs-bar');
      const container = document.querySelector('.tabs-container');
      const tabs = Array.from(document.querySelectorAll('.nav-tab'));
      const barWidth = bar.getBoundingClientRect().width;
      const containerWidth = container.getBoundingClientRect().width;
      const tabWidths = tabs.map(t => Math.round(t.getBoundingClientRect().width * 10) / 10);
      return {
        barWidth,
        containerWidth,
        tabCount: tabs.length,
        tabWidths,
        totalTabsWidth: tabWidths.reduce((a, b) => a + b, 0)
      };
    });

    console.log("8 Tabs Test:", JSON.stringify(data8, null, 2));

    // Now dynamically add a 9th tab and verify auto-adjustment!
    const data9 = await page.evaluate(() => {
      const container = document.querySelector('.tabs-container');
      const newBtn = document.createElement('button');
      newBtn.className = 'nav-tab';
      newBtn.innerHTML = '<span>📊 New Analytics</span>';
      container.appendChild(newBtn);

      const tabs = Array.from(document.querySelectorAll('.nav-tab'));
      const containerWidth = container.getBoundingClientRect().width;
      const tabWidths = tabs.map(t => Math.round(t.getBoundingClientRect().width * 10) / 10);
      return {
        containerWidth,
        tabCount: tabs.length,
        tabWidths,
        totalTabsWidth: tabWidths.reduce((a, b) => a + b, 0)
      };
    });

    console.log("9 Tabs (Auto-Adjusted) Test:", JSON.stringify(data9, null, 2));

    // Take screenshot of tab bar
    const barElement = await page.$('.dashboard-tabs-bar');
    await barElement.screenshot({ path: 'scratch/tab-bar-fullwidth.png' });
    console.log("Screenshot saved to scratch/tab-bar-fullwidth.png");

  } catch (err) {
    console.error("Test error:", err);
  } finally {
    await browser.close();
  }
})();
