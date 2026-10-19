import puppeteer from 'puppeteer';

const VIEWPORTS = [
  { name: 'Mobile SE', width: 375, height: 667 },
  { name: 'Mobile XR', width: 414, height: 896 },
  { name: 'Tablet Portrait', width: 768, height: 1024 },
  { name: 'Tablet Air', width: 820, height: 1180 },
  { name: 'Laptop', width: 1024, height: 768 },
  { name: 'Desktop', width: 1440, height: 900 }
];

const TABS = [
  'classic',
  'pagespeed',
  'deadlinks',
  'a11yClassic',
  'w3c',
  'security',
  'a11y2',
  'secHeaders'
];

async function runResponsiveAudit() {
  console.log("🔍 Starting Comprehensive Senior QA Responsive Audit across 6 Viewports and 8 Tool Views...\n");

  const browser = await puppeteer.launch({
    headless: true,
    args: ['--no-sandbox', '--disable-setuid-sandbox']
  });

  const page = await browser.newPage();
  const issues = [];

  for (const vp of VIEWPORTS) {
    console.log(`\n📱 Auditing Viewport: ${vp.name} (${vp.width}x${vp.height})...`);
    await page.setViewport({ width: vp.width, height: vp.height });
    await page.goto('http://localhost:3000', { waitUntil: 'networkidle2' });

    for (const tab of TABS) {
      await page.evaluate((t) => window.switchMainTab(t), tab);
      await new Promise(r => setTimeout(r, 100));

      // 1. Check Document-level Horizontal Overflow
      const overflow = await page.evaluate(() => {
        const docWidth = document.documentElement.clientWidth;
        const scrollWidth = document.documentElement.scrollWidth;
        const bodyScrollWidth = document.body.scrollWidth;

        const maxScroll = Math.max(scrollWidth, bodyScrollWidth);
        const hasOverflow = maxScroll > docWidth + 1; // 1px tolerance for subpixel rounding

        let overflowingElements = [];
        if (hasOverflow) {
          const allEls = document.querySelectorAll('*');
          allEls.forEach(el => {
            const rect = el.getBoundingClientRect();
            if (rect.right > docWidth + 2) {
              overflowingElements.push({
                tag: el.tagName.toLowerCase(),
                id: el.id || '',
                className: (el.className || '').toString().slice(0, 50),
                right: Math.round(rect.right),
                docWidth: docWidth
              });
            }
          });
        }

        return {
          hasOverflow,
          docWidth,
          maxScroll,
          diff: maxScroll - docWidth,
          overflowingElements: overflowingElements.slice(0, 5) // top 5
        };
      });

      if (overflow.hasOverflow) {
        issues.push({
          viewport: vp.name,
          width: vp.width,
          tab,
          type: 'Horizontal Overflow',
          details: `Document scrollWidth (${overflow.maxScroll}px) exceeds clientWidth (${overflow.docWidth}px) by ${overflow.diff}px`,
          elements: overflow.overflowingElements
        });
        console.log(`  ❌ [${vp.name}][${tab}] Overflow detected: +${overflow.diff}px`);
      } else {
        // console.log(`  ✔ [${vp.name}][${tab}] No overflow (width: ${overflow.docWidth}px)`);
      }
    }
  }

  await browser.close();

  console.log("\n==========================================");
  console.log(`AUDIT FINISHED. Total Overflow Issues Found: ${issues.length}`);
  console.log("==========================================");
  if (issues.length > 0) {
    console.log(JSON.stringify(issues, null, 2));
  } else {
    console.log("🎉 Perfect! Zero horizontal overflow issues across all tested viewports and tabs!");
  }
}

runResponsiveAudit().catch(err => {
  console.error("Audit error:", err);
  process.exit(1);
});
