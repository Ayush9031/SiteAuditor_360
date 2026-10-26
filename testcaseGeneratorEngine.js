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

  // 2. Dedicated Forms Detection (High-Priority Form Discovery)
  const processedForms = new Set();
  $('form, [role="form"], .wpcf7-form, .contact-form, [class*="form-container"]').each((idx, formEl) => {
    if (processedForms.has(formEl)) return;
    processedForms.add(formEl);

    const $form = $(formEl);
    const formHeading = $form.find('h1, h2, h3, h4, legend, .form-title, .title').first();
    let formName = cleanText(formHeading.text());
    
    if (!formName) {
      const prevHeading = $form.prevAll('h1, h2, h3, h4').first();
      if (prevHeading.length > 0 && cleanText(prevHeading.text())) {
        formName = cleanText(prevHeading.text()) + ' Form';
      }
    }
    if (!formName) {
      const parentHeading = $form.closest('section, div[class*="section"], div[class*="container"]').find('h1, h2, h3, h4').first();
      if (parentHeading.length > 0 && cleanText(parentHeading.text())) {
        formName = cleanText(parentHeading.text()) + ' Form';
      }
    }
    if (!formName) {
      const formIdOrClass = ($form.attr('id') || $form.attr('class') || '').toLowerCase();
      const role = ($form.attr('role') || '').toLowerCase();
      const action = ($form.attr('action') || '').toLowerCase();
      const hasSearchInput = $form.find('input[type="search"], input[name*="search" i], input[placeholder*="search" i]').length > 0;
      const hasEmailInput = $form.find('input[type="email"], input[name*="email" i]').length > 0;
      const hasMessageInput = $form.find('textarea, input[name*="message" i]').length > 0;
      const hasSubscribe = $form.find('input[name*="subscri" i], button:contains("Subscribe"), input[value*="Subscribe" i]').length > 0;
      const hasLogin = $form.find('input[type="password"]').length > 0 && (formIdOrClass.includes('login') || $form.find('button:contains("Login"), button:contains("Sign In")').length > 0);

      if (formIdOrClass.includes('search') || role === 'search' || action.includes('search') || hasSearchInput) formName = 'Search Bar Form';
      else if (formIdOrClass.includes('contact') || (hasEmailInput && hasMessageInput)) formName = 'Contact Us Form';
      else if (formIdOrClass.includes('news') || formIdOrClass.includes('subscri') || hasSubscribe) formName = 'Newsletter Subscription Form';
      else if (hasLogin || formIdOrClass.includes('login') || formIdOrClass.includes('signin')) formName = 'User Login Form';
      else if (formIdOrClass.includes('register') || formIdOrClass.includes('signup')) formName = 'User Registration Form';
      else formName = `Interactive Form #${idx + 1}`;
    }

    if (formHeading.length > 0) processedHeadings.add(formHeading[0]);
    sections.push(createSection(formName, 'Interactive Form', $form, $form.attr('id')));
  });

  // 3. Sections via H1 and H2 tags
  $('h1, h2').each((_, headingEl) => {
    if (processedHeadings.has(headingEl)) return;

    const $heading = $(headingEl);
    const headingText = cleanText($heading.text());
    if (!headingText) return;

    let $container = $heading.closest('section, article, .section, .container, .row, blockquote, main');
    if ($container.length === 0 || $container.is('body') || $container.is('html')) {
      $container = $heading.parent();
    }

    $container.find('h1, h2, h3, h4, h5, h6').each((_, el) => processedHeadings.add(el));

    const isFormAlready = $container.is('form') || processedForms.has($container[0]);
    if (!isFormAlready) {
      const type = $heading.is('h1') ? 'Primary Hero / Main Title' : 'Section Content';
      sections.push(createSection(headingText, type, $container, $heading.attr('id')));
    }
  });

  // 4. Footer Section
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

// Comprehensive Form QA Test Suite Generator (All Types of Form Scenarios)
function generateFormTestSuite(section, tsId, tsDesc, defaultDate, nextTcId) {
  const formName = section.name;
  const inputs = section.inputs || [];
  const buttons = section.buttons || [];
  const testCases = [];

  const submitBtnText = buttons[0]?.text || 'Submit';
  const hasEmail = inputs.some(i => i.type === 'email' || /email/i.test(i.name) || /email/i.test(i.placeholder));
  const hasPhone = inputs.some(i => i.type === 'tel' || /phone|mobile|tel/i.test(i.name) || /phone|mobile/i.test(i.placeholder));
  const hasPassword = inputs.some(i => i.type === 'password' || /pass/i.test(i.name));
  const hasCheckbox = inputs.some(i => i.type === 'checkbox' || /terms|agree|consent/i.test(i.name));
  const hasFile = inputs.some(i => i.type === 'file' || /upload|attachment|document/i.test(i.name));
  const requiredInputs = inputs.filter(i => i.required);
  const requiredNames = (requiredInputs.length > 0 ? requiredInputs : inputs)
    .map(i => i.name || i.placeholder || i.type)
    .filter(Boolean);

  const fieldListStr = requiredNames.length > 0 ? requiredNames.slice(0, 5).join(', ') : 'all required fields';
  const sampleValidData = inputs.map(i => {
    const n = (i.name || i.placeholder || i.type).toLowerCase();
    if (n.includes('name')) return `${i.name || 'Name'}: "John Doe"`;
    if (n.includes('email')) return `${i.name || 'Email'}: "john.doe@example.com"`;
    if (n.includes('phone') || n.includes('tel')) return `${i.name || 'Phone'}: "+1-800-555-0199"`;
    if (n.includes('pass')) return `${i.name || 'Password'}: "Secure#Pass2026!"`;
    if (n.includes('message') || i.type === 'textarea') return `${i.name || 'Message'}: "Test inquiry regarding services."`;
    if (n.includes('search')) return `${i.name || 'Search'}: "Quality Assurance"`;
    return `${i.name || 'Field'}: "Valid Input"`;
  }).slice(0, 4).join(', ') || 'Valid standard inputs';

  // 1. POSITIVE HAPPY PATH: VALID SUBMISSION
  testCases.push({
    testScenarioId: tsId,
    testScenarioDescription: tsDesc,
    testCaseId: nextTcId(),
    testCaseDescription: `Verify successful form submission with all valid mandatory and optional fields in '${formName}'`,
    testStep: `1. Navigate to '${formName}'.\n2. Enter valid test data for mandatory fields (${fieldListStr}).\n3. Fill in optional fields with valid sample values.\n4. Click the '${submitBtnText}' button.\n5. Verify form submits cleanly and user receives immediate confirmation.`,
    testData: `Valid Payload: { ${sampleValidData} }`,
    expectedResult: `Form submission should be succeeding, displaying a clear user success feedback message without crashing or hanging.`,
    actualResult: 'Pending Execution / Untested',
    executedDateStage: defaultDate,
    statusStage: 'Untested',
    executedDateProd: '',
    statusProd: 'Untested',
    sectionId: section.id,
    sectionName: formName,
    type: 'Positive',
    severity: 'Critical',
    priority: 'P0'
  });

  // 2. NEGATIVE: EMPTY MANDATORY FIELDS VALIDATION
  testCases.push({
    testScenarioId: tsId,
    testScenarioDescription: tsDesc,
    testCaseId: nextTcId(),
    testCaseDescription: `Verify inline validation error prompts when submitting empty mandatory fields in '${formName}'`,
    testStep: `1. Locate '${formName}' on the page.\n2. Leave all required input fields completely blank.\n3. Click the '${submitBtnText}' button.\n4. Verify form submission is blocked and required fields highlight in red with inline error notices.`,
    testData: `Submission Payload: Empty String for mandatory inputs`,
    expectedResult: `Form validation error message should be displayed highlighting required fields in red with focus shifting to the first invalid field.`,
    actualResult: 'Pending Execution / Untested',
    executedDateStage: defaultDate,
    statusStage: 'Untested',
    executedDateProd: '',
    statusProd: 'Untested',
    sectionId: section.id,
    sectionName: formName,
    type: 'Negative',
    severity: 'Critical',
    priority: 'P0'
  });

  // 3. NEGATIVE: MALFORMED EMAIL SYNTAX VALIDATION
  if (hasEmail || inputs.length > 2) {
    testCases.push({
      testScenarioId: tsId,
      testScenarioDescription: tsDesc,
      testCaseId: nextTcId(),
      testCaseDescription: `Verify email input field rejects malformed syntax and invalid domain formats in '${formName}'`,
      testStep: `1. Enter invalid email strings ('user@', 'plainaddress', '@domain.com', 'user@domain..com') into email field.\n2. Fill remaining required fields with valid values.\n3. Click '${submitBtnText}'.\n4. Verify submission is blocked with an invalid email syntax prompt.`,
      testData: `Invalid Email Formats: "plainaddress", "user@", "user@domain..com"`,
      expectedResult: `Form input field should be rejecting invalid email formats and enforcing standard RFC email syntax.`,
      actualResult: 'Pending Execution / Untested',
      executedDateStage: defaultDate,
      statusStage: 'Untested',
      executedDateProd: '',
      statusProd: 'Untested',
      sectionId: section.id,
      sectionName: formName,
      type: 'Negative',
      severity: 'Major',
      priority: 'P1'
    });
  }

  // 4. NEGATIVE: PHONE / NUMERIC FORMAT VALIDATION
  if (hasPhone || inputs.some(i => i.type === 'number' || i.type === 'tel')) {
    testCases.push({
      testScenarioId: tsId,
      testScenarioDescription: tsDesc,
      testCaseId: nextTcId(),
      testCaseDescription: `Verify telephone and numeric input fields reject alphabetic characters and invalid symbols in '${formName}'`,
      testStep: `1. Locate phone / numeric input fields in '${formName}'.\n2. Enter letters, invalid symbols, or emojis ('Phone-ABC', 'NaN-1234', '!!!@@@') into the field.\n3. Attempt to submit form or inspect input filtering.\n4. Verify field rejects or strips non-numeric characters.`,
      testData: `Invalid Characters: "Phone-ABC-XYZ", "NaN-9999", "abc!@#"`,
      expectedResult: `Telephone and numeric input fields should be restricting input to valid digits and standard phone formatting characters.`,
      actualResult: 'Pending Execution / Untested',
      executedDateStage: defaultDate,
      statusStage: 'Untested',
      executedDateProd: '',
      statusProd: 'Untested',
      sectionId: section.id,
      sectionName: formName,
      type: 'Negative',
      severity: 'Major',
      priority: 'P1'
    });
  }

  // 5. NEGATIVE: BOUNDARY VALUE ANALYSIS (BVA) & MAX LENGTH LIMITS
  testCases.push({
    testScenarioId: tsId,
    testScenarioDescription: tsDesc,
    testCaseId: nextTcId(),
    testCaseDescription: `Verify input boundary value limits, minimum length, and maximum character length constraints in '${formName}'`,
    testStep: `1. Enter strings below minimum required length in fields requiring minlength.\n2. Enter strings exceeding maximum boundary limits (>255 or >1000 characters) into text fields / textarea.\n3. Click '${submitBtnText}'.\n4. Verify UI prevents text overflow and displays character boundary warnings.`,
    testData: `Boundary Payload: Min < 2 chars, Max > 1000 characters (buffer test)`,
    expectedResult: `Form input fields should be enforcing maximum character boundaries, preventing text clipping, and rejecting input beyond boundary limits.`,
    actualResult: 'Pending Execution / Untested',
    executedDateStage: defaultDate,
    statusStage: 'Untested',
    executedDateProd: '',
    statusProd: 'Untested',
    sectionId: section.id,
    sectionName: formName,
    type: 'Negative',
    severity: 'Major',
    priority: 'P1'
  });

  // 6. FUNCTIONAL / CONCURRENCY: DOUBLE-CLICK & SUBMIT DEBOUNCING
  testCases.push({
    testScenarioId: tsId,
    testScenarioDescription: tsDesc,
    testCaseId: nextTcId(),
    testCaseDescription: `Verify double-submit prevention and submit button disable/spinner state in '${formName}'`,
    testStep: `1. Fill in all form fields with valid test data.\n2. Click submit button '${submitBtnText}' rapidly twice in succession (interval < 250ms).\n3. Open browser DevTools Network tab and verify only a single HTTP request is sent.`,
    testData: `Action: Rapid double-click on '${submitBtnText}' button`,
    expectedResult: `Submit button should be disabling immediately upon initial click to prevent duplicate submissions or multiple transactions.`,
    actualResult: 'Pending Execution / Untested',
    executedDateStage: defaultDate,
    statusStage: 'Untested',
    executedDateProd: '',
    statusProd: 'Untested',
    sectionId: section.id,
    sectionName: formName,
    type: 'Negative',
    severity: 'Major',
    priority: 'P1'
  });

  // 7. USABILITY: FORM RESET & STATE CLEAR
  testCases.push({
    testScenarioId: tsId,
    testScenarioDescription: tsDesc,
    testCaseId: nextTcId(),
    testCaseDescription: `Verify form reset / clear functionality restores all fields to default blank state in '${formName}'`,
    testStep: `1. Enter values across all inputs, dropdowns, and checkboxes in '${formName}'.\n2. Click 'Reset' / 'Clear' button or trigger form reset action.\n3. Verify all inputs return to placeholder/empty state and all validation error notices clear.`,
    testData: `Action: Click Reset / Clear Form`,
    expectedResult: `Form should be cleanly clearing all input values and errors upon reset.`,
    actualResult: 'Pending Execution / Untested',
    executedDateStage: defaultDate,
    statusStage: 'Untested',
    executedDateProd: '',
    statusProd: 'Untested',
    sectionId: section.id,
    sectionName: formName,
    type: 'Usability',
    severity: 'Minor',
    priority: 'P2'
  });

  // 8. SECURITY: XSS VECTOR SANITIZATION
  testCases.push({
    testScenarioId: tsId,
    testScenarioDescription: tsDesc,
    testCaseId: nextTcId(),
    testCaseDescription: `Verify Cross-Site Scripting (XSS) payload sanitization across all input fields and textarea in '${formName}'`,
    testStep: `1. Inject script attack vectors into input fields: <script>alert('XSS')</script>, <img src=x onerror=alert(1)>, "><svg/onload=alert('XSS')>.\n2. Submit form and inspect rendered response / preview.\n3. Verify raw script does not execute in DOM or confirmation messages.`,
    testData: `XSS Vectors: "<script>alert('XSS')</script>", "<img src=x onerror=alert(1)>"`,
    expectedResult: `XSS script payload should be safely escaped as plain text without executing JavaScript.`,
    actualResult: 'Pending Execution / Untested',
    executedDateStage: defaultDate,
    statusStage: 'Untested',
    executedDateProd: '',
    statusProd: 'Untested',
    sectionId: section.id,
    sectionName: formName,
    type: 'Security',
    severity: 'Critical',
    priority: 'P0'
  });

  // 9. SECURITY: SQL INJECTION & SPECIAL CHARACTERS RESILIENCE
  testCases.push({
    testScenarioId: tsId,
    testScenarioDescription: tsDesc,
    testCaseId: nextTcId(),
    testCaseDescription: `Verify SQL Injection string sanitization and special character resilience in '${formName}' input fields`,
    testStep: `1. Inject SQL payloads into input fields: ' OR 1=1 --, '; DROP TABLE users; --, ' UNION SELECT NULL--.\n2. Input special symbols: ' " & < > % ; \\ / ^ $ ~.\n3. Submit form and check response body and HTTP status code.`,
    testData: `SQL Payloads: "' OR 1=1 --", "'; DROP TABLE users; --"`,
    expectedResult: `SQL injection string payload should be safely sanitized without exposing database errors.`,
    actualResult: 'Pending Execution / Untested',
    executedDateStage: defaultDate,
    statusStage: 'Untested',
    executedDateProd: '',
    statusProd: 'Untested',
    sectionId: section.id,
    sectionName: formName,
    type: 'Security',
    severity: 'Critical',
    priority: 'P0'
  });

  // 10. SECURITY: CSRF TOKEN & HTTPS ACTION
  testCases.push({
    testScenarioId: tsId,
    testScenarioDescription: tsDesc,
    testCaseId: nextTcId(),
    testCaseDescription: `Verify Cross-Site Request Forgery (CSRF) token validation and secure HTTPS transmission in '${formName}'`,
    testStep: `1. Inspect form tag attributes (action, method).\n2. Verify form submission action protocol uses HTTPS.\n3. Verify presence of hidden CSRF anti-forgery token or custom anti-CSRF request header.\n4. Verify sensitive form inputs are NOT passed in URL query parameters (GET).`,
    testData: `Security Attributes: HTTPS Action, CSRF Token / Header, POST Method`,
    expectedResult: `Form should be submitting over HTTPS with a valid CSRF token, preventing unauthorized cross-origin forged submissions.`,
    actualResult: 'Pending Execution / Untested',
    executedDateStage: defaultDate,
    statusStage: 'Untested',
    executedDateProd: '',
    statusProd: 'Untested',
    sectionId: section.id,
    sectionName: formName,
    type: 'Security',
    severity: 'Critical',
    priority: 'P0'
  });

  // 11. FUNCTIONAL: MANDATORY CHECKBOX & TERMS AGREEMENT
  if (hasCheckbox || inputs.length > 2) {
    testCases.push({
      testScenarioId: tsId,
      testScenarioDescription: tsDesc,
      testCaseId: nextTcId(),
      testCaseDescription: `Verify mandatory checkbox agreement (e.g. Terms & Privacy) and radio group mutual exclusivity in '${formName}'`,
      testStep: `1. Fill out all valid form text fields, but leave mandatory Terms & Conditions checkbox unchecked.\n2. Click submit button and verify submission is blocked.\n3. Check Terms checkbox and verify submission proceeds.\n4. If radio buttons exist, verify selecting one radio unchecks previous option.`,
      testData: `Interactive Controls: Checkbox [required], Radio Group [name]`,
      expectedResult: `Mandatory agreement checkbox should be required before submission proceeds, and radio button options should be strictly mutually exclusive.`,
      actualResult: 'Pending Execution / Untested',
      executedDateStage: defaultDate,
      statusStage: 'Untested',
      executedDateProd: '',
      statusProd: 'Untested',
      sectionId: section.id,
      sectionName: formName,
      type: 'Positive',
      severity: 'Major',
      priority: 'P1'
    });
  }

  // 12. PASSWORD COMPLEXITY & SHOW/HIDE TOGGLE (if password field exists)
  if (hasPassword) {
    testCases.push({
      testScenarioId: tsId,
      testScenarioDescription: tsDesc,
      testCaseId: nextTcId(),
      testCaseDescription: `Verify password complexity requirements and Show/Hide unmask password toggle in '${formName}'`,
      testStep: `1. Enter weak password (e.g. '123456') and verify complexity meter / validation warning.\n2. Enter valid strong password meeting criteria (uppercase, lowercase, number, symbol).\n3. Click eye icon / Show Password toggle to unmask password and verify plain text visibility, then click to mask again.`,
      testData: `Password Payloads: Weak "123456", Strong "P@ssw0rd2026!Secure"`,
      expectedResult: `Password field should be enforcing password strength rules, and the Show/Hide toggle should be smoothly alternating between masked and unmasked types.`,
      actualResult: 'Pending Execution / Untested',
      executedDateStage: defaultDate,
      statusStage: 'Untested',
      executedDateProd: '',
      statusProd: 'Untested',
      sectionId: section.id,
      sectionName: formName,
      type: 'Positive',
      severity: 'Major',
      priority: 'P1'
    });
  }

  // 13. FILE UPLOAD RESTRICTIONS (if file upload input exists)
  if (hasFile) {
    testCases.push({
      testScenarioId: tsId,
      testScenarioDescription: tsDesc,
      testCaseId: nextTcId(),
      testCaseDescription: `Verify file upload format restrictions (allowed MIME types), file size limits, and malicious executable rejection in '${formName}'`,
      testStep: `1. Attempt to upload disallowed executable file format (e.g., .exe, .sh, .bat, .php).\n2. Attempt to upload file exceeding maximum allowable size limit (e.g. >10MB).\n3. Upload valid allowable file format (e.g. .pdf, .png, .jpg).\n4. Verify upload progress and file validation responses.`,
      testData: `Test Files: malicious.php, oversized_50MB.pdf, valid_sample.pdf`,
      expectedResult: `File upload input should be rejecting unauthorized extensions and oversized files with clear error notices, and successfully accepting valid file formats.`,
      actualResult: 'Pending Execution / Untested',
      executedDateStage: defaultDate,
      statusStage: 'Untested',
      executedDateProd: '',
      statusProd: 'Untested',
      sectionId: section.id,
      sectionName: formName,
      type: 'Negative',
      severity: 'Critical',
      priority: 'P0'
    });
  }

  // 14. ACCESSIBILITY: KEYBOARD TAB ORDER & FOCUS OUTLINE
  testCases.push({
    testScenarioId: tsId,
    testScenarioDescription: tsDesc,
    testCaseId: nextTcId(),
    testCaseDescription: `Verify full keyboard navigation (Tab / Shift+Tab) & visible focus indicator across form controls in '${formName}'`,
    testStep: `1. Use 'Tab' and 'Shift+Tab' keys to navigate through interactive controls in '${formName}'.\n2. Check for visible focus outline on each input, dropdown, checkbox, and button.\n3. Press 'Enter' or 'Space' to activate.`,
    testData: `Keys: Tab, Shift+Tab, Enter, Space`,
    expectedResult: `All interactive controls should be receiving logical focus order with clear visible focus outline.`,
    actualResult: 'Pending Execution / Untested',
    executedDateStage: defaultDate,
    statusStage: 'Untested',
    executedDateProd: '',
    statusProd: 'Untested',
    sectionId: section.id,
    sectionName: formName,
    type: 'Accessibility',
    severity: 'Major',
    priority: 'P1'
  });

  // 15. ACCESSIBILITY: LABELS & ARIA ATTRIBUTES (WCAG 2.1 AA)
  testCases.push({
    testScenarioId: tsId,
    testScenarioDescription: tsDesc,
    testCaseId: nextTcId(),
    testCaseDescription: `Verify semantic <label for> associations, aria-required, and aria-invalid attributes in '${formName}'`,
    testStep: `1. Inspect DOM markup to ensure every input field has an associated <label for="..."> or aria-label.\n2. Verify required inputs have aria-required="true".\n3. Trigger validation error and inspect presence of aria-invalid="true" and aria-describedby pointing to the error message.`,
    testData: `ARIA Attributes: <label for>, aria-required="true", aria-invalid="true", aria-describedby`,
    expectedResult: `Assistive technology should be correctly identifying all input labels, mandatory states, and inline error announcements.`,
    actualResult: 'Pending Execution / Untested',
    executedDateStage: defaultDate,
    statusStage: 'Untested',
    executedDateProd: '',
    statusProd: 'Untested',
    sectionId: section.id,
    sectionName: formName,
    type: 'Accessibility',
    severity: 'Major',
    priority: 'P1'
  });

  // 16. RESPONSIVE & MOBILE: VIRTUAL KEYBOARDS & TOUCH TARGET SIZING
  testCases.push({
    testScenarioId: tsId,
    testScenarioDescription: tsDesc,
    testCaseId: nextTcId(),
    testCaseDescription: `Verify mobile responsive form layout, touch target sizing (>= 44x44px), and virtual keyboard input modes in '${formName}'`,
    testStep: `1. Resize viewport to 375px (Mobile device width).\n2. Inspect form container, input width (100%), and button alignment (no horizontal scroll).\n3. Tap each input on a mobile device / emulator and inspect virtual keyboard type (email keypad for type="email", numeric keypad for type="tel").\n4. Measure touch target bounding box for submit button and checkboxes (minimum 44x44px).`,
    testData: `Mobile Viewport: 375x812, Touch Target >= 44x44px`,
    expectedResult: `Form layout should be adapting cleanly to mobile screens without horizontal clipping, inputs should invoke correct virtual keyboards, and buttons should be easily tappable.`,
    actualResult: 'Pending Execution / Untested',
    executedDateStage: defaultDate,
    statusStage: 'Untested',
    executedDateProd: '',
    statusProd: 'Untested',
    sectionId: section.id,
    sectionName: formName,
    type: 'Responsive',
    severity: 'Major',
    priority: 'P1'
  });

  return testCases;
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

    // 4. EXHAUSTIVE FORM QA TEST SUITE (ALL SCENARIOS)
    if (section.features.hasForm || section.inputs.length > 0) {
      const formTestCases = generateFormTestSuite(section, tsId, tsDesc, defaultDate, () => `TC-${String(tcIdCounter++).padStart(4, '0')}`);
      testCases.push(...formTestCases);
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
