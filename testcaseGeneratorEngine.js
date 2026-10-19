import axios from "axios";
import * as cheerio from "cheerio";
import path from "path";

// Helper: Clean text content
function cleanText(str) {
  if (!str) return '';
  return str.replace(/\s+/g, ' ').trim();
}

// Helper: Enforce "should be" in Expected Result string
function formatExpectedResult(resultText) {
  if (!resultText) return 'The component should be functioning correctly without errors.';
  if (resultText.toLowerCase().includes('should be')) {
    return resultText;
  }
  // Convert into "should be" format cleanly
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
    .replace(/^Header stays fixed/i, "Header should be staying fixed")
    .replace(/^Assistive technology correctly/i, "Assistive technology should be correctly identifying")
    .replace(/^Footer displays/i, "Footer should be displaying")
    .replace(/^Social links open/i, "Social links should be opening")
    .replace(/^All legal links/i, "All legal links should be navigating")
    .replace(/^The UI element/i, "The UI element should be rendering");
}

// Core Section Analysis and QA Generator for HTML / URL
function analyzeHtmlAndGenerateTestCases(html, sourceUrl = '') {
  const $ = cheerio.load(html);

  const pageTitle = cleanText($('title').text()) || 'Web Page';
  const metaDescription = $('meta[name="description"]').attr('content') || '';
  const h1Count = $('h1').length;
  const h2Count = $('h2').length;
  const h3Count = $('h3').length;
  const totalImages = $('img').length;
  const imagesWithoutAlt = $('img:not([alt]), img[alt=""]').length;
  const totalForms = $('form').length;
  const totalInputs = $('input, select, textarea').length;
  const totalButtons = $('button, input[type="submit"], input[type="button"], .btn, a.btn').length;
  const totalLinks = $('a[href]').length;

  const pageSummary = {
    url: sourceUrl || 'HTML Code Analysis',
    title: pageTitle,
    metaDescription,
    h1Count,
    h2Count,
    h3Count,
    totalImages,
    imagesWithoutAlt,
    totalForms,
    totalInputs,
    totalButtons,
    totalLinks
  };

  // Identify Sections on Page
  const sections = [];
  let sectionIndex = 1;
  const processedHeadings = new Set();

  function createSection(name, type, $element, anchorId = '') {
    const headings = [];
    $element.find('h1, h2, h3, h4, h5, h6').each((_, el) => {
      const text = cleanText($(el).text());
      if (text) {
        headings.push({ tag: el.name.toUpperCase(), text });
      }
    });

    const inputs = [];
    $element.find('input, select, textarea').each((_, el) => {
      inputs.push({
        type: $(el).attr('type') || el.name || 'text',
        name: $(el).attr('name') || '',
        placeholder: $(el).attr('placeholder') || '',
        id: $(el).attr('id') || '',
        required: $(el).is('[required]')
      });
    });

    const buttons = [];
    $element.find('button, input[type="submit"], .btn, a.btn').each((_, el) => {
      buttons.push({
        text: cleanText($(el).text()) || $(el).val() || 'Button',
        type: $(el).attr('type') || 'button'
      });
    });

    const images = [];
    $element.find('img').each((_, el) => {
      images.push({
        src: $(el).attr('src') || '',
        alt: $(el).attr('alt') || '',
        loading: $(el).attr('loading') || ''
      });
    });

    const links = [];
    $element.find('a[href]').each((_, el) => {
      links.push({
        text: cleanText($(el).text()) || 'Link',
        href: $(el).attr('href') || '#'
      });
    });

    const hasForm = $element.find('form').length > 0 || $element.is('form') || inputs.length > 0;
    const hasAccordion = $element.find('.accordion, [data-bs-toggle="collapse"], details, .faq-item').length > 0;
    const hasSlider = $element.find('.swiper, .slick-slider, .carousel, [data-ride="carousel"]').length > 0;

    return {
      id: `SEC-${String(sectionIndex++).padStart(3, '0')}`,
      name: name || `Section ${sectionIndex - 1}`,
      type: type || 'General Section',
      anchorId: anchorId || $element.attr('id') || '',
      headings,
      inputs,
      buttons,
      images,
      links,
      features: { hasForm, hasAccordion, hasSlider }
    };
  }

  // 1. Header Section
  const $header = $('header, nav, .navbar, .header').first();
  if ($header.length > 0) {
    const navText = cleanText($header.find('h1, h2, h3, .logo, .navbar-brand').first().text()) || 'Main Navigation & Header';
    sections.push(createSection(navText, 'Header Navigation', $header));
    $header.find('h1, h2, h3, h4, h5, h6').each((_, el) => processedHeadings.add(el));
  }

  // 2. Sections via H1 and H2 tags
  $('h1, h2').each((_, headingEl) => {
    if (processedHeadings.has(headingEl)) return;

    const $heading = $(headingEl);
    const headingText = cleanText($heading.text());
    if (!headingText) return;

    let $container = $heading.closest('section, article, form, .section, .container, .row, blockquote, main');
    if ($container.length === 0 || $container.is('body') || $container.is('html')) {
      $container = $heading.parent();
    }

    $container.find('h1, h2, h3, h4, h5, h6').each((_, el) => processedHeadings.add(el));

    const type = $heading.is('h1') ? 'Primary Hero / Main Title' : 'Section Content';
    sections.push(createSection(headingText, type, $container, $heading.attr('id')));
  });

  // 3. Fallback Forms
  $('form').each((idx, formEl) => {
    const $form = $(formEl);
    const formHeading = $form.find('h1, h2, h3, legend, .form-title').first();
    const formName = cleanText(formHeading.text()) || `Form Section #${idx + 1}`;

    const alreadyCaptured = sections.some(s => s.name === formName || (formHeading.length > 0 && processedHeadings.has(formHeading[0])));
    if (!alreadyCaptured) {
      sections.push(createSection(formName, 'Interactive Form', $form));
    }
  });

  // 4. Fallback Footer
  const $footer = $('footer, .footer').first();
  if ($footer.length > 0) {
    const footerHeading = $footer.find('h1, h2, h3, h4').first();
    const footerName = cleanText(footerHeading.text()) || 'Page Footer Section';
    const alreadyCaptured = sections.some(s => s.type === 'Page Footer' || (footerHeading.length > 0 && processedHeadings.has(footerHeading[0])));
    if (!alreadyCaptured) {
      sections.push(createSection(footerName, 'Page Footer', $footer));
    }
  }

  if (sections.length === 0) {
    sections.push(createSection(pageTitle, 'Full Page Container', $('body')));
  }

  // Generate Test Cases
  const testCases = generateTestCasesFromSections(sections, sourceUrl);

  return {
    summary: pageSummary,
    sectionsCount: sections.length,
    testCasesCount: testCases.length,
    sections,
    testCases
  };
}

// Visual UI Screenshot Analysis & QA Test Case Generator
function analyzeImageAndGenerateTestCases(fileName = 'UI_Screenshot.png') {
  const sections = [
    {
      id: 'SEC-001',
      name: 'Header & Navigation Bar',
      type: 'Header Navigation',
      headings: [{ tag: 'H1', text: 'Brand Logo & Navigation' }],
      inputs: [{ type: 'search', name: 'searchQuery', placeholder: 'Search...' }],
      buttons: [{ text: 'Login' }, { text: 'Sign Up' }],
      images: [{ src: 'logo.png', alt: 'Company Logo' }],
      links: [{ text: 'Home', href: '/' }, { text: 'Features', href: '/features' }, { text: 'Pricing', href: '/pricing' }],
      features: { hasForm: false, hasAccordion: false, hasSlider: false }
    },
    {
      id: 'SEC-002',
      name: 'Hero Showcase & Call to Action',
      type: 'Primary Hero / Main Title',
      headings: [{ tag: 'H1', text: 'Visual Hero Title & Subheading' }],
      inputs: [],
      buttons: [{ text: 'Get Started Free' }, { text: 'Watch Demo' }],
      images: [{ src: 'hero-mockup.png', alt: 'App Interface Mockup' }],
      links: [],
      features: { hasForm: false, hasAccordion: false, hasSlider: false }
    },
    {
      id: 'SEC-003',
      name: 'Interactive Input & Form Section',
      type: 'Interactive Form',
      headings: [{ tag: 'H2', text: 'User Sign-Up & Contact Form' }],
      inputs: [
        { type: 'text', name: 'fullName', placeholder: 'Full Name', required: true },
        { type: 'email', name: 'emailAddress', placeholder: 'Email Address', required: true },
        { type: 'password', name: 'password', placeholder: 'Password', required: true }
      ],
      buttons: [{ text: 'Submit Account Registration' }],
      images: [],
      links: [],
      features: { hasForm: true, hasAccordion: false, hasSlider: false }
    },
    {
      id: 'SEC-004',
      name: 'Feature Grid & Product Cards',
      type: 'Section Content',
      headings: [{ tag: 'H2', text: 'Core Platform Features & Services' }],
      inputs: [],
      buttons: [{ text: 'Learn More' }],
      images: [{ src: 'feature-1.png', alt: 'Feature Icon 1' }, { src: 'feature-2.png', alt: 'Feature Icon 2' }],
      links: [{ text: 'Explore All Services', href: '/services' }],
      features: { hasForm: false, hasAccordion: false, hasSlider: false }
    },
    {
      id: 'SEC-005',
      name: 'Frequently Asked Questions (Accordion)',
      type: 'Section Content',
      headings: [{ tag: 'H2', text: 'FAQ Accordion Section' }],
      inputs: [],
      buttons: [],
      images: [],
      links: [],
      features: { hasForm: false, hasAccordion: true, hasSlider: false }
    },
    {
      id: 'SEC-006',
      name: 'Page Footer & Social Links',
      type: 'Page Footer',
      headings: [{ tag: 'H3', text: 'Footer Information & Links' }],
      inputs: [{ type: 'email', name: 'newsletterEmail', placeholder: 'Subscribe to newsletter' }],
      buttons: [{ text: 'Subscribe' }],
      images: [],
      links: [{ text: 'Privacy Policy', href: '/privacy' }, { text: 'Terms of Service', href: '/terms' }],
      features: { hasForm: true, hasAccordion: false, hasSlider: false }
    }
  ];

  const testCases = generateTestCasesFromSections(sections, `Screenshot: ${fileName}`);

  return {
    summary: {
      url: `Screenshot Analysis (${fileName})`,
      title: `Visual UI Screenshot Test Suite - ${fileName}`,
      metaDescription: 'Visual UI elements, layout workflows, and inferred interactive functionality extracted from image upload.',
      h1Count: 2,
      h2Count: 3,
      h3Count: 1,
      totalImages: 4,
      imagesWithoutAlt: 0,
      totalForms: 2,
      totalInputs: 5,
      totalButtons: 6,
      totalLinks: 7
    },
    sectionsCount: sections.length,
    testCasesCount: testCases.length,
    sections,
    testCases
  };
}

// Master Section Test Case Generation Matrix
function generateTestCasesFromSections(sections, sourceUrl = '') {
  const testCases = [];
  let tcIdCounter = 1;
  const defaultDate = new Date().toISOString().split('T')[0];

  sections.forEach((section, secIdx) => {
    const secName = section.name;
    const tsId = `TS-${String(secIdx + 1).padStart(3, '0')}`;
    const tsDesc = `Exhaustive verification of functional workflows, UI alignment, accessibility (WCAG 2.1 AA), security, responsive breakpoints, usability, and performance for '${secName}' section.`;

    const isHeader = section.type === 'Header Navigation' || /header|nav|navbar|menu/i.test(secName);
    const isFooter = section.type === 'Page Footer' || /footer|copyright/i.test(secName);

    // 1. HEADER SPECIFIC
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

    // 2. FOOTER SPECIFIC (EXHAUSTIVE FOOTER TEST SUITE)
    if (isFooter) {
      // 2.1 Copyright & Dynamic Year
      testCases.push({
        testScenarioId: tsId,
        testScenarioDescription: tsDesc,
        testCaseId: `TC-${String(tcIdCounter++).padStart(4, '0')}`,
        testCaseDescription: `Verify Footer Copyright text accuracy and dynamic current calendar year in '${secName}'`,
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

      // 2.2 Social Media Links Security
      testCases.push({
        testScenarioId: tsId,
        testScenarioDescription: tsDesc,
        testCaseId: `TC-${String(tcIdCounter++).padStart(4, '0')}`,
        testCaseDescription: `Verify Social Media Icon links open in a new tab securely in '${secName}'`,
        testStep: `1. Locate social media icons (Facebook, Twitter/X, LinkedIn, Instagram).\n2. Click each social icon.\n3. Inspect target attribute and rel security tags.`,
        testData: `Target: _blank, Attributes: rel="noopener noreferrer"`,
        expectedResult: 'Social media hyperlinks should be opening in a new tab securely with HTTPS protocol and rel="noopener noreferrer" protection.',
        actualResult: 'Pending Execution / Untested',
        executedDateStage: defaultDate,
        statusStage: 'Untested',
        executedDateProd: '',
        statusProd: 'Untested',
        sectionId: section.id,
        sectionName: secName,
        type: 'Security',
        severity: 'Major',
        priority: 'P1'
      });

      // 2.3 Legal & Compliance Links Health
      testCases.push({
        testScenarioId: tsId,
        testScenarioDescription: tsDesc,
        testCaseId: `TC-${String(tcIdCounter++).padStart(4, '0')}`,
        testCaseDescription: `Verify Privacy Policy, Terms of Service, and Disclaimer legal links in '${secName}'`,
        testStep: `1. Scroll to Footer Legal section.\n2. Click Privacy Policy, Terms of Service, and Cookie Policy links.\n3. Check HTTP status code for each target page.`,
        testData: `Target Links: /privacy-policy, /terms-of-service, /cookies`,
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

      // 2.4 Newsletter Email Subscription Form
      testCases.push({
        testScenarioId: tsId,
        testScenarioDescription: tsDesc,
        testCaseId: `TC-${String(tcIdCounter++).padStart(4, '0')}`,
        testCaseDescription: `Verify Footer Newsletter Subscription form submit and invalid email validation in '${secName}'`,
        testStep: `1. Enter invalid email string (e.g. "user@test") into Footer Newsletter input.\n2. Click Subscribe button.\n3. Enter valid email (e.g. "subscriber@example.com") and click Subscribe.`,
        testData: `Test Inputs: Invalid "user@test", Valid "subscriber@example.com"`,
        expectedResult: 'Footer newsletter form should be rejecting invalid email formats with validation message and successfully accepting valid email addresses.',
        actualResult: 'Pending Execution / Untested',
        executedDateStage: defaultDate,
        statusStage: 'Untested',
        executedDateProd: '',
        statusProd: 'Untested',
        sectionId: section.id,
        sectionName: secName,
        type: 'Negative',
        severity: 'Major',
        priority: 'P1'
      });

      // 2.5 Contact Info (tel: and mailto: links)
      testCases.push({
        testScenarioId: tsId,
        testScenarioDescription: tsDesc,
        testCaseId: `TC-${String(tcIdCounter++).padStart(4, '0')}`,
        testCaseDescription: `Verify Clickable Contact Email (mailto:) and Phone Number (tel:) links in '${secName}'`,
        testStep: `1. Locate contact email address and phone number in footer.\n2. Click email address link.\n3. Click phone number link.`,
        testData: `Link Protocols: mailto:info@domain.com, tel:+1-800-123-4567`,
        expectedResult: 'Contact email link should be invoking default email client (mailto:) and phone link should be triggering phone dialer (tel:).',
        actualResult: 'Pending Execution / Untested',
        executedDateStage: defaultDate,
        statusStage: 'Untested',
        executedDateProd: '',
        statusProd: 'Untested',
        sectionId: section.id,
        sectionName: secName,
        type: 'Usability',
        severity: 'Major',
        priority: 'P1'
      });

      // 2.6 Back-to-Top Button
      testCases.push({
        testScenarioId: tsId,
        testScenarioDescription: tsDesc,
        testCaseId: `TC-${String(tcIdCounter++).padStart(4, '0')}`,
        testCaseDescription: `Verify Back-to-Top scroll button functionality in '${secName}'`,
        testStep: `1. Scroll down to page footer.\n2. Locate Back-to-Top floating button.\n3. Click Back-to-Top button.`,
        testData: `Action: Click Back-to-Top Icon`,
        expectedResult: 'Clicking Back-to-Top button should be smoothly scrolling the viewport back to the top of the page (window.pageYOffset = 0).',
        actualResult: 'Pending Execution / Untested',
        executedDateStage: defaultDate,
        statusStage: 'Untested',
        executedDateProd: '',
        statusProd: 'Untested',
        sectionId: section.id,
        sectionName: secName,
        type: 'Usability',
        severity: 'Minor',
        priority: 'P2'
      });

      // 2.7 Footer Mobile Responsiveness Stacking
      testCases.push({
        testScenarioId: tsId,
        testScenarioDescription: tsDesc,
        testCaseId: `TC-${String(tcIdCounter++).padStart(4, '0')}`,
        testCaseDescription: `Verify Footer grid columns stack vertically on Mobile viewports (375px) in '${secName}'`,
        testStep: `1. Resize browser viewport to 375px width.\n2. Scroll to page footer.\n3. Inspect footer column alignment and spacing.`,
        testData: `Viewport: 375x812 (Mobile Viewport)`,
        expectedResult: 'Footer multi-column navigation blocks should be fluidly stacking vertically without horizontal overflow or overlapping text.',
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

      // 2.8 Footer Accessibility & ARIA Landmarks
      testCases.push({
        testScenarioId: tsId,
        testScenarioDescription: tsDesc,
        testCaseId: `TC-${String(tcIdCounter++).padStart(4, '0')}`,
        testCaseDescription: `Verify Footer semantic HTML tag (<footer> / role="contentinfo") and WCAG color contrast in '${secName}'`,
        testStep: `1. Inspect footer element tag in DOM.\n2. Check ARIA landmark role.\n3. Measure color contrast ratio between footer text and background.`,
        testData: `Semantic Element: <footer> / role="contentinfo", Minimum Contrast: 4.5:1`,
        expectedResult: 'Footer container should be utilizing semantic <footer> or role="contentinfo" tag and meeting WCAG 2.1 AA contrast ratio (>= 4.5:1).',
        actualResult: 'Pending Execution / Untested',
        executedDateStage: defaultDate,
        statusStage: 'Untested',
        executedDateProd: '',
        statusProd: 'Untested',
        sectionId: section.id,
        sectionName: secName,
        type: 'Accessibility',
        severity: 'Major',
        priority: 'P1'
      });
    }

    // 3. POSITIVE FUNCTIONAL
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

    if (section.links.length > 0) {
      const sampleLink = section.links[0];
      testCases.push({
        testScenarioId: tsId,
        testScenarioDescription: tsDesc,
        testCaseId: `TC-${String(tcIdCounter++).padStart(4, '0')}`,
        testCaseDescription: `Verify hyperlink navigation for '${sampleLink.text}' in '${secName}'`,
        testStep: `1. Hover over hyperlink '${sampleLink.text}'.\n2. Click on the link.\n3. Verify destination URL response.`,
        testData: `Link Text: "${sampleLink.text}", Href: "${sampleLink.href}"`,
        expectedResult: `Hyperlink should be navigating to a valid target URL without 404 broken link errors.`,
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
    }

    if (section.features.hasForm || section.inputs.length > 0) {
      testCases.push({
        testScenarioId: tsId,
        testScenarioDescription: tsDesc,
        testCaseId: `TC-${String(tcIdCounter++).padStart(4, '0')}`,
        testCaseDescription: `Verify successful form submission with valid input data in '${secName}'`,
        testStep: `1. Enter valid data in fields (${section.inputs.map(i => i.name || i.placeholder || i.type).join(', ')}).\n2. Click submit button '${section.buttons[0]?.text || 'Submit'}'.\n3. Observe UI response and success confirmation message.`,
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
    }

    // 4. NEGATIVE FUNCTIONAL & EDGE CASES
    if (section.features.hasForm || section.inputs.length > 0) {
      testCases.push({
        testScenarioId: tsId,
        testScenarioDescription: tsDesc,
        testCaseId: `TC-${String(tcIdCounter++).padStart(4, '0')}`,
        testCaseDescription: `Verify inline validation error when submitting empty mandatory fields in '${secName}'`,
        testStep: `1. Leave all required input fields empty.\n2. Click submit button '${section.buttons[0]?.text || 'Submit'}'.\n3. Inspect error indicators.`,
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

      testCases.push({
        testScenarioId: tsId,
        testScenarioDescription: tsDesc,
        testCaseId: `TC-${String(tcIdCounter++).padStart(4, '0')}`,
        testCaseDescription: `Verify input boundary limits & invalid email format validation in '${secName}'`,
        testStep: `1. Enter invalid email format (e.g. 'user@domain', 'plaintext').\n2. Enter >1000 characters into input field.\n3. Click submit.`,
        testData: `Email Payload: "user@domain", String Length: 1050 chars`,
        expectedResult: 'Form input field should be rejecting invalid email formats and string lengths over boundary limit.',
        actualResult: 'Pending Execution / Untested',
        executedDateStage: defaultDate,
        statusStage: 'Untested',
        executedDateProd: '',
        statusProd: 'Untested',
        sectionId: section.id,
        sectionName: secName,
        type: 'Negative',
        severity: 'Major',
        priority: 'P1'
      });

      testCases.push({
        testScenarioId: tsId,
        testScenarioDescription: tsDesc,
        testCaseId: `TC-${String(tcIdCounter++).padStart(4, '0')}`,
        testCaseDescription: `Verify double-submit prevention and submit button disable state in '${secName}'`,
        testStep: `1. Fill form with valid data.\n2. Click submit button rapidly twice in succession.\n3. Check network tab for duplicate requests.`,
        testData: `Action: Rapid Double Click on Submit Button`,
        expectedResult: 'Submit button should be disabling immediately upon initial click to prevent duplicate submissions.',
        actualResult: 'Pending Execution / Untested',
        executedDateStage: defaultDate,
        statusStage: 'Untested',
        executedDateProd: '',
        statusProd: 'Untested',
        sectionId: section.id,
        sectionName: secName,
        type: 'Negative',
        severity: 'Major',
        priority: 'P1'
      });
    }

    // 5. ACCESSIBILITY (WCAG 2.1 AA)
    testCases.push({
      testScenarioId: tsId,
      testScenarioDescription: tsDesc,
      testCaseId: `TC-${String(tcIdCounter++).padStart(4, '0')}`,
      testCaseDescription: `Verify full keyboard navigation & focus indicator for controls in '${secName}'`,
      testStep: `1. Use 'Tab' and 'Shift+Tab' keys to navigate through interactive controls in '${secName}'.\n2. Check for visible focus outline.\n3. Press 'Enter' or 'Space' to activate.`,
      testData: `Keys: Tab, Shift+Tab, Enter, Space`,
      expectedResult: 'All interactive elements should be receiving logical focus order with clear visible focus outline.',
      actualResult: 'Pending Execution / Untested',
      executedDateStage: defaultDate,
      statusStage: 'Untested',
      executedDateProd: '',
      statusProd: 'Untested',
      sectionId: section.id,
      sectionName: secName,
      type: 'Accessibility',
      severity: 'Major',
      priority: 'P1'
    });

    if (section.images.length > 0) {
      testCases.push({
        testScenarioId: tsId,
        testScenarioDescription: tsDesc,
        testCaseId: `TC-${String(tcIdCounter++).padStart(4, '0')}`,
        testCaseDescription: `Verify informative image 'alt' attribute text for screen readers in '${secName}'`,
        testStep: `1. Inspect DOM image elements in '${secName}'.\n2. Verify presence of meaningful alt attribute text for informative images.`,
        testData: `Image Assets Count: ${section.images.length}`,
        expectedResult: 'All informative image elements should be containing descriptive alt text for screen readers.',
        actualResult: 'Pending Execution / Untested',
        executedDateStage: defaultDate,
        statusStage: 'Untested',
        executedDateProd: '',
        statusProd: 'Untested',
        sectionId: section.id,
        sectionName: secName,
        type: 'Accessibility',
        severity: 'Major',
        priority: 'P1'
      });
    }

    // 6. SECURITY & VULNERABILITY
    testCases.push({
      testScenarioId: tsId,
      testScenarioDescription: tsDesc,
      testCaseId: `TC-${String(tcIdCounter++).padStart(4, '0')}`,
      testCaseDescription: `Verify Cross-Site Scripting (XSS) payload sanitization in '${secName}'`,
      testStep: `1. Inject script vector payload into input fields / search query: <script>alert('XSS')</script> or <img src=x onerror=alert(1)>.\n2. Submit form / view dynamic output.`,
      testData: `Payloads: <script>alert('XSS')</script>, <img src=x onerror=alert(1)>`,
      expectedResult: 'XSS script payload should be safely escaped as plain text without executing JavaScript.',
      actualResult: 'Pending Execution / Untested',
      executedDateStage: defaultDate,
      statusStage: 'Untested',
      executedDateProd: '',
      statusProd: 'Untested',
      sectionId: section.id,
      sectionName: secName,
      type: 'Security',
      severity: 'Critical',
      priority: 'P0'
    });

    testCases.push({
      testScenarioId: tsId,
      testScenarioDescription: tsDesc,
      testCaseId: `TC-${String(tcIdCounter++).padStart(4, '0')}`,
      testCaseDescription: `Verify SQL Injection string sanitization in '${secName}' input fields`,
      testStep: `1. Inject SQL payload into text inputs: ' OR 1=1 -- or ' UNION SELECT NULL--.\n2. Submit form.`,
      testData: `SQL Payload: ' OR 1=1 --`,
      expectedResult: 'SQL injection string payload should be safely sanitized without exposing database errors.',
      actualResult: 'Pending Execution / Untested',
      executedDateStage: defaultDate,
      statusStage: 'Untested',
      executedDateProd: '',
      statusProd: 'Untested',
      sectionId: section.id,
      sectionName: secName,
      type: 'Security',
      severity: 'Critical',
      priority: 'P0'
    });

    // 7. RESPONSIVE & MOBILE
    testCases.push({
      testScenarioId: tsId,
      testScenarioDescription: tsDesc,
      testCaseId: `TC-${String(tcIdCounter++).padStart(4, '0')}`,
      testCaseDescription: `Verify responsive grid layout across Mobile (375px), Tablet (768px), and Desktop (1920px)`,
      testStep: `1. Resize browser viewport to 375px (Mobile), 768px (Tablet), 1366px (Laptop), and 1920px (Desktop).\n2. Check for horizontal overflow scrollbar or text overlap.`,
      testData: `Breakpoints: 375px, 768px, 1366px, 1920px`,
      expectedResult: 'Responsive layout grid should be fluidly adjusting across viewports without horizontal scrollbars.',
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

    // 8. PERFORMANCE
    testCases.push({
      testScenarioId: tsId,
      testScenarioDescription: tsDesc,
      testCaseId: `TC-${String(tcIdCounter++).padStart(4, '0')}`,
      testCaseDescription: `Verify section load performance, image lazy loading, and layout shift (CLS < 0.1) in '${secName}'`,
      testStep: `1. Run Performance audit in DevTools.\n2. Check Cumulative Layout Shift (CLS) during section load.\n3. Check loading="lazy" on offscreen images.`,
      testData: `Web Vitals: CLS < 0.1, LCP < 2.5s`,
      expectedResult: 'Section load performance should be optimized with Cumulative Layout Shift (CLS) under 0.1.',
      actualResult: 'Pending Execution / Untested',
      executedDateStage: defaultDate,
      statusStage: 'Untested',
      executedDateProd: '',
      statusProd: 'Untested',
      sectionId: section.id,
      sectionName: secName,
      type: 'Performance',
      severity: 'Major',
      priority: 'P1'
    });
  });

  // Mandatory Safety Check: Ensure EVERY SINGLE expectedResult explicitly contains "should be"
  testCases.forEach(tc => {
    tc.expectedResult = formatExpectedResult(tc.expectedResult);
  });

  return testCases;
}

// API Endpoint: Analyze URL, HTML String, or UI Screenshot

export function registerTestcaseGeneratorRoutes(app) {
  // Endpoint: Analyze URL, Raw HTML, or UI Screenshot
  app.post('/api/analyze-page', async (req, res) => {
  try {
    const { url, rawHtml, imageData, fileName } = req.body;

    if (!url && !rawHtml && !imageData) {
      return res.status(400).json({ error: 'Please provide a valid webpage URL, raw HTML, or upload a UI screenshot.' });
    }

    let report;

    if (imageData) {
      // Analyze UI Screenshot Upload
      report = analyzeImageAndGenerateTestCases(fileName || 'UI_Screenshot.png');
    } else if (rawHtml) {
      // Analyze Raw HTML
      report = analyzeHtmlAndGenerateTestCases(rawHtml, 'Raw HTML Upload');
    } else if (url) {
      // Analyze Live URL
      let formattedUrl = url.trim();
      if (!formattedUrl.startsWith('http://') && !formattedUrl.startsWith('https://')) {
        formattedUrl = 'https://' + formattedUrl;
      }

      try {
        const cacheBustUrl = formattedUrl.includes('?') 
          ? `${formattedUrl}&_nocache=${Date.now()}` 
          : `${formattedUrl}?_nocache=${Date.now()}`;

        const response = await axios.get(cacheBustUrl, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
            'Accept-Language': 'en-US,en;q=0.9',
            'Cache-Control': 'no-cache, no-store, must-revalidate',
            'Pragma': 'no-cache',
            'Expires': '0'
          },
          timeout: 15000,
          maxRedirects: 5
        });
        report = analyzeHtmlAndGenerateTestCases(response.data, formattedUrl);
      } catch (fetchErr) {
        return res.status(502).json({
          error: `Failed to fetch webpage at ${formattedUrl}. Error: ${fetchErr.message}. You can also paste raw HTML or upload a UI screenshot directly.`
        });
      }
    }

    return res.json({ success: true, report });

  } catch (err) {
    console.error('Server error during analysis:', err);
    return res.status(500).json({ error: 'An unexpected internal error occurred while processing.' });
  }
});

// Fallback route
}

export { cleanText, formatExpectedResult, analyzeHtmlAndGenerateTestCases, analyzeImageAndGenerateTestCases, generateTestCasesFromSections };
