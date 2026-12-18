const HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 (Qualivora-DeadLinkBot/2.0)',
  'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
  'Accept-Language': 'en-US,en;q=0.9'
};

const SKIP_EXT = /\.(zip|rar|gz|tar|exe|dmg|iso|mp3|mp4|avi|mov|wmv|woff2?|ttf|eot|map)$/i;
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
  /youtube\.com\/share/i
];

function isSocialShare(u) {
  return SOCIAL_SHARE_PATTERNS.some(p => p.test(u));
}

function normalizeUrl(u) {
  try {
    const o = new URL(u);
    o.hash = '';
    let p = o.pathname;
    if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
    p = p.replace(/\/+/g, '/');
    o.pathname = p;
    return o.href;
  } catch (_) {
    return u;
  }
}

function extractAllLinks(html, baseUrl) {
  const results = [];
  const push = (raw, text, type) => {
    const v = (raw || '').trim();
    if (!v || /^(javascript:|mailto:|tel:|#|data:|about:)/i.test(v)) return;
    try {
      const abs = new URL(v, baseUrl).href;
      results.push({ url: abs, text: (text || '(link)').trim().slice(0, 60), type });
    } catch (_) {}
  };

  let m;
  const aRegex = /<(?:a|area)\s+[^>]*href=["']([^"']*)["'][^>]*>([\s\S]*?)<\/(?:a|area)>/gi;
  while ((m = aRegex.exec(html)) !== null) {
    push(m[1], m[2].replace(/<[^>]+>/g, '') || '(no text)', 'a');
  }
  const areaSelfRegex = /<area\s+[^>]*href=["']([^"']*)["'][^>]*>/gi;
  while ((m = areaSelfRegex.exec(html)) !== null) {
    push(m[1], '(area)', 'a');
  }
  const formRegex = /<form\s+[^>]*action=["']([^"']*)["'][^>]*>/gi;
  while ((m = formRegex.exec(html)) !== null) {
    push(m[1], '(form)', 'a');
  }
  const iframeRegex = /<iframe\s+[^>]*src=["']([^"']*)["'][^>]*>/gi;
  while ((m = iframeRegex.exec(html)) !== null) {
    push(m[1], '(iframe)', 'iframe');
  }
  const imgRegex = /<img\s+[^>]*(?:src|data-src)=["']([^"']*)["'][^>]*>/gi;
  while ((m = imgRegex.exec(html)) !== null) {
    push(m[1], '(image)', 'img');
  }
  const scriptRegex = /<script\s+[^>]*src=["']([^"']*)["'][^>]*>/gi;
  while ((m = scriptRegex.exec(html)) !== null) {
    push(m[1], '(script)', 'script');
  }
  const linkRegex = /<link\s+[^>]*href=["']([^"']*)["'][^>]*>/gi;
  while ((m = linkRegex.exec(html)) !== null) {
    const tag = m[0].toLowerCase();
    if (tag.includes('stylesheet') || tag.includes('icon')) {
      push(m[1], '(stylesheet/icon)', 'link');
    }
  }
  return results;
}

async function checkSingleUrl(targetUrl, isInternal, budget) {
  const timeoutMs = isInternal ? 9000 : 6000;
  let method = isInternal ? 'GET' : 'HEAD';
  let currentUrl = targetUrl;

  for (let hop = 0; hop < 3; hop++) {
    if (budget.used >= budget.max) {
      return { deferred: true };
    }
    budget.used++;
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), timeoutMs);
    try {
      const resp = await fetch(currentUrl, {
        method,
        headers: HEADERS,
        redirect: 'manual',
        signal: ac.signal
      });
      clearTimeout(t);

      if ([301, 302, 303, 307, 308].includes(resp.status)) {
        const loc = resp.headers.get('location');
        if (!loc) return { ok: false, status: `HTTP ${resp.status}` };
        currentUrl = new URL(loc, currentUrl).href;
        continue;
      }

      if (method === 'HEAD' && [400, 403, 405, 501, 503].includes(resp.status)) {
        if (budget.used >= budget.max) return { deferred: true };
        budget.used++;
        const ac2 = new AbortController();
        const t2 = setTimeout(() => ac2.abort(), timeoutMs);
        try {
          const r2 = await fetch(currentUrl, { method: 'GET', headers: HEADERS, redirect: 'follow', signal: ac2.signal });
          clearTimeout(t2);
          return {
            ok: r2.ok,
            status: r2.ok ? r2.status : `HTTP ${r2.status}`,
            contentType: r2.headers.get('content-type') || '',
            html: r2.ok && isInternal && (r2.headers.get('content-type') || '').includes('text/html') ? await r2.text() : ''
          };
        } catch (e2) {
          clearTimeout(t2);
          return { ok: false, status: e2.name === 'AbortError' ? 'Timeout' : 'Network Error' };
        }
      }

      const ct = resp.headers.get('content-type') || '';
      const html = resp.ok && isInternal && ct.includes('text/html') ? await resp.text() : '';
      return { ok: resp.ok, status: resp.ok ? resp.status : `HTTP ${resp.status}`, contentType: ct, html };
    } catch (e) {
      clearTimeout(t);
      return { ok: false, status: e.name === 'AbortError' ? 'Timeout' : 'Network Error' };
    }
  }
  return { ok: false, status: 'TooManyRedirects' };
}

async function runCrawlBatch({ startUrl, hostname, queue, visitedArr, totalCheckedStart, brokenFoundStart, onProgress, onBroken }) {
  const visited = new Set(visitedArr);
  const queuedSet = new Set(queue.map(q => normalizeUrl(q.url)));
  const workQueue = [...queue];
  let totalChecked = totalCheckedStart;
  let brokenFound = brokenFoundStart;
  const brokenList = [];
  let lastUrl = '';

  // Keep well under Cloudflare Workers 50-subrequest per-invocation cap
  const budget = { used: 0, max: 38 };
  const CONCURRENCY = 6;

  const enqueue = (link, sourcePage) => {
    try {
      const full = new URL(link.url, sourcePage).href;
      const norm = normalizeUrl(full);
      const parsed = new URL(full);
      if (SKIP_EXT.test(parsed.pathname) || isSocialShare(full)) return;
      if (!visited.has(norm) && !queuedSet.has(norm)) {
        workQueue.push({ url: full, source: sourcePage, linkText: link.text, linkType: link.type });
        queuedSet.add(norm);
      }
    } catch (_) {}
  };

  async function worker() {
    while (budget.used < budget.max) {
      let item = null;
      while (workQueue.length > 0) {
        const cand = workQueue.shift();
        const norm = normalizeUrl(cand.url);
        if (!visited.has(norm)) {
          visited.add(norm);
          item = cand;
          break;
        }
      }
      if (!item) break;

      let parsedItem;
      try { parsedItem = new URL(item.url, startUrl); } catch (_) { continue; }
      if (SKIP_EXT.test(parsedItem.pathname) || isSocialShare(item.url)) continue;

      const isInternal = parsedItem.hostname === hostname;
      const res = await checkSingleUrl(item.url, isInternal, budget);
      if (res.deferred) {
        // Put item back at front for next continuation chunk
        visited.delete(normalizeUrl(item.url));
        workQueue.unshift(item);
        break;
      }

      totalChecked++;
      lastUrl = item.url;
      if (onProgress) await onProgress({ scanned: totalChecked, queued: workQueue.length, currentUrl: item.url });

      if (!res.ok) {
        brokenFound++;
        const br = {
          url: item.url,
          source: item.source,
          status: res.status,
          linkText: item.linkText || 'Link',
          linkType: item.linkType || 'a'
        };
        brokenList.push(br);
        if (onBroken) await onBroken(br);
      } else if (isInternal && res.html) {
        const discovered = extractAllLinks(res.html, item.url);
        discovered.forEach(d => enqueue(d, item.url));
      }
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

  return {
    totalChecked,
    brokenFound,
    broken: brokenList,
    nextQueue: workQueue,
    visited: Array.from(visited),
    hostname,
    lastUrl,
    done: workQueue.length === 0
  };
}

export async function onRequest(context) {
  const corsHeaders = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type'
  };

  if (context.request.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders });
  }

  if (context.request.method === 'POST') {
    try {
      const body = await context.request.json();
      const result = await runCrawlBatch({
        startUrl: body.startUrl,
        hostname: body.hostname || new URL(body.startUrl).hostname,
        queue: Array.isArray(body.queue) ? body.queue : [],
        visitedArr: Array.isArray(body.visited) ? body.visited : [],
        totalCheckedStart: Number(body.totalChecked || 0),
        brokenFoundStart: Number(body.brokenFound || 0)
      });
      return new Response(JSON.stringify(result), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    } catch (err) {
      return new Response(JSON.stringify({ error: err.message || 'Crawl continuation failed' }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }
  }

  const { searchParams } = new URL(context.request.url);
  const targetUrl = searchParams.get('url');
  if (!targetUrl) {
    return new Response(JSON.stringify({ error: 'URL is required' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }

  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();

  const sendEvent = async (data) => {
    try {
      await writer.write(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
    } catch (_) {}
  };

  (async () => {
    try {
      let parsed;
      try {
        parsed = new URL(targetUrl);
      } catch (_) {
        await sendEvent({ type: 'error', message: 'Invalid URL provided' });
        await writer.close();
        return;
      }

      await sendEvent({ type: 'status', message: `Dynamic full-site crawl started for ${targetUrl}...` });

      const result = await runCrawlBatch({
        startUrl: targetUrl,
        hostname: parsed.hostname,
        queue: [{ url: targetUrl, source: 'Start Page', linkText: '—', linkType: 'page' }],
        visitedArr: [],
        totalCheckedStart: 0,
        brokenFoundStart: 0,
        onProgress: async (p) => sendEvent({ type: 'progress', ...p }),
        onBroken: async (b) => sendEvent({ type: 'broken', ...b })
      });

      if (result.done) {
        await sendEvent({ type: 'done', totalChecked: result.totalChecked, brokenFound: result.brokenFound });
      } else {
        await sendEvent({
          type: 'chunk',
          totalChecked: result.totalChecked,
          brokenFound: result.brokenFound,
          nextQueue: result.nextQueue,
          visited: result.visited,
          hostname: result.hostname
        });
      }
    } catch (err) {
      await sendEvent({ type: 'error', message: err.message });
    } finally {
      try { await writer.close(); } catch (_) {}
    }
  })();

  return new Response(readable, {
    status: 200,
    headers: {
      ...corsHeaders,
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive'
    }
  });
}
