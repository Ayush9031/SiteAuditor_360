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

    const resp = await fetch(targetUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 (SiteAuditor-Tech-Bot/1.0)',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      }
    });

    const html = await resp.text();
    const serverHeader = resp.headers.get('server') || '';
    const poweredBy = resp.headers.get('x-powered-by') || '';

    let isWordPress = false;
    let technology = 'Custom / Other';
    const detectedSignals = [];

    // Check WordPress
    if (
      html.includes('/wp-content/') ||
      html.includes('/wp-includes/') ||
      html.includes('wp-json') ||
      html.includes('wp-block-')
    ) {
      isWordPress = true;
      technology = 'WordPress';
      detectedSignals.push('WordPress core assets (/wp-content/, /wp-includes/) detected');
    }

    // Check Next.js
    if (html.includes('__NEXT_DATA__') || html.includes('/_next/')) {
      technology = isWordPress ? 'Headless WordPress + Next.js' : 'Next.js';
      detectedSignals.push('Next.js build artifacts (__NEXT_DATA__) detected');
    }

    // Check Shopify
    if (html.includes('cdn.shopify.com') || html.includes('Shopify.theme')) {
      technology = 'Shopify';
      detectedSignals.push('Shopify CDN & theme variables detected');
    }

    // Check Nuxt
    if (html.includes('__NUXT__') || html.includes('/_nuxt/')) {
      technology = 'Nuxt.js / Vue';
      detectedSignals.push('Nuxt.js build artifacts detected');
    }

    // Check Webflow
    if (html.includes('data-wf-page') || html.includes('wf-section')) {
      technology = 'Webflow';
      detectedSignals.push('Webflow page markers detected');
    }

    return new Response(JSON.stringify({
      url: targetUrl,
      technology,
      isWordPress,
      signals: detectedSignals,
      server: serverHeader,
      poweredBy: poweredBy
    }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=3600'
      }
    });

  } catch (err) {
    return new Response(JSON.stringify({
      url: targetUrl,
      technology: 'Unknown',
      isWordPress: false,
      signals: [],
      error: err.message
    }), {
      status: 200,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }
}
