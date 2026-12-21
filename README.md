# Qualivora

> **Every Website. Better Quality.**

Qualivora ([https://siteauditor-360.pages.dev/](https://siteauditor-360.pages.dev/)) is an all-in-one website quality, security, accessibility, SEO, and QA testing platform featuring 11 audit engines and live unified session reporting.

---

## Integrated Audit Engines

1. **Overview & Performance Audit (`/`):** Mobile and Desktop Google Lighthouse / PageSpeed Core Web Vitals (`FCP`, `LCP`, `CLS`, `TBT`, `SI`, `INP`), CrUX real-user telemetry, and live Session Health Score tracking.
2. **SEO Audit (`/seo-audit/`):** 7 diagnostic subviews (Summary, Headers, Images, Links, Social, Tools, Issues & Fixes), SERP snippet simulator, canonical/robots validation, Open Graph, and Schema.org JSON-LD inspection.
3. **Security Headers (`/security-headers/`):** Scott Helme HTTP security header grading (`A+` to `F`), raw header viewer, remediation directives, and PDF report export.
4. **Security Scan (`/security-scan/`):** HTTPS enforcement, Qualys SSL Labs TLS rating, DNS & Shodan InternetDB checks, SSE streaming with JSON fallback, and transparent unavailable-probe labeling.
5. **Accessibility Audit (`/accessibility/`):** Fast Axe & WAVE DOM audit covering color contrast, missing alt text, unlabeled inputs, ARIA roles, and landmark structure.
6. **WCAG 2.2 Compliance Audit (`/accessibility-2/`):** Headless Chromium WCAG 2.0 / 2.1 / 2.2 Level A, AA, and AAA audit with severity/category filters, element inspector modal, manual checklist, and PDF export.
7. **Dead Links Checker (`/dead-links/`):** Dynamic full-site crawler with **no fixed depth or page limit**—discovers and checks every reachable internal and external link via concurrent Node SSE (`server.js`) or stateless chunk continuation across Cloudflare Pages Functions (`functions/api/crawl.js`).
8. **W3C HTML Validator (`/w3c-validator/`):** W3C Nu HTML Checker validation with HTML5 Standards Engine fallback, Error/Warning filtering, live search, and HTML-escaped code snippets.
9. **Image & Asset Extractor (`/image-extractor/`):** Site-wide concurrent media crawler classifying WebP, AVIF, PNG, JPG, SVG, logos, and videos, flagging broken links with lightbox inspection and CSV/JSON export.
10. **SEO Meta Comparator (`/seo-meta-comparator/`):** Side-by-side Live vs. Staging/Competitor metadata diffing with WordPress/Sitemap helpers.
11. **QA Test Case Generator (`/qa-testcase-generator/`):** Semantic DOM parser generating 12-column QA test suites (Positive, Negative, UI/Responsive, Accessibility) from live URLs or pasted HTML with CSV/Excel export.
12. **Unified Session Reports (`/#reports`):** Real-time report aggregator computing live score averages and summaries strictly from engines completed in the current session, with JSON export and print support.

---

## Documentation PDF

Full architectural and operational documentation is bundled at [SiteAuditor360_System_Documentation.pdf](file:///c:/SiteAuditor_360/public/SiteAuditor360_System_Documentation.pdf) (accessible via the **Documentation** link in the Qualivora sidebar).

---

## Local Development

```bash
npm install
npm start
```

Open `http://localhost:3000` in your browser. Optional `.env`:

```env
PORT=3000
PAGESPEED_API_KEY=your_google_pagespeed_api_key_here
```
