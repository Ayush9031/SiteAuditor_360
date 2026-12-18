import dns from 'dns';
import http from 'http';
import https from 'https';
import { URL } from 'url';
import fetch from 'node-fetch';
import { validateSafePublicUrl } from './ssrfGuard.js';

// Standard Security Headers Knowledge Base (SecurityHeaders.com / Scott Helme model)
const CORE_HEADERS = [
  {
    key: 'referrer-policy',
    displayName: 'Referrer Policy',
    headerName: 'Referrer-Policy',
    description: 'Referrer-Policy controls how much URL information the browser sends when someone clicks a link to another site.',
    missingText: 'This header is not set. Without Referrer-Policy, browsers may share full page URLs (including query parameters) with external sites. Add: Referrer-Policy: strict-origin-when-cross-origin'
  },
  {
    key: 'strict-transport-security',
    displayName: 'Strict Transport Security',
    headerName: 'Strict-Transport-Security',
    description: 'Strict-Transport-Security (HSTS) tells browsers to connect only over HTTPS, preventing insecure HTTP downgrade attacks.',
    missingText: 'HSTS is missing from your HTTPS responses, which leaves first-time visitors open to protocol downgrade attempts. Add: Strict-Transport-Security: max-age=31536000; includeSubDomains'
  },
  {
    key: 'x-content-type-options',
    displayName: 'X Content Type Options',
    headerName: 'X-Content-Type-Options',
    description: "X-Content-Type-Options prevents browsers from guessing (MIME-sniffing) file types and forces them to follow the server's Content-Type header.",
    missingText: "X-Content-Type-Options is missing. Browsers may try to interpret uploaded or static files as executable scripts. Add: X-Content-Type-Options: nosniff"
  },
  {
    key: 'x-frame-options',
    displayName: 'X Frame Options',
    headerName: 'X-Frame-Options',
    description: 'X-Frame-Options controls whether other websites can embed your pages inside an iframe, helping protect against clickjacking.',
    missingText: 'X-Frame-Options is missing, so other sites may be able to embed your pages in hidden frames for clickjacking. Add: X-Frame-Options: SAMEORIGIN (or configure CSP frame-ancestors).'
  },
  {
    key: 'content-security-policy',
    displayName: 'Content Security Policy',
    headerName: 'Content-Security-Policy',
    description: 'Content-Security-Policy (CSP) defines which domains your browser is allowed to load scripts, styles, and media from, reducing XSS risk.',
    missingText: 'No Content-Security-Policy header was returned. Without a CSP, the browser runs any script injected onto the page. Add a Content-Security-Policy header starting with default-src \'self\' and your trusted asset origins.'
  },
  {
    key: 'permissions-policy',
    displayName: 'Permissions Policy',
    headerName: 'Permissions-Policy',
    description: 'Permissions-Policy lets you restrict which browser APIs—such as camera, microphone, and geolocation—your site and embedded frames can use.',
    missingText: 'Permissions-Policy is not configured. Explicitly disabling unused browser APIs reduces risk from third-party scripts and embeds. Add: Permissions-Policy: camera=(), microphone=(), geolocation=()'
  }
];

const UPCOMING_HEADERS = [
  {
    name: 'Cross-Origin-Embedder-Policy',
    linkText: 'Cross Origin Embedder Policy',
    description: 'Prevents a document from loading cross-origin resources unless they explicitly grant permission via CORP or CORS.'
  },
  {
    name: 'Cross-Origin-Opener-Policy',
    linkText: 'Cross Origin Opener Policy',
    description: 'Isolates your browsing context from cross-origin popups so other windows cannot access your page state.'
  },
  {
    name: 'Cross-Origin-Resource-Policy',
    linkText: 'Cross Origin Resource Policy',
    description: 'Lets your server specify whether other origins are allowed to embed your images, scripts, or static files.'
  }
];

const ADDITIONAL_HEADER_TEMPLATES = {
  'server': (val) => `The Server header ("${val}") exposes web server software details. Consider removing or simplifying it in your server config to share less stack information.`,
  'x-powered-by': (val) => `The X-Powered-By header ("${val}") reveals your backend framework. Removing this header reduces unnecessary server fingerprinting.`,
  'x-xss-protection': (val) => `X-XSS-Protection targets legacy browser XSS filters and is largely deprecated. Keep your focus on a well-scoped Content-Security-Policy instead.`,
  'referrer-policy': (val) => `Referrer-Policy is active ("${val}"), controlling what referrer data leaves your site when visitors follow outbound links.`,
  'strict-transport-security': (val) => `Strict-Transport-Security is active ("${val}"), instructing browsers to enforce HTTPS on repeat visits.`,
  'x-content-type-options': (val) => `X-Content-Type-Options is set ("${val}"), stopping browsers from MIME-sniffing files away from their declared type.`,
  'x-frame-options': (val) => `X-Frame-Options is set ("${val}"), restricting how external sites can frame your pages.`,
  'content-security-policy': (val) => `Content-Security-Policy is present, restricting which script, style, and resource origins the browser will trust.`,
  'permissions-policy': (val) => `Permissions-Policy is configured, limiting access to sensitive browser features like camera, microphone, and geolocation.`
};

/**
 * Resolves IPv4 or IPv6 of hostname
 */
async function resolveIp(hostname) {
  try {
    const res = await dns.promises.lookup(hostname);
    return res.address || 'N/A';
  } catch (_) {
    return 'N/A';
  }
}

/**
 * Formats a Date object as '07 Oct 2026 09:50:48 UTC'
 */
function formatUtcTimestamp(date = new Date()) {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const d = String(date.getUTCDate()).padStart(2, '0');
  const m = months[date.getUTCMonth()];
  const y = date.getUTCFullYear();
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  const ss = String(date.getUTCSeconds()).padStart(2, '0');
  return `${d} ${m} ${y} ${hh}:${mm}:${ss} UTC`;
}

/**
 * Evaluates HTTP response headers according to SecurityHeaders.com / Scott Helme scoring matrix.
 */
export async function analyzeSecurityHeaders(targetUrl, options = { followRedirects: true }) {
  // 1. SSRF Safety Check
  const safeValidation = await validateSafePublicUrl(targetUrl);
  if (!safeValidation.ok) {
    throw new Error(safeValidation.error || "The URL entered points to a private or disallowed network destination.");
  }

  const parsedUrl = new URL(targetUrl);
  const ipAddress = await resolveIp(parsedUrl.hostname);

  // 2. Perform HTTP request
  const redirectMode = options.followRedirects ? 'follow' : 'manual';
  const response = await fetch(targetUrl, {
    redirect: redirectMode,
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 (SecurityHeadersChecker)',
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
    }
  });

  const finalUrl = response.url || targetUrl;
  const statusCode = response.status;
  const isRedirect = (statusCode >= 300 && statusCode < 400);

  // 3. Collect Raw Headers
  const rawHeadersMap = {};
  const rawHeadersList = [];

  for (const [key, value] of response.headers.entries()) {
    const lKey = key.toLowerCase();
    rawHeadersMap[lKey] = value;

    let type = 'standard';
    if (['strict-transport-security', 'content-security-policy', 'x-frame-options', 'x-content-type-options', 'referrer-policy', 'permissions-policy', 'x-xss-protection'].includes(lKey)) {
      type = 'security';
    } else if (['server', 'x-powered-by', 'x-aspnet-version', 'x-generator'].includes(lKey)) {
      type = 'disclosure';
    }

    rawHeadersList.push({
      name: lKey,
      value: value,
      type: type
    });
  }

  // 4. Evaluate Core Headers
  const presentHeaders = [];
  const missingHeaders = [];
  const summaryBadges = [];

  for (const ch of CORE_HEADERS) {
    const val = rawHeadersMap[ch.key];
    if (val) {
      presentHeaders.push({
        key: ch.key,
        name: ch.displayName,
        headerName: ch.headerName,
        value: val,
        description: ch.description,
        status: 'pass'
      });
      summaryBadges.push({
        key: ch.key,
        name: ch.displayName,
        status: 'pass',
        label: ch.displayName
      });
    } else {
      missingHeaders.push({
        key: ch.key,
        name: ch.headerName,
        displayName: ch.displayName,
        description: ch.missingText,
        status: 'fail'
      });
      summaryBadges.push({
        key: ch.key,
        name: ch.displayName,
        status: 'fail',
        label: ch.displayName
      });
    }
  }

  // 5. Calculate SecurityHeaders.com Grade
  // Grading Matrix:
  // - If isRedirect and !options.followRedirects -> 'R'
  // - A+: All 6 core headers present, strong HSTS, strong CSP
  // - A: 5 core headers (HSTS, CSP, XFO, XCTO, Referrer-Policy)
  // - B: 4 core headers (e.g. HSTS, XFO, XCTO, RP)
  // - C: 3 core headers
  // - D: 2 core headers
  // - E: 1 core header
  // - F: 0 core headers
  let grade = 'F';

  if (isRedirect && !options.followRedirects) {
    grade = 'R';
  } else {
    const hasHsts = !!rawHeadersMap['strict-transport-security'];
    const hasCsp = !!rawHeadersMap['content-security-policy'];
    const hasXfo = !!rawHeadersMap['x-frame-options'];
    const hasXcto = !!rawHeadersMap['x-content-type-options'];
    const hasRp = !!rawHeadersMap['referrer-policy'];
    const hasPp = !!rawHeadersMap['permissions-policy'];

    const coreCount = (hasHsts ? 1 : 0) + (hasCsp ? 1 : 0) + (hasXfo ? 1 : 0) + (hasXcto ? 1 : 0) + (hasRp ? 1 : 0) + (hasPp ? 1 : 0);

    if (coreCount === 6 && hasCsp && hasHsts) {
      // Check for CSP warnings (e.g. unsafe-inline without nonce)
      const cspVal = rawHeadersMap['content-security-policy'] || '';
      if (!cspVal.includes("'unsafe-inline'") && !cspVal.includes("'unsafe-eval'")) {
        grade = 'A+';
      } else {
        grade = 'A';
      }
    } else if (coreCount >= 5 && hasHsts && hasCsp) {
      grade = 'A';
    } else if (coreCount >= 4) {
      grade = 'B';
    } else if (coreCount === 3) {
      grade = 'C';
    } else if (coreCount === 2) {
      grade = 'D';
    } else if (coreCount === 1) {
      grade = 'E';
    } else {
      grade = 'F';
    }
  }

  // 6. Assemble Additional Information (descriptions for all returned headers)
  const additionalInfo = [];
  // Order priority for additional info: server, referrer-policy, strict-transport-security, x-content-type-options, x-frame-options, x-powered-by, x-xss-protection, others
  const additionalKeys = [
    'server',
    'referrer-policy',
    'strict-transport-security',
    'x-content-type-options',
    'x-frame-options',
    'x-powered-by',
    'x-xss-protection',
    'content-security-policy',
    'permissions-policy'
  ];

  for (const k of additionalKeys) {
    if (rawHeadersMap[k]) {
      const template = ADDITIONAL_HEADER_TEMPLATES[k];
      const text = template ? template(rawHeadersMap[k]) : `Information regarding ${k} header.`;
      const isDisclosure = ['server', 'x-powered-by'].includes(k);
      additionalInfo.push({
        key: k,
        name: k,
        type: isDisclosure ? 'disclosure' : 'security',
        text: text
      });
    }
  }

  // 7. Advanced analysis text
  let advancedSummary = "Core headers are partially configured. Review the missing headers below and check SSL/TLS and open ports with Security Scan.";
  if (grade === 'A+' || grade === 'A') {
    advancedSummary = "Strong header coverage. All primary browser protection headers are in place; run Security Scan to verify SSL/TLS and server ports too.";
  } else if (grade === 'F' || grade === 'E' || grade === 'D') {
    advancedSummary = "Several key security headers are missing. Adding CSP, HSTS, X-Frame-Options, and X-Content-Type-Options below will meaningfully improve protection.";
  }

  return {
    url: targetUrl,
    finalUrl: finalUrl,
    ipAddress: ipAddress,
    reportTime: formatUtcTimestamp(new Date()),
    grade: grade,
    statusCode: statusCode,
    httpVersion: 'HTTP/2',
    isRedirect: isRedirect,
    advancedSummary: advancedSummary,
    summaryBadges: summaryBadges,
    presentHeaders: presentHeaders,
    missingHeaders: missingHeaders,
    rawHeaders: rawHeadersList,
    upcomingHeaders: UPCOMING_HEADERS,
    additionalInfo: additionalInfo
  };
}
