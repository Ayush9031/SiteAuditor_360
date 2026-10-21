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
  let rawPostTypes = searchParams.get('postTypes') || searchParams.get('postType');
  let typesConfig = {};
  let perPage = parseInt(searchParams.get('perPage'), 10) || 50;

  if (context.request.method === 'POST') {
    try {
      const body = await context.request.json();
      targetUrl = body.url || body.targetUrl || targetUrl;
      rawPostTypes = body.postTypes || body.postType || rawPostTypes;
      typesConfig = body.typesConfig || typesConfig;
      perPage = parseInt(body.perPage, 10) || perPage;
    } catch (_) {}
  }

  if (!targetUrl) {
    return new Response(JSON.stringify({ error: 'URL parameter is required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }

  let postTypesList = [];
  if (Array.isArray(rawPostTypes)) {
    postTypesList = rawPostTypes;
  } else if (typeof rawPostTypes === 'string') {
    postTypesList = rawPostTypes.split(',').map(s => s.trim()).filter(Boolean);
  } else {
    postTypesList = ['post'];
  }

  try {
    const parsed = new URL(targetUrl);
    const origin = parsed.origin;
    const allPosts = [];

    for (const slug of postTypesList) {
      const restBase = typesConfig[slug]?.rest_base || (slug === 'post' ? 'posts' : (slug === 'page' ? 'pages' : slug));
      const typeName = typesConfig[slug]?.name || slug;
      let posts = [];

      // Try WP REST API
      try {
        const wpEndpoint = `${origin}/wp-json/wp/v2/${restBase}?per_page=${Math.min(perPage, 50)}&_fields=id,link,title,excerpt,slug,date,yoast_head_json`;
        const res = await fetch(wpEndpoint, {
          headers: {
            'Accept': 'application/json',
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
          }
        });
        if (res.ok) {
          const items = await res.json();
          if (Array.isArray(items) && items.length > 0) {
            posts = items.map(item => ({
              id: item.id,
              url: item.link,
              title: item.title?.rendered ? item.title.rendered.replace(/<[^>]+>/g, '').trim() : item.slug,
              slug: item.slug,
              date: item.date,
              excerpt: item.excerpt?.rendered ? item.excerpt.rendered.replace(/<[^>]+>/g, '').trim() : '',
              yoastTitle: item.yoast_head_json?.title,
              yoastDesc: item.yoast_head_json?.description,
              canonical: item.yoast_head_json?.canonical || item.link,
              source: 'wp_rest_api'
            }));
          }
        }
      } catch (_) {}

      // Fallback: WP XML Sitemap
      if (posts.length === 0) {
        try {
          const smCandidates = [
            `${origin}/wp-sitemap-posts-${slug}-1.xml`,
            `${origin}/${slug}-sitemap.xml`,
            `${origin}/sitemap.xml`
          ];
          for (const smUrl of smCandidates) {
            const smRes = await fetch(smUrl);
            if (smRes.ok) {
              const xml = await smRes.text();
              const locRegex = /<loc>(https?:\/\/[^<]+)<\/loc>/gi;
              let match;
              while ((match = locRegex.exec(xml)) !== null && posts.length < perPage) {
                const u = match[1].trim();
                const pathSlug = u.split('/').filter(Boolean).pop() || '';
                posts.push({
                  url: u,
                  title: decodeURIComponent(pathSlug).replace(/[-_]/g, ' '),
                  slug: pathSlug,
                  source: 'wp_sitemap'
                });
              }
              if (posts.length > 0) break;
            }
          }
        } catch (_) {}
      }

      const tagged = posts.map(p => ({
        ...p,
        postType: slug,
        postTypeName: typeName
      }));
      allPosts.push(...tagged);
    }

    return new Response(JSON.stringify({
      sourceUrl: targetUrl,
      postTypes: postTypesList,
      count: allPosts.length,
      posts: allPosts
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }
}
