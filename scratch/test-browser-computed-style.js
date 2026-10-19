import puppeteer from 'puppeteer';

async function run() {
  console.log('🌐 Launching headless browser to verify computed CSS...');
  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  try {
    const page = await browser.newPage();
    await page.goto('http://localhost:3000', { waitUntil: 'domcontentloaded' });

    // Click on Image Extractor tab
    await page.click('#tabImageExtractor');
    await page.waitForSelector('#imageExtractorView:not(.hidden)', { timeout: 5000 });

    // Inspect computed style of #ieBtnLoader and #ieBtnStart
    const styles = await page.evaluate(() => {
      const btn = document.getElementById('ieBtnStart');
      const loader = document.getElementById('ieBtnLoader');
      const label = document.getElementById('ieBtnLabel');

      const btnStyle = window.getComputedStyle(btn);
      const loaderStyle = window.getComputedStyle(loader);
      const labelStyle = window.getComputedStyle(label);

      return {
        btnDisplay: btnStyle.display,
        btnAlignItems: btnStyle.alignItems,
        loaderDisplay: loaderStyle.display,
        loaderVisibility: loaderStyle.visibility,
        loaderOffsetWidth: loader.offsetWidth,
        loaderOffsetHeight: loader.offsetHeight,
        labelDisplay: labelStyle.display,
        labelText: label.textContent.trim(),
        hasHiddenClass: loader.classList.contains('hidden')
      };
    });

    console.log('Computed Styles on initial load:');
    console.log(JSON.stringify(styles, null, 2));

    if (styles.loaderDisplay !== 'none' || styles.loaderOffsetWidth > 0) {
      console.error('❌ FAILURE: Loader is still visible on initial load! display=' + styles.loaderDisplay);
      process.exit(1);
    } else {
      console.log('✅ SUCCESS: Loader is completely hidden (display: none, offsetWidth: 0) on initial load!');
    }

    // Now test clicking start to ensure loader appears during audit
    // (Simulate start without triggering full scan)
    await page.evaluate(() => {
      const loader = document.getElementById('ieBtnLoader');
      loader.classList.remove('hidden');
    });

    const activeStyles = await page.evaluate(() => {
      const loader = document.getElementById('ieBtnLoader');
      const loaderStyle = window.getComputedStyle(loader);
      return {
        loaderDisplay: loaderStyle.display,
        loaderWidth: loaderStyle.width,
        loaderHeight: loaderStyle.height,
        loaderMargin: loaderStyle.margin
      };
    });

    console.log('Computed Styles when auditing:');
    console.log(JSON.stringify(activeStyles, null, 2));

    if ((activeStyles.loaderDisplay === 'inline-block' || activeStyles.loaderDisplay === 'block') && activeStyles.loaderMargin === '0px') {
      console.log('✅ SUCCESS: Loader displays cleanly with 0px margin as flex item when active!');
    } else {
      console.error('❌ FAILURE: Loader styles when active are incorrect:', activeStyles);
      process.exit(1);
    }

  } finally {
    await browser.close();
  }
}

run().catch(err => {
  console.error('Puppeteer test error:', err.message);
  process.exit(1);
});
