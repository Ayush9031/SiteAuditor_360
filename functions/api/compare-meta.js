export async function onRequest(context) {
  if (context.request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'POST required' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }

  try {
    const body = await context.request.json();
    const { liveUrl, stagingUrl } = body || {};

    if (!liveUrl || !stagingUrl) {
      return new Response(JSON.stringify({ error: 'liveUrl and stagingUrl are required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
      });
    }

    const cleanText = (str) => (str ? str.replace(/\s+/g, ' ').trim() : '');

    const fetchMeta = async (pageUrl) => {
      try {
        const resp = await fetch(pageUrl, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 (SiteAuditor-Bot/1.0)',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
          }
        });
        const html = await resp.text();
        const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
        const descMatch = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i);
        const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
        const canonMatch = html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']*)["']/i);

        return {
          url: pageUrl,
          title: cleanText(titleMatch ? titleMatch[1].replace(/<[^>]+>/g, '') : 'No Title'),
          description: cleanText(descMatch ? descMatch[1] : 'No Description'),
          h1: cleanText(h1Match ? h1Match[1].replace(/<[^>]+>/g, '') : 'No H1 Tag'),
          canonical: cleanText(canonMatch ? canonMatch[1] : 'No Canonical'),
          status: resp.status,
          success: true
        };
      } catch (err) {
        return {
          url: pageUrl,
          title: 'Error',
          description: err.message,
          h1: '',
          canonical: '',
          status: 'Error',
          success: false
        };
      }
    };

    const [liveMeta, stagingMeta] = await Promise.all([
      fetchMeta(liveUrl),
      fetchMeta(stagingUrl)
    ]);

    const titleMatch = liveMeta.title === stagingMeta.title;
    const descMatch = liveMeta.description === stagingMeta.description;
    const h1Match = liveMeta.h1 === stagingMeta.h1;
    const canonicalMatch = liveMeta.canonical === stagingMeta.canonical;

    let path = '/';
    try { path = new URL(liveUrl).pathname; } catch (_) {}

    const result = [{
      path,
      slug: path.replace(/^\/|\/$/g, '') || 'home',
      postType: 'page',
      postTypeName: 'Single Page',
      existsOnLive: liveMeta.success,
      existsOnStaging: stagingMeta.success,
      live: liveMeta,
      staging: stagingMeta,
      matches: {
        title: titleMatch,
        description: descMatch,
        h1: h1Match,
        canonical: canonicalMatch,
        all: liveMeta.success && stagingMeta.success && titleMatch && descMatch && h1Match
      }
    }];

    return new Response(JSON.stringify(result), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      }
    });

  } catch (err) {
    return new Response(JSON.stringify({ error: err.message || 'Comparison failed' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }
}
