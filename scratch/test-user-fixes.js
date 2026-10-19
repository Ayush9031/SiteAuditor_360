import assert from 'assert';
import fs from 'fs';
import { WebsiteImageExtractor, getImageFormat, detectIsLogo, normalizeUrl } from '../imageCrawler.js';

console.log('=================================================');
console.log('🔬 QA VALIDATION: MEDIA ASSETS, VIDEOS, LOGOS & CRAWLER');
console.log('=================================================\n');

let passed = 0;
let failed = 0;

function it(desc, fn) {
  try {
    fn();
    console.log(`  ✔ [PASS] ${desc}`);
    passed++;
  } catch (err) {
    console.error(`  ❌ [FAIL] ${desc}: ${err.message}`);
    failed++;
  }
}

async function run() {
  console.log('1️⃣ Format Detection & Logo / Video Recognition:');
  
  it('getImageFormat returns "svg" for .svg extension in URL', () => {
    assert.strictEqual(getImageFormat('https://example.com/logo.svg'), 'svg');
    assert.strictEqual(getImageFormat('https://example.com/icons/home.svg?v=1.2'), 'svg');
  });

  it('getImageFormat returns video formats (mp4, webm, mov, ogg)', () => {
    assert.strictEqual(getImageFormat('https://example.com/videos/hero.mp4'), 'mp4');
    assert.strictEqual(getImageFormat('https://example.com/intro.webm'), 'webm');
    assert.strictEqual(getImageFormat('https://example.com/clip.mov'), 'mov');
  });

  it('detectIsLogo correctly identifies logo filenames, classes, and alts', () => {
    assert.strictEqual(detectIsLogo('https://example.com/assets/logo.svg', {}), true);
    assert.strictEqual(detectIsLogo('https://example.com/img.png', { class: 'custom-logo navbar-brand' }), true);
    assert.strictEqual(detectIsLogo('https://example.com/header.jpg', { alt: 'Company Logo' }), true);
    assert.strictEqual(detectIsLogo('https://example.com/icon.png', { rel: 'icon' }), true);
    assert.strictEqual(detectIsLogo('https://example.com/banner.jpg', { class: 'hero-banner' }), false);
  });

  console.log('\n2️⃣ Rich Media Extraction (Images, Videos, Logos, Audio):');
  const extractor = new WebsiteImageExtractor('https://example.com', { maxPages: 10 });

  it('extractImagesFromHtml extracts <img> logos with isLogo: true', () => {
    const html = '<img src="https://example.com/site-logo.png" class="brand-logo" alt="Main Logo" width="150" height="50">';
    const count = extractor.extractImagesFromHtml(html, 'https://example.com');
    assert.ok(count >= 1);
    const entry = extractor.extractedImages.get('https://example.com/site-logo.png');
    assert.ok(entry);
    assert.strictEqual(entry.isLogo, true);
    assert.strictEqual(entry.format, 'png');
  });

  it('extractImagesFromHtml extracts <video> and <source> with isVideo: true', () => {
    const html = `
      <video poster="https://example.com/poster.jpg">
        <source src="https://example.com/promo.mp4" type="video/mp4">
        <source src="https://example.com/promo.webm" type="video/webm">
      </video>
    `;
    extractor.extractImagesFromHtml(html, 'https://example.com');
    const mp4Entry = extractor.extractedImages.get('https://example.com/promo.mp4');
    const webmEntry = extractor.extractedImages.get('https://example.com/promo.webm');
    const posterEntry = extractor.extractedImages.get('https://example.com/poster.jpg');

    assert.ok(mp4Entry, 'Must extract MP4 video');
    assert.strictEqual(mp4Entry.isVideo, true);
    assert.strictEqual(mp4Entry.format, 'mp4');

    assert.ok(webmEntry, 'Must extract WebM video');
    assert.strictEqual(webmEntry.isVideo, true);
    assert.strictEqual(webmEntry.format, 'webm');

    assert.ok(posterEntry, 'Must extract video poster image');
  });

  it('extractImagesFromHtml extracts <audio> with isAudio: true', () => {
    const html = '<audio src="https://example.com/podcast.mp3"></audio>';
    extractor.extractImagesFromHtml(html, 'https://example.com');
    const audioEntry = extractor.extractedImages.get('https://example.com/podcast.mp3');
    assert.ok(audioEntry, 'Must extract audio');
    assert.strictEqual(audioEntry.isAudio, true);
    assert.strictEqual(audioEntry.format, 'mp3');
  });

  it('extractImagesFromHtml extracts inline <svg> with viewBox and dimensions', () => {
    const html = '<svg class="icon logo" viewBox="0 0 24 24" width="24" height="24"><path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z"/></svg>';
    extractor.extractImagesFromHtml(html, 'https://example.com');
    const inlineEntries = Array.from(extractor.extractedImages.values()).filter(img => img.isInlineSvg);
    assert.ok(inlineEntries.length > 0);
    assert.strictEqual(inlineEntries[0].format, 'svg');
    assert.strictEqual(inlineEntries[0].isLogo, true);
    assert.strictEqual(inlineEntries[0].width, 24);
    assert.strictEqual(inlineEntries[0].height, 24);
  });

  console.log('\n3️⃣ Webpage Link Filtering (No HTML URLs in Asset Inventory):');

  it('Failed crawled HTML pages are logged via info and NOT added as rows to extractedImages', async () => {
    const testHost = 'http://localhost:3000';
    const brokenPageUrl = `${testHost}/nonexistent-page-404-${Date.now()}`;
    const crawler = new WebsiteImageExtractor(brokenPageUrl, { maxPages: 1 });
    
    let infoWarningLogged = false;
    crawler.on('info', (_, data) => {
      if (data.level === 'warning') infoWarningLogged = true;
    });

    await crawler.start();

    assert.ok(infoWarningLogged, 'Failed page crawl must be logged to console / activity banner');
    assert.strictEqual(crawler.extractedImages.size, 0, 'No HTML pages or LINK entries must be placed in extractedImages');
  });

  console.log('\n4️⃣ UI DOM & CSS Verification:');
  const htmlContent = fs.readFileSync('public/index.html', 'utf8');
  const cssContent = fs.readFileSync('public/style.css', 'utf8');
  const jsContent = fs.readFileSync('public/script.js', 'utf8');

  it('HTML has dedicated filter tabs for All Media, Logos, Videos, and Broken Media', () => {
    assert.ok(htmlContent.includes('data-filter="all"'), 'Must have All Media filter');
    assert.ok(htmlContent.includes('data-filter="logo"'), 'Must have Logos filter');
    assert.ok(htmlContent.includes('data-filter="video"'), 'Must have Videos filter');
    assert.ok(htmlContent.includes('data-filter="broken"'), 'Must have Broken Media filter');
    assert.ok(htmlContent.includes('data-format="logo"'), 'Must have Logos format pill');
    assert.ok(htmlContent.includes('data-format="video"'), 'Must have Videos format pill');
  });

  it('Loader is hidden on initial page load and not overridden by ID specificity', () => {
    assert.ok(htmlContent.includes('id="ieBtnLoader" class="spinner small hidden"'));
    assert.ok(cssContent.includes('#ieBtnLoader.hidden'));
  });

  it('script.js filters support logos, videos, audio, and broken media', () => {
    assert.ok(jsContent.includes("ieCurrentFilter === 'logo'"), 'Must handle logo filter');
    assert.ok(jsContent.includes("ieCurrentFilter === 'video'"), 'Must handle video filter');
    assert.ok(jsContent.includes("img.isLogo"), 'Must track isLogo in JS');
    assert.ok(jsContent.includes("img.isVideo"), 'Must track isVideo in JS');
  });

  console.log('\n=================================================');
  console.log(`TEST SUMMARY: ${passed} Passed | ${failed} Failed`);
  console.log('=================================================');

  if (failed > 0) {
    process.exit(1);
  }
}

run().catch(err => {
  console.error('Test runner fatal error:', err);
  process.exit(1);
});
