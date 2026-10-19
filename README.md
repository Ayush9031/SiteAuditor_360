# SiteAuditor 360 🌐⚡🛡️

> **The Ultimate Website Quality, Security, Accessibility & SEO Intelligence Platform**

SiteAuditor 360 is an enterprise-grade web audit suite engineered to execute multi-dimensional frontend, backend, security, accessibility, and SEO evaluations from a unified control center.

---

## 🚀 Key Quality Pillars & Engines

1. **Google PageSpeed & Core Web Vitals:** Live mobile and desktop Lighthouse v10 diagnostics measuring LCP (< 2.5s), CLS (< 0.1), INP (< 200ms), FCP, and TBT.
2. **Technical SEO & Schema Inspector:** Deep audit of title tags, meta descriptions, canonical URLs, robots.txt directives, XML sitemaps, OpenGraph cards, and JSON-LD structured data.
3. **Scott Helme Security Headers Grading:** Enterprise HTTP response header grading (A+ to F) following the Scott Helme / SecurityHeaders.com standard (CSP, HSTS, X-Frame-Options, Permissions-Policy).
4. **WCAG 2.1 & 2.2 AA/AAA Accessibility:** Automated evaluation powered by Axe-Core 4.11 and Puppeteer. Analyzes color contrast ratios, ARIA landmarks, form labels, and keyboard navigability.
5. **Dead Links & Broken Hyperlinks Crawler:** High-speed asynchronous link spider (up to 10,000 URLs) detecting 404 broken links, 500 server crashes, and circular redirect chains.
6. **Automated QA Testcase Studio:** DOM inspector segmenting H1/H2 heading containers and forms to synthesize complete 12-column QA test suites for staging and prod verification.
7. **Staging vs Live SEO Comparator:** Side-by-side pre-deploy metadata diffing across WordPress ACF post types, Next.js sitemaps, and custom web applications.
8. **Deep Image Optimization Inspector:** Image dimension checker, broken `src` detector, WebP/AVIF format advisor, and missing `alt` attribute scanner.
9. **W3C HTML5 Validator:** Direct syntax validation against official W3C Nu HTML Checker standards.

---

## 🛠️ Technology Stack

* **Runtime:** Node.js (ES Modules)
* **Backend:** Express.js, Axios, Cheerio, Puppeteer, Axe-Core
* **Frontend:** Vanilla HTML5, CSS3 (Design Tokens & Glassmorphism), Modern JavaScript
* **Security:** SSRF Protection Guard, IP Blacklist Validator, Input Sanitization

---

## 📦 Quick Start

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment (Optional)
Create a `.env` file in the root directory:
```env
PORT=3000
PAGESPEED_API_KEY=your_google_pagespeed_api_key_here
```

### 3. Launch Platform
```bash
npm start
```
Open [http://localhost:3000](http://localhost:3000) in your browser.

---

## 📄 License
MIT License &copy; 2026 SiteAuditor 360. All rights reserved.
