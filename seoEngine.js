import axios from 'axios';
import * as cheerio from 'cheerio';
import http from 'http';
import https from 'https';
import { validateSafePublicUrl } from './ssrfGuard.js';

// High performance Keep-Alive connection pooling
const httpAgent = new http.Agent({ keepAlive: true, maxSockets: 50, keepAliveMsecs: 15000 });
const httpsAgent = new https.Agent({ keepAlive: true, maxSockets: 50, keepAliveMsecs: 15000 });

const seoAxios = axios.create({
  httpAgent,
  httpsAgent,
  maxRedirects: 5
});

/**
 * Technical SEO Analyzer Engine
 * Comprehensive audit following Google Search Central guidelines & Detailed SEO Meta in 1-Click
 */
export async function analyzeSeo(targetUrl, options = {}) {
  // 1. SSRF Safety Verification
  const ssrfCheck = await validateSafePublicUrl(targetUrl);
  if (!ssrfCheck.ok && !options.allowLocalhost) {
    throw new Error(ssrfCheck.error || 'URL failed security validation.');
  }

  const startTime = Date.now();
  const parsedTarget = new URL(targetUrl);

  // 2. Fetch HTML content using pooled keep-alive sockets
  const response = await seoAxios.get(targetUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 (compatible; SiteAuditor-SEO/2.4)',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
    },
    timeout: 12000,
    validateStatus: (status) => status < 500
  });

  const durationMs = Date.now() - startTime;
  const html = response.data;
  if (typeof html !== 'string') {
    throw new Error('Target did not return valid HTML content.');
  }

  const $ = cheerio.load(html);
  const issues = [];
  const passes = [];
  let score = 100;

  function deduct(points, issue) {
    score = Math.max(0, score - points);
    issues.push(issue);
  }

  function addPass(item) {
    passes.push(item);
  }

  // ─── 1. META TITLE AUDIT ───
  const rawTitle = $('title').first().text().trim();
  const titleLength = rawTitle.length;
  const titleData = {
    content: rawTitle,
    length: titleLength,
    status: 'good'
  };

  if (!rawTitle) {
    deduct(15, {
      category: 'Meta Tags',
      severity: 'Critical',
      title: 'Missing Page Title Tag',
      description: 'No <title> tag was found in the page head. Search engines rely on this tag to generate the main clickable headline in search results.',
      recommendation: 'Add a unique <title> tag in <head> between 40 and 60 characters describing what this page covers.'
    });
    titleData.status = 'missing';
  } else if (titleLength < 30) {
    deduct(5, {
      category: 'Meta Tags',
      severity: 'Warning',
      title: 'Title Tag Too Short',
      description: `The page title is ${titleLength} characters long, which leaves little context for searchers and search engines.`,
      recommendation: 'Expand the <title> tag to roughly 45–60 characters so it clearly describes the page topic and key terms.'
    });
    titleData.status = 'too_short';
  } else if (titleLength > 65) {
    deduct(5, {
      category: 'Meta Tags',
      severity: 'Warning',
      title: 'Title Tag Exceeds Recommended Length',
      description: `The page title is ${titleLength} characters long. Search engines usually cut off titles past 60–65 characters (~600px).`,
      recommendation: 'Shorten the <title> tag to under 60 characters with the main topic near the front so it displays cleanly in search results.'
    });
    titleData.status = 'too_long';
  } else {
    addPass({
      category: 'Meta Tags',
      title: 'Title Tag Length Looks Good',
      description: `The <title> tag is ${titleLength} characters, which fits within the typical 40–60 character display range.`
    });
  }

  // ─── 2. META DESCRIPTION AUDIT ───
  const metaDesc = $('meta[name="description" i]').attr('content')?.trim() || '';
  const descLength = metaDesc.length;
  const descData = {
    content: metaDesc,
    length: descLength,
    status: 'good'
  };

  if (!metaDesc) {
    deduct(12, {
      category: 'Meta Tags',
      severity: 'High',
      title: 'Missing Meta Description',
      description: 'No <meta name="description"> tag was found. Without one, search engines pull random page text for the snippet, which often lowers click-through rates.',
      recommendation: 'Add a <meta name="description"> tag of 120–160 characters that summarizes the page clearly for readers.'
    });
    descData.status = 'missing';
  } else if (descLength < 70) {
    deduct(4, {
      category: 'Meta Tags',
      severity: 'Warning',
      title: 'Meta Description Too Short',
      description: `The meta description is ${descLength} characters, leaving snippet space unused to explain what the page offers.`,
      recommendation: 'Expand the meta description to 120–160 characters with a clear summary of the page.'
    });
    descData.status = 'too_short';
  } else if (descLength > 165) {
    deduct(4, {
      category: 'Meta Tags',
      severity: 'Warning',
      title: 'Meta Description May Be Truncated',
      description: `The meta description is ${descLength} characters. Search results usually cut off descriptions over 160 characters.`,
      recommendation: 'Trim the meta description to 155–160 characters so the full message stays visible.'
    });
    descData.status = 'too_long';
  } else {
    addPass({
      category: 'Meta Tags',
      title: 'Meta Description Length Looks Good',
      description: `The meta description is ${descLength} characters, right inside the 120–160 character target range.`
    });
  }

  // ─── 3. KEYWORDS & AUTHOR & PUBLISHER & COPYRIGHT ───
  const metaKeywords = $('meta[name="keywords" i]').attr('content')?.trim() || '';
  const keywordsList = metaKeywords ? metaKeywords.split(',').map(s => s.trim()).filter(Boolean) : [];
  const metaAuthor = $('meta[name="author" i]').attr('content')?.trim() || '';
  const linkPublisher = $('link[rel="publisher" i]').attr('href')?.trim() || '';
  const metaPublisher = $('meta[name="publisher" i]').attr('content')?.trim() || linkPublisher;
  const metaCopyright = $('meta[name="copyright" i]').attr('content')?.trim() || '';
  const metaThemeColor = $('meta[name="theme-color" i]').attr('content')?.trim() || '';

  // ─── 4. CANONICAL TAG AUDIT ───
  const canonicalHref = $('link[rel="canonical" i]').attr('href')?.trim() || '';
  let canonicalStatus = 'valid';
  if (!canonicalHref) {
    deduct(8, {
      category: 'Indexing & Crawling',
      severity: 'Medium',
      title: 'Missing Canonical Tag',
      description: 'No <link rel="canonical"> detected. Canonical tags prevent duplicate content issues across URL variations (HTTP/HTTPS, trailing slashes, tracking query params).',
      recommendation: 'Add a self-referential canonical tag pointing to the authoritative URL.'
    });
    canonicalStatus = 'missing';
  } else {
    try {
      const parsedCanonical = new URL(canonicalHref, targetUrl);
      if (parsedCanonical.href === parsedTarget.href || parsedCanonical.origin === parsedTarget.origin) {
        addPass({
          category: 'Indexing & Crawling',
          title: 'Valid Canonical Tag',
          description: `Canonical tag is properly configured: ${canonicalHref}`
        });
      } else {
        addPass({
          category: 'Indexing & Crawling',
          title: 'Cross-Domain or Alternate Canonical',
          description: `Canonical explicitly designates alternate target: ${canonicalHref}`
        });
      }
    } catch (_) {
      deduct(6, {
        category: 'Indexing & Crawling',
        severity: 'High',
        title: 'Malformed Canonical URL',
        description: `Canonical href is not a valid absolute URL: "${canonicalHref}".`,
        recommendation: 'Use a valid absolute URL for the canonical tag (e.g., https://example.com/page).'
      });
      canonicalStatus = 'malformed';
    }
  }

  // ─── 5. ROBOTS & INDEXABILITY ───
  const metaRobots = $('meta[name="robots" i]').attr('content')?.toLowerCase() || '';
  const rawMetaRobots = $('meta[name="robots" i]').attr('content')?.trim() || '';
  const xRobots = response.headers['x-robots-tag']?.toLowerCase() || '';
  const robotsComb = `${metaRobots} ${xRobots}`;
  const isNoIndex = robotsComb.includes('noindex');
  const isNoFollow = robotsComb.includes('nofollow');
  const robotsTagDisplay = rawMetaRobots || (isNoIndex ? 'noindex' : 'INDEX, FOLLOW');

  if (isNoIndex) {
    deduct(25, {
      category: 'Indexing & Crawling',
      severity: 'Critical',
      title: 'Page Marked as "noindex"',
      description: 'Search engines are explicitly instructed NOT to index this page in search results.',
      recommendation: 'Remove "noindex" from meta robots / X-Robots-Tag if this page is intended for organic search.'
    });
  } else {
    addPass({
      category: 'Indexing & Crawling',
      title: 'Indexable by Search Engines',
      description: 'No "noindex" blocking directive detected; page is eligible for search engine indexing.'
    });
  }

  // ─── 6. HEADINGS HIERARCHY (H1–H6) ───
  const headings = [];
  $('h1, h2, h3, h4, h5, h6').each((_, el) => {
    const tag = el.tagName.toLowerCase();
    const text = $(el).text().replace(/\s+/g, ' ').trim();
    if (text) {
      headings.push({ tag, level: parseInt(tag.replace('h', '')), text });
    }
  });

  const h1Elements = headings.filter(h => h.tag === 'h1');
  const h1Count = h1Elements.length;
  const h2Count = headings.filter(h => h.tag === 'h2').length;
  const h3Count = headings.filter(h => h.tag === 'h3').length;
  const h4Count = headings.filter(h => h.tag === 'h4').length;
  const h5Count = headings.filter(h => h.tag === 'h5').length;
  const h6Count = headings.filter(h => h.tag === 'h6').length;

  if (h1Count === 0) {
    deduct(10, {
      category: 'Headings Structure',
      severity: 'High',
      title: 'Missing H1 Heading',
      description: 'No <h1> heading was found on the page. An H1 is crucial for signaling main topic context to search engines.',
      recommendation: 'Add exactly one descriptive <h1> heading to represent the primary page subject.'
    });
  } else if (h1Count > 1) {
    deduct(4, {
      category: 'Headings Structure',
      severity: 'Warning',
      title: `Multiple H1 Headings Detected (${h1Count})`,
      description: `Found ${h1Count} <h1> tags. While HTML5 allows multiple H1s, standard SEO best practice recommends a single main H1 per document.`,
      recommendation: 'Consolidate down to one primary <h1> and use <h2> for subsections.'
    });
  } else {
    addPass({
      category: 'Headings Structure',
      title: 'Single <h1> Heading Present',
      description: `Primary heading: "${h1Elements[0].text.substring(0, 70)}${h1Elements[0].text.length > 70 ? '...' : ''}"`
    });
  }

  // Check for skipped heading levels
  let skippedLevels = 0;
  for (let i = 0; i < headings.length - 1; i++) {
    const currentLevel = headings[i].level;
    const nextLevel = headings[i + 1].level;
    if (nextLevel > currentLevel + 1) {
      skippedLevels++;
    }
  }

  if (skippedLevels > 0) {
    deduct(3, {
      category: 'Headings Structure',
      severity: 'Warning',
      title: 'Skipped Heading Levels Found',
      description: `Detected ${skippedLevels} instance(s) where heading levels skip (e.g. <h1> directly to <h3>).`,
      recommendation: 'Maintain a sequential document outline (h1 -> h2 -> h3) for optimal accessibility and search parsing.'
    });
  } else if (headings.length > 1) {
    addPass({
      category: 'Headings Structure',
      title: 'Logical Sequential Headings',
      description: 'Document outline follows proper sequential nesting hierarchy.'
    });
  }

  // ─── 7. OPEN GRAPH & SOCIAL METADATA ───
  const ogTitle = $('meta[property="og:title" i]').attr('content')?.trim() || '';
  const ogDesc = $('meta[property="og:description" i]').attr('content')?.trim() || '';
  const ogImage = $('meta[property="og:image" i]').attr('content')?.trim() || '';
  const ogUrl = $('meta[property="og:url" i]').attr('content')?.trim() || '';
  const ogType = $('meta[property="og:type" i]').attr('content')?.trim() || 'website';
  const ogSiteName = $('meta[property="og:site_name" i]').attr('content')?.trim() || '';
  const ogLocale = $('meta[property="og:locale" i]').attr('content')?.trim() || '';

  const twitterCard = $('meta[name="twitter:card" i]').attr('content')?.trim() || '';
  const twitterSite = $('meta[name="twitter:site" i]').attr('content')?.trim() || '';
  const twitterCreator = $('meta[name="twitter:creator" i]').attr('content')?.trim() || '';
  const twitterTitle = $('meta[name="twitter:title" i]').attr('content')?.trim() || ogTitle || rawTitle;
  const twitterDesc = $('meta[name="twitter:description" i]').attr('content')?.trim() || ogDesc || metaDesc;
  const twitterImage = $('meta[name="twitter:image" i]').attr('content')?.trim() || ogImage;

  const missingOg = [];
  if (!ogTitle) missingOg.push('og:title');
  if (!ogDesc) missingOg.push('og:description');
  if (!ogImage) missingOg.push('og:image');

  if (missingOg.length > 0) {
    deduct(5, {
      category: 'Social Media & OG',
      severity: 'Medium',
      title: 'Incomplete Open Graph Metadata',
      description: `Missing key Open Graph tags: ${missingOg.join(', ')}. Shares on Facebook, LinkedIn, Slack will lack rich card previews.`,
      recommendation: 'Add og:title, og:description, and high-resolution 1200x630 og:image tags.'
    });
  } else {
    addPass({
      category: 'Social Media & OG',
      title: 'Complete Open Graph Tags',
      description: 'og:title, og:description, and og:image tags are properly configured.'
    });
  }

  // ─── 8. STRUCTURED DATA (JSON-LD) ───
  const schemaList = [];
  let jsonLdError = false;

  $('script[type="application/ld+json"]').each((_, el) => {
    try {
      const text = $(el).html()?.trim();
      if (text) {
        const parsed = JSON.parse(text);
        if (Array.isArray(parsed)) {
          parsed.forEach(item => { if (item['@type']) schemaList.push(item['@type']); });
        } else if (parsed['@graph'] && Array.isArray(parsed['@graph'])) {
          parsed['@graph'].forEach(item => { if (item['@type']) schemaList.push(item['@type']); });
        } else if (parsed['@type']) {
          schemaList.push(parsed['@type']);
        }
      }
    } catch (_) {
      jsonLdError = true;
    }
  });

  if (jsonLdError) {
    deduct(6, {
      category: 'Structured Data',
      severity: 'High',
      title: 'Malformed JSON-LD Schema Script',
      description: 'A <script type="application/ld+json"> block on this page has syntax errors, so search engines cannot parse your structured data.',
      recommendation: 'Fix the JSON syntax error inside the <script type="application/ld+json"> block and verify it with the Google Rich Results Test.'
    });
  }

  if (schemaList.length === 0 && !jsonLdError) {
    deduct(5, {
      category: 'Structured Data',
      severity: 'Low',
      title: 'No JSON-LD Structured Data Found',
      description: 'No JSON-LD Schema.org markup was found on this page. Adding structured data helps search engines understand page entities and display rich results.',
      recommendation: 'Add a <script type="application/ld+json"> block matching this page type (such as Organization, WebSite, Article, Product, or FAQPage).'
    });
  } else if (schemaList.length > 0) {
    addPass({
      category: 'Structured Data',
      title: 'Structured Data Detected',
      description: `Detected Schema.org types: ${[...new Set(schemaList)].join(', ')}`
    });
  }

  // ─── 9. IMAGES AUDIT (Detailed ALT + TITLE) ───
  const detailedImagesList = [];
  let missingAltCount = 0;
  let withAltCount = 0;
  let withTitleCount = 0;
  let withoutTitleCount = 0;

  $('img').each((_, el) => {
    const src = $(el).attr('src') || $(el).attr('data-src') || '';
    const alt = $(el).attr('alt');
    const titleAttr = $(el).attr('title') || '';
    const hasAlt = alt !== undefined && alt !== null && alt.trim() !== '';
    const hasTitle = Boolean(titleAttr.trim());

    if (hasAlt) withAltCount++; else missingAltCount++;
    if (hasTitle) withTitleCount++; else withoutTitleCount++;

    detailedImagesList.push({
      src,
      alt: alt !== undefined && alt !== null ? alt : null,
      title: titleAttr,
      hasAlt,
      hasTitle
    });
  });

  const totalImages = $('img').length;
  if (missingAltCount > 0) {
    const penalty = Math.min(10, Math.ceil(missingAltCount * 1.5));
    deduct(penalty, {
      category: 'Images & Media',
      severity: missingAltCount > 5 ? 'High' : 'Medium',
      title: `Images Missing Alt Attributes (${missingAltCount} of ${totalImages})`,
      description: `${missingAltCount} images lack an alt attribute, hindering both image search ranking and screen reader accessibility.`,
      recommendation: 'Add descriptive alt attributes for content images, or alt="" for purely decorative graphics.'
    });
  } else if (totalImages > 0) {
    addPass({
      category: 'Images & Media',
      title: 'All Images Have Alt Attributes',
      description: `All ${totalImages} images on the page provide descriptive alt attributes.`
    });
  }

  // ─── 10. TECHNICAL HTML BASICS ───
  const htmlLang = $('html').attr('lang')?.trim() || '';
  if (!htmlLang) {
    deduct(4, {
      category: 'Technical HTML',
      severity: 'Medium',
      title: 'Missing <html lang> Attribute',
      description: 'The root <html> element is missing a language attribute (e.g., lang="en").',
      recommendation: 'Add lang="en" (or relevant ISO language code) to the <html> tag.'
    });
  } else {
    addPass({
      category: 'Technical HTML',
      title: 'Language Declared',
      description: `Language is defined as "${htmlLang}".`
    });
  }

  const hasViewport = $('meta[name="viewport" i]').length > 0;
  const metaViewport = $('meta[name="viewport" i]').attr('content')?.trim() || '';
  if (!hasViewport) {
    deduct(10, {
      category: 'Technical HTML',
      severity: 'Critical',
      title: 'Missing Viewport Meta Tag',
      description: 'Missing <meta name="viewport"> disrupts mobile rendering and fails Google Mobile-First Indexing criteria.',
      recommendation: 'Add <meta name="viewport" content="width=device-width, initial-scale=1.0">.'
    });
  } else {
    addPass({
      category: 'Technical HTML',
      title: 'Mobile Viewport Configured',
      description: 'Viewport tag ensures proper scaling across mobile screens.'
    });
  }

  const hasCharset = $('meta[charset]').length > 0 || $('meta[http-equiv="Content-Type" i]').length > 0;
  if (!hasCharset) {
    deduct(3, {
      category: 'Technical HTML',
      severity: 'Low',
      title: 'Character Encoding Not Explicitly Declared',
      description: 'Missing <meta charset="UTF-8"> may cause text rendering glitches.',
      recommendation: 'Include <meta charset="UTF-8"> near the top of the <head>.'
    });
  } else {
    addPass({
      category: 'Technical HTML',
      title: 'UTF-8 Character Encoding Declared',
      description: 'Character encoding is explicitly defined.'
    });
  }

  // ─── 11. DETAILED LINKS AUDIT (Screenshots 2 & 4) ───
  const linkOccurrencesMap = new Map();
  let internalLinksCount = 0;
  let externalLinksCount = 0;
  let emptyLinksCount = 0;
  let totalAnchorLinks = 0;

  $('a').each((_, el) => {
    totalAnchorLinks++;
    const rawHref = $(el).attr('href')?.trim() || '';
    const titleAttr = $(el).attr('title')?.trim() || '';
    const isAnchor = rawHref === '' || rawHref === '#' || rawHref.startsWith('#') || rawHref.startsWith('javascript:');

    let cleanHref = rawHref;
    let isInternal = false;

    if (isAnchor) {
      cleanHref = '# (anchor)';
      emptyLinksCount++;
      isInternal = true;
    } else if (rawHref.startsWith('http://') || rawHref.startsWith('https://')) {
      try {
        const linkUrl = new URL(rawHref);
        isInternal = linkUrl.hostname === parsedTarget.hostname;
        if (isInternal) internalLinksCount++; else externalLinksCount++;
      } catch (_) {
        cleanHref = rawHref;
      }
    } else if (rawHref.startsWith('/') || !rawHref.includes(':')) {
      isInternal = true;
      internalLinksCount++;
    }

    const key = cleanHref || '# (anchor)';
    if (!linkOccurrencesMap.has(key)) {
      linkOccurrencesMap.set(key, {
        href: key,
        title: titleAttr,
        hasTitle: Boolean(titleAttr),
        isInternal,
        occurrences: 1
      });
    } else {
      const item = linkOccurrencesMap.get(key);
      item.occurrences++;
      if (!item.title && titleAttr) {
        item.title = titleAttr;
        item.hasTitle = true;
      }
    }
  });

  const uniqueLinksList = Array.from(linkOccurrencesMap.values());
  const uniqueCount = uniqueLinksList.length;
  const internalUniqueCount = uniqueLinksList.filter(l => l.isInternal).length;
  const linksWithoutTitleCount = uniqueLinksList.filter(l => !l.hasTitle).length;

  if (emptyLinksCount > 5) {
    deduct(3, {
      category: 'Links & Crawlability',
      severity: 'Low',
      title: `Excessive Empty or Placeholder Links (${emptyLinksCount})`,
      description: `Found ${emptyLinksCount} links with "#" or empty targets. Placeholders waste crawl budget and cause accessibility warnings.`,
      recommendation: 'Replace placeholder href="#" with real URLs or proper <button> elements.'
    });
  }

  // ─── 12. EXTRACT ALL <LINK> TAGS (Screenshot 2) ───
  const allLinks = [];
  $('link').each((_, el) => {
    const rel = ($(el).attr('rel') || 'LINK').toUpperCase();
    const href = $(el).attr('href')?.trim() || '';
    if (href) {
      allLinks.push({ rel, href });
    }
  });

  // ─── 13. EXTRACT ALL <META> TAGS (Screenshots 2 & 3) ───
  const allMetas = [];
  $('meta').each((_, el) => {
    const name = $(el).attr('name');
    const property = $(el).attr('property');
    const httpEquiv = $(el).attr('http-equiv');
    const charset = $(el).attr('charset');
    const content = $(el).attr('content');

    let key = '';
    let val = '';

    if (name) {
      key = name.toUpperCase();
      val = content || '';
    } else if (property) {
      key = property.toUpperCase();
      val = content || '';
    } else if (httpEquiv) {
      key = httpEquiv.toUpperCase();
      val = content || '';
    } else if (charset) {
      key = 'CHARSET';
      val = charset;
    }

    if (key && val) {
      allMetas.push({ key, content: val });
    }
  });

  // Sort metas alphabetically by key
  allMetas.sort((a, b) => a.key.localeCompare(b.key));

  // ─── 14. EXTRACT ALL <SCRIPT> TAGS (Screenshot 3) ───
  const allScripts = [];
  $('script').each((_, el) => {
    const rawType = $(el).attr('type')?.trim();
    const type = rawType ? rawType.toUpperCase() : 'SCRIPT';
    const src = $(el).attr('src')?.trim() || '';
    if (src) {
      allScripts.push({ type, src });
    }
  });

  // ─── 15. EXTRACT XFN / REL ATTR (Screenshot 3) ───
  const xfnLinks = [];
  $('a[rel]').each((_, el) => {
    const rel = $(el).attr('rel')?.toUpperCase().trim();
    const href = $(el).attr('href')?.trim() || '';
    const text = $(el).text().replace(/\s+/g, ' ').trim() || href || '—';
    if (rel) {
      xfnLinks.push({ rel, href, text });
    }
  });

  // ─── WORD COUNT & CONTENT ───
  const bodyText = $('body').text().replace(/\s+/g, ' ').trim();
  const wordCount = bodyText ? bodyText.split(/\s+/).length : 0;

  if (wordCount < 150) {
    deduct(6, {
      category: 'Content Quality',
      severity: 'Medium',
      title: 'Low Text Word Count (Thin Content Risk)',
      description: `Page text contains approximately ${wordCount} words. Pages under 200 words risk being flagged as thin content by search engines.`,
      recommendation: 'Enrich page with comprehensive, helpful content addressing user intent.'
    });
  } else {
    addPass({
      category: 'Content Quality',
      title: 'Substantial Text Content',
      description: `Page contains approximately ${wordCount} words of text.`
    });
  }

  // ─── FINAL GRADE & SUMMARY ───
  score = Math.max(0, Math.min(100, Math.round(score)));
  let grade = 'F';
  if (score >= 95) grade = 'A+';
  else if (score >= 88) grade = 'A';
  else if (score >= 78) grade = 'B';
  else if (score >= 68) grade = 'C';
  else if (score >= 58) grade = 'D';

  const origin = parsedTarget.origin;

  // External SEO diagnostic tools
  const tools = [
    { name: 'Google Rich Results Test', url: `https://search.google.com/test/rich-results?url=${encodeURIComponent(targetUrl)}`, icon: '🔍', desc: 'Validate structured data and rich snippet eligibility' },
    { name: 'Google PageSpeed Insights', url: `https://pagespeed.web.dev/analysis?url=${encodeURIComponent(targetUrl)}`, icon: '⚡', desc: 'Analyze real-user Core Web Vitals and lab diagnostics' },
    { name: 'Schema.org Validator', url: `https://validator.schema.org/#url=${encodeURIComponent(targetUrl)}`, icon: '📊', desc: 'Direct schema specification validation' },
    { name: 'W3C HTML Validator', url: `https://validator.w3.org/nu/?doc=${encodeURIComponent(targetUrl)}`, icon: '🧾', desc: 'Official HTML5 markup conformance test' },
    { name: 'Security Headers', url: `https://securityheaders.com/?q=${encodeURIComponent(targetUrl)}`, icon: '🛡️', desc: 'Independent HTTP security header grade check' },
    { name: 'SSL Labs SSL Server Test', url: `https://www.ssllabs.com/ssltest/analyze.html?d=${parsedTarget.hostname}`, icon: '🔒', desc: 'Deep TLS configuration and cipher analysis' }
  ];

  return {
    url: targetUrl,
    hostname: parsedTarget.hostname,
    origin,
    scanTime: new Date().toISOString(),
    durationMs,
    score,
    grade,
    summary: {
      issuesCount: issues.length,
      passesCount: passes.length,
      criticalCount: issues.filter(i => i.severity === 'Critical').length,
      highCount: issues.filter(i => i.severity === 'High').length,
      warningCount: issues.filter(i => i.severity === 'Warning' || i.severity === 'Medium').length,
      lowCount: issues.filter(i => i.severity === 'Low').length,
    },
    meta: {
      title: titleData,
      description: descData,
      keywords: {
        raw: metaKeywords,
        count: keywordsList.length,
        list: keywordsList
      },
      author: metaAuthor,
      publisher: metaPublisher,
      copyright: metaCopyright,
      themeColor: metaThemeColor,
      viewport: metaViewport,
      canonical: { href: canonicalHref, status: canonicalStatus },
      robots: { metaRobots, xRobots, isNoIndex, isNoFollow, tagDisplay: robotsTagDisplay },
      lang: htmlLang,
      hasViewport,
      hasCharset,
      wordCount,
      robotsUrl: `${origin}/robots.txt`,
      sitemapUrl: `${origin}/sitemap.xml`
    },
    headings: {
      h1Count,
      h2Count,
      h3Count,
      h4Count,
      h5Count,
      h6Count,
      totalHeadings: headings.length,
      counts: {
        h1: h1Count,
        h2: h2Count,
        h3: h3Count,
        h4: h4Count,
        h5: h5Count,
        h6: h6Count
      },
      outline: headings
    },
    openGraph: {
      type: ogType,
      url: ogUrl || targetUrl,
      title: ogTitle || rawTitle,
      description: ogDesc || metaDesc,
      image: ogImage,
      siteName: ogSiteName,
      locale: ogLocale
    },
    twitterCard: {
      card: twitterCard || 'summary',
      site: twitterSite,
      creator: twitterCreator,
      title: twitterTitle,
      description: twitterDesc,
      image: twitterImage
    },
    structuredData: {
      types: [...new Set(schemaList)],
      hasJsonLd: schemaList.length > 0,
      jsonLdError
    },
    images: {
      total: totalImages,
      withAlt: withAltCount,
      missingAlt: missingAltCount,
      withTitle: withTitleCount,
      withoutTitle: withoutTitleCount,
      list: detailedImagesList,
      sampleIssues: detailedImagesList.filter(i => !i.hasAlt).slice(0, 10)
    },
    links: {
      total: totalAnchorLinks,
      unique: uniqueCount,
      internalUnique: internalUniqueCount,
      withoutTitle: linksWithoutTitleCount,
      internal: internalLinksCount,
      external: externalLinksCount,
      emptyOrPlaceholder: emptyLinksCount,
      list: uniqueLinksList
    },
    allLinks,
    allMetas,
    allScripts,
    xfnLinks,
    tools,
    issues,
    passes
  };
}
