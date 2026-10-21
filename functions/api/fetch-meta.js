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
    let parsed;
    try {
      parsed = new URL(targetUrl);
    } catch (_) {
      return new Response(JSON.stringify({
        url: targetUrl,
        title: 'Invalid URL',
        description: 'The supplied URL could not be parsed.',
        h1: '',
        canonical: '',
        status: 'Invalid URL',
        success: false
      }), {
        status: 400,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
      });
    }

    const response = await fetch(targetUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 (SiteAuditor-Meta-Bot/1.0)',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      }
    });

    const status = response.status;
    const html = await response.text();

    const cleanText = (str) => (str ? str.replace(/\s+/g, ' ').trim() : '');

    // Title extraction
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const ogTitleMatch = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']*)["']/i);
    const twTitleMatch = html.match(/<meta[^>]+name=["']twitter:title["'][^>]+content=["']([^"']*)["']/i);

    const title = cleanText(
      (titleMatch ? titleMatch[1].replace(/<[^>]+>/g, '') : '') ||
      (ogTitleMatch ? ogTitleMatch[1] : '') ||
      (twTitleMatch ? twTitleMatch[1] : '') ||
      'No Title'
    );

    // Description extraction
    const descMatch = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i) ||
                      html.match(/<meta[^>]+content=["']([^"']*)["'][^>]+name=["']description["']/i);
    const ogDescMatch = html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']*)["']/i);
    const twDescMatch = html.match(/<meta[^>]+name=["']twitter:description["'][^>]+content=["']([^"']*)["']/i);

    const description = cleanText(
      (descMatch ? descMatch[1] : '') ||
      (ogDescMatch ? ogDescMatch[1] : '') ||
      (twDescMatch ? twDescMatch[1] : '') ||
      'No Description'
    );

    // H1 extraction (support standard h1, Gutenberg wp-block-post-title, and entry-title)
    const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) ||
                    html.match(/<[^>]+class=["'][^"']*wp-block-post-title[^"']*["'][^>]*>([\s\S]*?)<\/[^>]+>/i) ||
                    html.match(/<[^>]+class=["'][^"']*entry-title[^"']*["'][^>]*>([\s\S]*?)<\/[^>]+>/i);

    const h1 = cleanText(h1Match ? h1Match[1].replace(/<[^>]+>/g, '') : 'No H1 Tag');

    // Canonical URL
    const canonicalMatch = html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']*)["']/i) ||
                           html.match(/<link[^>]+href=["']([^"']*)["'][^>]+rel=["']canonical["']/i);
    const ogUrlMatch = html.match(/<meta[^>]+property=["']og:url["'][^>]+content=["']([^"']*)["']/i);

    const canonical = cleanText((canonicalMatch ? canonicalMatch[1] : '') || (ogUrlMatch ? ogUrlMatch[1] : '') || 'No Canonical');

    // Robots
    const robotsMatch = html.match(/<meta[^>]+name=["']robots["'][^>]+content=["']([^"']*)["']/i);
    const robots = cleanText(robotsMatch ? robotsMatch[1] : '');

    return new Response(JSON.stringify({
      url: targetUrl,
      title,
      description,
      h1,
      canonical,
      robots,
      status: status,
      success: true
    }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=1800'
      }
    });

  } catch (error) {
    return new Response(JSON.stringify({
      url: targetUrl,
      title: 'Error Fetching Page',
      description: error.message || 'Unknown network error',
      h1: '',
      canonical: '',
      robots: '',
      status: 'Error',
      success: false
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }
}
