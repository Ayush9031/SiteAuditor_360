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
  let siteUrl = searchParams.get('url') || searchParams.get('sitemapUrl') || searchParams.get('targetUrl');

  if (!siteUrl && context.request.method === 'POST') {
    try {
      const body = await context.request.json();
      siteUrl = body.url || body.sitemapUrl || body.targetUrl;
    } catch (_) {}
  }

  if (!siteUrl) {
    return new Response(JSON.stringify({ error: 'URL parameter is required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }

  try {
    let parsed;
    try {
      parsed = new URL(siteUrl);
    } catch (_) {
      return new Response(JSON.stringify({ error: 'Invalid URL provided' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
      });
    }

    const origin = parsed.origin;
    const candidates = [];

    if (parsed.pathname.endsWith('.xml')) {
      candidates.push(siteUrl);
    } else {
      candidates.push(`${origin}/sitemap.xml`);
      candidates.push(`${origin}/sitemap_index.xml`);
      candidates.push(`${origin}/sitemap-0.xml`);
      candidates.push(`${origin}/sitemap/sitemap.xml`);
      candidates.push(`${siteUrl.replace(/\/$/, '')}/sitemap.xml`);
    }

    let foundUrls = [];
    let resolvedSitemapUrl = '';

    const fetchXml = async (u) => {
      try {
        const resp = await fetch(u, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 (SiteAuditor-Sitemap-Bot/1.0)',
            'Accept': 'text/xml,application/xml,application/xhtml+xml,text/html;q=0.9,*/*;q=0.8'
          }
        });
        if (resp.ok) return await resp.text();
      } catch (_) {}
      return '';
    };

    const extractLocs = (xml) => {
      const locs = [];
      const regex = /<loc[^>]*>([\s\S]*?)<\/loc>/gi;
      let m;
      while ((m = regex.exec(xml)) !== null) {
        const loc = m[1].replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1').trim();
        if (loc && /^https?:\/\//i.test(loc)) {
          locs.push(loc);
        }
      }
      return locs;
    };

    for (const candidate of candidates) {
      const xml = await fetchXml(candidate);
      if (xml && (xml.includes('<urlset') || xml.includes('<sitemapindex') || xml.includes('<url>') || xml.includes('<sitemap>'))) {
        resolvedSitemapUrl = candidate;

        if (xml.includes('<sitemapindex') || xml.includes('<sitemap>')) {
          const subSitemaps = extractLocs(xml);
          if (subSitemaps.length > 0) {
            for (const subSm of subSitemaps.slice(0, 5)) {
              const subXml = await fetchXml(subSm);
              if (subXml) {
                foundUrls.push(...extractLocs(subXml));
              }
            }
          } else {
            foundUrls.push(...extractLocs(xml));
          }
        } else {
          foundUrls.push(...extractLocs(xml));
        }

        if (foundUrls.length > 0) break;
      }
    }

    const uniqueUrls = Array.from(new Set(foundUrls)).filter(u => {
      try {
        const p = new URL(u);
        return !/\.(xml|jpg|jpeg|png|gif|webp|svg|css|js|pdf|zip|ico)$/i.test(p.pathname);
      } catch (_) {
        return false;
      }
    });

    const categories = {};
    uniqueUrls.forEach(u => {
      try {
        const path = new URL(u).pathname;
        const segs = path.split('/').filter(Boolean);
        const cat = segs.length > 1 ? `/${segs[0]}/` : '/pages/';
        categories[cat] = (categories[cat] || 0) + 1;
      } catch (_) {}
    });

    return new Response(JSON.stringify({
      success: true,
      sitemapUrl: resolvedSitemapUrl || candidates[0],
      total: uniqueUrls.length,
      categories,
      urls: uniqueUrls
    }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=3600'
      }
    });

  } catch (err) {
    return new Response(JSON.stringify({ error: err.message || 'Sitemap extraction failed' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }
}
