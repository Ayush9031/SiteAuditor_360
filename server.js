import 'dotenv/config';
import express from "express";
import fetch from "node-fetch";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import * as cheerio from "cheerio";
import puppeteer from "puppeteer";
import axeSource from "axe-core";
import fs from "fs";
import axios from "axios";
import http from "http";
import https from "https";
import { validateSafePublicUrl } from "./ssrfGuard.js";
import { enrichAxeResults } from "./a11yRulesMapper.js";
import { analyzeSecurityHeaders } from "./securityHeadersEngine.js";
import { analyzeSeo } from "./seoEngine.js";
import { WebsiteImageExtractor } from "./imageCrawler.js";
import { registerSeoComparatorRoutes } from "./seoComparatorEngine.js";
import { registerTestcaseGeneratorRoutes } from "./testcaseGeneratorEngine.js";

const AXE_SOURCE_STR = axeSource.source || axeSource.default?.source;

// Keep-alive connection pooling
const httpAgent = new http.Agent({ keepAlive: true, maxSockets: 50 });
const httpsAgent = new https.Agent({ keepAlive: true, maxSockets: 50 });

// Fast in-memory TTL cache
class MemoryCache {
  constructor(defaultTtlMs = 3 * 60 * 1000, maxSize = 300) {
    this.defaultTtlMs = defaultTtlMs;
    this.maxSize = maxSize;
    this.cache = new Map();
  }
  get(key) {
    const entry = this.cache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expires) {
      this.cache.delete(key);
      return null;
    }
    return entry.data;
  }
  set(key, data, ttlMs = this.defaultTtlMs) {
    if (this.cache.size >= this.maxSize) {
      const oldestKey = this.cache.keys().next().value;
      this.cache.delete(oldestKey);
    }
    this.cache.set(key, { data, expires: Date.now() + ttlMs });
  }
}

const pageSpeedCache = new MemoryCache(5 * 60 * 1000); // 5 min
const a11y2Cache = new MemoryCache(3 * 60 * 1000); // 3 min
const a11yClassicCache = new MemoryCache(3 * 60 * 1000); // 3 min
const w3cCache = new MemoryCache(5 * 60 * 1000); // 5 min
const secHeadersCache = new MemoryCache(3 * 60 * 1000); // 3 min
const seoCache = new MemoryCache(3 * 60 * 1000); // 3 min

// Shared Warmed Puppeteer Browser (Singleton Pool)
let sharedBrowser = null;
let browserInitPromise = null;

async function getSharedBrowser() {
  if (sharedBrowser && sharedBrowser.connected) {
    return sharedBrowser;
  }
  if (browserInitPromise) {
    return browserInitPromise;
  }
  browserInitPromise = (async () => {
    try {
      sharedBrowser = await puppeteer.launch({
        headless: true,
        args: [
          '--no-sandbox',
          '--disable-setuid-sandbox',
          '--disable-dev-shm-usage',
          '--disable-gpu',
          '--no-first-run',
          '--disable-default-apps',
          '--disable-extensions',
          '--disable-sync',
          '--disable-background-networking',
          '--disable-breakpad',
          '--disable-component-update'
        ]
      });
      sharedBrowser.on('disconnected', () => {
        sharedBrowser = null;
      });
      return sharedBrowser;
    } finally {
      browserInitPromise = null;
    }
  })();
  return browserInitPromise;
}

const app = express();
app.use(cors());
app.use(express.json({ limit: "15mb" }));
app.use(express.urlencoded({ extended: true, limit: "15mb" }));

const PORT = process.env.PORT || 3000;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

app.use(express.static(path.join(__dirname, "public")));
app.use('/seo-meta-comparator', express.static(path.join(__dirname, 'public/seo-meta-comparator')));
registerSeoComparatorRoutes(app);
app.use('/qa-testcase-generator', express.static(path.join(__dirname, 'public/qa-testcase-generator')));
registerTestcaseGeneratorRoutes(app);

// Dedicated Tool Page Clean Routes
const toolRoutes = [
  'dead-links',
  'accessibility',
  'w3c-validator',
  'security-scan',
  'accessibility-2',
  'security-headers',
  'seo-audit',
  'image-extractor',
  'qa-testcase-generator',
  'seo-meta-comparator'
];
toolRoutes.forEach(route => {
  app.get(`/${route}`, (req, res) => res.sendFile(path.join(__dirname, `public/${route}/index.html`)));
  app.get(`/${route}/`, (req, res) => res.sendFile(path.join(__dirname, `public/${route}/index.html`)));
});

// Serve favicon for Google Search SERPs & browsers
app.get('/favicon.ico', (req, res) => res.sendFile(path.join(__dirname, 'public/logo.png')));

// Security and Cache headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  if (req.path.startsWith('/pagespeed') || req.path.startsWith('/api/')) {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.set('Pragma', 'no-cache');
    res.set('Expires', '0');
  }
  next();
});

// ─── PAGESPEED API ───
const PSI_API_KEY = process.env.PSI_API_KEY || "";

app.get("/pagespeed", async (req, res) => {
  try {
    const { url, strategy = "mobile" } = req.query;
    if (!url) return res.status(400).json({ error: "URL required" });

    // Cache hit check
    const cacheKey = `${url}__${strategy}`;
    const cached = pageSpeedCache.get(cacheKey);
    if (cached) {
      console.log(`PageSpeed [CACHE HIT]: ${strategy} for ${url}`);
      return res.json(cached);
    }

    console.log(`PageSpeed: ${strategy} audit for ${url}`);

    // Try Google REST API first
    let apiData = null;
    const baseUrl = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(url)}&strategy=${strategy}&category=performance&category=accessibility&category=best-practices&category=seo`;

    // Attempt 1: With API key
    if (PSI_API_KEY) {
      try {
        const r = await fetch(baseUrl + "&key=" + PSI_API_KEY, { agent: httpsAgent });
        if (r.ok) apiData = await r.json();
        else console.warn("API key returned", r.status);
      } catch(_) {}
    }

    // Attempt 2: Without key
    if (!apiData) {
      try {
        const r = await fetch(baseUrl, { agent: httpsAgent });
        if (r.ok) apiData = await r.json();
        else console.warn("No-key returned", r.status);
      } catch(_) {}
    }

    // Attempt 3: Puppeteer scrape of pagespeed.web.dev
    if (!apiData) {
      console.log("API failed, using Puppeteer to scrape pagespeed.web.dev...");
      let browser = null;
      try {
        browser = await puppeteer.launch({
          headless: true,
          args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage', '--disable-gpu']
        });
        const page = await browser.newPage();
        const psiUrl = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(url)}&strategy=${strategy}&category=performance&category=accessibility&category=best-practices&category=seo`;
        
        // Use page.goto to fetch the JSON through a real browser (bypasses anonymous quota)
        await page.goto(psiUrl, { waitUntil: 'networkidle0', timeout: 120000 });
        const bodyText = await page.evaluate(() => document.body.innerText);
        apiData = JSON.parse(bodyText);
        await browser.close();
        browser = null;
      } catch(e) {
        console.error("Puppeteer fallback error:", e.message);
        if (browser) try { await browser.close(); } catch(_) {}
      }
    }

    if (!apiData || !apiData.lighthouseResult) {
      throw new Error("All methods failed. Please enable PageSpeed Insights API: https://console.cloud.google.com/apis/library/pagespeedonline.googleapis.com");
    }

    const lighthouseResult = apiData.lighthouseResult;
    const audits = lighthouseResult.audits;
    const categories = lighthouseResult.categories;
    
    // Use Google's own score (0-1) to determine status — matches pagespeed.web.dev exactly
    const scoreToStatus = (score) => {
      if (score === null || score === undefined) return "average";
      if (score >= 0.9) return "good";
      if (score >= 0.5) return "average";
      return "poor";
    };

    const getMetric = (id) => {
      const a = audits[id];
      if (!a) return null;
      return { value: a.numericValue, displayValue: a.displayValue, status: scoreToStatus(a.score) };
    };

    // CrUX real-user data (same as "Discover what your real users are experiencing" on pagespeed.web.dev)
    const crux = apiData.loadingExperience?.metrics || {};
    const cruxCategory = (key) => {
      const m = crux[key];
      if (!m) return null;
      return { percentile: m.percentile, category: m.category?.toLowerCase() || "average" };
    };

    const result = {
      scores: {
        performance: Math.round((categories.performance?.score || 0) * 100),
        accessibility: Math.round((categories.accessibility?.score || 0) * 100),
        bestPractices: Math.round((categories["best-practices"]?.score || 0) * 100),
        seo: Math.round((categories.seo?.score || 0) * 100),
      },
      coreWebVitals: {
        fcp: getMetric("first-contentful-paint"),
        lcp: getMetric("largest-contentful-paint"),
        tbt: getMetric("total-blocking-time"),
        cls: getMetric("cumulative-layout-shift"),
        speedIndex: getMetric("speed-index"),
        inp: getMetric("interaction-to-next-paint")
      },
      cruxData: {
        overallCategory: apiData.loadingExperience?.overall_category || null,
        fcp: cruxCategory("FIRST_CONTENTFUL_PAINT_MS"),
        lcp: cruxCategory("LARGEST_CONTENTFUL_PAINT_MS"),
        cls: cruxCategory("CUMULATIVE_LAYOUT_SHIFT_SCORE"),
        inp: cruxCategory("INTERACTION_TO_NEXT_PAINT"),
        ttfb: cruxCategory("EXPERIMENTAL_TIME_TO_FIRST_BYTE")
      },
      opportunities: Object.values(audits || {})
        .filter(a => a.details && a.details.type === "opportunity" && a.score !== null && a.score < 1)
        .sort((a, b) => (a.score || 0) - (b.score || 0))
        .map(a => ({ title: a.title, description: a.description, savings: a.displayValue || "N/A" }))
    };
    pageSpeedCache.set(cacheKey, result);
    console.log(`PageSpeed: ${strategy} done — Score: ${result.scores.performance}`);
    res.json(result);
  } catch (err) {
    console.error("PageSpeed Error:", err.message);
    res.status(500).json({ error: err.message });
  }
});


// Accessibility API (Axe-Core & WAVE Diagnostics Engine)
app.get("/api/accessibility", async (req, res) => {
  const rawUrl = req.query.url;
  if (!rawUrl) return res.status(400).json({ error: "Website URL is required." });

  // 1. SSRF & Security Validation
  const validation = await validateSafePublicUrl(rawUrl);
  if (!validation.ok) {
    return res.status(400).json({ error: validation.error });
  }
  const targetUrl = validation.url;

  // 2. In-memory Cache Check
  const cachedReport = a11yClassicCache.get(targetUrl);
  if (cachedReport) {
    console.log(`[A11yClassic CACHE HIT]: ${targetUrl}`);
    return res.json(cachedReport);
  }

  console.log(`[A11yClassic] Starting comprehensive scan for: ${targetUrl}`);

  let page = null;
  try {
    const browser = await getSharedBrowser();
    page = await browser.newPage();
    page.setDefaultNavigationTimeout(22000);
    page.setDefaultTimeout(22000);
    await page.setViewport({ width: 1366, height: 768 });

    // Request Interception: Keep CSS stylesheets and fonts for accurate color contrast calculations
    // Only abort heavy streaming video/audio and tracking beacons
    await page.setRequestInterception(true);
    page.on('request', req => {
      try {
        const u = new URL(req.url());
        if (u.protocol !== 'http:' && u.protocol !== 'https:') {
          return req.abort();
        }
        if (u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '169.254.169.254') {
          return req.abort();
        }
        const rt = req.resourceType();
        if (['media', 'websocket'].includes(rt)) {
          return req.abort();
        }
        const host = u.hostname.toLowerCase();
        if (host.includes('google-analytics') || host.includes('doubleclick') || host.includes('facebook.net') || host.includes('hotjar') || host.includes('clarity.ms')) {
          return req.abort();
        }
        req.continue();
      } catch (_) {
        req.continue();
      }
    });

    // Navigate to page
    try {
      await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 18000 });
    } catch (e) {
      console.warn(`[A11yClassic] Navigation soft warning: ${e.message}`);
    }

    // Allow CSSOM calculations and client-side rendering (React/Next/WordPress) to settle
    await page.evaluate(async () => {
      try {
        if (document.fonts && document.fonts.ready) {
          await Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 800))]);
        }
      } catch (_) {}
      await new Promise(r => setTimeout(r, 400));
    });

    // Deep DOM Inspection: Headings hierarchy, HTML5 landmarks, ARIA attributes, content stats
    const domData = await page.evaluate(() => {
      // 1. Headings & Sequence
      const headingEls = Array.from(document.querySelectorAll('h1, h2, h3, h4, h5, h6'));
      const headings = headingEls.map(h => {
        const level = parseInt(h.tagName.substring(1), 10);
        const text = (h.innerText || h.textContent || '').trim().replace(/\s+/g, ' ').substring(0, 100);
        return {
          level,
          tag: h.tagName.toLowerCase(),
          text: text || '(Empty Heading)',
          isEmpty: !text
        };
      });

      const headingIssues = [];
      const h1s = headings.filter(h => h.level === 1);
      if (h1s.length === 0) {
        headingIssues.push({
          type: 'warning',
          title: 'Missing Top-Level Heading (H1)',
          message: 'No <h1> heading was found. A top-level heading provides essential orientation for screen readers.'
        });
      } else if (h1s.length > 1) {
        headingIssues.push({
          type: 'info',
          title: 'Multiple <h1> Headings Detected',
          message: `Found ${h1s.length} <h1> headings. WCAG recommends a single primary <h1> per document.`
        });
      }

      for (let i = 0; i < headings.length - 1; i++) {
        const curr = headings[i].level;
        const next = headings[i + 1].level;
        if (next > curr + 1) {
          headingIssues.push({
            type: 'warning',
            title: 'Skipped Heading Level',
            message: `<${headings[i].tag}> ("${headings[i].text.substring(0, 28)}...") is directly followed by <${headings[i + 1].tag}> ("${headings[i + 1].text.substring(0, 28)}..."). Heading hierarchy should not skip levels.`
          });
        }
      }

      const emptyHeadings = headings.filter(h => h.isEmpty);
      if (emptyHeadings.length > 0) {
        headingIssues.push({
          type: 'warning',
          title: 'Empty Heading Elements',
          message: `Found ${emptyHeadings.length} heading tag(s) without text content.`
        });
      }

      // 2. HTML5 Landmark Regions
      const landmarks = {
        header: document.querySelectorAll('header, [role="banner"]').length,
        nav: document.querySelectorAll('nav, [role="navigation"]').length,
        main: document.querySelectorAll('main, [role="main"]').length,
        footer: document.querySelectorAll('footer, [role="contentinfo"]').length,
        aside: document.querySelectorAll('aside, [role="complementary"]').length,
        section: document.querySelectorAll('section').length,
        article: document.querySelectorAll('article').length,
        lists: document.querySelectorAll('ul, ol, dl').length,
        tables: document.querySelectorAll('table').length
      };
      const totalLandmarks = landmarks.header + landmarks.nav + landmarks.main + landmarks.footer + landmarks.aside + landmarks.section + landmarks.article;

      // 3. ARIA Attributes & Usage
      const ariaElements = document.querySelectorAll('[aria-label], [aria-labelledby], [aria-describedby], [aria-hidden], [aria-expanded], [aria-live], [aria-current], [aria-controls], [role]');
      let totalAriaAttributes = 0;
      ariaElements.forEach(el => {
        for (const attr of el.attributes) {
          if (attr.name.startsWith('aria-') || attr.name === 'role') totalAriaAttributes++;
        }
      });
      const uniqueRoles = Array.from(new Set(Array.from(document.querySelectorAll('[role]')).map(el => el.getAttribute('role')))).filter(Boolean);

      // 4. Content Statistics
      const totalImages = document.querySelectorAll('img').length;
      const imagesWithAlt = document.querySelectorAll('img[alt]').length;
      const imagesMissingAlt = totalImages - imagesWithAlt;
      const totalForms = document.querySelectorAll('form').length;
      const formInputs = document.querySelectorAll('input:not([type="hidden"]), select, textarea').length;
      const totalLinks = document.querySelectorAll('a[href]').length;
      const emptyLinks = Array.from(document.querySelectorAll('a[href]')).filter(a => !(a.innerText || a.getAttribute('aria-label') || a.querySelector('img[alt]'))).length;

      return {
        title: document.title || 'Webpage',
        lang: document.documentElement.getAttribute('lang') || 'Not specified',
        headings,
        headingIssues,
        landmarks,
        totalLandmarks,
        totalAriaAttributes,
        uniqueRoles,
        stats: {
          totalImages,
          imagesWithAlt,
          imagesMissingAlt,
          totalForms,
          formInputs,
          totalLinks,
          emptyLinks
        }
      };
    });

    if (!AXE_SOURCE_STR) throw new Error("Axe-Core library source not available.");
    await page.addScriptTag({ content: AXE_SOURCE_STR });

    // Execute Axe-Core with full WCAG 2.0, 2.1, 2.2 rules
    const axeResults = await page.evaluate(async () => {
      return await window.axe.run(document, {
        runOnly: {
          type: "tag",
          values: [
            "wcag2a",
            "wcag2aa",
            "wcag2aaa",
            "wcag21a",
            "wcag21aa",
            "wcag22aa",
            "best-practice"
          ]
        },
        resultTypes: ["violations", "passes", "incomplete"]
      });
    });

    // Enrich findings using the rule metadata engine
    const enrichedReport = enrichAxeResults(axeResults, targetUrl, domData.title);

    const violations = axeResults.violations || [];
    const passes = axeResults.passes || [];
    const incomplete = axeResults.incomplete || [];

    // Calculate accurate WAVE categories
    const contrastViolations = violations.filter(v => v.id.includes("color") || v.id.includes("contrast"));
    const contrastRulesCount = contrastViolations.length;
    const contrastErrorNodes = contrastViolations.reduce((sum, v) => sum + (v.nodes ? v.nodes.length : 0), 0);

    const otherViolations = violations.filter(v => !v.id.includes("color") && !v.id.includes("contrast"));
    const otherRulesCount = otherViolations.length;
    const otherErrorNodes = otherViolations.reduce((sum, v) => sum + (v.nodes ? v.nodes.length : 0), 0);

    const totalErrorRules = violations.length;
    const totalErrorNodes = contrastErrorNodes + otherErrorNodes;

    const alertRulesCount = incomplete.length;
    const alertNodes = incomplete.reduce((sum, v) => sum + (v.nodes ? v.nodes.length : 0), 0);

    const featureRulesCount = passes.length;
    const positiveFeaturesCount = featureRulesCount + (domData.stats.imagesWithAlt || 0) + (domData.lang !== 'Not specified' ? 1 : 0);

    const structureCount = (domData.headings.length || 0) + (domData.totalLandmarks || 0);
    const ariaCount = domData.totalAriaAttributes || (domData.uniqueRoles.length > 0 ? domData.uniqueRoles.length : 0);

    const score = enrichedReport.score || 0;
    const aimScore = Math.max(0, Math.min(10, parseFloat((score / 10).toFixed(1))));

    const payload = {
      url: targetUrl,
      timestamp: new Date().toISOString(),
      score: score,
      complianceStatus: enrichedReport.complianceStatus,
      summary: {
        errors: totalErrorRules,
        errorNodes: totalErrorNodes,
        contrastErrors: contrastRulesCount,
        contrastErrorNodes: contrastErrorNodes,
        otherErrors: otherRulesCount,
        otherErrorNodes: otherErrorNodes,
        alerts: alertRulesCount,
        alertNodes: alertNodes,
        features: featureRulesCount,
        positiveFeatures: positiveFeaturesCount,
        structure: structureCount,
        aria: ariaCount,
        aimScore: aimScore
      },
      domData: domData,
      categories: enrichedReport.categories,
      items: enrichedReport.items,
      manualReviewItems: enrichedReport.manualReviewItems
    };

    a11yClassicCache.set(targetUrl, payload);
    console.log(`[A11yClassic] Scan complete: ${targetUrl} — Score: ${score}/100 (AIM: ${aimScore}/10), Total Violations: ${totalErrorRules} (${totalErrorNodes} elements), Contrast: ${contrastRulesCount} (${contrastErrorNodes} elements)`);
    res.json(payload);

  } catch (err) {
    console.error("Accessibility Error:", err.message);
    res.status(500).json({ error: `Accessibility scan failed: ${err.message}` });
  } finally {
    if (page) {
      try { await page.close(); } catch (_) {}
    }
  }
});

// ─── ACCESSIBILITY TESTING 2 (SKYNET & WCAG 2.2 ENGINE) ───

app.get("/api/accessibility2/scan", async (req, res) => {
  const rawUrl = req.query.url;
  if (!rawUrl) return res.status(400).json({ error: "Website URL is required." });

  // SSRF & Security Validation
  const validation = await validateSafePublicUrl(rawUrl);
  if (!validation.ok) {
    return res.status(400).json({ error: validation.error });
  }

  const targetUrl = validation.url;

  // In-memory Cache Check
  const cachedReport = a11y2Cache.get(targetUrl);
  if (cachedReport) {
    console.log(`[A11y2 CACHE HIT]: ${targetUrl}`);
    return res.json(cachedReport);
  }

  console.log(`[A11y2] Starting fast scan for: ${targetUrl}`);

  let page = null;
  try {
    const browser = await getSharedBrowser();
    page = await browser.newPage();
    page.setDefaultNavigationTimeout(18000);
    page.setDefaultTimeout(18000);
    await page.setViewport({ width: 1366, height: 768 });

    // High-performance request interception: block media, images, trackers & non-http protocols
    await page.setRequestInterception(true);
    page.on('request', req => {
      try {
        const u = new URL(req.url());
        if (u.protocol !== 'http:' && u.protocol !== 'https:') {
          return req.abort();
        }
        if (u.hostname === 'localhost' || u.hostname === '127.0.0.1' || u.hostname === '169.254.169.254') {
          return req.abort();
        }
        const resourceType = req.resourceType();
        // Drop images, video, audio, font downloads (axe tests DOM attributes and computed CSS)
        if (['image', 'media', 'font'].includes(resourceType)) {
          return req.abort();
        }
        // Block heavy tracking beacons
        const host = u.hostname.toLowerCase();
        if (host.includes('google-analytics') || host.includes('doubleclick') || host.includes('facebook.net') || host.includes('hotjar') || host.includes('clarity.ms')) {
          return req.abort();
        }
        req.continue();
      } catch (_) {
        req.continue();
      }
    });

    // Fast navigation: domcontentloaded is enough because scripts are allowed to execute
    try {
      await page.goto(targetUrl, { waitUntil: 'domcontentloaded', timeout: 15000 });
    } catch (e) {
      console.warn(`[A11y2] Navigation soft warning: ${e.message}`);
    }

    // Brief 300ms pause for client-side frameworks (React/Next/Vue) to hydrate DOM
    await new Promise(r => setTimeout(r, 300));

    const pageMeta = await page.evaluate(() => ({
      title: document.title || "Untitled Document",
      lang: document.documentElement.getAttribute("lang") || "Not specified",
      headings: Array.from(document.querySelectorAll("h1, h2, h3, h4, h5, h6")).map(h => ({
        tag: h.tagName.toLowerCase(),
        text: (h.textContent || "").trim().substring(0, 80)
      })),
      linksCount: document.querySelectorAll("a[href]").length,
      imagesCount: document.querySelectorAll("img").length,
      formsCount: document.querySelectorAll("form").length
    }));

    if (!AXE_SOURCE_STR) {
      throw new Error("Axe-Core library not available.");
    }
    await page.addScriptTag({ content: AXE_SOURCE_STR });

    // Execute Axe-Core with full WCAG 2.0, 2.1, 2.2 tags
    const axeResults = await page.evaluate(async () => {
      return await window.axe.run(document, {
        runOnly: {
          type: "tag",
          values: [
            "wcag2a",
            "wcag2aa",
            "wcag2aaa",
            "wcag21a",
            "wcag21aa",
            "wcag22aa",
            "best-practice"
          ]
        },
        resultTypes: ["violations", "passes", "incomplete"]
      });
    });

    const report = enrichAxeResults(axeResults, targetUrl, pageMeta.title);
    report.meta = pageMeta;

    // Cache the report for near-instant repeated retrieval
    a11y2Cache.set(targetUrl, report);

    console.log(`[A11y2] Fast scan complete: ${targetUrl} — Score: ${report.score}, Passed: ${report.summary.passed}, Failed: ${report.summary.failed}`);
    return res.json(report);

  } catch (err) {
    console.error("[A11y2] Scan failed:", err.message);
    return res.status(500).json({
      error: `Accessibility scan failed: ${err.message}. Please ensure the URL is publicly reachable.`
    });
  } finally {
    if (page) {
      try { await page.close(); } catch (_) {}
    }
  }
});

// PDF Report Generator (Server-Side Puppeteer Render)
function renderPdfReportHtml(report) {
  const safeStr = (s) => (s || "").toString().replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const s = report.summary || {};
  const score = report.score || 0;
  const scoreColor = score >= 90 ? "#059669" : (score >= 70 ? "#d97706" : "#dc2626");

  const categoryRows = Object.entries(report.categories || {}).map(([cat, data]) => `
    <tr>
      <td style="font-weight:600; padding:8px 12px; border-bottom:1px solid #e2e8f0;">${safeStr(cat)}</td>
      <td style="padding:8px 12px; text-align:center; border-bottom:1px solid #e2e8f0; color:#059669; font-weight:bold;">${data.passed || 0}</td>
      <td style="padding:8px 12px; text-align:center; border-bottom:1px solid #e2e8f0; color:#dc2626; font-weight:bold;">${data.failed || 0}</td>
      <td style="padding:8px 12px; text-align:center; border-bottom:1px solid #e2e8f0; color:#d97706; font-weight:bold;">${data.manualReview || 0}</td>
      <td style="padding:8px 12px; text-align:center; border-bottom:1px solid #e2e8f0; font-weight:bold;">${data.total || 0}</td>
    </tr>
  `).join("");

  const issueCards = (report.items || []).filter(i => i.status !== "Pass").map((item, idx) => {
    const isFail = item.status === "Fail";
    const statusBg = isFail ? "#fee2e2" : "#fef3c7";
    const statusColor = isFail ? "#991b1b" : "#92400e";
    const sevColor = item.severity === "Critical" ? "#dc2626" : (item.severity === "Serious" ? "#ea580c" : (item.severity === "Moderate" ? "#d97706" : "#4b5563"));

    return `
      <div style="border:1px solid #e2e8f0; border-radius:8px; padding:14px; margin-bottom:16px; page-break-inside:avoid; background:#ffffff;">
        <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:8px;">
          <h4 style="margin:0; font-size:15px; color:#0f172a;">#${idx + 1}. ${safeStr(item.issue)}</h4>
          <div style="display:flex; gap:6px;">
            <span style="background:${statusBg}; color:${statusColor}; font-size:11px; font-weight:700; padding:2px 8px; border-radius:4px; text-transform:uppercase;">${safeStr(item.status)}</span>
            <span style="background:#f1f5f9; color:${sevColor}; border:1px solid #cbd5e1; font-size:11px; font-weight:700; padding:2px 8px; border-radius:4px;">${safeStr(item.severity)}</span>
          </div>
        </div>
        <p style="margin:4px 0 8px 0; font-size:13px; color:#475569;">${safeStr(item.description)}</p>
        
        <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:8px; font-size:12px; margin-bottom:10px; background:#f8fafc; padding:8px 12px; border-radius:6px;">
          <div><strong style="color:#64748b;">WCAG:</strong> ${safeStr(item.wcag)} (Level ${safeStr(item.level)})</div>
          <div><strong style="color:#64748b;">Disability:</strong> ${safeStr(item.disability)}</div>
          <div><strong style="color:#64748b;">Occurrences:</strong> ${item.occurrences || 1}</div>
        </div>

        <div style="margin-bottom:8px;">
          <div style="font-size:11px; font-weight:bold; color:#64748b; text-transform:uppercase; margin-bottom:3px;">Why it Matters:</div>
          <div style="font-size:12px; color:#334155;">${safeStr(item.whyItMatters)}</div>
        </div>

        ${item.element && item.element !== 'N/A' ? `
          <div style="margin-bottom:8px;">
            <div style="font-size:11px; font-weight:bold; color:#64748b; text-transform:uppercase; margin-bottom:3px;">Selector:</div>
            <code style="font-size:11px; background:#f1f5f9; padding:2px 6px; border-radius:4px; color:#0f172a; word-break:break-all;">${safeStr(item.element)}</code>
          </div>
        ` : ''}

        ${item.htmlSnippet ? `
          <div style="margin-bottom:8px;">
            <div style="font-size:11px; font-weight:bold; color:#64748b; text-transform:uppercase; margin-bottom:3px;">Code Snippet:</div>
            <pre style="background:#0f172a; color:#f8fafc; padding:8px 10px; border-radius:4px; font-size:11px; overflow-x:hidden; white-space:pre-wrap; word-break:break-all; margin:0;">${safeStr(item.htmlSnippet)}</pre>
          </div>
        ` : ''}

        <div style="background:#f0fdf4; border-left:3px solid #16a34a; padding:8px 12px; border-radius:0 4px 4px 0;">
          <strong style="color:#15803d; font-size:12px;">Recommended Fix:</strong>
          <p style="margin:2px 0 0 0; font-size:12px; color:#166534;">${safeStr(item.recommendation)}</p>
        </div>
      </div>
    `;
  }).join("");

  const manualList = (report.manualReviewItems || []).map((m, idx) => `
    <div style="border:1px solid #fed7aa; background:#fffaf0; border-radius:6px; padding:12px; margin-bottom:12px; page-break-inside:avoid;">
      <h5 style="margin:0 0 4px 0; color:#9a3412; font-size:13px;">${idx + 1}. ${safeStr(m.title)} (${safeStr(m.wcag)} - Level ${safeStr(m.level)})</h5>
      <p style="margin:0 0 6px 0; font-size:12px; color:#431407;">${safeStr(m.description)}</p>
      <div style="font-size:11px; color:#7c2d12;"><strong>Testing Method:</strong> ${safeStr(m.testMethod)}</div>
    </div>
  `).join("");

  return `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <title>Accessibility Audit Report - ${safeStr(report.url)}</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; color: #0f172a; margin: 0; padding: 24px; line-height: 1.5; font-size: 13px; }
        h1, h2, h3, h4 { margin-top: 0; }
        .score-box { border: 2px solid ${scoreColor}; border-radius: 12px; padding: 16px 24px; text-align: center; }
        .grid-cards { display: grid; grid-template-columns: repeat(5, 1fr); gap: 12px; margin: 18px 0; }
        .card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 12px; text-align: center; }
        .card .num { font-size: 20px; font-weight: 800; display: block; margin-top: 4px; }
        table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 12px; }
        @media print { body { padding: 0; } }
      </style>
    </head>
    <body>
      <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:2px solid #e2e8f0; padding-bottom:16px; margin-bottom:20px;">
        <div>
          <h1 style="font-size:22px; margin-bottom:4px; color:#1e293b;">SiteAuditor 360 &mdash; Accessibility Report</h1>
          <div style="font-size:12px; color:#64748b;">
            <span>Target: <strong>${safeStr(report.url)}</strong></span> &bull; 
            <span>Date: ${new Date(report.timestamp).toLocaleString()}</span>
          </div>
        </div>
        <div class="score-box">
          <div style="font-size:11px; font-weight:700; color:#64748b; text-transform:uppercase;">Overall Score</div>
          <div style="font-size:32px; font-weight:900; color:${scoreColor};">${score}<span style="font-size:16px;">/100</span></div>
          <div style="font-size:10px; font-weight:600; color:${scoreColor}; text-transform:uppercase;">${safeStr(report.complianceStatus)}</div>
        </div>
      </div>

      <div class="grid-cards">
        <div class="card">
          <span style="color:#64748b; font-size:11px; text-transform:uppercase; font-weight:bold;">Total Checks</span>
          <span class="num" style="color:#2563eb;">${s.totalChecks || 0}</span>
        </div>
        <div class="card">
          <span style="color:#64748b; font-size:11px; text-transform:uppercase; font-weight:bold;">Passed</span>
          <span class="num" style="color:#059669;">${s.passed || 0}</span>
        </div>
        <div class="card">
          <span style="color:#64748b; font-size:11px; text-transform:uppercase; font-weight:bold;">Failed</span>
          <span class="num" style="color:#dc2626;">${s.failed || 0}</span>
        </div>
        <div class="card">
          <span style="color:#64748b; font-size:11px; text-transform:uppercase; font-weight:bold;">Warnings</span>
          <span class="num" style="color:#d97706;">${s.warnings || 0}</span>
        </div>
        <div class="card">
          <span style="color:#64748b; font-size:11px; text-transform:uppercase; font-weight:bold;">Manual Review</span>
          <span class="num" style="color:#7c3aed;">${s.manualReview || 0}</span>
        </div>
      </div>

      <div style="background:#eff6ff; border-left:4px solid #3b82f6; padding:10px 14px; border-radius:4px; margin-bottom:24px; font-size:12px; color:#1e40af;">
        <strong>Notice on Automated Accessibility Testing:</strong> Automated scanners typically evaluate 30% to 50% of WCAG criteria. A passing automated score does not guarantee complete WCAG compliance. Items listed under "Manual Review Required" must be evaluated with real assistive devices (e.g. screen readers, keyboard-only navigation).
      </div>

      <h3 style="border-bottom:1px solid #e2e8f0; padding-bottom:6px; margin-top:24px;">Category Breakdown</h3>
      <table>
        <thead>
          <tr style="background:#f1f5f9; text-align:left;">
            <th style="padding:8px 12px;">Category</th>
            <th style="padding:8px 12px; text-align:center;">Passed</th>
            <th style="padding:8px 12px; text-align:center;">Failed</th>
            <th style="padding:8px 12px; text-align:center;">Manual Review</th>
            <th style="padding:8px 12px; text-align:center;">Total</th>
          </tr>
        </thead>
        <tbody>
          ${categoryRows}
        </tbody>
      </table>

      <h3 style="border-bottom:1px solid #e2e8f0; padding-bottom:6px; margin-top:32px;">Detailed Violations &amp; Warnings (${(report.items || []).filter(i => i.status !== 'Pass').length})</h3>
      ${issueCards || '<p style="color:#059669; font-weight:bold;">Zero automated accessibility violations detected! 🎉</p>'}

      <h3 style="border-bottom:1px solid #e2e8f0; padding-bottom:6px; margin-top:32px;">Manual Review Required Items</h3>
      <p style="font-size:12px; color:#64748b; margin-bottom:12px;">The following criteria cannot be verified automatically and require human verification:</p>
      ${manualList}

      <div style="margin-top:40px; border-top:1px solid #e2e8f0; padding-top:12px; text-align:center; font-size:11px; color:#94a3b8;">
        Generated by SiteAuditor 360 &bull; Engine: Axe-Core v4.11 &amp; Puppeteer &bull; Evaluated against WCAG 2.0 / 2.1 / 2.2 Standards
      </div>
    </body>
    </html>
  `;
}

app.post("/api/accessibility2/report-pdf", async (req, res) => {
  let page = null;
  try {
    const reportData = req.body;
    if (!reportData || !reportData.url) {
      return res.status(400).send("Invalid report data provided.");
    }

    const htmlContent = renderPdfReportHtml(reportData);

    const browser = await getSharedBrowser();
    page = await browser.newPage();
    await page.setContent(htmlContent, { waitUntil: 'load' });

    const pdfBuffer = await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: { top: '15mm', bottom: '15mm', left: '15mm', right: '15mm' }
    });

    let hostname = "website";
    try { hostname = new URL(reportData.url).hostname; } catch (_) {}

    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="accessibility-report-${hostname}.pdf"`,
      'Content-Length': pdfBuffer.length
    });
    return res.end(pdfBuffer);
  } catch (err) {
    console.error("[A11y2] PDF generation error:", err.message);
    return res.status(500).send(`Failed to generate PDF report: ${err.message}`);
  } finally {
    if (page) {
      try { await page.close(); } catch (_) {}
    }
  }
});

// W3C Validation API
app.get("/api/w3c", async (req, res) => {
  try {
    let url = (req.query.url || "").trim();

    if (!url) {
      return res.status(400).json({ error: "URL required" });
    }
    if (!/^https?:\/\//i.test(url)) {
      url = `https://${url}`;
    }

    try {
      new URL(url);
    } catch (_) {
      return res.status(400).json({ error: "Invalid URL format provided" });
    }

    const cached = w3cCache.get(url);
    if (cached) {
      console.log(`[W3C Cache HIT] ${url}`);
      return res.json(cached);
    }

    const formatPayload = (messages, source = "w3c-nu") => {
      const list = Array.isArray(messages) ? messages : [];
      const errors = list.filter(m => m.type === "error" || m.type === "non-document-error");
      const warnings = list.filter(m => m.type === "info");
      return {
        source,
        summary: {
          total: list.length,
          errors: errors.length,
          warnings: warnings.length
        },
        issues: list.map(m => ({
          type: m.type === "non-document-error" ? "error" : (m.type || "info"),
          subType: m.subType || (m.type === "info" ? "warning" : ""),
          message: m.message || "Validation notice",
          line: m.lastLine || m.firstLine || "N/A",
          extract: m.extract || ""
        }))
      };
    };

    const w3cHeaders = {
      "User-Agent": "SiteAuditor360-HTMLValidator/1.0 (+https://siteauditor-360.pages.dev)",
      "Accept": "application/json"
    };

    let payload = null;
    try {
      const apiUrl = `https://validator.w3.org/nu/?out=json&doc=${encodeURIComponent(url)}`;
      const response = await fetch(apiUrl, {
        agent: httpsAgent,
        headers: w3cHeaders,
        signal: AbortSignal.timeout(10000)
      });
      if (response.ok) {
        const data = await response.json();
        const msgs = Array.isArray(data.messages) ? data.messages : [];
        const hasOnlyFetchError = msgs.length > 0 && msgs.every(m => m.type === "non-document-error");
        if (!hasOnlyFetchError) {
          payload = formatPayload(msgs, "w3c-nu");
        }
      }
    } catch (_) {}

    if (!payload) {
      const pageResp = await fetch(url, {
        redirect: "follow",
        headers: {
          "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
          "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8"
        },
        signal: AbortSignal.timeout(10000)
      });
      if (!pageResp.ok) {
        throw new Error(`Target website returned HTTP ${pageResp.status}`);
      }
      const html = await pageResp.text();
      if (!html || !html.trim()) {
        throw new Error("Target website returned an empty HTML response");
      }

      const postResp = await fetch("https://validator.w3.org/nu/?out=json", {
        method: "POST",
        agent: httpsAgent,
        headers: { ...w3cHeaders, "Content-Type": "text/html; charset=utf-8" },
        body: html,
        signal: AbortSignal.timeout(10000)
      });
      if (!postResp.ok) {
        throw new Error(`W3C validator responded with HTTP ${postResp.status}`);
      }
      const postData = await postResp.json();
      payload = formatPayload(postData.messages, "w3c-nu-post");
    }

    w3cCache.set(url, payload);
    res.json(payload);

  } catch (err) {
    res.status(500).json({ error: err.message || "W3C validation failed" });
  }
});

// ─── SECURITY HEADERS AUDITING (SCOTT HELME / SECURITYHEADERS.COM ENGINE) ───

function renderSecurityHeadersPdfHtml(report) {
  const safeStr = (s) => (s ? String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;") : "");

  const gradeColors = {
    'A+': { bg: '#16a34a', text: '#ffffff' },
    'A': { bg: '#22c55e', text: '#ffffff' },
    'B': { bg: '#eab308', text: '#1f2937' },
    'C': { bg: '#f97316', text: '#ffffff' },
    'D': { bg: '#ea580c', text: '#ffffff' },
    'E': { bg: '#ef4444', text: '#ffffff' },
    'F': { bg: '#dc2626', text: '#ffffff' },
    'R': { bg: '#6b7280', text: '#ffffff' }
  };

  const gStyle = gradeColors[report.grade] || gradeColors['F'];

  const badgesHtml = (report.summaryBadges || []).map(b => {
    const isPass = b.status === 'pass';
    const bg = isPass ? '#16a34a' : '#dc2626';
    return `<span style="display:inline-block; margin:3px 4px; padding:4px 10px; border-radius:4px; font-size:11px; font-weight:700; color:#fff; background:${bg};">${safeStr(b.name)}</span>`;
  }).join('');

  const missingHtml = (report.missingHeaders || []).length > 0 ? (report.missingHeaders || []).map(m => `
    <div style="margin-bottom:12px; padding:10px 14px; background:#fef2f2; border-left:4px solid #ef4444; border-radius:0 4px 4px 0;">
      <div style="color:#b91c1c; font-weight:bold; font-size:13px; font-family:monospace; margin-bottom:4px;">${safeStr(m.headerName || m.name)}</div>
      <div style="color:#7f1d1d; font-size:12px; line-height:1.4;">${safeStr(m.description || m.missingText)}</div>
    </div>
  `).join('') : '<p style="color:#16a34a; font-weight:bold;">All 6 recommended security headers are present! 🎉</p>';

  const rawRows = (report.rawHeaders || []).map(h => {
    let color = '#334155';
    if (h.type === 'security') {
      color = '#15803d';
    } else if (h.type === 'disclosure') {
      color = '#2563eb';
    }
    return `
      <tr style="border-bottom:1px solid #f1f5f9;">
        <td style="padding:8px 10px; font-family:monospace; font-weight:bold; color:${color}; font-size:12px; vertical-align:top; width:28%; word-break:break-all;">${safeStr(h.name)}</td>
        <td style="padding:8px 10px; font-family:monospace; color:#1e293b; font-size:12px; vertical-align:top; word-break:break-all;">${safeStr(h.value)}</td>
      </tr>
    `;
  }).join('');

  const upcomingHtml = (report.upcomingHeaders || []).map(u => `
    <div style="margin-bottom:10px; padding:8px 12px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:6px;">
      <div style="font-weight:bold; font-family:monospace; color:#0f172a; margin-bottom:2px;">${safeStr(u.name)}</div>
      <div style="color:#475569; font-size:12px;">${safeStr(u.description)}</div>
    </div>
  `).join('');

  const additionalHtml = (report.additionalInfo || []).map(a => `
    <div style="margin-bottom:12px; padding:10px 14px; background:#f8fafc; border-left:4px solid ${a.type === 'disclosure' ? '#3b82f6' : '#22c55e'}; border-radius:0 4px 4px 0;">
      <div style="font-weight:bold; font-family:monospace; color:#0f172a; margin-bottom:4px;">${safeStr(a.name)}</div>
      <div style="color:#334155; font-size:12px; line-height:1.4;">${safeStr(a.text)}</div>
    </div>
  `).join('');

  return `
    <!DOCTYPE html>
    <html lang="en">
    <head>
      <meta charset="UTF-8">
      <title>Security Headers Report - ${safeStr(report.url)}</title>
      <style>
        body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; color: #0f172a; margin: 0; padding: 24px; line-height: 1.5; font-size: 13px; }
        .panel { border: 1px solid #cbd5e1; border-radius: 8px; margin-bottom: 24px; overflow: hidden; page-break-inside: avoid; }
        .panel-header { background: #dbeafe; color: #1e3a8a; font-weight: bold; font-size: 14px; padding: 10px 16px; border-bottom: 1px solid #bfdbfe; }
        .panel-body { padding: 16px; background: #ffffff; }
        table { width: 100%; border-collapse: collapse; }
        @media print { body { padding: 0; } }
      </style>
    </head>
    <body>
      <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:2px solid #e2e8f0; padding-bottom:16px; margin-bottom:20px;">
        <div>
          <h1 style="font-size:22px; margin-bottom:4px; color:#1e293b;">SiteAuditor 360 &mdash; Security Headers Report</h1>
          <div style="font-size:12px; color:#64748b;">
            Analysis based on Scott Helme / SecurityHeaders.com Standards
          </div>
        </div>
        <div style="text-align:right;">
          <div style="font-weight:bold; font-size:12px; color:#334155;">Scanned URL</div>
          <div style="font-family:monospace; font-size:12px; color:#2563eb;">${safeStr(report.url)}</div>
          <div style="font-size:11px; color:#64748b; margin-top:2px;">${safeStr(report.reportTime)}</div>
        </div>
      </div>

      <!-- Panel 1: Security Report Summary -->
      <div class="panel">
        <div class="panel-header">Security Report Summary</div>
        <div class="panel-body">
          <div style="display:flex; gap:24px; align-items:flex-start;">
            <div style="min-width:120px; text-align:center;">
              <div style="width:110px; height:110px; border-radius:12px; background:${gStyle.bg}; color:${gStyle.text}; font-size:54px; font-weight:900; display:flex; align-items:center; justify-content:center; box-shadow:0 4px 10px rgba(0,0,0,0.15); margin:0 auto;">
                ${safeStr(report.grade)}
              </div>
              <div style="margin-top:6px; font-weight:bold; font-size:11px; color:#475569; text-transform:uppercase;">Security Grade</div>
            </div>
            <div style="flex:1;">
              <table style="width:100%; margin-bottom:12px;">
                <tr><td style="width:90px; font-weight:bold; color:#475569; padding:4px 0;">Site:</td><td style="color:#2563eb; font-weight:bold;">${safeStr(report.url)}</td></tr>
                <tr><td style="font-weight:bold; color:#475569; padding:4px 0;">IP Address:</td><td style="font-family:monospace; color:#0f172a;">${safeStr(report.ipAddress)}</td></tr>
                <tr><td style="font-weight:bold; color:#475569; padding:4px 0;">Report Time:</td><td>${safeStr(report.reportTime)}</td></tr>
                <tr><td style="font-weight:bold; color:#475569; padding:4px 0;">Headers:</td><td>${badgesHtml}</td></tr>
              </table>
              <div style="background:#f1f5f9; padding:8px 12px; border-radius:6px; font-size:12px; color:#334155;">
                ${safeStr(report.advancedSummary)}
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Panel 2: Missing Headers -->
      <div class="panel">
        <div class="panel-header" style="background:#fee2e2; color:#991b1b; border-bottom:1px solid #fecaca;">Missing Headers</div>
        <div class="panel-body">
          ${missingHtml}
        </div>
      </div>

      <!-- Panel 3: Raw Headers -->
      <div class="panel">
        <div class="panel-header">Raw Headers</div>
        <div class="panel-body" style="padding:0;">
          <table style="width:100%;">
            <tbody>
              ${rawRows}
            </tbody>
          </table>
        </div>
      </div>

      <!-- Panel 4: Upcoming Headers -->
      <div class="panel">
        <div class="panel-header">Upcoming Headers</div>
        <div class="panel-body">
          <p style="margin:0 0 12px 0; font-size:12px; color:#64748b;">These are upcoming security headers that are in draft or beginning adoption:</p>
          ${upcomingHtml}
        </div>
      </div>

      <!-- Panel 5: Additional Information -->
      <div class="panel">
        <div class="panel-header">Additional Information</div>
        <div class="panel-body">
          ${additionalHtml}
        </div>
      </div>

      <div style="margin-top:24px; border-top:1px solid #e2e8f0; padding-top:12px; text-align:center; font-size:11px; color:#94a3b8;">
        Generated by SiteAuditor 360 &bull; Security Headers Inspection Engine &bull; Following Scott Helme / SecurityHeaders.com Standard
      </div>
    </body>
    </html>
  `;
}

// Security Headers Inspection API
app.get("/api/security-headers/scan", async (req, res) => {
  try {
    const { url, followRedirects, hideResults } = req.query;
    if (!url) {
      return res.status(400).json({ error: "URL is required" });
    }

    const shouldFollow = followRedirects === "true" || followRedirects === true || followRedirects === "on";
    const cacheKey = `${url}__follow=${shouldFollow}`;

    if (!hideResults || hideResults === "false") {
      const cached = secHeadersCache.get(cacheKey);
      if (cached) {
        console.log(`[SecHeaders Cache HIT] ${url}`);
        return res.json(cached);
      }
    }

    console.log(`[SecHeaders Scan] Starting scan for: ${url} (followRedirects=${shouldFollow})`);
    const result = await analyzeSecurityHeaders(url, { followRedirects: shouldFollow });

    if (!hideResults || hideResults === "false") {
      secHeadersCache.set(cacheKey, result);
    }

    return res.json(result);
  } catch (err) {
    console.error("[SecHeaders Scan Error]", err);
    return res.status(400).json({ error: err.message || "Failed to analyze security headers." });
  }
});

// Technical SEO Audit API
app.get("/api/seo/scan", async (req, res) => {
  try {
    const { url, refresh } = req.query;
    if (!url) {
      return res.status(400).json({ error: "URL is required" });
    }

    const cacheKey = `seo__${url}`;
    if (refresh !== "true") {
      const cached = seoCache.get(cacheKey);
      if (cached) {
        console.log(`[SEO Cache HIT] ${url}`);
        return res.json(cached);
      }
    }

    console.log(`[SEO Scan] Analyzing SEO for: ${url}`);
    const result = await analyzeSeo(url);
    seoCache.set(cacheKey, result);
    return res.json(result);
  } catch (err) {
    console.error("[SEO Scan Error]", err);
    return res.status(400).json({ error: err.message || "Failed to analyze SEO." });
  }
});

// ─── Image Extractor Streaming & Cancellation Endpoints ───
const activeImageCrawlers = new Map();

app.get("/api/image-extractor/stream", (req, res) => {
  const { url, maxPages, concurrency, delayMs } = req.query;

  if (!url) {
    return res.status(400).json({ error: "Missing target URL parameter." });
  }

  // Set SSE Headers
  res.writeHead(200, {
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    "Connection": "keep-alive",
    "X-Accel-Buffering": "no"
  });

  const keepAlive = setInterval(() => {
    if (!res.writableEnded) {
      res.write(": keep-alive\n\n");
    }
  }, 15000);

  const requestId = Math.random().toString(36).substring(2, 15);
  let crawler;

  try {
    const parsedMaxPages = maxPages ? Math.min(Math.max(parseInt(maxPages, 10) || 500, 1), 10000) : 500;
    crawler = new WebsiteImageExtractor(url, {
      maxPages: parsedMaxPages,
      concurrency: concurrency ? Math.min(Math.max(parseInt(concurrency, 10) || 8, 1), 50) : 8,
      delayMs: delayMs !== undefined ? Math.max(parseInt(delayMs, 10) || 0, 0) : 50
    });
    activeImageCrawlers.set(requestId, crawler);
  } catch (error) {
    res.write(`event: error\ndata: ${JSON.stringify({ message: error.message })}\n\n`);
    clearInterval(keepAlive);
    res.end();
    return;
  }

  const sendEvent = (event, data) => {
    if (res.writableEnded) return;
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  };

  crawler.on("info", (event, data) => sendEvent("info", data));
  crawler.on("page-scraped", (event, data) => sendEvent("page-scraped", data));
  crawler.on("image-checked", (event, data) => sendEvent("image-checked", data));

  crawler.on("done", (event, data) => {
    sendEvent("done", data);
    cleanup();
  });

  const cleanup = () => {
    clearInterval(keepAlive);
    activeImageCrawlers.delete(requestId);
    if (!res.writableEnded) {
      res.end();
    }
  };

  req.on("close", () => {
    if (activeImageCrawlers.has(requestId)) {
      crawler.cancel();
    }
    cleanup();
  });

  crawler.start().catch((err) => {
    sendEvent("error", { message: `Crawler encountered an error: ${err.message}` });
    cleanup();
  });
});

app.post("/api/image-extractor/cancel/:id", (req, res) => {
  const { id } = req.params;
  const crawler = activeImageCrawlers.get(id);
  if (crawler) {
    crawler.cancel();
    activeImageCrawlers.delete(id);
    return res.json({ success: true, message: "Crawler cancelled successfully." });
  }
  return res.status(404).json({ error: "Active crawler process not found." });
});

// Security Headers PDF Report Generation
app.post("/api/security-headers/report-pdf", async (req, res) => {
  let page = null;
  try {
    const reportData = req.body;
    if (!reportData || !reportData.url) {
      return res.status(400).send("Invalid report data provided.");
    }

    const htmlContent = renderSecurityHeadersPdfHtml(reportData);

    const browser = await getSharedBrowser();
    page = await browser.newPage();
    await page.setContent(htmlContent, { waitUntil: 'load' });

    const pdfBuffer = await page.pdf({
      format: 'A4',
      printBackground: true,
      margin: { top: '15mm', bottom: '15mm', left: '15mm', right: '15mm' }
    });

    let hostname = "website";
    try { hostname = new URL(reportData.url).hostname; } catch (_) {}

    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="security-headers-report-${hostname}.pdf"`,
      'Content-Length': pdfBuffer.length
    });
    return res.end(pdfBuffer);
  } catch (err) {
    console.error("[SecHeaders PDF error]:", err.message);
    return res.status(500).send(`Failed to generate PDF report: ${err.message}`);
  } finally {
    if (page) {
      try { await page.close(); } catch (_) {}
    }
  }
});


// ─── FULL SITE DEAD LINK CRAWLER (SSE STREAMING) ───

// Human-readable HTTP status descriptions
const STATUS_TEXT = {
  400:'Bad Request',401:'Unauthorized',403:'Forbidden',404:'Not Found',405:'Method Not Allowed',
  408:'Request Timeout',410:'Gone',429:'Too Many Requests',500:'Internal Server Error',
  502:'Bad Gateway',503:'Service Unavailable',504:'Gateway Timeout',0:'Network Error'
};

app.get("/api/crawl", async (req, res) => {
  const { url } = req.query;
  if (!url) return res.status(400).json({ error: "URL is required" });

  res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      "Connection": "keep-alive"
  });

  const sendEvent = (type, data) => {
    try { res.write(`data: ${JSON.stringify({ type, ...data })}\n\n`); } catch(_) {}
  };

  const HEADERS = {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9'
  };

  // Skip binary/non-checkable files
  const SKIP_EXT = /\.(zip|rar|gz|tar|exe|dmg|iso|mp3|mp4|avi|mov|wmv|woff2?|ttf|eot|map)$/i;

  // Social share / auth-gated endpoints that legitimately return 400/403 without a real browser session.
  // Flagging these as "broken" is a false positive — skip them entirely.
  const SOCIAL_SHARE_PATTERNS = [
    /facebook\.com\/sharer/i,
    /facebook\.com\/share/i,
    /twitter\.com\/share/i,
    /twitter\.com\/intent/i,
    /x\.com\/intent/i,
    /linkedin\.com\/share/i,
    /linkedin\.com\/shareArticle/i,
    /pinterest\.com\/pin\/create/i,
    /reddit\.com\/submit/i,
    /wa\.me\//i,
    /t\.me\//i,
    /youtube\.com\/share/i,
  ];

  const isSocialShare = (u) => SOCIAL_SHARE_PATTERNS.some(p => p.test(u));

  // Helper: normalize URL (strip hash, trailing slash, double slashes in path)
  const normalize = (u) => {
    try {
      const o = new URL(u);
      o.hash = '';
      let p = o.pathname;
      // Remove trailing slashes (except root)
      if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
      // Optional: Collapse multiple slashes in path? (Can be risky, but usually desired for dedup)
      p = p.replace(/\/+/g, '/');
      o.pathname = p;
      return o.href;
    } catch (_) { return u; }
  };

  const statusDesc = (code) => {
    if (typeof code === 'string') return code;
    return code + ' ' + (STATUS_TEXT[code] || 'Error');
  };

  try {
    const baseUrlObj = new URL(url);
    const startDomain = baseUrlObj.hostname;

    const visited = new Set();
    const queued = new Set();

    // Helper: Add to queue if new
    const addToQueue = (u, source, text, type) => {
      try {
        const fullUrl = new URL(u, url).href;
        const norm = normalize(fullUrl);
        if (!visited.has(norm) && !queued.has(norm)) {
          queue.push({ url: fullUrl, source, linkText: text, linkType: type });
          queued.add(norm);
        }
      } catch (_) {}
    };

    const queue = [{ url, source: "Start Page", linkText: "—", linkType: "page" }];
    queued.add(normalize(url));

    let brokenFound = 0;
    let totalChecked = 0;

    const CONCURRENCY = 25;
    const rawMax = String(req.query.maxPages || '').trim().toLowerCase();
    const isUnlimited = !rawMax || rawMax === '0' || rawMax === 'unlimited' || rawMax === 'all';
    const parsedMax = parseInt(rawMax, 10);
    const MAX_LINKS = isUnlimited ? Infinity : Math.max(parsedMax || 0, 10);
    let clientClosed = false;
    req.on('close', () => { clientClosed = true; });
    sendEvent('status', { message: 'Dynamic full-site crawl started — checking every discovered link...' });

    const getAgent = (u) => {
      try { return new URL(u).protocol === 'https:' ? httpsAgent : httpAgent; } catch(_) { return httpsAgent; }
    };

    // Robust Link Checker
    const checkLink = async (targetUrl, isInternal) => {
      const timeout = isInternal ? 12000 : 7000; // Fast responsive timeouts
      let method = isInternal ? 'GET' : 'HEAD';

      const tryFetch = async (u, m, follow = 'manual') => {
        const ac = new AbortController();
        const t = setTimeout(() => ac.abort(), timeout);
        try {
          const r = await fetch(u, { method: m, headers: HEADERS, signal: ac.signal, redirect: follow, agent: getAgent(u) });
          clearTimeout(t);
          return r;
        } catch (e) {
          clearTimeout(t);
          throw e;
        }
      };

      let currentUrl = targetUrl;
      for (let hop = 0; hop < 5; hop++) {
        try {
          const r = await tryFetch(currentUrl, method);
          
          if ([301, 302, 303, 307, 308].includes(r.status)) {
            const loc = r.headers.get('location');
            if (!loc) return { ok: false, status: r.status };
            currentUrl = new URL(loc, currentUrl).href;
            continue;
          }

          // If HEAD fails or is forbidden, retry with GET
          if (method === 'HEAD' && (r.status === 405 || r.status === 403 || r.status === 400 || r.status === 501)) {
            try {
              const r2 = await tryFetch(currentUrl, 'GET', 'follow');
              return { ok: r2.ok, status: r2.status, finalUrl: r2.url, contentType: r2.headers.get('content-type') || '' };
            } catch (e2) {
              return { ok: false, status: e2.name === 'AbortError' ? 'Timeout' : 'Network Error' };
            }
          }

          return { ok: r.ok, status: r.status, finalUrl: currentUrl, contentType: r.headers.get('content-type') || '' };
        } catch (e) {
          const isDns = e.cause?.code && ['ENOTFOUND', 'EAI_AGAIN', 'ESERVFAIL', 'ECONNREFUSED'].includes(e.cause.code);
          const isSsl = e.message?.toLowerCase().includes('certificate') || e.message?.toLowerCase().includes('ssl');
          const status = e.name === 'AbortError' ? 'Timeout' : isDns ? 'DNS Error' : isSsl ? 'SSL Error' : 'Network Error';
          return { ok: false, status };
        }
      }
      return { ok: false, status: 'TooManyRedirects' };
    };

    // Deep Link/Asset Extraction
    const extractLinksDeep = async (pageUrl) => {
      try {
        const r = await fetch(pageUrl, { headers: HEADERS, timeout: 15000, agent: getAgent(pageUrl) });
        if (!r.ok || !(r.headers.get('content-type') || '').includes('text/html')) return [];
        
        const html = await r.text();
        const $ = cheerio.load(html);
        const results = [];
        const cssFiles = [];

        // <a>, <area>, <form>, <iframe>
        $('a[href], area[href]').each((_, el) => {
          const href = $(el).attr('href')?.trim();
          if (href && !/^(javascript:|mailto:|tel:|#|data:)/i.test(href)) {
            results.push({ url: href, text: $(el).text()?.trim().substring(0, 50) || '(no text)', type: 'a' });
          }
        });
        $('form[action]').each((_, el) => {
          const action = $(el).attr('action')?.trim();
          if (action && !/^(javascript:|#)/i.test(action)) {
            results.push({ url: action, text: '(form)', type: 'a' });
          }
        });
        $('iframe[src]').each((_, el) => {
          const src = $(el).attr('src')?.trim();
          if (src && !src.startsWith('about:')) results.push({ url: src, text: '(iframe)', type: 'iframe' });
        });

        // Assets: <img>, <link>, <script>, <video>, <object>
        $('img[src], img[data-src], script[src], video[poster], object[data]').each((_, el) => {
          const src = $(el).attr('src') || $(el).attr('data-src') || $(el).attr('poster') || $(el).attr('data');
          if (src && !src.startsWith('data:')) results.push({ url: src, text: '(asset)', type: $(el).prop('tagName').toLowerCase() === 'img' ? 'img' : 'script' });
        });
        
        // srcset parsing
        $('[srcset]').each((_, el) => {
          $(el).attr('srcset').split(',').forEach(s => {
            const u = s.trim().split(/\s+/)[0];
            if (u && !u.startsWith('data:')) results.push({ url: u, text: '(srcset)', type: 'img' });
          });
        });

        // <link rel="stylesheet"> & icons
        $('link[href]').each((_, el) => {
          const h = $(el).attr('href');
          const rel = ($(el).attr('rel') || '').toLowerCase();
          if (h && (rel.includes('stylesheet') || rel.includes('icon'))) {
            results.push({ url: h, text: '(' + rel + ')', type: 'link' });
            if (rel.includes('stylesheet')) cssFiles.push(new URL(h, pageUrl).href);
          }
        });

        // Inline CSS url()
        $('[style]').each((_, el) => {
          const style = $(el).attr('style') || '';
          const matches = style.match(/url\(\s*['"]?([^)'"]+?)['"]?\s*\)/g) || [];
          matches.forEach(m => {
            const u = m.match(/url\(\s*['"]?([^)'"]+?)['"]?\s*\)/)[1];
            if (u && !u.startsWith('data:')) results.push({ url: u, text: '(inline-css)', type: 'img' });
          });
        });

        // External CSS parsing
        await Promise.allSettled(cssFiles.map(async (cssUrl) => {
          try {
            const cr = await fetch(cssUrl, { headers: HEADERS, timeout: 6000, agent: getAgent(cssUrl) });
            if (!cr.ok) return;
            const css = await cr.text();
            // Match url() and @import
            const matches = css.match(/url\(\s*['"]?([^)'"]+?)['"]?\s*\)/g) || [];
            matches.forEach(m => {
              const u = m.match(/url\(\s*['"]?([^)'"]+?)['"]?\s*\)/)[1];
              if (u && !u.startsWith('data:')) results.push({ url: u, text: '(css: ' + u.split('/').pop() + ')', type: 'img' });
            });
            const imports = css.match(/@import\s+['"]([^'"]+)['"]/g) || [];
            imports.forEach(m => {
              const u = m.match(/@import\s+['"]([^'"]+)['"]/)[1];
              results.push({ url: u, text: '(@import)', type: 'link' });
            });
          } catch (_) {}
        }));

        return results;
      } catch (_) { return []; }
    };

    const worker = async () => {
      while (!clientClosed && totalChecked < MAX_LINKS) {
        let current = null;
        while (queue.length > 0) {
          const candidate = queue.shift();
          const norm = normalize(candidate.url);
          if (!visited.has(norm)) {
            visited.add(norm);
            current = candidate;
            break;
          }
        }
        if (!current || clientClosed) break;

        if (SKIP_EXT.test(new URL(current.url, url).pathname) || isSocialShare(current.url)) continue;

        totalChecked++;
        sendEvent('progress', { scanned: totalChecked, queued: queue.length, currentUrl: current.url });

        const uObj = new URL(current.url, url);
        const isInternal = uObj.hostname === startDomain;
        const checkResult = await checkLink(current.url, isInternal);

        if (!checkResult.ok) {
          brokenFound++;
          sendEvent('broken', {
            url: current.url,
            source: current.source,
            status: statusDesc(checkResult.status),
            linkText: current.linkText,
            linkType: current.linkType
          });
          continue;
        }

        if (isInternal && (checkResult.contentType || '').includes('text/html')) {
          const extracted = await extractLinksDeep(current.url);
          extracted.forEach(link => {
            addToQueue(link.url, current.url, link.text, link.type);
          });
        }
      }
    };

    await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

    sendEvent('done', { totalChecked, brokenFound, hitLimit: totalChecked >= MAX_LINKS });
    res.end();

  } catch (err) {
    console.error("Crawl error", err);
    sendEvent('error', { message: err.message });
    res.end();
  }
});

// ─── SECURITY SCAN API (SSE STREAMING + JSON FALLBACK) ───
app.get("/api/security", async (req, res) => {
  let url = (req.query.url || "").trim();
  const wantsJson =
    String(req.query.format || "").toLowerCase() === "json" ||
    (String(req.headers.accept || "").includes("application/json") &&
      !String(req.headers.accept || "").includes("text/event-stream"));

  if (!url) return res.status(400).json({ error: "URL is required" });
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;

  let targetUrl;
  try {
    targetUrl = new URL(url);
  } catch (_) {
    return res.status(400).json({ error: "Invalid URL provided" });
  }

  if (!wantsJson) {
    res.writeHead(200, {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive"
    });
  }

  const sendEvent = (type, data) => {
    if (wantsJson) return;
    try { res.write(`data: ${JSON.stringify({ type, ...data })}\n\n`); } catch (_) {}
  };

  let report = { target: url, timestamp: new Date(), securityScore: 100, findings: [], metrics: {} };
  const sseFindings = [];

  function addFinding(title, severity, source, data) {
    report.findings.push({ title, severity, source, data });

    const penalties = { Critical: 15, High: 8, Medium: 4, Low: 1 };
    if (penalties[severity]) {
      report.securityScore = Math.max(0, report.securityScore - penalties[severity]);
    }

    let details = typeof data === "string" ? data : JSON.stringify(data).substring(0, 100) + "...";
    const item = { name: `[${source}] ${title}`, severity, details, currentScore: Math.max(0, report.securityScore) };
    sseFindings.push(item);
    sendEvent("finding", item);
  }

  try {
    const hostname = targetUrl.hostname;

    sendEvent("status", { message: "Executing dynamic parallel security audits..." });

    if (targetUrl.protocol === "https:") {
      addFinding("HTTPS Active & Enforced", "Info", "Transport", "Site is accessed over a TLS-encrypted HTTPS channel.");
    } else {
      addFinding("Plaintext HTTP Protocol", "Critical", "Transport", "Traffic is transmitted unencrypted over HTTP.");
    }

    // 1. IP RESOLUTION & SHODAN INTEL
    const runNetworkIntel = async () => {
      let address = null;
      try {
        const dns = await import("dns/promises");
        const lookup = await dns.lookup(hostname);
        address = lookup.address;
        try {
          const geo = await axios.get(`http://ip-api.com/json/${address}`, { timeout: 3500, httpAgent });
          if (geo.data && geo.data.status === "success") {
            addFinding("Geographic Intel", "Info", "IP-API Routing", `Host resolves to ${address} (${geo.data.country}, ISP: ${geo.data.isp}).`);
          }
        } catch (_) {
          addFinding("Resolved Host IP", "Info", "DNS Intelligence", `Hostname ${hostname} resolves to ${address}.`);
        }
      } catch (e) {
        addFinding("DNS Warning", "Low", "DNS Intelligence", "Could not resolve host IP address.");
      }

      if (address) {
        try {
          const shodan = await axios.get(`https://internetdb.shodan.io/${address}`, { timeout: 5000, httpsAgent });
          if (shodan.data) {
            const { ports, vulns } = shodan.data;
            if (ports && ports.length > 0) {
              const openPorts = ports.join(", ");
              const severity = (ports.includes(21) || ports.includes(23) || ports.includes(3389) || ports.includes(3306) || ports.includes(27017)) ? "High" : "Medium";
              addFinding("Exposed Infrastructure Ports", severity, "Shodan Platform", `Discovered ${ports.length} exposed ports: ${openPorts}`);
            }
            if (vulns && vulns.length > 0) {
              addFinding("Active CVE Definitions", "Critical", "Shodan Platform", `CRITICAL: Mapped ${vulns.length} vulnerabilities. Examples: ${vulns.slice(0, 5).join(", ")}`);
            } else {
              addFinding("CVE Analysis Clean", "Info", "Shodan Platform", "Zero active hardware/service CVEs mapped to this IP address.");
            }
          }
        } catch (e) {
          if (e.response && e.response.status === 404) {
            addFinding("Shodan Intelligence", "Info", "Shodan Platform", `IP ${address} has no exposed services or CVEs indexed in Shodan InternetDB.`);
          } else {
            addFinding("Shodan Notice", "Low", "Shodan Platform", e.message);
          }
        }
      }
    };

    // 2. LIVE HTTP HEADERS
    const runLiveHeaders = async () => {
      try {
        const resData = await axios.get(url, {
          headers: { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36" },
          timeout: 6000,
          httpAgent,
          httpsAgent,
          validateStatus: () => true
        });
        const headers = resData.headers || {};
        const required = ["content-security-policy", "strict-transport-security", "x-frame-options", "x-content-type-options"];
        const missingList = required.filter(h => !headers[h]);
        if (missingList.length > 0) {
          addFinding("Missing Best-Practice Headers", "High", "Live Header Evaluation", `The target fails to enforce: ${missingList.join(", ")}`);
        } else {
          addFinding("Strong Headers Enforced", "Info", "Live Header Evaluation", "All fundamental Application Security directives correctly deployed.");
        }
        if (headers["referrer-policy"]) {
          addFinding("Referrer-Policy Configured", "Info", "Privacy", `Referrer leakage restricted via: ${headers["referrer-policy"]}`);
        }
        if (headers["x-powered-by"]) {
          addFinding("X-Powered-By Header Present", "Low", "Information Disclosure", `Reveals backend stack: ${headers["x-powered-by"]}`);
        }
      } catch (e) {
        addFinding("Live Checks Notice", "Medium", "Live Header Evaluation", e.message);
      }
    };

    // 3. QUALYS SSL LABS
    const runSslLabs = async () => {
      if (targetUrl.protocol !== "https:") return;
      try {
        const ssl = await axios.get(`https://api.ssllabs.com/api/v3/analyze?host=${hostname}&fromCache=on&maxAge=48`, { timeout: 5000, httpsAgent });
        report.metrics.ssl = ssl.data;
        if (ssl.data && ssl.data.endpoints && ssl.data.endpoints.length > 0) {
          const grade = ssl.data.endpoints[0].grade;
          if (grade) {
            addFinding("Verified TLS Integrity", grade.includes("A") ? "Info" : "High", "Qualys SSL Labs", `Qualys assigned a [${grade}] TLS rating.`);
          } else {
            addFinding("Cached Assessment Pending", "Info", "Qualys SSL Labs", "Qualys SSL Labs does not have a cached grade for this host yet.");
          }
        } else {
          addFinding("Cached Assessment Pending", "Info", "Qualys SSL Labs", "Qualys SSL Labs returned no cached endpoint grade; external check is pending.");
        }
      } catch (e) {
        addFinding("SSL Labs Unavailable", "Info", "Qualys SSL Labs", "Qualys SSL Labs did not respond in time; external TLS grade could not be checked.");
      }
    };

    await Promise.allSettled([runNetworkIntel(), runLiveHeaders(), runSslLabs()]);

    if (report.securityScore < 0) report.securityScore = 0;
    report.risk = report.securityScore > 85 ? "Low" : report.securityScore > 65 ? "Medium" : "High";

    try {
      await fs.promises.mkdir("outputs", { recursive: true });
      await fs.promises.writeFile("outputs/security-report.json", JSON.stringify(report, null, 2));
    } catch (_) {}

    if (wantsJson) {
      return res.json({ type: "done", score: report.securityScore, findings: sseFindings, risk: report.risk });
    }

    sendEvent("status", { message: "Dynamic Security Audit Complete." });
    sendEvent("done", { score: report.securityScore, findings: sseFindings, risk: report.risk });
    res.end();
  } catch (err) {
    if (wantsJson) {
      return res.status(500).json({ error: err.message || "Security scan failed" });
    }
    sendEvent("error", { message: err.message });
    res.end();
  }
});

app.listen(PORT, () => {
  console.log(`🚀 Running on http://localhost:${PORT}`);
});
