export async function onRequest(context) {
  if (context.request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': '*'
      }
    });
  }

  const { searchParams } = new URL(context.request.url);
  let targetUrl = searchParams.get('url') || searchParams.get('targetUrl');

  if (!targetUrl && context.request.method === 'POST') {
    try {
      const body = await context.request.json();
      targetUrl = body.url || body.targetUrl;
    } catch (_) {}
  }

  if (!targetUrl) {
    return new Response(JSON.stringify({ error: 'URL parameter is required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }

  try {
    const parsedTarget = new URL(targetUrl);
    const origin = parsedTarget.origin;

    const resp = await fetch(targetUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 (SiteAuditor-Bot/1.0)',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      }
    });

    const html = await resp.text();
    const linkMatches = html.match(/<a\s+[^>]*href=["']([^"']*)["'][^>]*>/gi) || [];
    const discovered = new Set();

    linkMatches.forEach(tag => {
      const m = tag.match(/href=["']([^"']*)["']/i);
      if (m && m[1]) {
        let href = m[1].trim();
        if (href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:') || href.startsWith('javascript:')) return;
        try {
          const resolved = new URL(href, targetUrl);
          if (resolved.origin === origin) {
            const clean = resolved.origin + resolved.pathname;
            if (!/\.(jpg|jpeg|png|gif|webp|svg|css|js|pdf|zip|ico)$/i.test(resolved.pathname)) {
              discovered.add(clean);
            }
          }
        } catch (_) {}
      }
    });

    return new Response(JSON.stringify({
      sourceUrl: targetUrl,
      links: Array.from(discovered)
    }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      }
    });

  } catch (err) {
    return new Response(JSON.stringify({ error: err.message || 'Extract links failed' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }
}
