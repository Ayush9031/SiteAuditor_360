import puppeteer from 'puppeteer';

(async () => {
  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });

  await page.goto('http://localhost:3000', { waitUntil: 'networkidle2' });
  console.log('Opened http://localhost:3000');

  // Check Tab 11 (SEO Comparator)
  await page.click('#tabSeoComparator');
  await new Promise(r => setTimeout(r, 1200));

  const tab11Metrics = await page.evaluate(() => {
    const winH = window.innerHeight;
    const winW = window.innerWidth;
    const docH = document.documentElement.scrollHeight;
    const docW = document.documentElement.scrollWidth;
    const view = document.getElementById('seoComparatorView');
    const iframe = document.getElementById('seoComparatorIframe');
    
    let iframeDocH = 0;
    let iframeDocW = 0;
    let iframeBodyH = 0;
    try {
      const idoc = iframe.contentDocument || iframe.contentWindow.document;
      iframeDocH = idoc.documentElement.scrollHeight;
      iframeDocW = idoc.documentElement.scrollWidth;
      iframeBodyH = idoc.body.scrollHeight;
    } catch (e) {
      console.error(e);
    }

    return {
      window: { width: winW, height: winH },
      parentDoc: { scrollWidth: docW, scrollHeight: docH, hasVerticalScroll: docH > winH, hasHorizontalScroll: docW > winW },
      view: { width: view.offsetWidth, height: view.offsetHeight },
      iframeStyle: { height: iframe.style.height, minHeight: iframe.style.minHeight },
      iframeDoc: { scrollWidth: iframeDocW, scrollHeight: iframeDocH, bodyScrollHeight: iframeBodyH }
    };
  });
  console.log('Tab 11 Metrics:', JSON.stringify(tab11Metrics, null, 2));

  // Screenshot at scroll top
  await page.screenshot({ path: 'scratch/tab11_top.png' });

  // Scroll all the way down
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await new Promise(r => setTimeout(r, 500));
  await page.screenshot({ path: 'scratch/tab11_bottom_scrolled.png' });
  console.log('Captured scratch/tab11_top.png and scratch/tab11_bottom_scrolled.png');

  // Check Tab 12 (Testcase Generator)
  await page.click('#tabTestcaseGen');
  await new Promise(r => setTimeout(r, 1200));

  const tab12Metrics = await page.evaluate(() => {
    const winH = window.innerHeight;
    const winW = window.innerWidth;
    const docH = document.documentElement.scrollHeight;
    const docW = document.documentElement.scrollWidth;
    const view = document.getElementById('testcaseGenView');
    const iframe = document.getElementById('testcaseGenIframe');
    
    let iframeDocH = 0;
    let iframeBodyH = 0;
    try {
      const idoc = iframe.contentDocument || iframe.contentWindow.document;
      iframeDocH = idoc.documentElement.scrollHeight;
      iframeBodyH = idoc.body.scrollHeight;
    } catch (e) {}

    return {
      parentDoc: { scrollWidth: docW, scrollHeight: docH, hasVerticalScroll: docH > winH },
      view: { width: view.offsetWidth, height: view.offsetHeight },
      iframeStyle: { height: iframe.style.height, minHeight: iframe.style.minHeight },
      iframeDoc: { scrollHeight: iframeDocH, bodyScrollHeight: iframeBodyH }
    };
  });
  console.log('Tab 12 Metrics:', JSON.stringify(tab12Metrics, null, 2));

  await page.screenshot({ path: 'scratch/tab12_top.png' });
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await new Promise(r => setTimeout(r, 500));
  await page.screenshot({ path: 'scratch/tab12_bottom_scrolled.png' });
  console.log('Captured scratch/tab12_top.png and scratch/tab12_bottom_scrolled.png');

  await browser.close();
})();
