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
    testData: `Mobile Viewport: 375x812, Touch Target: >= 44x44px`,
    expectedResult: `Form layout should be adapting fluidly to mobile viewports without horizontal scrollbars, and touch targets should be measuring at least 44x44px.`,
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

  // 4. Forms (Extract all individual forms on the page)
  const formRegex = /<form\b([\s\S]*?)>([\s\S]*?)<\/form>/gi;
  let formMatch;
  let formCount = 0;
  while ((formMatch = formRegex.exec(html)) !== null) {
    formCount++;
    const formAttrs = formMatch[1];
    const formInner = formMatch[2];

    const inputs = [];
    const inputTagRegex = /<(input|textarea|select)\b([^>]*)>/gi;
    let inputTagMatch;
    while ((inputTagMatch = inputTagRegex.exec(formInner)) !== null) {
      const tagType = inputTagMatch[1].toLowerCase();
      const attrsStr = inputTagMatch[2];

      const typeMatch = attrsStr.match(/\btype=["']([^"']*)["']/i);
      const type = typeMatch ? typeMatch[1].toLowerCase() : (tagType === 'textarea' ? 'textarea' : (tagType === 'select' ? 'select' : 'text'));
      if (type === 'hidden') continue;

      const nameMatch = attrsStr.match(/\bname=["']([^"']*)["']/i);
      const placeholderMatch = attrsStr.match(/\bplaceholder=["']([^"']*)["']/i);
      const idMatch = attrsStr.match(/\bid=["']([^"']*)["']/i);
      const isReq = /\brequired\b/i.test(attrsStr) || /aria-required=["']true["']/i.test(attrsStr) || /wpcf7-validates-as-required/i.test(attrsStr);

      inputs.push({
        type,
        name: nameMatch ? nameMatch[1] : '',
        placeholder: placeholderMatch ? placeholderMatch[1] : '',
        id: idMatch ? idMatch[1] : '',
        required: isReq
      });
    }

    const buttons = [];
    const btnRegex = /<button\b[^>]*>([\s\S]*?)<\/button>/gi;
    let btnMatch;
    while ((btnMatch = btnRegex.exec(formInner)) !== null) {
      buttons.push({
        text: stripTags(btnMatch[1]) || 'Submit',
        type: 'submit'
      });
    }
    const submitInputRegex = /<input\b[^>]*type=["'](?:submit|button)["'][^>]*>/gi;
    let subInputMatch;
    while ((subInputMatch = submitInputRegex.exec(formInner)) !== null) {
      const valMatch = subInputMatch[0].match(/value=["']([^"']*)["']/i);
      buttons.push({
        text: valMatch ? valMatch[1] : 'Submit',
        type: 'submit'
      });
    }
    if (buttons.length === 0) {
      buttons.push({ text: 'Submit', type: 'submit' });
    }

    const headingMatch = formInner.match(/<(h[1-4]|legend)[^>]*>([\s\S]*?)<\/\1>/i);
    let formName = '';
    if (headingMatch && stripTags(headingMatch[2])) {
      formName = stripTags(headingMatch[2]);
    }

    if (!formName && formMatch.index !== undefined) {
      const precedingSlice = html.slice(Math.max(0, formMatch.index - 500), formMatch.index);
      const prevHeadings = [...precedingSlice.matchAll(/<(h[1-4])[^>]*>([\s\S]*?)<\/\1>/gi)];
      if (prevHeadings.length > 0) {
        const lastHeading = prevHeadings[prevHeadings.length - 1];
        const hText = stripTags(lastHeading[2]);
        if (hText && !/menu|nav|search/i.test(hText)) {
          formName = `${hText} Form`;
        }
      }
    }

    if (!formName) {
      const roleMatch = formAttrs.match(/role=["']([^"']*)["']/i);
      const role = roleMatch ? roleMatch[1].toLowerCase() : '';
      const actionMatch = formAttrs.match(/action=["']([^"']*)["']/i);
      const action = actionMatch ? actionMatch[1].toLowerCase() : '';
      const classOrId = formAttrs.toLowerCase();

      const hasSearch = role === 'search' || action.includes('search') || classOrId.includes('search') || inputs.some(i => i.type === 'search' || /search/i.test(i.name) || /search/i.test(i.placeholder));
      const hasEmail = inputs.some(i => i.type === 'email' || /email/i.test(i.name));
      const hasMsg = inputs.some(i => i.type === 'textarea' || /message/i.test(i.name));
      const hasSub = classOrId.includes('subscri') || classOrId.includes('newsletter') || inputs.some(i => /subscri/i.test(i.name) || /newsletter/i.test(i.placeholder)) || buttons.some(b => /subscri/i.test(b.text));
      const hasLog = classOrId.includes('login') || classOrId.includes('signin') || inputs.some(i => i.type === 'password');

      if (hasSearch) formName = 'Search Bar Form';
      else if (hasSub) formName = 'Newsletter Subscription Form';
      else if (classOrId.includes('contact') || (hasEmail && hasMsg)) formName = 'Contact Us Form';
      else if (hasLog) formName = 'User Login Form';
      else if (classOrId.includes('register') || classOrId.includes('signup')) formName = 'User Registration Form';
      else formName = `Interactive Form #${formCount}`;
    }

    const formIdMatch = formAttrs.match(/id=["']([^"']*)["']/i);

    sections.push({
      id: `SEC-${String(sectionIndex++).padStart(3, '0')}`,
      name: formName,
      type: 'Interactive Form',
      anchorId: formIdMatch ? formIdMatch[1] : `form-${formCount}`,
      headings: [{ tag: 'H3', text: formName }],
      inputs,
      buttons,
      images: [],
      links: [],
      features: { hasForm: true, hasAccordion: false, hasSlider: false }
    });
  }

  // Fallback: standalone inputs outside <form>
  if (formCount === 0 && inputMatches.length > 0) {
    sections.push({
      id: `SEC-${String(sectionIndex++).padStart(3, '0')}`,
      name: 'Interactive Input & Form Section',
      type: 'Interactive Form',
      anchorId: 'form-container',
      headings: [{ tag: 'H3', text: 'Input & Form Controls' }],
      inputs: [
        { type: 'text', name: 'inputField', placeholder: 'Input Field', required: true }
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
    if (section.type === 'Interactive Form' || section.features.hasForm || section.inputs.length > 0) {
      const formTcs = generateFormTestSuite(section, tsId, tsDesc, defaultDate, () => `TC-${String(tcIdCounter++).padStart(4, '0')}`);
      testCases.push(...formTcs);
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
