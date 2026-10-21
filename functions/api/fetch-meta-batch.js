export async function onRequest(context) {
  if (context.request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'POST required' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }

  try {
    const body = await context.request.json();
    const { urls, items } = body || {};

    let itemsToScrape = [];
    if (Array.isArray(items)) {
      itemsToScrape = items;
    } else if (Array.isArray(urls)) {
      itemsToScrape = urls.map(u => (typeof u === 'string' ? { url: u } : u));
    } else {
      return new Response(JSON.stringify({ error: 'urls or items array is required' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
      });
    }

    const cleanText = (str) => (str ? str.replace(/\s+/g, ' ').trim() : '');

    const fetchSingle = async (item) => {
      const pageUrl = item.url;
      try {
        const resp = await fetch(pageUrl, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 (SiteAuditor-Meta-Bot/1.0)',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
          }
        });
        const html = await resp.text();
        const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
        const descMatch = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i);
        const h1Match = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
        const canonMatch = html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']*)["']/i);

        return {
          ...item,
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
          ...item,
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

    // Concurrently fetch in chunks of 5
    const results = [];
    const chunkSize = 5;
    for (let i = 0; i < itemsToScrape.length; i += chunkSize) {
      const chunk = itemsToScrape.slice(i, i + chunkSize);
      const chunkResults = await Promise.all(chunk.map(fetchSingle));
      results.push(...chunkResults);
    }

    return new Response(JSON.stringify(results), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*'
      }
    });

  } catch (err) {
    return new Response(JSON.stringify({ error: err.message || 'Batch fetch failed' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }
}
