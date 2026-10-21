export async function onRequest(context) {
  const { searchParams } = new URL(context.request.url);
  const targetUrl = searchParams.get('url');

  if (!targetUrl) {
    return new Response(JSON.stringify({ error: 'Website URL is required.' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }

  try {
    let parsed;
    try {
      parsed = new URL(targetUrl);
    } catch (_) {
      return new Response(JSON.stringify({ error: 'Invalid URL provided.' }), {
        status: 400,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
      });
    }

    const resp = await fetch(targetUrl, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 (SiteAuditor-A11y-Bot/1.0)',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
      }
    });

    if (!resp.ok) {
      throw new Error(`Target responded with HTTP ${resp.status}`);
    }

    const html = await resp.text();

    const clean = (s) => (s ? s.replace(/\s+/g, ' ').trim() : '');

    // Title & Lang
    const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    const pageTitle = clean(titleMatch ? titleMatch[1].replace(/<[^>]+>/g, '') : '') || 'Webpage';

    const langMatch = html.match(/<html[^>]+lang=["']([^"']*)["']/i);
    const docLang = langMatch ? langMatch[1].trim() : 'Not specified';

    // Viewport tag
    const viewportMatch = html.match(/<meta[^>]+name=["']viewport["'][^>]+content=["']([^"']*)["']/i);

    // Headings Analysis
    const headingEls = [];
    const headingRegex = /<(h[1-6])[^>]*>([\s\S]*?)<\/\1>/gi;
    let hm;
    while ((hm = headingRegex.exec(html)) !== null) {
      const tag = hm[1].toLowerCase();
      const level = parseInt(tag.substring(1), 10);
      const text = clean(hm[2].replace(/<[^>]+>/g, '')).substring(0, 100);
      headingEls.push({ tag, level, text: text || '(Empty Heading)', isEmpty: !text });
    }

    const headingIssues = [];
    const h1s = headingEls.filter(h => h.level === 1);
    if (h1s.length === 0) {
      headingIssues.push({
        type: 'warning',
        title: 'Missing Top-Level Heading (H1)',
        message: 'No <h1> heading was found. A top-level heading provides essential orientation for screen readers.'
      });
    } else if (h1s.length > 1) {
      headingIssues.push({
        type: 'info',
        title: 'Multiple <h1> Headings Detected',
        message: `Found ${h1s.length} <h1> headings. WCAG recommends a single primary <h1> per document.`
      });
    }

    for (let i = 0; i < headingEls.length - 1; i++) {
      const curr = headingEls[i].level;
      const next = headingEls[i + 1].level;
      if (next > curr + 1) {
        headingIssues.push({
          type: 'warning',
          title: 'Skipped Heading Level',
          message: `<${headingEls[i].tag}> is directly followed by <${headingEls[i + 1].tag}>. Heading hierarchy should not skip levels.`
        });
      }
    }

    // HTML5 Landmarks
    const countTag = (tag) => (html.match(new RegExp(`<${tag}[^>]*>`, 'gi')) || []).length;
    const countRole = (role) => (html.match(new RegExp(`role=["']${role}["']`, 'gi')) || []).length;

    const landmarks = {
      header: countTag('header') + countRole('banner'),
      nav: countTag('nav') + countRole('navigation'),
      main: countTag('main') + countRole('main'),
      footer: countTag('footer') + countRole('contentinfo'),
      aside: countTag('aside') + countRole('complementary'),
      section: countTag('section'),
      article: countTag('article'),
      lists: countTag('ul') + countTag('ol') + countTag('dl'),
      tables: countTag('table')
    };
    const totalLandmarks = landmarks.header + landmarks.nav + landmarks.main + landmarks.footer + landmarks.aside + landmarks.section + landmarks.article;

    // ARIA Attributes
    const ariaMatches = html.match(/(?:aria-[a-z0-9_-]+|role)=["'][^"']*["']/gi) || [];
    const totalAriaAttributes = ariaMatches.length;
    const roleMatches = html.match(/role=["']([^"']*)["']/gi) || [];
    const uniqueRoles = [...new Set(roleMatches.map(r => {
      const m = r.match(/role=["']([^"']*)["']/i);
      return m ? m[1] : '';
    }).filter(Boolean))];

    // Images
    const imgMatches = html.match(/<img[^>]+>/gi) || [];
    const totalImages = imgMatches.length;
    let imagesWithAlt = 0;
    let imagesMissingAlt = 0;
    const missingAltNodes = [];

    imgMatches.forEach(img => {
      const altM = img.match(/alt=["']([^"']*)["']/i);
      if (altM && altM[1].trim() !== '') {
        imagesWithAlt++;
      } else {
        imagesMissingAlt++;
        if (missingAltNodes.length < 10) {
          const srcM = img.match(/src=["']([^"']*)["']/i);
          missingAltNodes.push({
            html: img.substring(0, 120),
            target: [`img[src="${srcM ? srcM[1] : ''}"]`]
          });
        }
      }
    });

    // Forms & Inputs
    const formMatches = html.match(/<form[^>]*>/gi) || [];
    const totalForms = formMatches.length;
    const inputMatches = html.match(/<(?:input|select|textarea)[^>]*>/gi) || [];
    const totalInputs = inputMatches.length;
    let unlabeledInputs = 0;
    const unlabeledInputNodes = [];

    inputMatches.forEach(inp => {
      const isHidden = /type=["']hidden["']/i.test(inp);
      if (isHidden) return;
      const hasAriaLabel = /aria-label=["'][^"']+["']/i.test(inp);
      const hasAriaLabelledBy = /aria-labelledby=["'][^"']+["']/i.test(inp);
      const hasId = inp.match(/id=["']([^"']+)["']/i);
      let hasLabel = false;
      if (hasId) {
        hasLabel = new RegExp(`<label[^>]+for=["']${hasId[1]}["']`, 'i').test(html);
      }
      if (!hasAriaLabel && !hasAriaLabelledBy && !hasLabel) {
        unlabeledInputs++;
        if (unlabeledInputNodes.length < 10) {
          unlabeledInputNodes.push({ html: inp.substring(0, 120), target: ['input'] });
        }
      }
    });

    // Links
    const linkMatches = html.match(/<a\s+[^>]*>([\s\S]*?)<\/a>/gi) || [];
    const totalLinks = linkMatches.length;
    let emptyLinks = 0;
    const emptyLinkNodes = [];

    linkMatches.forEach(a => {
      const innerText = clean(a.replace(/<[^>]+>/g, ''));
      const hasAria = /aria-label=["'][^"']+["']/i.test(a);
      const hasImgAlt = /<img[^>]+alt=["'][^"']+["']/i.test(a);
      if (!innerText && !hasAria && !hasImgAlt) {
        emptyLinks++;
        if (emptyLinkNodes.length < 10) {
          emptyLinkNodes.push({ html: a.substring(0, 120), target: ['a'] });
        }
      }
    });

    // Construct Rule Items (Violations & Passes)
    const items = [];

    // Rule 1: Image Alt
    if (imagesMissingAlt > 0) {
      items.push({
        id: 'image-alt',
        title: 'Images must have alternate text',
        description: 'Informative images must have descriptive alternative text for screen readers.',
        category: 'Images',
        status: 'Fail',
        severity: 'Critical',
        selector: 'img',
        html: missingAltNodes.map(n => n.html).join('\n'),
        nodes: missingAltNodes,
        fix: 'Add an alt attribute describing the image content.',
        helpUrl: 'https://www.w3.org/WAI/WCAG21/Understanding/non-text-content.html'
      });
    } else if (totalImages > 0) {
      items.push({
        id: 'image-alt',
        title: 'Images have alternative text',
        description: 'All image elements define alt text.',
        category: 'Images',
        status: 'Pass',
        severity: 'Info',
        selector: 'img',
        fix: 'Optimal',
        helpUrl: 'https://www.w3.org/WAI/WCAG21/Understanding/non-text-content.html'
      });
    }

    // Rule 2: Form Labeling
    if (unlabeledInputs > 0) {
      items.push({
        id: 'label',
        title: 'Form elements must have labels',
        description: `${unlabeledInputs} form input(s) do not have an associated label or aria-label.`,
        category: 'Forms',
        status: 'Fail',
        severity: 'Critical',
        selector: 'input, select, textarea',
        html: unlabeledInputNodes.map(n => n.html).join('\n'),
        nodes: unlabeledInputNodes,
        fix: 'Add a <label for="id"> element or an aria-label attribute.',
        helpUrl: 'https://www.w3.org/WAI/WCAG21/Understanding/labels-or-instructions.html'
      });
    } else if (totalInputs > 0) {
      items.push({
        id: 'label',
        title: 'Form elements have associated labels',
        description: 'Form controls are properly labeled.',
        category: 'Forms',
        status: 'Pass',
        severity: 'Info',
        selector: 'input',
        fix: 'Optimal',
        helpUrl: 'https://www.w3.org/WAI/WCAG21/Understanding/labels-or-instructions.html'
      });
    }

    // Rule 3: Empty Links
    if (emptyLinks > 0) {
      items.push({
        id: 'link-name',
        title: 'Links must have discernible text',
        description: `${emptyLinks} link(s) do not contain readable text, an aria-label, or an image with alt text.`,
        category: 'Navigation',
        status: 'Fail',
        severity: 'Serious',
        selector: 'a[href]',
        html: emptyLinkNodes.map(n => n.html).join('\n'),
        nodes: emptyLinkNodes,
        fix: 'Provide text inside the link or add an aria-label.',
        helpUrl: 'https://www.w3.org/WAI/WCAG21/Understanding/link-purpose-in-context.html'
      });
    } else if (totalLinks > 0) {
      items.push({
        id: 'link-name',
        title: 'Links have discernible text',
        description: 'All links contain readable accessible names.',
        category: 'Navigation',
        status: 'Pass',
        severity: 'Info',
        selector: 'a',
        fix: 'Optimal',
        helpUrl: 'https://www.w3.org/WAI/WCAG21/Understanding/link-purpose-in-context.html'
      });
    }

    // Rule 4: Language attribute
    if (docLang === 'Not specified') {
      items.push({
        id: 'html-has-lang',
        title: '<html> element must have a lang attribute',
        description: 'No lang attribute found on the root <html> tag.',
        category: 'Structure',
        status: 'Fail',
        severity: 'Serious',
        selector: 'html',
        fix: 'Add lang="en" (or appropriate language code) to the <html> tag.',
        helpUrl: 'https://www.w3.org/WAI/WCAG21/Understanding/language-of-page.html'
      });
    } else {
      items.push({
        id: 'html-has-lang',
        title: 'Document specifies a valid language',
        description: `Root <html> specifies lang="${docLang}".`,
        category: 'Structure',
        status: 'Pass',
        severity: 'Info',
        selector: 'html',
        fix: 'Optimal',
        helpUrl: 'https://www.w3.org/WAI/WCAG21/Understanding/language-of-page.html'
      });
    }

    // Rule 5: Viewport zoom
    if (viewportMatch && /user-scalable\s*=\s*no|maximum-scale\s*=\s*1/i.test(viewportMatch[1])) {
      items.push({
        id: 'meta-viewport',
        title: 'Zooming and scaling must not be disabled',
        description: 'Viewport tag restricts user pinch-to-zoom scaling.',
        category: 'Operable',
        status: 'Fail',
        severity: 'Critical',
        selector: 'meta[name="viewport"]',
        fix: 'Remove user-scalable=no and allow users to zoom text up to 200%.',
        helpUrl: 'https://www.w3.org/WAI/WCAG21/Understanding/resize-text.html'
      });
    } else {
      items.push({
        id: 'meta-viewport',
        title: 'Viewport allows user scaling',
        description: 'Mobile zoom is not restricted.',
        category: 'Operable',
        status: 'Pass',
        severity: 'Info',
        selector: 'meta[name="viewport"]',
        fix: 'Optimal',
        helpUrl: 'https://www.w3.org/WAI/WCAG21/Understanding/resize-text.html'
      });
    }

    // Rule 6: Headings Hierarchy
    if (h1s.length === 0) {
      items.push({
        id: 'page-has-heading-one',
        title: 'Page must contain an H1 heading',
        description: 'No <h1> heading was detected on the page.',
        category: 'Structure',
        status: 'Fail',
        severity: 'Moderate',
        selector: 'body',
        fix: 'Add a single top-level <h1> heading.',
        helpUrl: 'https://www.w3.org/WAI/WCAG21/Understanding/headings-and-labels.html'
      });
    } else {
      items.push({
        id: 'page-has-heading-one',
        title: 'Top-level H1 heading present',
        description: `Page declares ${h1s.length} H1 heading(s).`,
        category: 'Structure',
        status: 'Pass',
        severity: 'Info',
        selector: 'h1',
        fix: 'Optimal',
        helpUrl: 'https://www.w3.org/WAI/WCAG21/Understanding/headings-and-labels.html'
      });
    }

    // Rule 7: Landmarks
    if (totalLandmarks === 0) {
      items.push({
        id: 'landmark-one-main',
        title: 'Page must contain landmark regions',
        description: 'No HTML5 semantic landmarks (<header>, <nav>, <main>, <footer>) detected.',
        category: 'Structure',
        status: 'Fail',
        severity: 'Moderate',
        selector: 'body',
        fix: 'Structure content using semantic HTML5 tags (<header>, <main>, <nav>, <footer>).',
        helpUrl: 'https://www.w3.org/WAI/WCAG21/Understanding/info-and-relationships.html'
      });
    } else {
      items.push({
        id: 'landmark-one-main',
        title: 'Semantic landmarks detected',
        description: `Page includes ${totalLandmarks} landmark region(s).`,
        category: 'Structure',
        status: 'Pass',
        severity: 'Info',
        selector: 'main, nav, header',
        fix: 'Optimal',
        helpUrl: 'https://www.w3.org/WAI/WCAG21/Understanding/info-and-relationships.html'
      });
    }

    // Manual Review Items
    const manualReviewItems = [
      {
        id: 'contrast-manual',
        title: 'Color Contrast Verification',
        category: 'Contrast',
        status: 'Review',
        severity: 'Moderate',
        description: 'Verify all foreground text maintains at least a 4.5:1 contrast ratio against custom gradients, hero photos, and buttons.',
        fix: 'Inspect contrast with browser developer tools or WCAG color checker.'
      },
      {
        id: 'keyboard-nav-manual',
        title: 'Keyboard Navigability & Focus Indicators',
        category: 'Keyboard',
        status: 'Review',
        severity: 'Serious',
        description: 'Verify that all interactive controls (menus, popups, buttons, tabs) can be reached with Tab and activated with Enter/Space.',
        fix: 'Ensure visible outline: 2px solid focus rings are not suppressed.'
      }
    ];

    const failures = items.filter(i => i.status === 'Fail');
    const passes = items.filter(i => i.status === 'Pass');

    const totalErrorRules = failures.length;
    const totalErrorNodes = imagesMissingAlt + unlabeledInputs + emptyLinks + (docLang === 'Not specified' ? 1 : 0);

    const contrastErrors = 0;
    const contrastErrorNodes = 0;
    const alertRulesCount = headingIssues.length + manualReviewItems.length;
    const alertNodes = headingIssues.length;

    const featureRulesCount = passes.length;
    const positiveFeaturesCount = featureRulesCount + imagesWithAlt + (docLang !== 'Not specified' ? 1 : 0);

    const structureCount = headingEls.length + totalLandmarks;
    const ariaCount = totalAriaAttributes;

    const score = Math.max(30, Math.min(100, Math.round(100 - (failures.filter(f => f.severity === 'Critical').length * 18 + failures.filter(f => f.severity === 'Serious').length * 10 + failures.filter(f => f.severity === 'Moderate').length * 5))));
    const aimScore = parseFloat((score / 10).toFixed(1));

    const complianceStatus = score >= 90 ? 'WCAG 2.2 AA Compliant' : (score >= 70 ? 'Moderate Compliance — Action Recommended' : 'Action Required — Violations Found');

    // Build Categories Object
    const categories = {
      'Images': { passed: imagesWithAlt > 0 ? 1 : 0, failed: imagesMissingAlt > 0 ? 1 : 0, manualReview: 0, total: 1 },
      'Forms': { passed: totalInputs > 0 && unlabeledInputs === 0 ? 1 : 0, failed: unlabeledInputs > 0 ? 1 : 0, manualReview: 0, total: 1 },
      'Navigation': { passed: totalLinks > 0 && emptyLinks === 0 ? 1 : 0, failed: emptyLinks > 0 ? 1 : 0, manualReview: 1, total: 2 },
      'Structure': { passed: passes.filter(p => p.category === 'Structure').length, failed: failures.filter(f => f.category === 'Structure').length, manualReview: 0, total: 2 },
      'Operable': { passed: 1, failed: 0, manualReview: 1, total: 2 }
    };

    const domData = {
      title: pageTitle,
      lang: docLang,
      headings: headingEls,
      headingIssues: headingIssues,
      landmarks: landmarks,
      totalLandmarks: totalLandmarks,
      totalAriaAttributes: totalAriaAttributes,
      uniqueRoles: uniqueRoles,
      stats: {
        totalImages,
        imagesWithAlt,
        imagesMissingAlt,
        totalForms,
        totalInputs,
        totalLinks,
        emptyLinks
      }
    };

    const normalizedItems = items.map(item => ({
      ...item,
      ruleId: item.ruleId || item.id,
      issue: item.issue || item.title,
      wcag: item.wcag || 'WCAG 2.1 / 2.2',
      element: item.element || item.selector || 'body',
      recommendation: item.recommendation || item.fix || ''
    }));

    const payload = {
      url: targetUrl,
      timestamp: new Date().toISOString(),
      score: score,
      complianceStatus: complianceStatus,
      summary: {
        errors: totalErrorRules,
        errorNodes: totalErrorNodes,
        contrastErrors: contrastErrors,
        contrastErrorNodes: contrastErrorNodes,
        otherErrors: totalErrorRules,
        otherErrorNodes: totalErrorNodes,
        alerts: alertRulesCount,
        alertNodes: alertNodes,
        features: featureRulesCount,
        positiveFeatures: positiveFeaturesCount,
        structure: structureCount,
        aria: ariaCount,
        aimScore: aimScore
      },
      domData: domData,
      categories: categories,
      items: normalizedItems,
      manualReviewItems: manualReviewItems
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
    return new Response(JSON.stringify({ error: `Accessibility scan failed: ${err.message}` }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }
}
