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
    const parsed = new URL(targetUrl);
    const origin = parsed.origin;
    const wpTypesEndpoint = `${origin}/wp-json/wp/v2/types`;

    try {
      const resp = await fetch(wpTypesEndpoint, {
        headers: { 'Accept': 'application/json' }
      });
      if (resp.ok) {
        const typesData = await resp.json();
        const types = Object.entries(typesData).map(([slug, info]) => ({
          slug,
          name: info.name || slug,
          rest_base: info.rest_base || slug
        }));
        return new Response(JSON.stringify({
          isWordPress: true,
          types
        }), {
          status: 200,
          headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
        });
      }
    } catch (_) {}

    return new Response(JSON.stringify({
      isWordPress: false,
      types: [
        { slug: 'post', name: 'Posts', rest_base: 'posts' },
        { slug: 'page', name: 'Pages', rest_base: 'pages' }
      ]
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
