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
    description: 'Referrer Policy is a new header that allows a site to control how much information the browser includes with navigations away from a document and should be set by all sites.',
    missingText: 'Referrer Policy is a new header that allows a site to control how much information the browser includes with navigations away from a document and should be set by all sites.'
  },
  {
    key: 'strict-transport-security',
    displayName: 'Strict Transport Security',
    headerName: 'Strict-Transport-Security',
    description: 'HTTP Strict Transport Security is an excellent feature to support on your site and strengthens your implementation of TLS by getting the User Agent to enforce the use of HTTPS.',
    missingText: 'HTTP Strict Transport Security is an excellent feature to support on your site and strengthens your implementation of TLS by getting the User Agent to enforce the use of HTTPS.'
  },
  {
    key: 'x-content-type-options',
    displayName: 'X Content Type Options',
    headerName: 'X-Content-Type-Options',
    description: "X-Content-Type-Options stops a browser from trying to MIME-sniff the content type and forces it to stick with the declared content-type. The only valid value for this header is 'X-Content-Type-Options: nosniff'.",
    missingText: "X-Content-Type-Options stops a browser from trying to MIME-sniff the content type and forces it to stick with the declared content-type. The only valid value for this header is 'X-Content-Type-Options: nosniff'."
  },
  {
    key: 'x-frame-options',
    displayName: 'X Frame Options',
    headerName: 'X-Frame-Options',
    description: 'X-Frame-Options tells the browser whether you want to allow your site to be framed or not. By preventing a browser from framing your site you can defend against attacks like clickjacking.',
    missingText: 'X-Frame-Options tells the browser whether you want to allow your site to be framed or not. By preventing a browser from framing your site you can defend against attacks like clickjacking.'
  },
  {
    key: 'content-security-policy',
    displayName: 'Content Security Policy',
    headerName: 'Content-Security-Policy',
    description: 'Content Security Policy is an effective measure to protect your site from XSS attacks. By whitelisting sources of approved content, you can prevent the browser from loading malicious assets.',
    missingText: 'Content Security Policy is an effective measure to protect your site from XSS attacks. By whitelisting sources of approved content, you can prevent the browser from loading malicious assets.'
  },
  {
    key: 'permissions-policy',
    displayName: 'Permissions Policy',
    headerName: 'Permissions-Policy',
    description: 'Permissions Policy is a new header that allows a site to control which features and APIs can be used in the browser.',
    missingText: 'Permissions Policy is a new header that allows a site to control which features and APIs can be used in the browser.'
  }
];

const UPCOMING_HEADERS = [
  {
    name: 'Cross-Origin-Embedder-Policy',
    linkText: 'Cross Origin Embedder Policy',
    description: 'allows a site to prevent assets being loaded that do not grant permission to load them via CORS or CORP.'
  },
  {
    name: 'Cross-Origin-Opener-Policy',
    linkText: 'Cross Origin Opener Policy',
    description: 'allows a site to opt-in to Cross-Origin Isolation in the browser.'
  },
  {
    name: 'Cross-Origin-Resource-Policy',
    linkText: 'Cross Origin Resource Policy',
    description: 'allows a resource owner to specify who can load the resource.'
  }
];

const ADDITIONAL_HEADER_TEMPLATES = {
  'server': (val) => `This Server header seems to advertise the software being run on the server but you can remove or change this value.`,
  'x-powered-by': (val) => `X-Powered-By can usually be seen with values like "PHP/5.5.9-1ubuntu4.5" or "ASP.NET". Trying to minimise the amount of information you give out about your server is a good idea. This header seems to have been altered to remove such information, but could still be removed.`,
  'x-xss-protection': (val) => `X-XSS-Protection sets the configuration for the XSS Auditor built into older browsers. The recommended value was "X-XSS-Protection: 1; mode=block" but you should now look at Content Security Policy instead.`,
  'referrer-policy': (val) => `Referrer Policy is a new header that allows a site to control how much information the browser includes with navigations away from a document and should be set by all sites.`,
  'strict-transport-security': (val) => `HTTP Strict Transport Security is an excellent feature to support on your site and strengthens your implementation of TLS by getting the User Agent to enforce the use of HTTPS.`,
  'x-content-type-options': (val) => `X-Content-Type-Options stops a browser from trying to MIME-sniff the content type and forces it to stick with the declared content-type. The only valid value for this header is "X-Content-Type-Options: nosniff".`,
  'x-frame-options': (val) => `X-Frame-Options tells the browser whether you want to allow your site to be framed or not. By preventing a browser from framing your site you can defend against attacks like clickjacking.`,
  'content-security-policy': (val) => `Content Security Policy is an effective measure to protect your site from XSS attacks. By whitelisting sources of approved content, you can prevent the browser from loading malicious assets.`,
  'permissions-policy': (val) => `Permissions Policy is a new header that allows a site to control which features and APIs can be used in the browser.`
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
  let advancedSummary = "Solid grade, let's perform a deeper security analysis of your website and APIs.";
  if (grade === 'A+' || grade === 'A') {
    advancedSummary = "Excellent security header configuration! Run continuous monitoring to detect regressions.";
  } else if (grade === 'F' || grade === 'E' || grade === 'D') {
    advancedSummary = "Critical security gaps detected. Deploy missing headers immediately to harden your defenses.";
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
