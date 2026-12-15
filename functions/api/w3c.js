const W3C_USER_AGENT = 'SiteAuditor360-HTMLValidator/1.0 (+https://siteauditor-360.pages.dev)';

function formatW3cPayload(messages, source = 'w3c-nu') {
  const list = Array.isArray(messages) ? messages : [];
  const errors = list.filter(m => m.type === 'error' || m.type === 'non-document-error');
  const warnings = list.filter(m => m.type === 'info');

  return {
    source,
    summary: {
      total: list.length,
      errors: errors.length,
      warnings: warnings.length
    },
    issues: list.map(m => ({
      type: m.type === 'non-document-error' ? 'error' : (m.type || 'info'),
      subType: m.subType || (m.type === 'info' ? 'warning' : ''),
      message: m.message || 'Validation notice',
      line: m.lastLine || m.firstLine || 'N/A',
      extract: m.extract || ''
    }))
  };
}

function runBuiltInHtml5Validator(html, targetUrl) {
  const issues = [];
  const lines = String(html || '').split(/\r?\n/);

  const findLine = (regex) => {
    for (let i = 0; i < lines.length; i++) {
      if (regex.test(lines[i])) return i + 1;
    }
    return 1;
  };

  const getExtract = (lineNum) => {
    const idx = Math.max(0, (lineNum || 1) - 1);
    return (lines[idx] || '').trim().slice(0, 180);
  };

  // 1. Doctype check
  const trimmedStart = html.trimStart();
  if (!/^<!doctype\s+html\b/i.test(trimmedStart)) {
    issues.push({
      type: 'error',
      message: 'Start tag seen without seeing a doctype first. Expected "<!DOCTYPE html>".',
      lastLine: 1,
      extract: getExtract(1)
    });
  }

  // 2. <html lang="...">
  const htmlMatch = html.match(/<html\b([^>]*)>/i);
  if (!htmlMatch) {
    issues.push({
      type: 'error',
      message: 'Document is missing the root "<html>" element.',
      lastLine: 1,
      extract: ''
    });
  } else if (!/\blang\s*=\s*["']?[a-zA-Z-]+/i.test(htmlMatch[1])) {
    const ln = findLine(/<html\b/i);
    issues.push({
      type: 'info',
      subType: 'warning',
      message: 'Consider adding a "lang" attribute to the "<html>" start tag to declare the language of this document.',
      lastLine: ln,
      extract: getExtract(ln)
    });
  }

  // 3. <meta charset>
  if (!/<meta\b[^>]*charset\s*=/i.test(html) && !/<meta\b[^>]*http-equiv\s*=\s*["']?content-type/i.test(html)) {
    issues.push({
      type: 'error',
      message: 'The character encoding was not declared. Add "<meta charset="utf-8">" inside "<head>".',
      lastLine: findLine(/<head\b/i),
      extract: getExtract(findLine(/<head\b/i))
    });
  }

  // 4. <title>
  const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  if (!titleMatch) {
    const ln = findLine(/<head\b/i);
    issues.push({
      type: 'error',
      message: 'Element "head" is missing a required instance of child element "title".',
      lastLine: ln,
      extract: getExtract(ln)
    });
  } else if (!titleMatch[1].trim()) {
    const ln = findLine(/<title\b/i);
    issues.push({
      type: 'error',
      message: 'Element "title" must not be empty.',
      lastLine: ln,
      extract: getExtract(ln)
    });
  }

  // 5. Duplicate IDs
  const idCounts = new Map();
  const idRegex = /\bid\s*=\s*["']([^"'\s]+)["']/gi;
  let m;
  while ((m = idRegex.exec(html)) !== null) {
    const idVal = m[1];
    idCounts.set(idVal, (idCounts.get(idVal) || 0) + 1);
  }
  for (const [idVal, count] of idCounts.entries()) {
    if (count > 1) {
      const ln = findLine(new RegExp(`\\bid\\s*=\\s*["']${idVal.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}["']`, 'i'));
      issues.push({
        type: 'error',
        message: `Duplicate ID "${idVal}" found ${count} times. ID values must be unique within a document.`,
        lastLine: ln,
        extract: getExtract(ln)
      });
    }
  }

  // 6. <img> missing alt
  const imgRegex = /<img\b([^>]*)>/gi;
  let imgMatch;
  while ((imgMatch = imgRegex.exec(html)) !== null) {
    const attrs = imgMatch[1] || '';
    if (!/\balt\s*=/i.test(attrs)) {
      const lineBefore = html.slice(0, imgMatch.index).split(/\r?\n/).length;
      issues.push({
        type: 'error',
        message: 'An "img" element must have an "alt" attribute, except under certain conditions.',
        lastLine: lineBefore,
        extract: imgMatch[0].slice(0, 180)
      });
    }
    if (issues.length >= 80) break;
  }

  // 7. Obsolete HTML elements
  const obsoleteRegex = /<(center|font|marquee|blink|big|strike|tt|frame|frameset|acronym)\b[^>]*>/gi;
  let obsMatch;
  while ((obsMatch = obsoleteRegex.exec(html)) !== null) {
    const lineBefore = html.slice(0, obsMatch.index).split(/\r?\n/).length;
    issues.push({
      type: 'error',
      message: `The "${obsMatch[1].toLowerCase()}" element is obsolete. Use CSS instead.`,
      lastLine: lineBefore,
      extract: obsMatch[0].slice(0, 180)
    });
    if (issues.length >= 100) break;
  }

  // 8. Nested interactive elements (<a> inside <button> or <button> inside <a>)
  if (/<a\b[^>]*>[\s\S]{0,400}<button\b/i.test(html) || /<button\b[^>]*>[\s\S]{0,400}<a\b/i.test(html)) {
    const ln = findLine(/<(a|button)\b/i);
    issues.push({
      type: 'error',
      message: 'Interactive element must not appear as a descendant of another interactive element ("a" / "button").',
      lastLine: ln,
      extract: getExtract(ln)
    });
  }

  // 9. Viewport check
  if (!/<meta\b[^>]*name\s*=\s*["']?viewport["']?/i.test(html)) {
    const ln = findLine(/<head\b/i);
    issues.push({
      type: 'info',
      subType: 'warning',
      message: 'Consider adding a "<meta name="viewport" content="width=device-width, initial-scale=1.0">" tag for mobile responsiveness.',
      lastLine: ln,
      extract: getExtract(ln)
    });
  }

  // 10. Heading structure check
  const h1Matches = html.match(/<h1\b[^>]*>/gi) || [];
  if (h1Matches.length === 0) {
    issues.push({
      type: 'info',
      subType: 'warning',
      message: 'Document has no top-level "<h1>" heading. Consider adding a primary heading for semantic structure.',
      lastLine: findLine(/<body\b/i),
      extract: getExtract(findLine(/<body\b/i))
    });
  }

  if (issues.length === 0) {
    issues.push({
      type: 'info',
      subType: 'info',
      message: `Document validated cleanly (${targetUrl}): DOCTYPE, charset, title, unique IDs, alt attributes, and semantic markup passed.`,
      lastLine: 1,
      extract: getExtract(1)
    });
  }

  return formatW3cPayload(issues, 'html5-standards-engine');
}

export async function onRequest(context) {
  const { searchParams } = new URL(context.request.url);
  let url = (searchParams.get('url') || '').trim();

  if (!url) {
    return new Response(JSON.stringify({ error: 'URL required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }

  if (!/^https?:\/\//i.test(url)) {
    url = `https://${url}`;
  }

  try {
    new URL(url);
  } catch (_) {
    return new Response(JSON.stringify({ error: 'Invalid URL format provided' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }

  try {
    // Attempt 1: Official W3C Nu HTML Checker by URL
    try {
      const apiUrl = `https://validator.w3.org/nu/?out=json&doc=${encodeURIComponent(url)}`;
      const response = await fetch(apiUrl, {
        headers: {
          'User-Agent': W3C_USER_AGENT,
          'Accept': 'application/json'
        },
        signal: AbortSignal.timeout(9000)
      });

      if (response.ok) {
        const data = await response.json();
        const msgs = Array.isArray(data.messages) ? data.messages : [];
        const hasOnlyFetchError =
          msgs.length > 0 && msgs.every(m => m.type === 'non-document-error');

        if (!hasOnlyFetchError) {
          return new Response(JSON.stringify(formatW3cPayload(msgs, 'w3c-nu')), {
            status: 200,
            headers: {
              'Content-Type': 'application/json',
              'Access-Control-Allow-Origin': '*',
              'Cache-Control': 'public, max-age=1800'
            }
          });
        }
      }
    } catch (_) {}

    // Attempt 2: Fetch target HTML directly and POST to W3C Nu HTML Checker
    const pageResp = await fetch(url, {
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      },
      signal: AbortSignal.timeout(9000)
    });

    if (!pageResp.ok) {
      throw new Error(`Target website returned HTTP ${pageResp.status}`);
    }

    const html = await pageResp.text();
    if (!html || !html.trim()) {
      throw new Error('Target website returned an empty HTML response');
    }

    try {
      const postResp = await fetch('https://validator.w3.org/nu/?out=json', {
        method: 'POST',
        headers: {
          'User-Agent': W3C_USER_AGENT,
          'Content-Type': 'text/html; charset=utf-8',
          'Accept': 'application/json'
        },
        body: html,
        signal: AbortSignal.timeout(9000)
      });

      if (postResp.ok) {
        const postData = await postResp.json();
        const msgs = Array.isArray(postData.messages) ? postData.messages : [];
        return new Response(JSON.stringify(formatW3cPayload(msgs, 'w3c-nu-post')), {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'Access-Control-Allow-Origin': '*',
            'Cache-Control': 'public, max-age=1800'
          }
        });
      }
    } catch (_) {}

    // Attempt 3: Built-in W3C HTML5 Standards Validator fallback when W3C API blocks edge IPs
    const fallbackPayload = runBuiltInHtml5Validator(html, url);
    return new Response(JSON.stringify(fallbackPayload), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=600'
      }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message || 'W3C validation failed' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }
}
