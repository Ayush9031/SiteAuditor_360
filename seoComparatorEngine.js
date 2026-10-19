import axios from 'axios';
import * as cheerio from 'cheerio';
import https from 'https';
import { URL } from 'url';

// Https Agent to ignore self-signed cert issues (common in staging sites)
const ignoreSslAgent = new https.Agent({
  rejectUnauthorized: false
});

// Base configuration to mimic a real browser to bypass scrapers & firewall blocks
const AXIOS_CONFIG_BASE = {
  headers: {
    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9',
    'Sec-Ch-Ua': '"Chromium";v="122", "Not(A:Brand";v="24", "Google Chrome";v="122"',
    'Sec-Ch-Ua-Mobile': '?0',
    'Sec-Ch-Ua-Platform': '"Windows"',
    'Sec-Fetch-Dest': 'document',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Site': 'none',
    'Sec-Fetch-User': '?1',
    'Upgrade-Insecure-Requests': '1'
  },
  timeout: 12000,
  maxRedirects: 10,
  httpsAgent: ignoreSslAgent
};

// Helper function to validate and format URLs
export function isValidUrl(string) {
  try {
    new URL(string);
    return true;
  } catch (_) {
    return false;
  }
}

// Generates Axios request config dynamically, checking for Basic Auth in URL
export function getAxiosConfig(targetUrl) {
  const config = { 
    ...AXIOS_CONFIG_BASE, 
    headers: { ...AXIOS_CONFIG_BASE.headers } 
  };
  try {
    const parsed = new URL(targetUrl);
    if (parsed.username || parsed.password) {
      const auth = Buffer.from(`${parsed.username}:${parsed.password}`).toString('base64');
      config.headers['Authorization'] = `Basic ${auth}`;
    }
  } catch (_) {}
  return config;
}

// Helper to decode HTML entities and clean extra whitespace
export function cleanText(str) {
  if (!str) return '';
  return String(str)
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#039;/g, "'")
    .replace(/&#8211;/g, '–')
    .replace(/&#8212;/g, '—')
    .replace(/&#8216;/g, '‘')
    .replace(/&#8217;/g, '’')
    .replace(/&#8220;/g, '“')
    .replace(/&#8221;/g, '”')
    .replace(/&#8230;/g, '…')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Helper to strip www. from hosts for comparison
export function getBaseHost(hostStr) {
  return (hostStr || '').toLowerCase().replace(/^www\./i, '');
}

// Helper to normalize URL pathnames
export function normalizePath(p) {
  if (!p) return '/';
  let path = p.trim().toLowerCase();
  if (path.length > 1 && path.endsWith('/')) {
    path = path.slice(0, -1);
  }
  if (!path.startsWith('/')) {
    path = '/' + path;
  }
  return path;
}

// Helper function to fetch page and extract meta tags
export async function fetchPageMeta(pageUrl, retries = 2) {
  if (!isValidUrl(pageUrl)) {
    return {
      url: pageUrl,
      title: '',
      description: '',
      h1: '',
      canonical: '',
      status: 'Invalid URL',
      success: false
    };
  }

  try {
    const response = await axios.get(pageUrl, getAxiosConfig(pageUrl));
    const html = typeof response.data === 'string' ? response.data : '';
    const $ = cheerio.load(html);

    // Extract title (check title tag, og:title, meta title, twitter:title)
    const title = cleanText(
      $('title').first().text() || 
      $('meta[property="og:title"]').attr('content') || 
      $('meta[name="twitter:title"]').attr('content') || 
      $('meta[name="title"]').attr('content') || 
      $('h1').first().text() ||
      'No Title'
    );

    // Extract description (check meta description, og:description, twitter:description)
    const description = cleanText(
      $('meta[name="description"]').attr('content') || 
      $('meta[property="og:description"]').attr('content') || 
      $('meta[name="twitter:description"]').attr('content') || 
      'No Description'
    );

    // Extract first H1 (support standard h1, Gutenberg wp-block-post-title, and entry-title)
    const h1 = cleanText(
      $('h1').first().text() || 
      $('.wp-block-post-title').first().text() || 
      $('.entry-title').first().text() || 
      'No H1 Tag'
    );

    // Extract canonical URL
    const canonical = $('link[rel="canonical"]').attr('href')?.trim() || 
                      $('meta[property="og:url"]').attr('content')?.trim() || 
                      'No Canonical';

    const robots = $('meta[name="robots"]').attr('content')?.trim() || '';

    return {
      url: pageUrl,
      title,
      description,
      h1,
      canonical,
      robots,
      status: response.status,
      success: true
    };
  } catch (error) {
    if (retries > 0 && (error.response?.status === 429 || error.code === 'ECONNRESET')) {
      await new Promise(r => setTimeout(r, 1000));
      return fetchPageMeta(pageUrl, retries - 1);
    }

    return {
      url: pageUrl,
      title: 'Error Fetching Page',
      description: error.message || 'Unknown network error',
      h1: '',
      canonical: '',
      robots: '',
      status: error.response?.status || 'Error',
      success: false
    };
  }
}

// Derive potential WordPress root / base URLs from any given link
export function getWpBaseUrls(pageUrl) {
  if (!isValidUrl(pageUrl)) return [];
  const parsed = new URL(pageUrl);
  const candidates = [];
  
  // 1. Current URL without trailing slash
  let path = parsed.pathname;
  if (path.endsWith('/')) path = path.slice(0, -1);
  if (path) {
    candidates.push(`${parsed.origin}${path}`);
  }
  
  // 2. Parent directory if path has subfolders (e.g. /news/blog -> /news)
  const segments = path.split('/').filter(Boolean);
  if (segments.length > 1) {
    candidates.push(`${parsed.origin}/${segments[0]}`);
  }
  
  // 3. Site origin root (e.g. https://wordpress.org)
  candidates.push(parsed.origin);
  
  return Array.from(new Set(candidates));
}

// Detect WordPress installation and return registered public post types
export async function detectWordPressTypes(siteUrl) {
  if (!isValidUrl(siteUrl)) return { isWordPress: false, types: [] };

  const bases = getWpBaseUrls(siteUrl);
  
  // Try WordPress REST API types endpoint
  for (const base of bases) {
    const typesEndpoint = `${base}/wp-json/wp/v2/types`;
    try {
      const res = await axios.get(typesEndpoint, {
        ...getAxiosConfig(typesEndpoint),
        headers: {
          ...getAxiosConfig(typesEndpoint).headers,
          'Accept': 'application/json, text/plain, */*'
        },
        timeout: 6000
      });

      if (res.data && typeof res.data === 'object' && !Array.isArray(res.data)) {
        const rawTypes = res.data;
        const ignored = new Set([
          'attachment', 'nav_menu_item', 'wp_block', 'wp_template', 
          'wp_template_part', 'wp_global_styles', 'wp_navigation', 
          'wp_font_family', 'wp_font_face', 'feedback', 'jetpack_form',
          'jp_act_log_event', 'jp_pay_order', 'jp_pay_product', 'jp_search_overlay'
        ]);

        const publicTypes = [];
        for (const [key, val] of Object.entries(rawTypes)) {
          if (!ignored.has(key)) {
            publicTypes.push({
              slug: key,
              name: cleanText(val.name) || key,
              description: cleanText(val.description) || '',
              rest_base: val.rest_base || key,
              rest_namespace: val.rest_namespace || 'wp/v2',
              hierarchical: !!val.hierarchical
            });
          }
        }

        // Sort so 'post' and 'page' come first, then custom post types alphabetically
        publicTypes.sort((a, b) => {
          if (a.slug === 'post') return -1;
          if (b.slug === 'post') return 1;
          if (a.slug === 'page') return -1;
          if (b.slug === 'page') return 1;
          return a.name.localeCompare(b.name);
        });

        return {
          isWordPress: true,
          wpBase: base,
          types: publicTypes
        };
      }
    } catch (_) {
      // Continue searching next candidate base URL
    }
  }

  // Fallback: Check HTML source for WordPress signatures
  try {
    const pageRes = await axios.get(siteUrl, getAxiosConfig(siteUrl));
    const html = typeof pageRes.data === 'string' ? pageRes.data : '';
    const isWp = /wp-content|wp-includes|wp-json|<meta name="generator" content="WordPress/i.test(html);
    return {
      isWordPress: isWp,
      wpBase: new URL(siteUrl).origin,
      types: isWp ? [
        { slug: 'post', name: 'Posts', rest_base: 'posts' },
        { slug: 'page', name: 'Pages', rest_base: 'pages' }
      ] : []
    };
  } catch (_) {
    return { isWordPress: false, types: [] };
  }
}

// Helper to extract all unique internal links from a page (prioritizes WordPress post containers & filters junk)
export async function extractInternalLinks(pageUrl) {
  if (!isValidUrl(pageUrl)) {
    return [];
  }

  try {
    const response = await axios.get(pageUrl, getAxiosConfig(pageUrl));
    const html = typeof response.data === 'string' ? response.data : '';
    const $ = cheerio.load(html);
    const parsedUrl = new URL(pageUrl);
    const targetBaseHost = getBaseHost(parsedUrl.host);
    const normalizedPageUrl = normalizePath(parsedUrl.pathname);

    const postLinks = new Set();
    const generalLinks = new Set();

    const isJunkPath = (path) => {
      return /\/(category|tag|author|feed|wp-admin|wp-login|cart|checkout|my-account|wishlist|all-posts|page\/\d+)(\/|$)/i.test(path) ||
             /\.(png|jpe?g|gif|svg|webp|pdf|zip|gz|docx?|xlsx?|pptx?|css|js|txt|xml)$/i.test(path);
    };

    // 1. WordPress & Article Specific Selectors (Gutenberg, ACF, blog cards, entry titles)
    const wpPostSelectors = [
      'article a',
      '.post a',
      '.type-post a',
      '[class*="type-"] a',
      '[class*="post-"] a',
      '.entry-title a',
      '.post-title a',
      '.wp-block-post-title a',
      '.wp-block-query a',
      '.card a',
      '.blog-card a',
      '.news-item a',
      '.listing-item a',
      'main h2 a',
      'main h3 a'
    ];

    wpPostSelectors.forEach(selector => {
      $(selector).each((_, element) => {
        let href = $(element).attr('href');
        if (!href) return;
        href = href.trim();
        if (href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:') || href.startsWith('javascript:')) return;

        try {
          const absoluteUrl = new URL(href, pageUrl);
          if (getBaseHost(absoluteUrl.host) === targetBaseHost) {
            absoluteUrl.hash = '';
            const norm = normalizePath(absoluteUrl.pathname);
            if (norm !== normalizedPageUrl && !isJunkPath(absoluteUrl.pathname)) {
              postLinks.add(absoluteUrl.toString());
            }
          }
        } catch (_) {}
      });
    });

    // 2. Main content links (excluding headers, footers, navigation menus, sidebars)
    $('main a, #content a, .content a, .site-main a').not('header a, nav a, footer a, .menu a, .wp-block-navigation a, aside a').each((_, element) => {
      let href = $(element).attr('href');
      if (!href) return;
      href = href.trim();
      if (href.startsWith('#') || href.startsWith('mailto:') || href.startsWith('tel:') || href.startsWith('javascript:')) return;

      try {
        const absoluteUrl = new URL(href, pageUrl);
        if (getBaseHost(absoluteUrl.host) === targetBaseHost) {
          absoluteUrl.hash = '';
          const norm = normalizePath(absoluteUrl.pathname);
          if (norm !== normalizedPageUrl && !isJunkPath(absoluteUrl.pathname)) {
            generalLinks.add(absoluteUrl.toString());
          }
        }
      } catch (_) {}
    });

    // If specific post container links were found, prioritize them!
    let finalLinks = Array.from(postLinks);
    if (finalLinks.length === 0) {
      finalLinks = Array.from(generalLinks);
    }
    // Fallback: search all <a> tags excluding junk
    if (finalLinks.length === 0) {
      $('a').each((_, element) => {
        let href = $(element).attr('href');
        if (!href) return;
        try {
          const absoluteUrl = new URL(href.trim(), pageUrl);
          if (getBaseHost(absoluteUrl.host) === targetBaseHost) {
            absoluteUrl.hash = '';
            const norm = normalizePath(absoluteUrl.pathname);
            if (!isJunkPath(absoluteUrl.pathname) && norm !== normalizedPageUrl) {
              finalLinks.push(absoluteUrl.toString());
            }
          }
        } catch (_) {}
      });
    }

    return Array.from(new Set(finalLinks));
  } catch (error) {
    console.error(`Error extracting links from ${pageUrl}:`, error.message);
    throw new Error(`Failed to load listing page: ${error.message}`);
  }
}

// Fetch posts of a specific WordPress post type (via REST API, sitemap, or smart listing fallback)
export async function fetchWordPressPosts(siteUrl, postTypeSlug = 'post', restBase = 'posts', perPage = 100) {
  const bases = getWpBaseUrls(siteUrl);
  const targetRestBase = restBase || (postTypeSlug === 'post' ? 'posts' : (postTypeSlug === 'page' ? 'pages' : postTypeSlug));

  // Method 1: WordPress REST API
  for (const base of bases) {
    const postsEndpoint = `${base}/wp-json/wp/v2/${targetRestBase}?per_page=${perPage}&_fields=id,link,title,excerpt,slug,date,yoast_head_json,rank_math`;
    try {
      const res = await axios.get(postsEndpoint, {
        ...getAxiosConfig(postsEndpoint),
        headers: {
          ...getAxiosConfig(postsEndpoint).headers,
          'Accept': 'application/json, text/plain, */*'
        },
        timeout: 10000
      });

      if (Array.isArray(res.data) && res.data.length > 0) {
        return res.data.map(item => ({
          id: item.id,
          url: item.link,
          title: cleanText(item.title?.rendered || item.yoast_head_json?.title || item.slug),
          slug: item.slug,
          date: item.date,
          excerpt: cleanText(item.excerpt?.rendered || item.yoast_head_json?.description || ''),
          yoastTitle: item.yoast_head_json?.title,
          yoastDesc: item.yoast_head_json?.description,
          canonical: item.yoast_head_json?.canonical || item.link,
          source: 'wp_rest_api'
        }));
      }
    } catch (_) {
      // Continue to sitemap / listing fallback
    }
  }

  // Method 2: WordPress XML Sitemaps
  for (const base of bases) {
    const sitemapCandidates = [
      `${base}/wp-sitemap-posts-${postTypeSlug}-1.xml`,
      `${base}/${postTypeSlug}-sitemap.xml`,
      `${base}/post-sitemap.xml`,
      `${base}/wp-sitemap.xml`
    ];

    for (const smUrl of sitemapCandidates) {
      try {
        const smRes = await axios.get(smUrl, {
          ...getAxiosConfig(smUrl),
          timeout: 6000
        });
        const xml = smRes.data;
        if (typeof xml === 'string' && xml.includes('<url>')) {
          const $ = cheerio.load(xml, { xmlMode: true });
          const urls = [];
          $('url > loc').each((_, el) => {
            const loc = $(el).text().trim();
            if (loc && isValidUrl(loc)) {
              const slug = loc.split('/').filter(Boolean).pop() || '';
              urls.push({
                url: loc,
                title: cleanText(slug.replace(/[-_]/g, ' ')),
                slug,
                source: 'wp_sitemap'
              });
            }
          });
          if (urls.length > 0) {
            return urls.slice(0, perPage);
          }
        }
      } catch (_) {}
    }
  }

  // Method 3: Smart HTML link extraction from listing page
  const htmlLinks = await extractInternalLinks(siteUrl);
  return htmlLinks.map(link => {
    const u = new URL(link);
    const slug = u.pathname.split('/').filter(Boolean).pop() || '';
    return {
      url: link,
      title: cleanText(slug.replace(/[-_]/g, ' ')),
      slug,
      source: 'html_crawl'
    };
  });
}

// Detect website technology stack (WordPress, Next.js, Nuxt, React, Shopify, Webflow, Gatsby, Laravel, etc.)
export async function detectWebsiteTechnology(siteUrl) {
  if (!isValidUrl(siteUrl)) return { technology: 'Unknown', isWordPress: false, technologies: [] };
  try {
    const res = await axios.get(siteUrl, {
      ...getAxiosConfig(siteUrl),
      timeout: 8000
    });
    const html = typeof res.data === 'string' ? res.data : '';
    const headers = res.headers || {};
    const serverHeader = String(headers['server'] || '');
    const poweredBy = String(headers['x-powered-by'] || '');

    const techs = [];
    let isWp = false;

    // WordPress
    if (/wp-content|wp-includes|wp-json|<meta name="generator" content="WordPress/i.test(html) || /wordpress/i.test(poweredBy)) {
      techs.push('WordPress');
      isWp = true;
    }

    // Next.js
    if (html.includes('__NEXT_DATA__') || html.includes('/_next/static/') || /next\.js/i.test(poweredBy)) {
      techs.push('Next.js');
    }

    // Nuxt / Vue
    if (html.includes('__NUXT__') || html.includes('/_nuxt/') || html.includes('data-v-')) {
      techs.push('Nuxt / Vue.js');
    }

    // React
    if (html.includes('data-reactroot') || html.includes('react-dom') || /react/i.test(html)) {
      if (!techs.includes('Next.js')) techs.push('React SPA');
    }

    // Shopify
    if (html.includes('cdn.shopify.com') || html.includes('Shopify.theme') || html.includes('myshopify.com')) {
      techs.push('Shopify');
    }

    // Webflow
    if (html.includes('data-wf-page') || html.includes('uploads-ssl.webflow.com')) {
      techs.push('Webflow');
    }

    // Gatsby
    if (html.includes('___gatsby') || html.includes('/static/d/')) {
      techs.push('Gatsby');
    }

    // Laravel
    if (html.includes('csrf-token') && /laravel/i.test(html + Object.keys(headers).join(' '))) {
      techs.push('Laravel');
    }

    const techList = techs.length > 0 ? techs : ['Standard HTML / Custom Stack'];
    return {
      url: siteUrl,
      isWordPress: isWp,
      technologies: techList,
      primaryTech: isWp ? 'WordPress' : techList[0],
      server: serverHeader,
      poweredBy: poweredBy
    };
  } catch (err) {
    return {
      url: siteUrl,
      isWordPress: false,
      technologies: ['Website reachable (Generic)'],
      primaryTech: 'Generic Website',
      error: err.message
    };
  }
}

// Extract URLs from XML sitemap for any technology (Next.js, Nuxt, Shopify, Webflow, Custom)
export async function extractSitemapUrls(siteUrl) {
  if (!isValidUrl(siteUrl)) throw new Error('Invalid URL provided');
  const parsed = new URL(siteUrl);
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

  for (const candidate of candidates) {
    try {
      const res = await axios.get(candidate, {
        ...getAxiosConfig(candidate),
        timeout: 8000
      });
      const data = typeof res.data === 'string' ? res.data : '';
      if (data && (data.includes('<urlset') || data.includes('<sitemapindex') || data.includes('<url>') || data.includes('<sitemap>'))) {
        resolvedSitemapUrl = candidate;
        const $ = cheerio.load(data, { xmlMode: true });

        const subSitemaps = [];
        $('sitemap > loc').each((_, el) => {
          const loc = $(el).text().trim();
          if (loc && isValidUrl(loc)) subSitemaps.push(loc);
        });

        if (subSitemaps.length > 0) {
          for (const subSm of subSitemaps.slice(0, 5)) {
            try {
              const subRes = await axios.get(subSm, { ...getAxiosConfig(subSm), timeout: 6000 });
              const subXml = typeof subRes.data === 'string' ? subRes.data : '';
              const $sub = cheerio.load(subXml, { xmlMode: true });
              $sub('url > loc').each((_, el) => {
                const loc = $sub(el).text().trim();
                if (loc && isValidUrl(loc)) foundUrls.push(loc);
              });
            } catch (_) {}
          }
        } else {
          $('url > loc').each((_, el) => {
            const loc = $(el).text().trim();
            if (loc && isValidUrl(loc)) foundUrls.push(loc);
          });
        }

        if (foundUrls.length > 0) break;
      }
    } catch (_) {}
  }

  const uniqueUrls = Array.from(new Set(foundUrls)).filter(u => {
    try {
      const p = new URL(u);
      return !/\.(xml|jpg|jpeg|png|gif|webp|svg|css|js|pdf|zip|ico)$/i.test(p.pathname);
    } catch (_) { return false; }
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

  return {
    sitemapUrl: resolvedSitemapUrl,
    total: uniqueUrls.length,
    categories,
    urls: uniqueUrls
  };
}

// Register all Express API routes for SEO Metadata Fetcher & Comparator
export function registerSeoComparatorRoutes(app) {
  // Route 1: Detect WordPress Post Types
  app.get('/api/wp/detect-types', async (req, res) => {
    const { url: targetUrl } = req.query;
    if (!targetUrl) {
      return res.status(400).json({ error: 'URL parameter is required' });
    }

    try {
      const result = await detectWordPressTypes(targetUrl);
      res.json(result);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  // Route 2: Fetch WordPress Posts of one or multiple post types
  app.all('/api/wp/fetch-posts', async (req, res) => {
    const targetUrl = req.method === 'POST' ? req.body.url : req.query.url;
    const rawPostTypes = req.method === 'POST' ? (req.body.postTypes || req.body.postType) : (req.query.postTypes || req.query.postType);
    const typesConfig = (req.method === 'POST' ? req.body.typesConfig : {}) || {};
    const perPage = parseInt(req.method === 'POST' ? req.body.perPage : req.query.perPage, 10) || 100;

    if (!targetUrl) {
      return res.status(400).json({ error: 'URL parameter is required' });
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
      const allPosts = [];
      for (const slug of postTypesList) {
        const restBase = typesConfig[slug]?.rest_base || (slug === 'post' ? 'posts' : (slug === 'page' ? 'pages' : slug));
        const typeName = typesConfig[slug]?.name || slug;
        const posts = await fetchWordPressPosts(targetUrl, slug, restBase, perPage);
        const tagged = posts.map(p => ({
          ...p,
          postType: slug,
          postTypeName: typeName
        }));
        allPosts.push(...tagged);
      }
      res.json({ sourceUrl: targetUrl, postTypes: postTypesList, count: allPosts.length, posts: allPosts });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  // Route 3: Fetch metadata for a single page
  app.get('/api/fetch-meta', async (req, res) => {
    const { url: targetUrl } = req.query;
    if (!targetUrl) {
      return res.status(400).json({ error: 'URL parameter is required' });
    }

    const result = await fetchPageMeta(targetUrl);
    res.json(result);
  });

  // Route 4: Extract internal links from a listing page
  app.get('/api/extract-links', async (req, res) => {
    const { url: targetUrl } = req.query;
    if (!targetUrl) {
      return res.status(400).json({ error: 'URL parameter is required' });
    }

    try {
      const links = await extractInternalLinks(targetUrl);
      res.json({ sourceUrl: targetUrl, links });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  // Route 5: Fetch metadata for a batch of URLs
  app.post('/api/fetch-meta-batch', async (req, res) => {
    const { urls, items } = req.body;
    
    let itemsToScrape = [];
    if (Array.isArray(items)) {
      itemsToScrape = items;
    } else if (Array.isArray(urls)) {
      itemsToScrape = urls.map(u => (typeof u === 'string' ? { url: u } : u));
    } else {
      return res.status(400).json({ error: 'urls or items array is required in the request body' });
    }

    const batchSize = 10;
    const results = [];

    for (let i = 0; i < itemsToScrape.length; i += batchSize) {
      const chunk = itemsToScrape.slice(i, i + batchSize);
      const chunkPromises = chunk.map(async (item) => {
        const meta = await fetchPageMeta(item.url);
        return {
          ...meta,
          postType: item.postType || '',
          postTypeName: item.postTypeName || item.postType || ''
        };
      });
      const chunkResults = await Promise.all(chunkPromises);
      results.push(...chunkResults);
    }

    res.json(results);
  });

  // Route 6: Compare Live and Staging Pages (single or listing)
  app.post('/api/compare-meta', async (req, res) => {
    const { liveUrl, stagingUrl, type } = req.body;

    if (!liveUrl || !stagingUrl) {
      return res.status(400).json({ error: 'Both liveUrl and stagingUrl are required' });
    }

    if (!isValidUrl(liveUrl) || !isValidUrl(stagingUrl)) {
      return res.status(400).json({ error: 'Invalid URL format provided' });
    }

    try {
      if (type === 'single') {
        const liveMeta = await fetchPageMeta(liveUrl);
        const stagingMeta = await fetchPageMeta(stagingUrl);

        const titleMatch = liveMeta.title === stagingMeta.title;
        const descMatch = liveMeta.description === stagingMeta.description;
        const h1Match = liveMeta.h1 === stagingMeta.h1;
        const canonicalMatch = liveMeta.canonical === stagingMeta.canonical;

        const result = {
          path: '/',
          live: liveMeta,
          staging: stagingMeta,
          matches: {
            title: titleMatch,
            description: descMatch,
            h1: h1Match,
            canonical: canonicalMatch,
            all: titleMatch && descMatch && h1Match
          }
        };

        return res.json([result]);
      } else {
        // Listing page comparison
        const liveLinks = await extractInternalLinks(liveUrl);
        const stagingLinks = await extractInternalLinks(stagingUrl);

        const liveParsed = new URL(liveUrl);
        const stagingParsed = new URL(stagingUrl);

        const allPaths = new Set();
        const livePathMap = {};
        liveLinks.forEach(link => {
          try {
            const u = new URL(link);
            const path = normalizePath(u.pathname);
            allPaths.add(path);
            livePathMap[path] = link;
          } catch (_) {}
        });

        const stagingPathMap = {};
        stagingLinks.forEach(link => {
          try {
            const u = new URL(link);
            const path = normalizePath(u.pathname);
            allPaths.add(path);
            stagingPathMap[path] = link;
          } catch (_) {}
        });

        const pathsList = Array.from(allPaths);
        const comparisonResults = [];

        const batchSize = 5;
        for (let i = 0; i < pathsList.length; i += batchSize) {
          const chunk = pathsList.slice(i, i + batchSize);
          
          const chunkPromises = chunk.map(async (path) => {
            const livePageUrl = livePathMap[path] || `${liveParsed.origin}${path}`;
            const stagingPageUrl = stagingPathMap[path] || `${stagingParsed.origin}${path}`;

            const existsOnLive = !!livePathMap[path];
            const existsOnStaging = !!stagingPathMap[path];

            const liveMeta = existsOnLive 
              ? await fetchPageMeta(livePageUrl) 
              : { url: livePageUrl, title: '', description: '', h1: '', canonical: '', status: 'Missing', success: false };

            const stagingMeta = existsOnStaging 
              ? await fetchPageMeta(stagingPageUrl) 
              : { url: stagingPageUrl, title: '', description: '', h1: '', canonical: '', status: 'Missing', success: false };

            const titleMatch = liveMeta.title === stagingMeta.title;
            const descMatch = liveMeta.description === stagingMeta.description;
            const h1Match = liveMeta.h1 === stagingMeta.h1;
            const canonicalMatch = liveMeta.canonical === stagingMeta.canonical;

            return {
              path,
              existsOnLive,
              existsOnStaging,
              live: liveMeta,
              staging: stagingMeta,
              matches: {
                title: titleMatch,
                description: descMatch,
                h1: h1Match,
                canonical: canonicalMatch,
                all: existsOnLive && existsOnStaging && titleMatch && descMatch && h1Match
              }
            };
          });

          const chunkResults = await Promise.all(chunkPromises);
          comparisonResults.push(...chunkResults);
        }

        return res.json(comparisonResults);
      }
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  // Route 7: Compare Live vs Staging by one or multiple WordPress Post Types
  app.post('/api/wp/compare-post-types', async (req, res) => {
    const { liveUrl, stagingUrl, postTypes, postType = 'post', typesConfig = {}, perPage = 100, selectedSlugs } = req.body;

    if (!liveUrl || !stagingUrl) {
      return res.status(400).json({ error: 'Both liveUrl and stagingUrl are required' });
    }

    let typesList = [];
    if (Array.isArray(postTypes) && postTypes.length > 0) {
      typesList = postTypes;
    } else if (typeof postTypes === 'string' && postTypes.length > 0) {
      typesList = postTypes.split(',').map(s => s.trim()).filter(Boolean);
    } else if (postType) {
      typesList = [postType];
    } else {
      typesList = ['post'];
    }

    try {
      const liveParsed = new URL(liveUrl);
      const stagingParsed = new URL(stagingUrl);

      const allKeys = new Set();
      const liveMap = {};
      const stagingMap = {};

      for (const slug of typesList) {
        const restBase = typesConfig[slug]?.rest_base || (slug === 'post' ? 'posts' : (slug === 'page' ? 'pages' : slug));
        const typeName = typesConfig[slug]?.name || slug;

        const [livePosts, stagingPosts] = await Promise.all([
          fetchWordPressPosts(liveUrl, slug, restBase, perPage),
          fetchWordPressPosts(stagingUrl, slug, restBase, perPage)
        ]);

        livePosts.forEach(p => {
          const key = p.slug || normalizePath(new URL(p.url).pathname);
          allKeys.add(key);
          liveMap[key] = { ...p, postType: slug, postTypeName: typeName };
        });

        stagingPosts.forEach(p => {
          const key = p.slug || normalizePath(new URL(p.url).pathname);
          allKeys.add(key);
          stagingMap[key] = { ...p, postType: slug, postTypeName: typeName };
        });
      }

      let keyList = Array.from(allKeys);
      if (Array.isArray(selectedSlugs) && selectedSlugs.length > 0) {
        const slugSet = new Set(selectedSlugs.map(s => String(s).toLowerCase().replace(/^\//, '')));
        keyList = keyList.filter(k => slugSet.has(String(k).toLowerCase().replace(/^\//, '')));
      }
      const comparisonResults = [];
      const batchSize = 5;

      for (let i = 0; i < keyList.length; i += batchSize) {
        const chunk = keyList.slice(i, i + batchSize);
        const chunkPromises = chunk.map(async (key) => {
          const livePost = liveMap[key];
          const stagingPost = stagingMap[key];

          const livePageUrl = livePost?.url || `${liveParsed.origin}/${key}/`;
          const stagingPageUrl = stagingPost?.url || `${stagingParsed.origin}/${key}/`;

          const existsOnLive = !!livePost;
          const existsOnStaging = !!stagingPost;

          const postType = livePost?.postType || stagingPost?.postType || 'post';
          const postTypeName = livePost?.postTypeName || stagingPost?.postTypeName || postType;

          // Fetch rendered metadata from both sites
          const [liveMeta, stagingMeta] = await Promise.all([
            existsOnLive ? fetchPageMeta(livePageUrl) : { url: livePageUrl, title: '', description: '', h1: '', canonical: '', status: 'Missing', success: false },
            existsOnStaging ? fetchPageMeta(stagingPageUrl) : { url: stagingPageUrl, title: '', description: '', h1: '', canonical: '', status: 'Missing', success: false }
          ]);

          // If title/description in liveMeta/stagingMeta is empty, fallback to WP post title
          if ((!liveMeta.title || liveMeta.title === 'No Title') && livePost?.title) {
            liveMeta.title = livePost.title;
          }
          if ((!stagingMeta.title || stagingMeta.title === 'No Title') && stagingPost?.title) {
            stagingMeta.title = stagingPost.title;
          }

          const titleMatch = liveMeta.title === stagingMeta.title;
          const descMatch = liveMeta.description === stagingMeta.description;
          const h1Match = liveMeta.h1 === stagingMeta.h1;
          const canonicalMatch = liveMeta.canonical === stagingMeta.canonical;

          return {
            path: `/${key}`,
            slug: key,
            postType,
            postTypeName,
            existsOnLive,
            existsOnStaging,
            live: liveMeta,
            staging: stagingMeta,
            matches: {
              title: titleMatch,
              description: descMatch,
              h1: h1Match,
              canonical: canonicalMatch,
              all: existsOnLive && existsOnStaging && titleMatch && descMatch && h1Match
            }
          };
        });

        const chunkResults = await Promise.all(chunkPromises);
        comparisonResults.push(...chunkResults);
      }

      res.json(comparisonResults);
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  // Route 8: Detect technology stack (WordPress, Next.js, Shopify, etc.)
  app.get('/api/detect-technology', async (req, res) => {
    const { url: targetUrl } = req.query;
    if (!targetUrl) return res.status(400).json({ error: 'URL parameter is required' });
    const result = await detectWebsiteTechnology(targetUrl);
    res.json(result);
  });

  // Route 9: Extract URLs from XML sitemap for any technology
  app.get('/api/sitemap/extract-urls', async (req, res) => {
    const { url: targetUrl } = req.query;
    if (!targetUrl) return res.status(400).json({ error: 'URL parameter is required' });
    try {
      const result = await extractSitemapUrls(targetUrl);
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
}
