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
    description: 'X-Frame-Options tells the browser whether you want to allow your site to be framed or not. By preventing a browser from framing your site you can defend against clickjacking attacks.',
    missingText: 'X-Frame-Options tells the browser whether you want to allow your site to be framed or not. By preventing a browser from framing your site you can defend against clickjacking attacks.'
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
    description: 'Cross-Origin Embedder Policy allows a site to prevent assets from being loaded that do not explicitly grant permission to be loaded.'
  },
  {
    name: 'Cross-Origin-Opener-Policy',
    description: 'Cross-Origin Opener Policy allows a site to prevent other windows from opening it and obtaining a reference to the window object.'
  },
  {
    name: 'Cross-Origin-Resource-Policy',
    description: 'Cross-Origin Resource Policy allows a site to prevent other domains from loading its resources.'
  }
];

function formatUtcTimestamp(date) {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const d = String(date.getUTCDate()).padStart(2, '0');
  const m = months[date.getUTCMonth()];
  const y = date.getUTCFullYear();
  const hh = String(date.getUTCHours()).padStart(2, '0');
  const mm = String(date.getUTCMinutes()).padStart(2, '0');
  const ss = String(date.getUTCSeconds()).padStart(2, '0');
  return `${d} ${m} ${y} ${hh}:${mm}:${ss} UTC`;
}

export async function onRequest(context) {
  const { searchParams } = new URL(context.request.url);
  const targetUrl = searchParams.get('url');
  const followRedirects = searchParams.get('followRedirects') !== 'false';

  if (!targetUrl) {
    return new Response(JSON.stringify({ error: 'URL is required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }

  try {
    const redirectMode = followRedirects ? 'follow' : 'manual';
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

      rawHeadersList.push({ name: lKey, value: value, type: type });
    }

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

    let grade = 'F';
    if (isRedirect && !followRedirects) {
      grade = 'R';
    } else {
      const hasHsts = Boolean(rawHeadersMap['strict-transport-security']);
      const hasCsp = Boolean(rawHeadersMap['content-security-policy']);
      const hasXfo = Boolean(rawHeadersMap['x-frame-options']);
      const hasXcto = Boolean(rawHeadersMap['x-content-type-options']);
      const hasRp = Boolean(rawHeadersMap['referrer-policy']);
      const hasPp = Boolean(rawHeadersMap['permissions-policy']);

      const coreCount = (hasHsts ? 1 : 0) + (hasCsp ? 1 : 0) + (hasXfo ? 1 : 0) + (hasXcto ? 1 : 0) + (hasRp ? 1 : 0) + (hasPp ? 1 : 0);

      if (coreCount === 6 && hasCsp && hasHsts) {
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

    const additionalInfo = [];
    const additionalKeys = [
      'server', 'referrer-policy', 'strict-transport-security',
      'x-content-type-options', 'x-frame-options', 'x-powered-by',
      'x-xss-protection', 'content-security-policy', 'permissions-policy'
    ];

    for (const k of additionalKeys) {
      if (rawHeadersMap[k]) {
        const isDisclosure = ['server', 'x-powered-by'].includes(k);
        additionalInfo.push({
          key: k,
          name: k,
          type: isDisclosure ? 'disclosure' : 'security',
          text: `Header value: ${rawHeadersMap[k]}`
        });
      }
    }

    let advancedSummary = "Solid grade, let's perform a deeper security analysis of your website and APIs.";
    if (grade === 'A+' || grade === 'A') {
      advancedSummary = "Excellent security header configuration! Run continuous monitoring to detect regressions.";
    } else if (grade === 'F' || grade === 'E' || grade === 'D') {
      advancedSummary = "Critical security gaps detected. Deploy missing headers immediately to harden your defenses.";
    }

    const report = {
      url: targetUrl,
      finalUrl: finalUrl,
      ipAddress: "Cloudflare Edge",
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

    return new Response(JSON.stringify(report), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=1800'
      }
    });

  } catch (err) {
    return new Response(JSON.stringify({ error: err.message || 'Security headers scan failed' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }
}
