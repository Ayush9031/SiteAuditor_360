import axios from 'axios';
import * as cheerio from 'cheerio';
import { URL } from 'url';
import http from 'http';
import https from 'https';

// High performance connection pooling with keep-alive
const httpAgent = new http.Agent({ keepAlive: true, maxSockets: 100, keepAliveMsecs: 15000 });
const httpsAgent = new https.Agent({ keepAlive: true, maxSockets: 100, keepAliveMsecs: 15000 });

const crawlerAxios = axios.create({
  httpAgent,
  httpsAgent,
  maxRedirects: 5
});

// Helper to normalize URLs
export function normalizeUrl(urlStr, baseUrlStr) {
  try {
    if (!urlStr) return null;
    if (urlStr.startsWith('data:image')) return urlStr; // preserve data URLs
    const resolved = baseUrlStr ? new URL(urlStr, baseUrlStr) : new URL(urlStr);
    resolved.hash = ''; // Remove hash
    return resolved.href;
  } catch (e) {
    return null;
  }
}

// Check if a URL belongs to the same host
export function isSameHost(urlStr, targetHost) {
  try {
    const url = new URL(urlStr);
    const h1 = url.hostname.replace(/^www\./, '');
    const h2 = targetHost.replace(/^www\./, '');
    return h1 === h2;
  } catch (e) {
    return false;
  }
}

// Clean and extract extension/format with robust Image, Video, Audio, Vector & Logo detection
export function getImageFormat(urlStr) {
  try {
    if (!urlStr) return 'unknown';
    const lower = urlStr.toLowerCase();
    if (lower.startsWith('data:image/svg') || lower.includes('.svg')) return 'svg';
    if (lower.includes('.webp')) return 'webp';
    if (lower.includes('.png')) return 'png';
    if (lower.includes('.jpg') || lower.includes('.jpeg')) return 'jpg';
    if (lower.includes('.avif')) return 'avif';
    if (lower.includes('.gif')) return 'gif';
    if (lower.includes('.ico')) return 'ico';
    if (lower.includes('.bmp')) return 'bmp';
    if (lower.includes('.tiff') || lower.includes('.tif')) return 'tiff';

    // Video formats
    if (lower.includes('.mp4')) return 'mp4';
    if (lower.includes('.webm')) return 'webm';
    if (lower.includes('.ogg') || lower.includes('.ogv')) return 'ogg';
    if (lower.includes('.mov')) return 'mov';
    if (lower.includes('.m4v')) return 'm4v';
    if (lower.includes('.avi')) return 'avi';
    if (lower.includes('.mkv')) return 'mkv';

    // Audio formats
    if (lower.includes('.mp3')) return 'mp3';
    if (lower.includes('.wav')) return 'wav';
    if (lower.includes('.m4a')) return 'm4a';
    if (lower.includes('.flac')) return 'flac';
    if (lower.includes('.aac')) return 'aac';

    // Animation & Lottie
    if (lower.includes('.lottie')) return 'lottie';

    // Video embeds
    if (lower.includes('youtube.com/embed') || lower.includes('youtu.be/')) return 'video-embed';
    if (lower.includes('player.vimeo.com/video')) return 'video-embed';
    if (lower.includes('wistia.net/embed')) return 'video-embed';

    const parsed = new URL(urlStr);
    const pathname = parsed.pathname;
    const ext = pathname.substring(pathname.lastIndexOf('.') + 1).toLowerCase();
    
    const commonFormats = [
      'png', 'jpg', 'jpeg', 'webp', 'svg', 'gif', 'avif', 'ico', 'tiff', 'bmp',
      'mp4', 'webm', 'ogg', 'mov', 'm4v', 'avi', 'mkv',
      'mp3', 'wav', 'm4a', 'flac', 'aac', 'lottie'
    ];
    if (commonFormats.includes(ext)) {
      return ext === 'jpeg' ? 'jpg' : ext;
    }
    
    return 'unknown';
  } catch (e) {
    const lower = (urlStr || '').toLowerCase();
    if (lower.includes('.svg')) return 'svg';
    if (lower.includes('.webp')) return 'webp';
    if (lower.includes('.png')) return 'png';
    if (lower.includes('.jpg') || lower.includes('.jpeg')) return 'jpg';
    if (lower.includes('.avif')) return 'avif';
    if (lower.includes('.gif')) return 'gif';
    if (lower.includes('.mp4')) return 'mp4';
    if (lower.includes('.webm')) return 'webm';
    return 'unknown';
  }
}

// Helper to detect if asset is a brand logo or site icon
export function detectIsLogo(urlStr, attrs = {}) {
  const lowerUrl = (urlStr || '').toLowerCase();
  const lowerClass = (attrs.class || '').toLowerCase();
  const lowerId = (attrs.id || '').toLowerCase();
  const lowerAlt = (attrs.alt || '').toLowerCase();
  const lowerRel = (attrs.rel || '').toLowerCase();

  return (
    lowerUrl.includes('logo') ||
    lowerClass.includes('logo') ||
    lowerClass.includes('brand') ||
    lowerId.includes('logo') ||
    lowerId.includes('brand') ||
    lowerAlt.includes('logo') ||
    lowerAlt.includes('brand') ||
    lowerRel.includes('icon') ||
    lowerRel.includes('apple-touch-icon')
  );
}

// Extractor class that manages the crawling process
export class WebsiteImageExtractor {
  constructor(startUrl, options = {}) {
    this.startUrl = startUrl;
    this.maxPages = options.maxPages || 100;
    this.concurrency = options.concurrency || 8;
    this.delayMs = options.delayMs !== undefined ? options.delayMs : 50;
    
    try {
      this.targetUrlObj = new URL(startUrl);
      this.targetHost = this.targetUrlObj.hostname;
    } catch (e) {
      throw new Error('Invalid start URL provided.');
    }
    
    this.pagesQueue = [this.startUrl];
    this.visitedPages = new Set();
    this.linkParentMap = new Map(); // Track which page referenced each link
    this.extractedImages = new Map(); // Key: normalized URL, Value: { url, pages, format, status, size, error, isBrokenLink, isInlineSvg }
    this.imageCheckQueue = [];
    this.checkedImagesCount = 0;
    this.isCanceled = false;
    
    // Pipelined real-time image validation configuration
    this.imageCheckConcurrency = Math.max((this.concurrency || 8) * 4, 30);
    this.activeImageChecks = 0;
    
    this.eventListeners = [];
  }
  
  // Register SSE event listeners
  on(event, callback) {
    this.eventListeners.push({ event, callback });
  }
  
  emit(event, data) {
    this.eventListeners.forEach(listener => {
      if (listener.event === event || listener.event === '*') {
        listener.callback(event, data);
      }
    });
  }
  
  cancel() {
    this.isCanceled = true;
    this.pagesQueue = [];
    this.imageCheckQueue = [];
    this.emit('info', { message: 'Crawling canceled by user.' });
  }

  // Trigger continuous background verification of discovered images
  triggerImageWorker() {
    if (this.isCanceled) return;
    while (this.activeImageChecks < this.imageCheckConcurrency && this.imageCheckQueue.length > 0 && !this.isCanceled) {
      const imgObj = this.imageCheckQueue.shift();
      if (!imgObj) break;
      this.activeImageChecks++;
      this.checkImage(imgObj).finally(() => {
        this.activeImageChecks--;
        this.triggerImageWorker();
      });
    }
  }

  // Parse HTML content and extract all media assets (Images, Videos, Logos, Audio, Vector SVGs)
  extractImagesFromHtml(html, pageUrl) {
    const $ = cheerio.load(html);
    let newImagesCount = 0;
    
    const addImage = (srcAttr, meta = {}) => {
      if (!srcAttr) return;
      
      // 1. Handle SVG Data URIs
      if (srcAttr.startsWith('data:image/svg+xml')) {
        const dataUriKey = `[svg-data-uri] ${pageUrl} #${this.extractedImages.size + 1}`;
        if (!this.extractedImages.has(dataUriKey)) {
          const isLogo = Boolean(meta.isLogo);
          const imgObj = {
            url: srcAttr,
            pages: new Set([pageUrl]),
            format: 'svg',
            status: 200,
            size: Buffer.byteLength(srcAttr),
            error: null,
            isInlineSvg: true,
            isLogo: isLogo,
            isVideo: false,
            isAudio: false
          };
          this.extractedImages.set(dataUriKey, imgObj);
          newImagesCount++;
          this.checkedImagesCount++;
          this.emit('image-checked', {
            url: imgObj.url,
            pages: Array.from(imgObj.pages),
            format: 'svg',
            status: 200,
            size: imgObj.size,
            error: null,
            isInlineSvg: true,
            isLogo: imgObj.isLogo,
            isVideo: false,
            isAudio: false,
            checkedCount: this.checkedImagesCount,
            totalCount: this.extractedImages.size
          });
        }
        return;
      }

      // Skip non-SVG generic data URIs
      if (srcAttr.startsWith('data:image') || srcAttr.startsWith('data:video') || srcAttr.startsWith('data:audio')) {
        return;
      }

      const normalized = normalizeUrl(srcAttr, pageUrl);
      if (!normalized) return;

      const detectedFmt = getImageFormat(normalized);
      const isLogo = Boolean(meta.isLogo) || detectIsLogo(normalized, meta);
      const isVideo = Boolean(meta.isVideo) || ['mp4', 'webm', 'ogg', 'mov', 'm4v', 'avi', 'mkv', 'video-embed'].includes(detectedFmt);
      const isAudio = Boolean(meta.isAudio) || ['mp3', 'wav', 'm4a', 'flac', 'aac'].includes(detectedFmt);

      // CRITICAL: Only add genuine media assets (Images, Videos, Logos, Audios, Animations).
      // Never add arbitrary webpage URLs or non-media links!
      if (detectedFmt === 'unknown' && !isVideo && !isAudio && !isLogo && !meta.isMedia) {
        return;
      }

      let finalFmt = detectedFmt;
      if (finalFmt === 'unknown') {
        if (isVideo) finalFmt = 'video';
        else if (isAudio) finalFmt = 'audio';
        else if (isLogo) finalFmt = 'logo';
        else finalFmt = 'media';
      }
      
      if (!this.extractedImages.has(normalized)) {
        const imgObj = {
          url: normalized,
          pages: new Set([pageUrl]),
          format: finalFmt,
          status: meta.isEmbed ? 200 : null,
          size: null,
          error: null,
          isLogo: isLogo,
          isVideo: isVideo,
          isAudio: isAudio,
          isEmbed: Boolean(meta.isEmbed),
          tag: meta.tag || 'img'
        };
        this.extractedImages.set(normalized, imgObj);
        newImagesCount++;

        if (meta.isEmbed) {
          this.checkedImagesCount++;
          this.emit('image-checked', {
            url: imgObj.url,
            pages: Array.from(imgObj.pages),
            format: imgObj.format,
            status: 200,
            size: null,
            error: null,
            isLogo: false,
            isVideo: true,
            isAudio: false,
            checkedCount: this.checkedImagesCount,
            totalCount: this.extractedImages.size
          });
        } else {
          // Queue immediately for real-time parallel checking!
          this.imageCheckQueue.push(imgObj);
          this.triggerImageWorker();
        }
      } else {
        const existing = this.extractedImages.get(normalized);
        existing.pages.add(pageUrl);
        if (isLogo) existing.isLogo = true;
        if (isVideo) existing.isVideo = true;
      }
    };

    const parseSrcset = (srcsetStr, meta = {}) => {
      if (!srcsetStr) return;
      const parts = srcsetStr.split(',');
      parts.forEach(part => {
        const trimmed = part.trim().split(/\s+/)[0];
        if (trimmed) addImage(trimmed, meta);
      });
    };

    // 1. Standard <img> tags and lazy load attributes
    $('img').each((_, el) => {
      const src = $(el).attr('src');
      const srcset = $(el).attr('srcset');
      const dataSrc = $(el).attr('data-src') || $(el).attr('data-lazy-src') || $(el).attr('data-original');
      const dataSrcset = $(el).attr('data-srcset');
      const meta = {
        class: $(el).attr('class') || '',
        id: $(el).attr('id') || '',
        alt: $(el).attr('alt') || '',
        isLogo: detectIsLogo(src, { class: $(el).attr('class'), id: $(el).attr('id'), alt: $(el).attr('alt') }),
        tag: 'img'
      };

      addImage(src, meta);
      addImage(dataSrc, meta);
      parseSrcset(srcset, meta);
      parseSrcset(dataSrcset, meta);
    });

    // 2. <picture> element sources
    $('picture source').each((_, el) => {
      parseSrcset($(el).attr('srcset'), { tag: 'picture-source' });
      parseSrcset($(el).attr('data-srcset'), { tag: 'picture-source' });
    });

    // 3. Inline style background images: background-image: url(...)
    $('[style]').each((_, el) => {
      const style = $(el).attr('style');
      if (style) {
        const bgUrlMatch = style.match(/url\((['"]?)(.*?)\1\)/i);
        if (bgUrlMatch && bgUrlMatch[2]) {
          addImage(bgUrlMatch[2], { tag: 'background' });
        }
      }
    });

    // 4. Extract standard anchor tag hrefs ONLY if they point directly to media files
    $('a').each((_, el) => {
      const href = $(el).attr('href');
      if (href) {
        const normalized = normalizeUrl(href, pageUrl);
        const format = getImageFormat(normalized || '');
        if (format !== 'unknown') {
          addImage(href, { tag: 'anchor' });
        }
      }
    });

    // 5. Video elements (<video src>, <video poster>, <video source>)
    $('video').each((_, el) => {
      const src = $(el).attr('src');
      const poster = $(el).attr('poster');
      if (src) addImage(src, { isVideo: true, tag: 'video' });
      if (poster) addImage(poster, { isPoster: true, tag: 'video-poster' });
      $(el).find('source').each((_, sEl) => {
        const sSrc = $(sEl).attr('src');
        if (sSrc) addImage(sSrc, { isVideo: true, tag: 'video-source' });
      });
    });

    // 6. Audio elements (<audio src>, <audio source>)
    $('audio').each((_, el) => {
      const src = $(el).attr('src');
      if (src) addImage(src, { isAudio: true, tag: 'audio' });
      $(el).find('source').each((_, sEl) => {
        const sSrc = $(sEl).attr('src');
        if (sSrc) addImage(sSrc, { isAudio: true, tag: 'audio-source' });
      });
    });

    // 7. Embedded Video Iframes (YouTube, Vimeo, Wistia)
    $('iframe[src]').each((_, el) => {
      const src = $(el).attr('src');
      if (src) {
        const lower = src.toLowerCase();
        if (lower.includes('youtube.com/embed') || lower.includes('youtu.be/') || 
            lower.includes('player.vimeo.com') || lower.includes('wistia.net')) {
          addImage(src, { isVideo: true, isEmbed: true, tag: 'video-iframe' });
        }
      }
    });

    // 8. Social & SEO Open Graph / Twitter Media tags
    $('meta[property="og:image"], meta[property="og:image:secure_url"], meta[name="twitter:image"]').each((_, el) => {
      const content = $(el).attr('content');
      if (content) addImage(content, { tag: 'meta-social' });
    });
    $('meta[property="og:video"], meta[property="og:video:secure_url"]').each((_, el) => {
      const content = $(el).attr('content');
      if (content) addImage(content, { isVideo: true, tag: 'meta-video' });
    });

    // 9. Lottie Player / JSON Animations
    $('lottie-player[src], [data-animation-path]').each((_, el) => {
      const src = $(el).attr('src') || $(el).attr('data-animation-path');
      if (src) addImage(src, { isAnimation: true, tag: 'lottie' });
    });

    // 10. SVG <use> tags referencing external or relative SVG icon files
    $('use').each((_, el) => {
      const href = $(el).attr('href') || $(el).attr('xlink:href');
      if (href && !href.startsWith('#')) {
        const cleanHref = href.split('#')[0];
        if (cleanHref) {
          addImage(cleanHref, { isLogo: cleanHref.toLowerCase().includes('logo'), tag: 'svg-use' });
        }
      }
    });

    // 11. <object> and <embed> tags (common for SVG vector logos)
    $('object[data]').each((_, el) => {
      const data = $(el).attr('data');
      if (data && (data.toLowerCase().includes('.svg') || getImageFormat(data) !== 'unknown')) {
        addImage(data, { isLogo: data.toLowerCase().includes('logo'), tag: 'object' });
      }
    });
    $('embed[src]').each((_, el) => {
      const src = $(el).attr('src');
      if (src && (src.toLowerCase().includes('.svg') || getImageFormat(src) !== 'unknown')) {
        addImage(src, { isLogo: src.toLowerCase().includes('logo'), tag: 'embed' });
      }
    });

    // 12. <link rel="icon"> or apple-touch-icon (favicons, SVGs, PNGs)
    $('link[rel*="icon"]').each((_, el) => {
      const href = $(el).attr('href');
      if (href && (href.toLowerCase().includes('.svg') || getImageFormat(href) !== 'unknown')) {
        addImage(href, { isLogo: true, tag: 'favicon', rel: $(el).attr('rel') });
      }
    });

    // 13. Inline <svg> tags: capture embedded SVG graphics & icons
    $('svg').each((idx, el) => {
      const svgId = $(el).attr('id') || $(el).attr('aria-label') || $(el).attr('class') || `vector-${idx + 1}`;
      const cleanId = String(svgId).replace(/[^a-zA-Z0-9_-]/g, '_').substring(0, 30);
      const virtualKey = `${pageUrl}#svg-${cleanId}`;
      const isLogo = detectIsLogo(virtualKey, { class: $(el).attr('class'), id: $(el).attr('id'), alt: $(el).attr('aria-label') });
      
      if (!this.extractedImages.has(virtualKey)) {
        const svgMarkup = $.html(el);
        const byteSize = svgMarkup ? Buffer.byteLength(svgMarkup) : 100;
        let width = parseInt($(el).attr('width'), 10) || null;
        let height = parseInt($(el).attr('height'), 10) || null;
        const viewBox = $(el).attr('viewBox');
        if ((!width || !height) && viewBox) {
          const parts = viewBox.trim().split(/[\s,]+/);
          if (parts.length === 4) {
            if (!width) width = parseInt(parts[2], 10) || null;
            if (!height) height = parseInt(parts[3], 10) || null;
          }
        }
        const svgDataUri = svgMarkup ? `data:image/svg+xml;utf8,${encodeURIComponent(svgMarkup)}` : null;

        const imgObj = {
          url: virtualKey,
          pages: new Set([pageUrl]),
          format: 'svg',
          status: 200,
          size: byteSize,
          width: width,
          height: height,
          svgDataUri: svgDataUri,
          error: null,
          isInlineSvg: true,
          isLogo: isLogo,
          isVideo: false,
          isAudio: false
        };
        this.extractedImages.set(virtualKey, imgObj);
        newImagesCount++;
        this.checkedImagesCount++;
        this.emit('image-checked', {
          url: imgObj.url,
          pages: Array.from(imgObj.pages),
          format: 'svg',
          status: 200,
          size: imgObj.size,
          width: imgObj.width,
          height: imgObj.height,
          svgDataUri: imgObj.svgDataUri,
          error: null,
          isInlineSvg: true,
          isLogo: imgObj.isLogo,
          isVideo: false,
          isAudio: false,
          checkedCount: this.checkedImagesCount,
          totalCount: this.extractedImages.size
        });
      } else {
        this.extractedImages.get(virtualKey).pages.add(pageUrl);
      }
    });

    return newImagesCount;
  }

  // Extract internal links to queue for crawling
  extractLinks(html, pageUrl) {
    const $ = cheerio.load(html);
    const linksFound = [];

    $('a').each((_, el) => {
      const href = $(el).attr('href');
      if (!href) return;

      const normalized = normalizeUrl(href, pageUrl);
      if (!normalized) return;

      // Track parent page for link provenance
      if (!this.linkParentMap.has(normalized)) {
        this.linkParentMap.set(normalized, new Set([pageUrl]));
      } else {
        this.linkParentMap.get(normalized).add(pageUrl);
      }

      // Ensure it's the same host and not visited, and not a direct non-html file
      if (isSameHost(normalized, this.targetHost) && !this.visitedPages.has(normalized) && !this.pagesQueue.includes(normalized)) {
        const path = new URL(normalized).pathname.toLowerCase();
        const nonHtmlExtensions = /\.(pdf|zip|tar|gz|mp3|mp4|avi|mov|wmv|wav|dmg|exe|apk|epub|mobi|docx|xlsx|pptx)$/;
        if (!nonHtmlExtensions.test(path)) {
          linksFound.push(normalized);
        }
      }
    });

    return linksFound;
  }

  // Crawl a single page with keep-alive axios
  async crawlPage(url) {
    if (this.isCanceled) return;
    this.visitedPages.add(url);
    this.emit('info', { message: `Scanning page: ${url}` });

    try {
      const response = await crawlerAxios.get(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 AntigravityImageCrawler/1.0',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8'
        },
        timeout: 12000,
        validateStatus: (status) => status === 200
      });

      const html = response.data;
      if (typeof html !== 'string') {
        this.emit('info', { message: `Skipping page ${url} (not HTML content)` });
        return;
      }

      const imgCount = this.extractImagesFromHtml(html, url);
      const newLinks = this.extractLinks(html, url);

      this.emit('page-scraped', {
        url,
        imagesFound: imgCount,
        newLinksFound: newLinks.length,
        totalPagesCrawled: this.visitedPages.size,
        totalUniqueImages: this.extractedImages.size
      });

      // Add new links to queue if within page limit
      for (const link of newLinks) {
        if (this.visitedPages.size + this.pagesQueue.length < this.maxPages) {
          this.pagesQueue.push(link);
        }
      }
    } catch (error) {
      const statusCode = error.response ? error.response.status : 0;
      this.emit('info', { 
        message: `Failed to fetch page ${url}: ${error.message}`, 
        level: 'warning' 
      });
      // NOTE: Do not add crawled webpage URL into this.extractedImages!
      // This ensures Asset Inventory table contains exclusively media assets.
    }
  }

  // Fast check of status and size of a single image using pooled connection
  async checkImage(imageObj) {
    if (this.isCanceled || imageObj.status !== null) return;
    
    // For virtual inline SVG entries, they are already resolved
    if (imageObj.isInlineSvg) {
      return;
    }

    try {
      // First try a HEAD request (fastest, transfers headers only)
      let response;
      try {
        response = await crawlerAxios.head(imageObj.url, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8'
          },
          timeout: 3000,
          validateStatus: () => true
        });
      } catch (headError) {
        // Fallback to GET with Range header if HEAD fails or is blocked
        response = await crawlerAxios.get(imageObj.url, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
            'Accept': 'image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8',
            'Range': 'bytes=0-2048'
          },
          timeout: 3500,
          maxContentLength: 5 * 1024 * 1024,
          validateStatus: () => true
        });
      }

      imageObj.status = response.status;
      
      // Determine format cleanly from Content-Type or URL
      const contentType = (response.headers['content-type'] || '').toLowerCase();
      if (contentType.includes('svg')) {
        imageObj.format = 'svg';
      } else if (contentType.includes('webp')) {
        imageObj.format = 'webp';
      } else if (contentType.includes('png')) {
        imageObj.format = 'png';
      } else if (contentType.includes('jpeg') || contentType.includes('jpg')) {
        imageObj.format = 'jpg';
      } else if (contentType.includes('avif')) {
        imageObj.format = 'avif';
      } else if (contentType.includes('gif')) {
        imageObj.format = 'gif';
      } else if (contentType.includes('icon') || contentType.includes('ico')) {
        imageObj.format = 'ico';
      }

      // Read size from content-range or content-length header
      const contentRange = response.headers['content-range'];
      const contentLength = response.headers['content-length'];
      if (contentRange && contentRange.includes('/')) {
        const total = contentRange.split('/')[1];
        if (total && total !== '*') {
          imageObj.size = parseInt(total, 10);
        }
      }
      if (!imageObj.size && contentLength) {
        imageObj.size = parseInt(contentLength, 10);
      } else if (!imageObj.size && response.data && typeof response.data === 'string') {
        imageObj.size = Buffer.byteLength(response.data);
      } else if (!imageObj.size && response.data instanceof Buffer) {
        imageObj.size = response.data.length;
      }
    } catch (error) {
      imageObj.status = error.response?.status || 0;
      imageObj.error = error.message;
    }

    this.checkedImagesCount++;
    this.emit('image-checked', {
      url: imageObj.url,
      pages: Array.from(imageObj.pages),
      format: imageObj.format,
      status: imageObj.status,
      size: imageObj.size,
      error: imageObj.error,
      isLogo: Boolean(imageObj.isLogo),
      isVideo: Boolean(imageObj.isVideo),
      isAudio: Boolean(imageObj.isAudio),
      isInlineSvg: Boolean(imageObj.isInlineSvg),
      checkedCount: this.checkedImagesCount,
      totalCount: this.extractedImages.size
    });
  }

  // Execute crawling and analysis with continuous high-speed workers
  async start() {
    this.emit('info', { message: 'Starting high-speed web crawler...' });
    
    // Step 1: Continuous multi-worker page crawling
    const pageConcurrency = Math.min(Math.max(this.concurrency || 8, 1), 20);
    let activeWorkers = 0;

    const crawlWorker = async () => {
      activeWorkers++;
      try {
        while (!this.isCanceled && (this.visitedPages.size + activeWorkers - 1) < this.maxPages) {
          if (this.pagesQueue.length === 0) {
            // Queue empty: wait briefly if other workers might discover new links
            if (activeWorkers <= 1) {
              break;
            }
            await new Promise(r => setTimeout(r, 40));
            continue;
          }

          const url = this.pagesQueue.shift();
          if (!url || this.visitedPages.has(url)) continue;

          await this.crawlPage(url);

          if (this.delayMs > 0 && this.pagesQueue.length > 0) {
            await new Promise(r => setTimeout(r, Math.min(this.delayMs, 100)));
          }
        }
      } finally {
        activeWorkers--;
      }
    };

    const workerPromises = Array.from({ length: pageConcurrency }, () => crawlWorker());
    await Promise.all(workerPromises);

    if (this.isCanceled) {
      this.emit('done', { isCanceled: true });
      return;
    }

    this.emit('info', { 
      message: `Completed website scanning. Found ${this.extractedImages.size} media assets. Finalizing verification...` 
    });

    // Step 2: Ensure all remaining queued image checks complete
    this.triggerImageWorker();
    
    while (!this.isCanceled && (this.imageCheckQueue.length > 0 || this.activeImageChecks > 0)) {
      await new Promise(r => setTimeout(r, 40));
    }

    const imageList = Array.from(this.extractedImages.values());

    this.emit('done', {
      isCanceled: this.isCanceled,
      totalPagesCrawled: this.visitedPages.size,
      totalImagesFound: this.extractedImages.size,
      images: imageList.map(img => ({
        url: img.url,
        pages: Array.from(img.pages),
        format: img.format,
        status: img.status,
        size: img.size,
        error: img.error,
        isLogo: Boolean(img.isLogo),
        isVideo: Boolean(img.isVideo),
        isAudio: Boolean(img.isAudio),
        isBrokenLink: Boolean(img.isBrokenLink),
        isInlineSvg: Boolean(img.isInlineSvg)
      }))
    });
  }
}
