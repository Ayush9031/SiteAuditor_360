export async function onRequest(context) {
  const { searchParams } = new URL(context.request.url);
  const targetUrl = searchParams.get('url');
  const maxPages = parseInt(searchParams.get('maxPages') || '50', 10);

  if (!targetUrl) {
    return new Response(JSON.stringify({ error: 'URL is required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }

  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();

  const sendEvent = async (data) => {
    try {
      await writer.write(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
    } catch (_) {}
  };

  (async () => {
    try {
      let parsed;
      try {
        parsed = new URL(targetUrl);
      } catch (e) {
        await sendEvent({ type: 'error', message: 'Invalid URL provided' });
        await writer.close();
        return;
      }

      const origin = parsed.origin;
      await sendEvent({ type: 'status', message: `Initializing link discovery for ${targetUrl}...` });

      const visited = new Set();
      const queue = [targetUrl];
      let scannedCount = 0;
      let brokenCount = 0;
      const limit = Math.min(maxPages, 20); // Safe Cloudflare Worker execution budget

      while (queue.length > 0 && scannedCount < limit) {
        const currentUrl = queue.shift();
        if (visited.has(currentUrl)) continue;
        visited.add(currentUrl);
        scannedCount++;

        await sendEvent({
          type: 'progress',
          scanned: scannedCount,
          queued: queue.length,
          currentUrl
        });

        try {
          const resp = await fetch(currentUrl, {
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 (SiteAuditor-DeadLinkBot/1.0)',
              'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
            }
          });

          if (!resp.ok && resp.status >= 400) {
            brokenCount++;
            await sendEvent({
              type: 'broken',
              status: `HTTP ${resp.status}`,
              linkType: 'page',
              linkText: 'Page Navigation',
              url: currentUrl,
              source: targetUrl
            });
            continue;
          }

          const html = await resp.text();
          const linkRegex = /<a\s+[^>]*href=["']([^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi;
          let m;
          const linksToCheck = [];

          while ((m = linkRegex.exec(html)) !== null) {
            const rawHref = m[1].trim();
            const linkText = m[2].replace(/<[^>]+>/g, '').trim() || 'Link';
            if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:') || rawHref.startsWith('javascript:')) continue;

            try {
              const resolved = new URL(rawHref, currentUrl);
              const cleanHref = resolved.origin + resolved.pathname;

              if (resolved.origin === origin && !visited.has(cleanHref) && !queue.includes(cleanHref) && queue.length < limit * 2) {
                if (!/\.(jpg|jpeg|png|gif|webp|svg|css|js|pdf|zip|ico)$/i.test(resolved.pathname)) {
                  queue.push(cleanHref);
                }
              }

              if (linksToCheck.length < 15) {
                linksToCheck.push({ url: resolved.href, text: linkText, source: currentUrl });
              }
            } catch (_) {}
          }

          // Sample check links on this page
          for (const lk of linksToCheck.slice(0, 8)) {
            try {
              const checkResp = await fetch(lk.url, {
                method: 'HEAD',
                headers: { 'User-Agent': 'Mozilla/5.0 (SiteAuditor-LinkCheck/1.0)' }
              });
              if (checkResp.status >= 400) {
                brokenCount++;
                await sendEvent({
                  type: 'broken',
                  status: `HTTP ${checkResp.status}`,
                  linkType: 'a',
                  linkText: lk.text.slice(0, 40),
                  url: lk.url,
                  source: lk.source
                });
              }
            } catch (netErr) {
              // Ignore standard external connection timeouts
            }
          }

        } catch (fetchErr) {
          brokenCount++;
          await sendEvent({
            type: 'broken',
            status: 'Network Error',
            linkType: 'page',
            linkText: 'Failed to connect',
            url: currentUrl,
            source: targetUrl
          });
        }
      }

      await sendEvent({
        type: 'done',
        totalScanned: scannedCount,
        totalBroken: brokenCount
      });

    } catch (err) {
      await sendEvent({ type: 'error', message: err.message });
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
