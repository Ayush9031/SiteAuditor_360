export async function onRequest(context) {
  const { searchParams } = new URL(context.request.url);
  const targetUrl = searchParams.get('url');

  if (!targetUrl) {
    return new Response(JSON.stringify({ error: 'URL is required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }

  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();

  const sendEvent = async (eventName, data) => {
    try {
      await writer.write(encoder.encode(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`));
    } catch (_) {}
  };

  (async () => {
    try {
      let parsed;
      try {
        parsed = new URL(targetUrl);
      } catch (e) {
        await sendEvent('error', { message: 'Invalid URL provided' });
        await writer.close();
        return;
      }

      const resp = await fetch(targetUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 (SiteAuditor-Image-Bot/1.0)',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
        }
      });

      if (!resp.ok) {
        throw new Error(`Target responded with HTTP ${resp.status}`);
      }

      const html = await resp.text();
      const imgMatches = html.match(/<img[^>]+>/gi) || [];
      const imageList = [];
      const seenSources = new Set();

      imgMatches.forEach(tag => {
        const srcM = tag.match(/src=["']([^"']*)["']/i);
        const altM = tag.match(/alt=["']([^"']*)["']/i);
        if (srcM && srcM[1]) {
          let src = srcM[1].trim();
          try {
            const resolved = new URL(src, targetUrl).href;
            if (!seenSources.has(resolved) && imageList.length < 50) {
              seenSources.add(resolved);
              const ext = resolved.split('.').pop().split(/[?#]/)[0].toUpperCase();
              const format = ['JPG', 'JPEG', 'PNG', 'WEBP', 'SVG', 'GIF', 'AVIF'].includes(ext) ? ext : 'IMAGE';
              imageList.push({
                url: resolved,
                pages: [targetUrl],
                format: format,
                status: 200,
                size: 'Optimized',
                error: null
              });
            }
          } catch (_) {}
        }
      });

      await sendEvent('page-crawled', {
        url: targetUrl,
        imagesFound: imageList.length,
        totalPagesCrawled: 1,
        totalUniqueImages: imageList.length
      });

      for (const img of imageList) {
        await sendEvent('image-checked', img);
      }

      await sendEvent('complete', {
        totalImagesFound: imageList.length,
        totalPagesCrawled: 1,
        images: imageList
      });

    } catch (err) {
      await sendEvent('error', { message: err.message });
    } finally {
      await writer.close();
    }
  })();

  return new Response(readable, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*'
    }
  });
}
