export async function onRequest(context) {
  const { searchParams } = new URL(context.request.url);
  const targetUrl = searchParams.get('url');

  if (!targetUrl) {
    return new Response(JSON.stringify({ error: 'URL is required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }

  try {
    const startTime = Date.now();
    let parsedTarget;
    try {
      parsedTarget = new URL(targetUrl);
    } catch (_) {
      return new Response(JSON.stringify({ error: 'Invalid URL provided' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
      });
    }

    const origin = parsedTarget.origin;

    const response = await fetch(targetUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 (SiteAuditor-SEO-Bot/1.0)',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      }
    });

    if (!response.ok) {
      throw new Error(`Target site responded with HTTP ${response.status}`);
    }

    const html = await response.text();
    const durationMs = Date.now() - startTime;

    // Helper regex extractors
    const getMatch = (regex) => {
      const match = html.match(regex);
      return match ? match[1].trim() : '';
    };

    const rawTitle = getMatch(/<title[^>]*>([\s\S]*?)<\/title>/i).replace(/<[^>]+>/g, '').trim();

    const getMetaContent = (nameOrProperty) => {
      const regex = new RegExp(`<meta[^>]+(?:name|property)=["']${nameOrProperty}["'][^>]+content=["']([^"']*)["']`, 'i');
      const regexRev = new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]+(?:name|property)=["']${nameOrProperty}["']`, 'i');
      return getMatch(regex) || getMatch(regexRev);
    };

    const metaDesc = getMetaContent('description');
    const metaKeywords = getMetaContent('keywords');
    const metaAuthor = getMetaContent('author');
    const metaPublisher = getMetaContent('publisher');
    const metaRobots = getMetaContent('robots');
    const metaViewport = getMetaContent('viewport');

    const htmlLangMatch = html.match(/<html[^>]+lang=["']([^"']*)["']/i);
    const metaLang = htmlLangMatch ? htmlLangMatch[1].trim() : '';

    const canonicalMatch = html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']*)["']/i);
    const canonicalHref = canonicalMatch ? canonicalMatch[1].trim() : '';

    // OG & Twitter
    const ogTitle = getMetaContent('og:title');
    const ogDesc = getMetaContent('og:description');
    const ogImage = getMetaContent('og:image');
    const ogUrl = getMetaContent('og:url');
    const ogType = getMetaContent('og:type') || 'website';
    const ogSiteName = getMetaContent('og:site_name');
    const ogLocale = getMetaContent('og:locale');

    const twitterCard = getMetaContent('twitter:card');
    const twitterTitle = getMetaContent('twitter:title');
    const twitterDesc = getMetaContent('twitter:description');
    const twitterImage = getMetaContent('twitter:image');
    const twitterSite = getMetaContent('twitter:site');
    const twitterCreator = getMetaContent('twitter:creator');

    // JSON-LD Structured Data Extraction
    const schemaList = [];
    let jsonLdError = null;
    const jsonLdMatches = html.match(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi) || [];

    jsonLdMatches.forEach(tag => {
      const contentMatch = tag.match(/<script[^>]*>([\s\S]*?)<\/script>/i);
      if (contentMatch && contentMatch[1]) {
        try {
          const parsed = JSON.parse(contentMatch[1].trim());
          const extractTypes = (obj) => {
            if (!obj) return;
            if (Array.isArray(obj)) {
              obj.forEach(extractTypes);
            } else if (typeof obj === 'object') {
              if (obj['@type']) {
                if (Array.isArray(obj['@type'])) {
                  schemaList.push(...obj['@type']);
                } else {
                  schemaList.push(String(obj['@type']));
                }
              }
              if (obj['@graph'] && Array.isArray(obj['@graph'])) {
                obj['@graph'].forEach(extractTypes);
              }
            }
          };
          extractTypes(parsed);
        } catch (e) {
          jsonLdError = e.message;
        }
      }
    });

    // Headings
    const extractHeadings = (tag) => {
      const regex = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'gi');
      const items = [];
      let m;
      while ((m = regex.exec(html)) !== null) {
        const text = m[1].replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
        items.push({ tag, level: parseInt(tag.replace('h', ''), 10), text });
      }
      return items;
    };

    const h1s = extractHeadings('h1');
    const h2s = extractHeadings('h2');
    const h3s = extractHeadings('h3');
    const h4s = extractHeadings('h4');
    const h5s = extractHeadings('h5');
    const h6s = extractHeadings('h6');
    const allHeadings = [...h1s, ...h2s, ...h3s, ...h4s, ...h5s, ...h6s];

    // Images
    const imgMatches = html.match(/<img[^>]+>/gi) || [];
    const imageList = [];
    let imgWithoutAlt = 0;
    let imgWithAlt = 0;
    let imgWithTitle = 0;
    let imgWithoutTitle = 0;

    imgMatches.forEach(imgTag => {
      const srcMatch = imgTag.match(/src=["']([^"']*)["']/i);
      const altMatch = imgTag.match(/alt=["']([^"']*)["']/i);
      const titleMatch = imgTag.match(/title=["']([^"']*)["']/i);

      const hasAlt = altMatch && altMatch[1].trim() !== '';
      const hasTitle = titleMatch && titleMatch[1].trim() !== '';

      if (hasAlt) imgWithAlt++; else imgWithoutAlt++;
      if (hasTitle) imgWithTitle++; else imgWithoutTitle++;

      if (srcMatch && imageList.length < 50) {
        let fullSrc = srcMatch[1];
        if (fullSrc.startsWith('//')) fullSrc = parsedTarget.protocol + fullSrc;
        else if (fullSrc.startsWith('/')) fullSrc = origin + fullSrc;

        imageList.push({
          src: fullSrc,
          alt: altMatch ? altMatch[1] : '',
          hasAlt: Boolean(hasAlt),
          title: titleMatch ? titleMatch[1] : '',
          hasTitle: Boolean(hasTitle)
        });
      }
    });

    // Links
    const linkTagMatches = html.match(/<a\s+[^>]*href=["']([^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi) || [];
    const detailedLinks = [];
    const internalLinks = [];
    const externalLinks = [];
    const seenHrefs = new Set();
    let linksWithoutTitleCount = 0;

    linkTagMatches.forEach(aTag => {
      const hrefMatch = aTag.match(/href=["']([^"']*)["']/i);
      const titleMatch = aTag.match(/title=["']([^"']*)["']/i);
      if (hrefMatch) {
        let href = hrefMatch[1].trim();
        const hasTitle = Boolean(titleMatch && titleMatch[1].trim());
        if (!hasTitle) linksWithoutTitleCount++;

        const isAnchor = href.startsWith('#');
        let isExt = false;
        try {
          const resolved = new URL(href, targetUrl);
          isExt = resolved.hostname !== parsedTarget.hostname;
        } catch (_) {}

        if (isExt) {
          if (externalLinks.length < 50) externalLinks.push({ href });
        } else {
          if (internalLinks.length < 50) internalLinks.push({ href });
        }

        if (!seenHrefs.has(href) && detailedLinks.length < 50) {
          seenHrefs.add(href);
          detailedLinks.push({
            href: isAnchor ? '# (anchor)' : href,
            title: titleMatch ? titleMatch[1] : '',
            hasTitle,
            occurrences: 1
          });
        }
      }
    });

    // Meta, Link, and Script Tags for Detailed Sub-tabs
    const allLinks = [];
    const linkElementMatches = html.match(/<link[^>]+>/gi) || [];
    linkElementMatches.forEach(l => {
      const relM = l.match(/rel=["']([^"']*)["']/i);
      const hrefM = l.match(/href=["']([^"']*)["']/i);
      if (relM && hrefM && allLinks.length < 60) {
        allLinks.push({ rel: relM[1], href: hrefM[1] });
      }
    });

    const allMetas = [];
    const metaElementMatches = html.match(/<meta[^>]+>/gi) || [];
    metaElementMatches.forEach(m => {
      const keyM = m.match(/(?:name|property|http-equiv)=["']([^"']*)["']/i);
      const valM = m.match(/content=["']([^"']*)["']/i);
      if (keyM && valM && allMetas.length < 60) {
        allMetas.push({ key: keyM[1], content: valM[1] });
      }
    });

    const allScripts = [];
    const scriptElementMatches = html.match(/<script[^>]+src=["']([^"']*)["'][^>]*>/gi) || [];
    scriptElementMatches.forEach(s => {
      const srcM = s.match(/src=["']([^"']*)["']/i);
      const typeM = s.match(/type=["']([^"']*)["']/i);
      if (srcM && allScripts.length < 50) {
        allScripts.push({ type: typeM ? typeM[1] : 'text/javascript', src: srcM[1] });
      }
    });

    const xfnLinks = [];
    linkTagMatches.forEach(aTag => {
      const relM = aTag.match(/rel=["']([^"']*)["']/i);
      const hrefM = aTag.match(/href=["']([^"']*)["']/i);
      const text = aTag.replace(/<[^>]+>/g, '').trim();
      if (relM && hrefM && xfnLinks.length < 30) {
        xfnLinks.push({ rel: relM[1], href: hrefM[1], text: text || hrefM[1] });
      }
    });

    // Word Count approximation
    const bodyMatch = html.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
    const bodyText = (bodyMatch ? bodyMatch[1] : html)
      .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, '')
      .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    const wordCount = bodyText ? bodyText.split(' ').filter(w => w.length > 1).length : 0;

    // Status calculations
    const titleStatus = !rawTitle ? 'missing' : (rawTitle.length >= 30 && rawTitle.length <= 65 ? 'good' : (rawTitle.length < 30 ? 'short' : 'long'));
    const descStatus = !metaDesc ? 'missing' : (metaDesc.length >= 70 && metaDesc.length <= 165 ? 'good' : (metaDesc.length < 70 ? 'short' : 'long'));
    const canonicalStatus = !canonicalHref ? 'missing' : 'valid';
    const isNoIndex = Boolean(metaRobots && /noindex/i.test(metaRobots));

    // Audit Issues & Passes
    const issues = [];
    const passes = [];

    if (!rawTitle) {
      issues.push({ id: 'title_missing', severity: 'Critical', category: 'Metadata', title: 'Page Title is Missing', description: 'No <title> tag was found in the HTML document.', recommendation: 'Add a concise, keyword-rich <title> tag between 30 and 65 characters.' });
    } else if (rawTitle.length < 30 || rawTitle.length > 65) {
      issues.push({ id: 'title_length', severity: 'Warning', category: 'Metadata', title: 'Title Length Not Optimal', description: `Title length is ${rawTitle.length} characters (ideal is 30-65 chars).`, recommendation: 'Adjust title tag length to ensure it displays cleanly in search engine result snippets without truncation.' });
    } else {
      passes.push({ id: 'title_optimal', category: 'Metadata', title: 'Optimal Title Tag Length', description: `Title length is ${rawTitle.length} characters (within the recommended 30-65 character range).` });
    }

    if (!metaDesc) {
      issues.push({ id: 'desc_missing', severity: 'High', category: 'Metadata', title: 'Meta Description Missing', description: 'No meta description was defined for this page.', recommendation: 'Add a compelling meta description between 70 and 165 characters to improve search click-through rates.' });
    } else if (metaDesc.length < 70 || metaDesc.length > 165) {
      issues.push({ id: 'desc_length', severity: 'Warning', category: 'Metadata', title: 'Meta Description Length', description: `Meta description is ${metaDesc.length} characters (ideal is 70-165 chars).`, recommendation: 'Refine meta description length for optimal visibility in search result snippets.' });
    } else {
      passes.push({ id: 'desc_present', category: 'Metadata', title: 'Optimal Meta Description', description: `Meta description is declared (${metaDesc.length} characters).` });
    }

    if (h1s.length === 0) {
      issues.push({ id: 'h1_missing', severity: 'High', category: 'Headings', title: 'Missing H1 Heading', description: 'Page does not declare an <h1> tag.', recommendation: 'Add exactly one <h1> heading summarizing the main topic of the page.' });
    } else if (h1s.length > 1) {
      issues.push({ id: 'h1_multiple', severity: 'Warning', category: 'Headings', title: 'Multiple H1 Headings Found', description: `Found ${h1s.length} <h1> tags. Google and accessibility standards recommend a single <h1>.`, recommendation: 'Retain one primary <h1> tag and convert subordinate section headings to <h2> tags.' });
    } else {
      passes.push({ id: 'h1_valid', category: 'Headings', title: 'Single H1 Heading Present', description: 'Page defines a single, clear H1 heading.' });
    }

    if (!canonicalHref) {
      issues.push({ id: 'canonical_missing', severity: 'Warning', category: 'Indexing', title: 'Canonical URL Missing', description: 'No rel="canonical" link found in page head.', recommendation: 'Specify a self-referencing rel="canonical" tag to prevent duplicate content indexing.' });
    } else {
      passes.push({ id: 'canonical_present', category: 'Indexing', title: 'Canonical Link Declared', description: `Canonical URL declared: ${canonicalHref}` });
    }

    if (imgWithoutAlt > 0) {
      issues.push({ id: 'img_missing_alt', severity: 'Warning', category: 'Content', title: `${imgWithoutAlt} Images Missing Alt Text`, description: `${imgWithoutAlt} image element(s) do not define an alt attribute.`, recommendation: 'Provide descriptive alt attributes for all informative images.' });
    } else if (imgMatches.length > 0) {
      passes.push({ id: 'img_alt_valid', category: 'Content', title: 'All Images Have Alt Attributes', description: `All ${imgMatches.length} images include alt text.` });
    }

    if (schemaList.length === 0) {
      issues.push({ id: 'schema_missing', severity: 'Low', category: 'Structured Data', title: 'No JSON-LD Schema Markup Detected', description: 'Page does not contain Schema.org structured data in application/ld+json format.', recommendation: 'Implement JSON-LD Schema (e.g. WebSite, Organization, Article, Product) to qualify for rich snippets in Google Search.' });
    } else {
      passes.push({ id: 'schema_present', category: 'Structured Data', title: 'Schema.org Structured Data Found', description: `Detected ${schemaList.length} Schema type(s): ${[...new Set(schemaList)].join(', ')}.` });
    }

    if (isNoIndex) {
      issues.push({ id: 'robots_noindex', severity: 'Critical', category: 'Indexing', title: 'noindex Directive Active', description: 'Page contains a "noindex" robots directive preventing search engines from listing it.', recommendation: 'Remove "noindex" from robots meta tag if this page is intended for public search indexing.' });
    }

    const score = Math.max(20, Math.min(100, Math.round(100 - (issues.filter(i => i.severity === 'Critical').length * 20 + issues.filter(i => i.severity === 'High').length * 12 + issues.filter(i => i.severity === 'Warning').length * 6))));
    const grade = score >= 90 ? 'A+' : (score >= 80 ? 'A' : (score >= 70 ? 'B' : (score >= 50 ? 'C' : 'F')));

    const tools = [
      { name: 'Google Rich Results Test', icon: '✨', desc: 'Validate structured data and Google rich result eligibility.', url: `https://search.google.com/test/rich-results?url=${encodeURIComponent(targetUrl)}` },
      { name: 'PageSpeed Insights', icon: '⚡', desc: 'Analyze Core Web Vitals and performance diagnostics.', url: `https://pagespeed.web.dev/analysis?url=${encodeURIComponent(targetUrl)}` },
      { name: 'Schema.org Validator', icon: '📐', desc: 'Inspect Microdata and JSON-LD syntax against Schema.org specs.', url: `https://validator.schema.org/#url=${encodeURIComponent(targetUrl)}` },
      { name: 'W3C HTML Validator', icon: '🧾', desc: 'Check compliance with HTML5 markup specifications.', url: `https://validator.w3.org/nu/?doc=${encodeURIComponent(targetUrl)}` }
    ];

    const result = {
      url: targetUrl,
      hostname: parsedTarget.hostname,
      origin: origin,
      scanTime: new Date().toISOString(),
      durationMs: durationMs,
      score: score,
      grade: grade,
      summary: {
        issuesCount: issues.length,
        passesCount: passes.length,
        criticalCount: issues.filter(i => i.severity === 'Critical').length,
        highCount: issues.filter(i => i.severity === 'High').length,
        warningCount: issues.filter(i => i.severity === 'Warning').length,
        lowCount: issues.filter(i => i.severity === 'Low').length
      },
      meta: {
        title: {
          content: rawTitle,
          length: rawTitle.length,
          pixelWidth: Math.round(rawTitle.length * 8.5),
          isOptimal: rawTitle.length >= 30 && rawTitle.length <= 65,
          status: titleStatus
        },
        description: {
          content: metaDesc,
          length: metaDesc.length,
          pixelWidth: Math.round(metaDesc.length * 6.5),
          isOptimal: metaDesc.length >= 70 && metaDesc.length <= 165,
          status: descStatus
        },
        keywords: {
          raw: metaKeywords,
          count: metaKeywords ? metaKeywords.split(',').length : 0
        },
        author: metaAuthor,
        publisher: metaPublisher,
        lang: metaLang,
        canonical: {
          href: canonicalHref,
          status: canonicalStatus
        },
        robots: {
          tagDisplay: metaRobots || 'INDEX, FOLLOW',
          isNoIndex: isNoIndex
        },
        robotsUrl: `${origin}/robots.txt`,
        sitemapUrl: `${origin}/sitemap.xml`,
        wordCount: wordCount
      },
      structuredData: {
        types: [...new Set(schemaList)],
        hasJsonLd: schemaList.length > 0,
        jsonLdError: jsonLdError
      },
      headings: {
        h1Count: h1s.length,
        h2Count: h2s.length,
        h3Count: h3s.length,
        h4Count: h4s.length,
        h5Count: h5s.length,
        h6Count: h6s.length,
        totalHeadings: allHeadings.length,
        outline: allHeadings
      },
      images: {
        total: imgMatches.length,
        withAlt: imgWithAlt,
        missingAlt: imgWithoutAlt,
        withTitle: imgWithTitle,
        withoutTitle: imgWithoutTitle,
        list: imageList
      },
      links: {
        total: linkTagMatches.length,
        unique: detailedLinks.length,
        internalUnique: internalLinks.length,
        withoutTitle: linksWithoutTitleCount,
        internal: internalLinks.length,
        external: externalLinks.length,
        list: detailedLinks,
        internalList: internalLinks,
        externalList: externalLinks
      },
      openGraph: {
        title: ogTitle || rawTitle,
        description: ogDesc || metaDesc,
        image: ogImage,
        url: ogUrl || targetUrl,
        type: ogType,
        siteName: ogSiteName,
        locale: ogLocale
      },
      twitterCard: {
        card: twitterCard || 'summary',
        site: twitterSite,
        creator: twitterCreator,
        title: twitterTitle || rawTitle,
        description: twitterDesc || metaDesc,
        image: twitterImage
      },
      allLinks: allLinks,
      allMetas: allMetas,
      allScripts: allScripts,
      xfnLinks: xfnLinks,
      tools: tools,
      issues: issues,
      passes: passes
    };

    return new Response(JSON.stringify(result), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=1800'
      }
    });

  } catch (err) {
    return new Response(JSON.stringify({ error: err.message || 'SEO Scan failed' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }
}
