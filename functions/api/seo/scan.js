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
    const parsedTarget = new URL(targetUrl);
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

    const rawTitle = getMatch(/<title[^>]*>([\s\S]*?)<\/title>/i);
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
    const canonicalMatch = html.match(/<link[^>]+rel=["']canonical["'][^>]+href=["']([^"']*)["']/i);
    const canonicalHref = canonicalMatch ? canonicalMatch[1].trim() : '';

    // OG & Twitter
    const ogTitle = getMetaContent('og:title');
    const ogDesc = getMetaContent('og:description');
    const ogImage = getMetaContent('og:image');
    const ogUrl = getMetaContent('og:url');
    const ogType = getMetaContent('og:type') || 'website';
    const ogSiteName = getMetaContent('og:site_name');

    const twitterCard = getMetaContent('twitter:card');
    const twitterTitle = getMetaContent('twitter:title');
    const twitterDesc = getMetaContent('twitter:description');
    const twitterImage = getMetaContent('twitter:image');

    // Headings
    const extractHeadings = (tag) => {
      const regex = new RegExp(`<${tag}[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'gi');
      const items = [];
      let m;
      while ((m = regex.exec(html)) !== null) {
        const text = m[1].replace(/<[^>]+>/g, '').trim();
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

    // Images & Links
    const imgMatches = html.match(/<img[^>]+>/gi) || [];
    const imageList = [];
    let imgWithoutAlt = 0;
    imgMatches.forEach(imgTag => {
      const srcMatch = imgTag.match(/src=["']([^"']*)["']/i);
      const altMatch = imgTag.match(/alt=["']([^"']*)["']/i);
      const hasAlt = altMatch && altMatch[1].trim() !== '';
      if (!hasAlt) imgWithoutAlt++;
      if (srcMatch && imageList.length < 50) {
        imageList.push({
          src: srcMatch[1],
          alt: altMatch ? altMatch[1] : '',
          hasAlt: Boolean(hasAlt)
        });
      }
    });

    const linkMatches = html.match(/<a[^>]+href=["']([^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi) || [];
    const internalLinks = [];
    const externalLinks = [];
    linkMatches.forEach(aTag => {
      const hrefMatch = aTag.match(/href=["']([^"']*)["']/i);
      if (hrefMatch) {
        const href = hrefMatch[1].trim();
        const isExt = href.startsWith('http') && !href.includes(parsedTarget.hostname);
        if (isExt) {
          if (externalLinks.length < 50) externalLinks.push({ href });
        } else {
          if (internalLinks.length < 50) internalLinks.push({ href });
        }
      }
    });

    const issues = [];
    const passes = [];

    if (!rawTitle) {
      issues.push({ id: 'title_missing', severity: 'Critical', category: 'Metadata', title: 'Page Title is Missing', message: 'Add a descriptive <title> tag between 30 and 65 characters.' });
    } else if (rawTitle.length < 30 || rawTitle.length > 65) {
      issues.push({ id: 'title_length', severity: 'Warning', category: 'Metadata', title: 'Title Length Not Optimal', message: `Title is ${rawTitle.length} chars. Ideal length is 30-65 chars.` });
    } else {
      passes.push({ id: 'title_optimal', category: 'Metadata', title: 'Optimal Title Tag Length', message: `Title is optimal (${rawTitle.length} characters).` });
    }

    if (!metaDesc) {
      issues.push({ id: 'desc_missing', severity: 'High', category: 'Metadata', title: 'Meta Description Missing', message: 'Add a meta description between 70 and 160 characters.' });
    } else {
      passes.push({ id: 'desc_present', category: 'Metadata', title: 'Meta Description Present', message: `Meta description is declared (${metaDesc.length} characters).` });
    }

    if (h1s.length === 0) {
      issues.push({ id: 'h1_missing', severity: 'High', category: 'Headings', title: 'Missing H1 Heading', message: 'Page does not declare an <h1> tag.' });
    } else if (h1s.length > 1) {
      issues.push({ id: 'h1_multiple', severity: 'Warning', category: 'Headings', title: 'Multiple H1 Headings Found', message: `Found ${h1s.length} <h1> tags. Best practice is exactly one <h1> per page.` });
    } else {
      passes.push({ id: 'h1_valid', category: 'Headings', title: 'Single H1 Heading Present', message: 'Page defines a single, clear H1 heading.' });
    }

    if (!canonicalHref) {
      issues.push({ id: 'canonical_missing', severity: 'Warning', category: 'Indexing', title: 'Canonical URL Missing', message: 'Specify a rel="canonical" link to prevent duplicate content.' });
    } else {
      passes.push({ id: 'canonical_present', category: 'Indexing', title: 'Canonical Link Declared', message: `Canonical URL declared: ${canonicalHref}` });
    }

    if (imgWithoutAlt > 0) {
      issues.push({ id: 'img_missing_alt', severity: 'Warning', category: 'Content', title: `${imgWithoutAlt} Images Missing Alt Text`, message: 'Provide meaningful alt descriptions on images for search engines and accessibility.' });
    }

    const score = Math.max(20, Math.min(100, Math.round(100 - (issues.length * 10))));
    const grade = score >= 90 ? 'A+' : (score >= 80 ? 'A' : (score >= 70 ? 'B' : (score >= 50 ? 'C' : 'F')));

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
          isOptimal: rawTitle.length >= 30 && rawTitle.length <= 65
        },
        description: {
          content: metaDesc,
          length: metaDesc.length,
          pixelWidth: Math.round(metaDesc.length * 6.5),
          isOptimal: metaDesc.length >= 70 && metaDesc.length <= 165
        },
        keywords: {
          raw: metaKeywords,
          count: metaKeywords ? metaKeywords.split(',').length : 0
        },
        author: metaAuthor,
        publisher: metaPublisher,
        canonical: { href: canonicalHref },
        robots: { tagDisplay: metaRobots || 'INDEX, FOLLOW' },
        robotsUrl: `${origin}/robots.txt`,
        sitemapUrl: `${origin}/sitemap.xml`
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
        missingAlt: imgWithoutAlt,
        list: imageList
      },
      links: {
        total: linkMatches.length,
        internal: internalLinks.length,
        external: externalLinks.length,
        internalList: internalLinks,
        externalList: externalLinks
      },
      openGraph: {
        title: ogTitle || rawTitle,
        description: ogDesc || metaDesc,
        image: ogImage,
        url: ogUrl || targetUrl,
        type: ogType,
        siteName: ogSiteName
      },
      twitterCard: {
        card: twitterCard || 'summary',
        title: twitterTitle || rawTitle,
        description: twitterDesc || metaDesc,
        image: twitterImage
      },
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
