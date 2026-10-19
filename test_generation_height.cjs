const puppeteer = require('puppeteer');

(async () => {
  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1400, height: 900 });
  await page.goto('http://localhost:3000', { waitUntil: 'networkidle2' });

  await page.click('#tabTestcaseGen');
  await new Promise(r => setTimeout(r, 1000));

  // Check initial height before generation
  const before = await page.evaluate(() => {
    const iframe = document.getElementById('testcaseGenIframe');
    const doc = iframe.contentDocument;
    return {
      iframeH: iframe.offsetHeight,
      bodyH: doc.body.offsetHeight,
      mainH: doc.querySelector('.main-container').offsetHeight
    };
  });
  console.log('Tab 12 before testcase generation:', before);

  // Let's type a URL or click analyze in Tab 12 to generate test cases
  const genResult = await page.evaluate(async () => {
    const iframe = document.getElementById('testcaseGenIframe');
    const doc = iframe.contentDocument;
    const input = doc.getElementById('inputUrl');
    const form = doc.getElementById('urlForm');
    if (input) input.value = 'https://example.com';
    if (form) {
      form.dispatchEvent(new Event('submit', { cancelable: true, bubbles: true }));
    }
  });

  // Wait 4 seconds for test case generation to complete
  await new Promise(r => setTimeout(r, 4500));

  const after = await page.evaluate(() => {
    const iframe = document.getElementById('testcaseGenIframe');
    const doc = iframe.contentDocument;
    const main = doc.querySelector('.main-container');
    const results = doc.getElementById('resultsWorkspace');
    return {
      iframeH: iframe.offsetHeight,
      bodyH: doc.body.offsetHeight,
      mainH: main ? main.offsetHeight : 0,
      resultsDisplay: results ? window.getComputedStyle(results).display : 'null',
      resultsOffsetH: results ? results.offsetHeight : 0
    };
  });
  console.log('Tab 12 after testcase generation:', after);

  await browser.close();
})();
