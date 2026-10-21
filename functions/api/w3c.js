export async function onRequest(context) {
  const { searchParams } = new URL(context.request.url);
  const url = searchParams.get('url');

  if (!url) {
    return new Response(JSON.stringify({ error: 'URL required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }

  try {
    const apiUrl = `https://validator.w3.org/nu/?out=json&doc=${encodeURIComponent(url)}`;
    const response = await fetch(apiUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) SiteAuditor360/1.0',
        'Accept': 'application/json'
      }
    });

    if (!response.ok) {
      throw new Error(`W3C validator responded with HTTP ${response.status}`);
    }

    const data = await response.json();
    const messages = Array.isArray(data.messages) ? data.messages : [];
    const errors = messages.filter(m => m.type === 'error');
    const warnings = messages.filter(m => m.type === 'info');

    const payload = {
      summary: {
        total: messages.length,
        errors: errors.length,
        warnings: warnings.length
      },
      issues: messages.map(m => ({
        type: m.type,
        message: m.message,
        line: m.lastLine || 'N/A',
        extract: m.extract || ''
      }))
    };

    return new Response(JSON.stringify(payload), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=1800'
      }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message || 'W3C validation failed' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }
}
