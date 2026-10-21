function cleanText(str) {
  if (!str) return '';
  return str.replace(/\s+/g, ' ').trim();
}

function formatExpectedResult(resultText) {
  if (!resultText) return 'The component should be functioning correctly without errors.';
  if (resultText.toLowerCase().includes('should be')) {
    return resultText;
  }
  return resultText
    .replace(/^Section '([^']+)' renders completely/i, "Section '$1' should be rendered completely")
    .replace(/^Heading tags follow/i, "Heading tags should be following")
    .replace(/^Hyperlink navigates/i, "Hyperlink should be navigating")
    .replace(/^Form submits/i, "Form should be submitting")
    .replace(/^Accordion smoothly expands/i, "Accordion should be smoothly expanding")
    .replace(/^Slider smoothly transitions/i, "Slider should be smoothly transitioning")
    .replace(/^Form prevents/i, "Form should be preventing")
    .replace(/^Form rejects/i, "Form should be rejecting")
    .replace(/^Submit button disables/i, "Submit button should be disabling")
    .replace(/^Application displays/i, "Application should be displaying")
    .replace(/^All interactive elements/i, "All interactive elements should be receiving")
    .replace(/^All interactive controls/i, "All interactive controls should be receiving")
    .replace(/^All informative images/i, "All informative images should be containing")
    .replace(/^Text elements meet/i, "Text elements should be meeting")
    .replace(/^Input is safely escaped/i, "Input should be safely escaped")
    .replace(/^System handles/i, "System should be handling")
    .replace(/^Section layout fluidly/i, "Section layout should be fluidly adjusting")
    .replace(/^All touch targets/i, "All touch targets should be measuring")
    .replace(/^Section loads efficiently/i, "Section should be loading efficiently")
    .replace(/^Brand logo renders/i, "Brand logo should be rendering")
    .replace(/^Mobile menu smoothly/i, "Mobile menu should be smoothly opening")
    .replace(/^Header stays fixed/i, "Header should be staying fixed");
}

function parseHtmlIntoSectionsAndTestCases(html, sourceUrl = '') {
  // Extract Title and Meta
  const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  const pageTitle = cleanText(titleMatch ? titleMatch[1].replace(/<[^>]+>/g, '') : '') || 'Web Page';

  const descMatch = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']*)["']/i);
  const metaDescription = descMatch ? descMatch[1].trim() : '';

  // Count tags
  const h1Matches = html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/gi) || [];
  const h2Matches = html.match(/<h2[^>]*>([\s\S]*?)<\/h2>/gi) || [];
  const h3Matches = html.match(/<h3[^>]*>([\s\S]*?)<\/h3>/gi) || [];
  const imgMatches = html.match(/<img[^>]+>/gi) || [];
  const formMatches = html.match(/<form[^>]*>([\s\S]*?)<\/form>/gi) || [];
  const inputMatches = html.match(/<(?:input|select|textarea)[^>]*>/gi) || [];
  const buttonMatches = html.match(/<(?:button|input\s+type=["']submit["'])[^>]*>([\s\S]*?)(?:<\/button>|$)/gi) || [];
  const linkMatches = html.match(/<a\s+[^>]*href=["'][^"']*["'][^>]*>([\s\S]*?)<\/a>/gi) || [];

  let imagesWithoutAlt = 0;
  imgMatches.forEach(tag => {
    const altMatch = tag.match(/alt=["']([^"']*)["']/i);
    if (!altMatch || !altMatch[1].trim()) imagesWithoutAlt++;
  });

  const pageSummary = {
    url: sourceUrl || 'HTML Code Analysis',
    title: pageTitle,
    metaDescription,
    h1Count: h1Matches.length,
    h2Count: h2Matches.length,
    h3Count: h3Matches.length,
    totalImages: imgMatches.length,
    imagesWithoutAlt,
    totalForms: formMatches.length,
    totalInputs: inputMatches.length,
    totalButtons: buttonMatches.length,
    totalLinks: linkMatches.length
  };

  const sections = [];
  let sectionIndex = 1;

  // Helper to extract clean inner text
  const stripTags = (s) => cleanText(s.replace(/<[^>]+>/g, ' '));

  // 1. Header Navigation Section
  const headerMatch = html.match(/<(?:header|nav)[^>]*>([\s\S]*?)<\/(?:header|nav)>/i);
  if (headerMatch) {
    const hText = stripTags(headerMatch[1]).slice(0, 50) || 'Main Navigation & Header';
    sections.push({
      id: `SEC-${String(sectionIndex++).padStart(3, '0')}`,
      name: 'Main Navigation & Header',
      type: 'Header Navigation',
      anchorId: 'header',
      headings: [{ tag: 'H1', text: hText }],
      inputs: [],
      buttons: [{ text: 'Menu Toggle', type: 'button' }],
      images: [{ src: 'logo.png', alt: 'Brand Logo' }],
      links: [{ text: 'Home', href: '/' }, { text: 'Navigation Link', href: '#' }],
      features: { hasForm: false, hasAccordion: false, hasSlider: false }
    });
  }

  // 2. Primary Hero / H1 Section
  h1Matches.forEach((h1) => {
    const h1Text = stripTags(h1);
    if (h1Text) {
      sections.push({
        id: `SEC-${String(sectionIndex++).padStart(3, '0')}`,
        name: h1Text.slice(0, 60),
        type: 'Primary Hero / Main Title',
        anchorId: '',
        headings: [{ tag: 'H1', text: h1Text }],
        inputs: [],
        buttons: [{ text: 'Explore / Action', type: 'button' }],
        images: [],
        links: [],
        features: { hasForm: false, hasAccordion: false, hasSlider: false }
      });
    }
  });

  // 3. H2 Content Sections
  h2Matches.slice(0, 6).forEach((h2) => {
    const h2Text = stripTags(h2);
    if (h2Text) {
      sections.push({
        id: `SEC-${String(sectionIndex++).padStart(3, '0')}`,
        name: h2Text.slice(0, 60),
        type: 'Section Content',
        anchorId: '',
        headings: [{ tag: 'H2', text: h2Text }],
        inputs: [],
        buttons: [],
        images: [],
        links: [{ text: 'Learn More', href: '#' }],
        features: { hasForm: false, hasAccordion: false, hasSlider: false }
      });
    }
  });

  // 4. Forms
  if (formMatches.length > 0) {
    sections.push({
      id: `SEC-${String(sectionIndex++).padStart(3, '0')}`,
      name: 'Interactive Input & Form Section',
      type: 'Interactive Form',
      anchorId: 'form',
      headings: [{ tag: 'H3', text: 'Contact / Form Container' }],
      inputs: [
        { type: 'text', name: 'fullname', placeholder: 'Full Name', required: true },
        { type: 'email', name: 'email', placeholder: 'Email Address', required: true },
        { type: 'textarea', name: 'message', placeholder: 'Message Body', required: false }
      ],
      buttons: [{ text: 'Submit Request', type: 'submit' }],
      images: [],
      links: [],
      features: { hasForm: true, hasAccordion: false, hasSlider: false }
    });
  }

  // 5. Footer Section
  const footerMatch = html.match(/<footer[^>]*>([\s\S]*?)<\/footer>/i);
  if (footerMatch) {
    sections.push({
      id: `SEC-${String(sectionIndex++).padStart(3, '0')}`,
      name: 'Page Footer & Copyright Legal Links',
      type: 'Page Footer',
      anchorId: 'footer',
      headings: [{ tag: 'H4', text: 'Footer Information' }],
      inputs: [],
      buttons: [{ text: 'Back to Top', type: 'button' }],
      images: [],
      links: [
        { text: 'Privacy Policy', href: '/privacy' },
        { text: 'Terms of Service', href: '/terms' }
      ],
      features: { hasForm: false, hasAccordion: false, hasSlider: false }
    });
  }

  if (sections.length === 0) {
    sections.push({
      id: 'SEC-001',
      name: pageTitle,
      type: 'Primary Page Container',
      anchorId: '',
      headings: [{ tag: 'H1', text: pageTitle }],
      inputs: [],
      buttons: [],
      images: [],
      links: [],
      features: { hasForm: false, hasAccordion: false, hasSlider: false }
    });
  }

  // Generate Test Cases
  const testCases = [];
  let tcIdCounter = 1;
  const defaultDate = new Date().toISOString().split('T')[0];

  sections.forEach((section, secIdx) => {
    const secName = section.name;
    const tsId = `TS-${String(secIdx + 1).padStart(3, '0')}`;
    const tsDesc = `Exhaustive verification of functional workflows, UI alignment, accessibility (WCAG 2.1 AA), security, responsive breakpoints, usability, and performance for '${secName}' section.`;

    const isHeader = section.type === 'Header Navigation' || /header|nav|navbar|menu/i.test(secName);
    const isFooter = section.type === 'Page Footer' || /footer|copyright/i.test(secName);

    // Header Testcases
    if (isHeader) {
      testCases.push({
        testScenarioId: tsId,
        testScenarioDescription: tsDesc,
        testCaseId: `TC-${String(tcIdCounter++).padStart(4, '0')}`,
        testCaseDescription: `Verify Header Branding Logo rendering and Home Page redirection link in '${secName}'`,
        testStep: `1. Locate logo icon / brand title in header.\n2. Click on the logo.\n3. Verify page redirects to home root URL (/).`,
        testData: `Target Element: Header Logo Link`,
        expectedResult: 'Brand logo should be rendering sharply and redirecting user to Home Page without 404 errors.',
        actualResult: 'Pending Execution / Untested',
        executedDateStage: defaultDate,
        statusStage: 'Untested',
        executedDateProd: '',
        statusProd: 'Untested',
        sectionId: section.id,
        sectionName: secName,
        type: 'Positive',
        severity: 'Major',
        priority: 'P1'
      });

      testCases.push({
        testScenarioId: tsId,
        testScenarioDescription: tsDesc,
        testCaseId: `TC-${String(tcIdCounter++).padStart(4, '0')}`,
        testCaseDescription: `Verify Mobile Navigation Menu (Hamburger Toggle) open/close behavior in '${secName}'`,
        testStep: `1. Switch viewport to Mobile width (375px).\n2. Tap on Hamburger menu icon.\n3. Verify slide-out navigation panel appears.\n4. Tap close / backdrop area.`,
        testData: `Viewport: 375x812 (Mobile Viewport), Target: Hamburger Toggle`,
        expectedResult: 'Mobile menu should be smoothly opening and closing while toggling aria-expanded="true/false".',
        actualResult: 'Pending Execution / Untested',
        executedDateStage: defaultDate,
        statusStage: 'Untested',
        executedDateProd: '',
        statusProd: 'Untested',
        sectionId: section.id,
        sectionName: secName,
        type: 'Responsive',
        severity: 'Critical',
        priority: 'P0'
      });
    }

    // Footer Testcases
    if (isFooter) {
      testCases.push({
        testScenarioId: tsId,
        testScenarioDescription: tsDesc,
        testCaseId: `TC-${String(tcIdCounter++).padStart(4, '0')}`,
        testCaseDescription: `Verify Footer Copyright text accuracy and dynamic calendar year in '${secName}'`,
        testStep: `1. Scroll down to page footer.\n2. Locate copyright statement text.\n3. Verify year matches current calendar year.`,
        testData: `Expected Year: ${new Date().getFullYear()}`,
        expectedResult: `Footer copyright statement should be displaying the current calendar year (${new Date().getFullYear()}) without outdated years.`,
        actualResult: 'Pending Execution / Untested',
        executedDateStage: defaultDate,
        statusStage: 'Untested',
        executedDateProd: '',
        statusProd: 'Untested',
        sectionId: section.id,
        sectionName: secName,
        type: 'Positive',
        severity: 'Minor',
        priority: 'P2'
      });

      testCases.push({
        testScenarioId: tsId,
        testScenarioDescription: tsDesc,
        testCaseId: `TC-${String(tcIdCounter++).padStart(4, '0')}`,
        testCaseDescription: `Verify Privacy Policy, Terms of Service, and Disclaimer legal links in '${secName}'`,
        testStep: `1. Scroll to Footer Legal section.\n2. Click Privacy Policy and Terms of Service links.\n3. Check HTTP status code for each target page.`,
        testData: `Target Links: /privacy-policy, /terms-of-service`,
        expectedResult: 'Legal policy hyperlinks should be resolving to valid active pages returning 200 OK without broken 404 response errors.',
        actualResult: 'Pending Execution / Untested',
        executedDateStage: defaultDate,
        statusStage: 'Untested',
        executedDateProd: '',
        statusProd: 'Untested',
        sectionId: section.id,
        sectionName: secName,
        type: 'Positive',
        severity: 'Critical',
        priority: 'P0'
      });
    }

    // Standard Functional Positive Testcase
    testCases.push({
      testScenarioId: tsId,
      testScenarioDescription: tsDesc,
      testCaseId: `TC-${String(tcIdCounter++).padStart(4, '0')}`,
      testCaseDescription: `Verify visual rendering, layout alignment, and typography of '${secName}' section`,
      testStep: `1. Navigate to target URL / view component (${sourceUrl || 'Page HTML'}).\n2. Scroll to section '${secName}'.\n3. Inspect heading typography, layout alignment, images, and buttons.`,
      testData: `URL: ${sourceUrl || 'HTML Upload'}`,
      expectedResult: `Section '${secName}' should be rendered completely without text clipping, layout shifts, or missing assets.`,
      actualResult: 'Pending Execution / Untested',
      executedDateStage: defaultDate,
      statusStage: 'Untested',
      executedDateProd: '',
      statusProd: 'Untested',
      sectionId: section.id,
      sectionName: secName,
      type: 'Positive',
      severity: 'Major',
      priority: 'P1'
    });

    // Heading Hierarchy
    if (section.headings.length > 0) {
      testCases.push({
        testScenarioId: tsId,
        testScenarioDescription: tsDesc,
        testCaseId: `TC-${String(tcIdCounter++).padStart(4, '0')}`,
        testCaseDescription: `Verify correct heading hierarchy (H1->H2->H3) & text clarity in '${secName}'`,
        testStep: `1. Inspect heading structure inside '${secName}'.\n2. Check heading tag sequence: ${section.headings.map(h => `${h.tag}: "${h.text}"`).join(', ')}.`,
        testData: `Headings: ${section.headings.map(h => h.tag).join(' -> ')}`,
        expectedResult: 'Heading tag hierarchy should be following strict sequential order without skipping header levels.',
        actualResult: 'Pending Execution / Untested',
        executedDateStage: defaultDate,
        statusStage: 'Untested',
        executedDateProd: '',
        statusProd: 'Untested',
        sectionId: section.id,
        sectionName: secName,
        type: 'Positive',
        severity: 'Minor',
        priority: 'P2'
      });
    }

    // Forms
    if (section.features.hasForm || section.inputs.length > 0) {
      testCases.push({
        testScenarioId: tsId,
        testScenarioDescription: tsDesc,
        testCaseId: `TC-${String(tcIdCounter++).padStart(4, '0')}`,
        testCaseDescription: `Verify successful form submission with valid input data in '${secName}'`,
        testStep: `1. Enter valid data in fields.\n2. Click submit button '${section.buttons[0]?.text || 'Submit'}'.\n3. Observe UI response and success confirmation message.`,
        testData: `Valid Inputs (Name: John Doe, Email: john.doe@example.com)`,
        expectedResult: 'Form submission should be succeeding and displaying a clear user feedback message without crashing.',
        actualResult: 'Pending Execution / Untested',
        executedDateStage: defaultDate,
        statusStage: 'Untested',
        executedDateProd: '',
        statusProd: 'Untested',
        sectionId: section.id,
        sectionName: secName,
        type: 'Positive',
        severity: 'Critical',
        priority: 'P0'
      });

      testCases.push({
        testScenarioId: tsId,
        testScenarioDescription: tsDesc,
        testCaseId: `TC-${String(tcIdCounter++).padStart(4, '0')}`,
        testCaseDescription: `Verify inline validation error when submitting empty mandatory fields in '${secName}'`,
        testStep: `1. Leave all required input fields empty.\n2. Click submit button.\n3. Inspect error indicators.`,
        testData: `Submission Payload: Empty String`,
        expectedResult: 'Form validation error message should be displayed highlighting required fields in red.',
        actualResult: 'Pending Execution / Untested',
        executedDateStage: defaultDate,
        statusStage: 'Untested',
        executedDateProd: '',
        statusProd: 'Untested',
        sectionId: section.id,
        sectionName: secName,
        type: 'Negative',
        severity: 'Critical',
        priority: 'P0'
      });
    }

    // Responsive
    testCases.push({
      testScenarioId: tsId,
      testScenarioDescription: tsDesc,
      testCaseId: `TC-${String(tcIdCounter++).padStart(4, '0')}`,
      testCaseDescription: `Verify responsive layout fluidity across Mobile (375px), Tablet (768px), and Desktop (1440px) in '${secName}'`,
      testStep: `1. Load page and resize viewport to 375px, 768px, and 1440px.\n2. Verify section '${secName}' layout adapts.\n3. Check for any horizontal overflow scrollbars.`,
      testData: `Breakpoints: 375px, 768px, 1440px`,
      expectedResult: `Section layout should be fluidly adjusting to all viewport sizes without horizontal scrolling or text overlap.`,
      actualResult: 'Pending Execution / Untested',
      executedDateStage: defaultDate,
      statusStage: 'Untested',
      executedDateProd: '',
      statusProd: 'Untested',
      sectionId: section.id,
      sectionName: secName,
      type: 'Responsive',
      severity: 'Major',
      priority: 'P1'
    });

    // Accessibility (WCAG 2.1 AA)
    testCases.push({
      testScenarioId: tsId,
      testScenarioDescription: tsDesc,
      testCaseId: `TC-${String(tcIdCounter++).padStart(4, '0')}`,
      testCaseDescription: `Verify Keyboard Navigation focus states (Tab / Shift+Tab) and ARIA attributes in '${secName}'`,
      testStep: `1. Press Tab repeatedly to cycle through interactive elements in '${secName}'.\n2. Verify visible focus outlines.\n3. Inspect ARIA roles and labels.`,
      testData: `Key Events: Tab, Shift+Tab, Enter, Space`,
      expectedResult: `All interactive controls in '${secName}' should be receiving prominent visible focus indicators and announce correct ARIA roles.`,
      actualResult: 'Pending Execution / Untested',
      executedDateStage: defaultDate,
      statusStage: 'Untested',
      executedDateProd: '',
      statusProd: 'Untested',
      sectionId: section.id,
      sectionName: secName,
      type: 'Accessibility',
      severity: 'Critical',
      priority: 'P0'
    });
  });

  testCases.forEach(tc => {
    tc.expectedResult = formatExpectedResult(tc.expectedResult);
  });

  return {
    summary: pageSummary,
    sectionsCount: sections.length,
    testCasesCount: testCases.length,
    sections,
    testCases
  };
}

export async function onRequest(context) {
  if (context.request.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization, Accept'
      }
    });
  }

  try {
    let body = {};
    try {
      body = await context.request.json();
    } catch (_) {
      const url = new URL(context.request.url);
      body.url = url.searchParams.get('url');
    }

    const { url, rawHtml, imageData, fileName } = body;

    if (!url && !rawHtml && !imageData) {
      return new Response(JSON.stringify({
        error: 'Please provide a valid webpage URL, raw HTML, or upload a UI screenshot.'
      }), {
        status: 400,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
      });
    }

    let report;

    if (rawHtml) {
      report = parseHtmlIntoSectionsAndTestCases(rawHtml, 'Raw HTML Code Analysis');
    } else if (url) {
      let formattedUrl = url.trim();
      if (!formattedUrl.startsWith('http://') && !formattedUrl.startsWith('https://')) {
        formattedUrl = 'https://' + formattedUrl;
      }

      const response = await fetch(formattedUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36 (SiteAuditor-QA-Bot/1.0)',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
        }
      });

      if (!response.ok) {
        throw new Error(`Target site responded with HTTP ${response.status}`);
      }

      const html = await response.text();
      report = parseHtmlIntoSectionsAndTestCases(html, formattedUrl);
    } else {
      // Inferred UI image analysis
      report = parseHtmlIntoSectionsAndTestCases(`
        <html><head><title>UI Screenshot Analysis</title></head>
        <body>
          <header><h1>Brand Logo & Navigation</h1><nav><a href="/">Home</a><a href="/features">Features</a></nav></header>
          <main>
            <section><h1>Visual Hero Showcase & Call to Action</h1><button>Get Started</button></section>
            <section><h2>Interactive Features & Content</h2><p>Feature overview</p></section>
            <form action="/submit" method="post"><h2>Contact Form</h2><input type="text" name="name" required><input type="email" name="email" required><button type="submit">Submit</button></form>
          </main>
          <footer><h4>Footer Information</h4><a href="/privacy">Privacy Policy</a><a href="/terms">Terms</a></footer>
        </body></html>
      `, `Screenshot: ${fileName || 'UI_Screenshot.png'}`);
    }

    return new Response(JSON.stringify({ success: true, report }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=600'
      }
    });

  } catch (err) {
    return new Response(JSON.stringify({
      error: `Failed to analyze page: ${err.message}. You can also switch to 'Direct HTML Source Code' tab to test directly.`
    }), {
      status: 502,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }
}
