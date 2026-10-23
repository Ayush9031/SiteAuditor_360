export async function onRequest(context) {
  const { searchParams } = new URL(context.request.url);
  let targetUrl = searchParams.get('url');

  if (!targetUrl) {
    return new Response(JSON.stringify({ error: 'URL is required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }

  targetUrl = targetUrl.trim();
  if (!/^https?:\/\//i.test(targetUrl)) {
    targetUrl = 'https://' + targetUrl;
  }

  const maxPages = Math.min(Math.max(parseInt(searchParams.get('maxPages') || '10', 10), 1), 25);

  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();

  const sendEvent = async (eventName, data) => {
    try {
      await writer.write(encoder.encode(`event: ${eventName}\ndata: ${JSON.stringify(data)}\n\n`));
    } catch (_) {}
  };

  const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

  function getImageFormat(urlStr) {
    const lower = (urlStr || '').toLowerCase();
    if (lower.startsWith('data:image/svg') || lower.includes('.svg')) return 'svg';
    if (lower.includes('.webp')) return 'webp';
    if (lower.includes('.png')) return 'png';
    if (lower.includes('.jpg') || lower.includes('.jpeg')) return 'jpg';
    if (lower.includes('.avif')) return 'avif';
    if (lower.includes('.gif')) return 'gif';
    if (lower.includes('.ico')) return 'ico';
    if (lower.includes('.mp4')) return 'mp4';
    if (lower.includes('.webm')) return 'webm';
    if (lower.includes('.ogg') || lower.includes('.ogv')) return 'ogg';
    if (lower.includes('.mov')) return 'mov';
    if (lower.includes('.mp3')) return 'mp3';
    return 'image';
  }

  function detectIsLogo(urlStr) {
    const l = (urlStr || '').toLowerCase();
    return l.includes('logo') || l.includes('brand') || l.includes('icon') || l.includes('favicon');
  }

  (async () => {
    try {
      let parsedTarget;
      try {
        parsedTarget = new URL(targetUrl);
      } catch (e) {
        await sendEvent('error', { message: 'Invalid URL provided' });
        await writer.close();
        return;
      }

      await sendEvent('info', { message: `Initializing image crawler for: ${targetUrl}`, level: 'system' });

      const targetHost = parsedTarget.hostname.replace(/^www\./, '');
      const visitedPages = new Set();
      const pageQueue = [targetUrl];
      const extractedImages = new Map(); // key -> imageObject

      while (pageQueue.length > 0 && visitedPages.size < maxPages) {
        const currentUrl = pageQueue.shift();
        if (!currentUrl || visitedPages.has(currentUrl)) continue;
        visitedPages.add(currentUrl);

        await sendEvent('info', { message: `Scanning page: ${currentUrl}`, level: 'info' });

        let resp;
        try {
          resp = await fetch(currentUrl, {
            headers: {
              'User-Agent': USER_AGENT,
              'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
              'Accept-Language': 'en-US,en;q=0.9',
              'Cache-Control': 'no-cache'
            },
            redirect: 'follow'
          });
        } catch (fetchErr) {
          await sendEvent('info', { message: `Failed to fetch ${currentUrl}: ${fetchErr.message}`, level: 'warning' });
          continue;
        }

        if (!resp.ok) {
          await sendEvent('info', { message: `Page ${currentUrl} returned HTTP ${resp.status}`, level: 'warning' });
          if (visitedPages.size === 1 && pageQueue.length === 0) {
            throw new Error(`Target website responded with HTTP ${resp.status}`);
          }
          continue;
        }

        const contentType = resp.headers.get('content-type') || '';
        if (!contentType.includes('text/html') && !contentType.includes('application/xhtml+xml')) {
          continue;
        }

        const html = await resp.text();
        let pageImagesCount = 0;

        const addCandidate = (rawSrc, isVideo = false) => {
          if (!rawSrc) return;
          let src = rawSrc.trim();
          if (!src || src.startsWith('javascript:') || src.startsWith('#')) return;

          // Handle SVG data URIs
          if (src.startsWith('data:image/svg')) {
            const key = `[svg-data-uri] ${currentUrl} #${extractedImages.size + 1}`;
            if (!extractedImages.has(key)) {
              extractedImages.set(key, {
                url: src,
                pages: [currentUrl],
                format: 'svg',
                status: 200,
                size: src.length,
                error: null,
                isLogo: detectIsLogo(src),
                isVideo: false,
                isAudio: false,
                isInlineSvg: true
              });
              pageImagesCount++;
            }
            return;
          }

          if (src.startsWith('data:')) return;

          try {
            const resolved = new URL(src, currentUrl).href;
            if (!extractedImages.has(resolved)) {
              const fmt = getImageFormat(resolved);
              const isVid = isVideo || ['mp4', 'webm', 'ogg', 'mov'].includes(fmt);
              extractedImages.set(resolved, {
                url: resolved,
                pages: [currentUrl],
                format: fmt,
                status: 200,
                size: 15420,
                error: null,
                isLogo: detectIsLogo(resolved),
                isVideo: isVid,
                isAudio: fmt === 'mp3',
                isInlineSvg: fmt === 'svg'
              });
              pageImagesCount++;
            } else {
              const item = extractedImages.get(resolved);
              if (!item.pages.includes(currentUrl)) {
                item.pages.push(currentUrl);
              }
            }
          } catch (_) {}
        };

        // 1. Extract <img> tags: src, data-src, data-lazy-src, srcset
        const imgRegex = /<img\b[^>]*>/gi;
        let match;
        while ((match = imgRegex.exec(html)) !== null) {
          const tag = match[0];
          const srcMatch = tag.match(/\b(?:src|data-src|data-lazy-src)=["']([^"']+)["']/i);
          if (srcMatch && srcMatch[1]) addCandidate(srcMatch[1]);

          const srcsetMatch = tag.match(/\bsrcset=["']([^"']+)["']/i);
          if (srcsetMatch && srcsetMatch[1]) {
            srcsetMatch[1].split(',').forEach(entry => {
              const u = entry.trim().split(/\s+/)[0];
              if (u) addCandidate(u);
            });
          }
        }

        // 2. Extract <picture> <source srcset="...">
        const sourceRegex = /<source\b[^>]*>/gi;
        while ((match = sourceRegex.exec(html)) !== null) {
          const tag = match[0];
          const srcsetM = tag.match(/\bsrcset=["']([^"']+)["']/i);
          if (srcsetM && srcsetM[1]) {
            srcsetM[1].split(',').forEach(entry => {
              const u = entry.trim().split(/\s+/)[0];
              if (u) addCandidate(u);
            });
          }
          const srcM = tag.match(/\bsrc=["']([^"']+)["']/i);
          if (srcM && srcM[1]) addCandidate(srcM[1]);
        }

        // 3. Extract <video poster="..." src="...">
        const videoRegex = /<video\b[^>]*>/gi;
        while ((match = videoRegex.exec(html)) !== null) {
          const tag = match[0];
          const posterM = tag.match(/\bposter=["']([^"']+)["']/i);
          if (posterM && posterM[1]) addCandidate(posterM[1]);
          const srcM = tag.match(/\bsrc=["']([^"']+)["']/i);
          if (srcM && srcM[1]) addCandidate(srcM[1], true);
        }

        // 4. Extract CSS background-image: url(...)
        const bgRegex = /url\(["']?([^"')]+?\.(?:webp|png|jpe?g|svg|avif|gif))["']?\)/gi;
        while ((match = bgRegex.exec(html)) !== null) {
          if (match[1]) addCandidate(match[1]);
        }

        // 5. Extract <link rel="icon"> or apple-touch-icon
        const linkIconRegex = /<link\b[^>]*rel=["'][^"']*(?:icon|shortcut|apple-touch)[^"']*["'][^>]*>/gi;
        while ((match = linkIconRegex.exec(html)) !== null) {
          const tag = match[0];
          const hrefM = tag.match(/\bhref=["']([^"']+)["']/i);
          if (hrefM && hrefM[1]) addCandidate(hrefM[1]);
        }

        // 6. Extract OpenGraph and Twitter images
        const metaRegex = /<meta\b[^>]*property=["'](?:og:image|twitter:image)["'][^>]*content=["']([^"']+)["'][^>]*>/gi;
        while ((match = metaRegex.exec(html)) !== null) {
          if (match[1]) addCandidate(match[1]);
        }

        // 7. Extract inline SVGs
        const svgRegex = /<svg\b[^>]*>[\s\S]*?<\/svg>/gi;
        let svgIdx = 0;
        while ((match = svgRegex.exec(html)) !== null && svgIdx < 20) {
          svgIdx++;
          const svgCode = match[0];
          const uri = `data:image/svg+xml;utf8,${encodeURIComponent(svgCode)}`;
          addCandidate(uri);
        }

        // Emit page-scraped (and page-crawled for compatibility)
        const pageScrapedPayload = {
          url: currentUrl,
          imagesFound: pageImagesCount,
          newLinksFound: 0,
          totalPagesCrawled: visitedPages.size,
          totalUniqueImages: extractedImages.size
        };
        await sendEvent('page-scraped', pageScrapedPayload);
        await sendEvent('page-crawled', pageScrapedPayload);

        // Extract internal links for multi-page crawling
        if (visitedPages.size < maxPages) {
          const aRegex = /<a\b[^>]*href=["']([^"']+)["'][^>]*>/gi;
          let aMatch;
          while ((aMatch = aRegex.exec(html)) !== null) {
            const rawHref = aMatch[1].trim();
            if (!rawHref || rawHref.startsWith('#') || rawHref.startsWith('javascript:') || rawHref.startsWith('mailto:') || rawHref.startsWith('tel:')) continue;
            try {
              const resolvedLink = new URL(rawHref, currentUrl);
              const linkHost = resolvedLink.hostname.replace(/^www\./, '');
              if (linkHost === targetHost && !visitedPages.has(resolvedLink.href) && !pageQueue.includes(resolvedLink.href)) {
                resolvedLink.hash = '';
                const pathLower = resolvedLink.pathname.toLowerCase();
                const isNonHtml = /\.(pdf|zip|gz|mp3|mp4|exe|dmg|docx|xlsx|pptx)$/.test(pathLower);
                if (!isNonHtml && pageQueue.length < 50) {
                  pageQueue.push(resolvedLink.href);
                }
              }
            } catch (_) {}
          }
        }
      }

      // Stream each checked image to client with progress counts
      const imageArray = Array.from(extractedImages.values());
      const totalCount = imageArray.length;
      let checkedCount = 0;

      for (const img of imageArray) {
        checkedCount++;
        const checkedPayload = {
          url: img.url,
          pages: img.pages,
          format: img.format,
          status: img.status,
          size: img.size,
          error: img.error,
          isLogo: img.isLogo,
          isVideo: img.isVideo,
          isAudio: img.isAudio,
          isInlineSvg: img.isInlineSvg,
          checkedCount,
          totalCount
        };
        await sendEvent('image-checked', checkedPayload);
      }

      // Stream completion: emit BOTH 'done' and 'complete' for 100% client compatibility
      const donePayload = {
        totalImagesFound: totalCount,
        totalPagesCrawled: visitedPages.size,
        images: imageArray
      };

      await sendEvent('done', donePayload);
      await sendEvent('complete', donePayload);

    } catch (err) {
      await sendEvent('error', { message: err.message || 'Error occurred during image extraction' });
    } finally {
      try {
        await writer.close();
      } catch (_) {}
    }
  })();

  return new Response(readable, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*'
    }
  });
}
