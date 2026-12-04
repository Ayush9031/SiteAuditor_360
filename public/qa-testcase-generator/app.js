document.addEventListener('DOMContentLoaded', () => {
  // State variables
  let currentReport = null;
  let filteredTestCases = [];
  let selectedSectionId = 'ALL';

  // DOM Elements
  const tabBtns = document.querySelectorAll('.tab-btn');
  const tabContents = document.querySelectorAll('.tab-content');
  const urlForm = document.getElementById('urlForm');
  const htmlForm = document.getElementById('htmlForm');
  const inputUrl = document.getElementById('inputUrl');
  const inputHtml = document.getElementById('inputHtml');
  const btnSampleUrl = document.getElementById('btnSampleUrl');

  const loadingState = document.getElementById('loadingState');
  const errorAlert = document.getElementById('errorAlert');
  const errorMessage = document.getElementById('errorMessage');
  const btnCloseAlert = document.getElementById('btnCloseAlert');

  const resultsWorkspace = document.getElementById('resultsWorkspace');
  const pageTitleText = document.getElementById('pageTitleText');
  const pageUrlText = document.getElementById('pageUrlText');
  const quickStatsBadges = document.getElementById('quickStatsBadges');

  const statTotalTc = document.getElementById('statTotalTc');
  const statSections = document.getElementById('statSections');
  const statCritical = document.getElementById('statCritical');
  const statAccessibility = document.getElementById('statAccessibility');
  const statSecurity = document.getElementById('statSecurity');

  const sectionsPillsContainer = document.getElementById('sectionsPillsContainer');
  const sectionsCountBadge = document.getElementById('sectionsCountBadge');

  const inputSearchTc = document.getElementById('inputSearchTc');
  const filterSection = document.getElementById('filterSection');
  const filterType = document.getElementById('filterType');
  const filterSeverity = document.getElementById('filterSeverity');

  const tcTableBody = document.getElementById('tcTableBody');
  const showingCountText = document.getElementById('showingCountText');

  const btnExportExcel = document.getElementById('btnExportExcel');
  const btnExportCsv = document.getElementById('btnExportCsv');
  const btnExportJson = document.getElementById('btnExportJson');
  const btnCopyMarkdown = document.getElementById('btnCopyMarkdown');
  const btnAddTestCase = document.getElementById('btnAddTestCase');

  const modalBackdrop = document.getElementById('modalBackdrop');
  const modalTitle = document.getElementById('modalTitle');
  const modalBody = document.getElementById('modalBody');
  const btnModalClose = document.getElementById('btnModalClose');
  const btnModalCancel = document.getElementById('btnModalCancel');
  const btnModalSave = document.getElementById('btnModalSave');

  // Tab switching
  tabBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      tabBtns.forEach(b => b.classList.remove('active'));
      tabContents.forEach(c => c.classList.remove('active'));
      btn.classList.add('active');
      const target = btn.getAttribute('data-tab');
      const targetEl = document.getElementById(target);
      if (targetEl) targetEl.classList.add('active');
    });
  });

  // Alert Close
  btnCloseAlert.addEventListener('click', () => {
    errorAlert.classList.add('hidden');
  });

  const btnClearCache = document.getElementById('btnClearCache');

  // Clear Cache & Reset Workstation
  if (btnClearCache) {
    btnClearCache.addEventListener('click', () => {
      currentReport = null;
      filteredTestCases = [];
      selectedSectionId = 'ALL';
      inputUrl.value = '';
      inputHtml.value = '';
      inputSearchTc.value = '';
      
      // Clear Storage
      try {
        localStorage.clear();
        sessionStorage.clear();
      } catch (e) {}

      resultsWorkspace.classList.add('hidden');
      errorAlert.classList.add('hidden');
      scheduleHeightSync();
      alert('Cache cleared successfully! Workstation has been reset to perform fresh, un-cached analysis.');
    });
  }

  // Demo Sample URL (optional)
  if (btnSampleUrl) {
    btnSampleUrl.addEventListener('click', () => {
      inputUrl.value = 'http://3.209.68.239/atu/contact-us.php';
      urlForm.dispatchEvent(new Event('submit'));
    });
  }

  // Form Submissions
  urlForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const url = inputUrl.value.trim();
    if (!url) return;
    fetchAndAnalyze({ url });
  });

  htmlForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const rawHtml = inputHtml.value.trim();
    if (!rawHtml) return;
    fetchAndAnalyze({ rawHtml });
  });

  let analyzeAbortController = null;

  function stopAnalysis() {
    const wasRunning = !!analyzeAbortController;
    if (analyzeAbortController) {
      analyzeAbortController.abort();
      analyzeAbortController = null;
    }
    const btnUrl = document.getElementById('btnAnalyzeUrl');
    const btnHtml = document.getElementById('btnAnalyzeHtml');
    const btnStopUrl = document.getElementById('btnStopUrlAnalyze');
    const btnStopHtml = document.getElementById('btnStopHtmlAnalyze');

    if (btnUrl) { btnUrl.disabled = false; btnUrl.innerHTML = '<i class="fa-solid fa-bolt"></i> Analyze & Generate Test Cases'; }
    if (btnHtml) { btnHtml.disabled = false; btnHtml.innerHTML = '<i class="fa-solid fa-microchip"></i> Parse HTML & Generate Test Cases'; }
    if (btnStopUrl) btnStopUrl.classList.add('hidden');
    if (btnStopHtml) btnStopHtml.classList.add('hidden');
    if (loadingState) loadingState.classList.add('hidden');

    if (wasRunning) {
      errorMessage.textContent = 'Analysis stopped by user.';
      errorAlert.classList.remove('hidden');
    } else {
      // Act as Reset: clean workstation and form inputs
      currentReport = null;
      filteredTestCases = [];
      selectedSectionId = 'ALL';
      if (inputUrl) inputUrl.value = '';
      if (inputHtml) inputHtml.value = '';
      if (inputSearchTc) inputSearchTc.value = '';
      if (resultsWorkspace) resultsWorkspace.classList.add('hidden');
      if (errorAlert) errorAlert.classList.add('hidden');
    }
    scheduleHeightSync();
  }
  window.stopAnalysis = stopAnalysis;
  window.stopActiveAnalysis = stopAnalysis;

  function formatExpectedResult(resultText) {
    if (!resultText) return 'The component should be functioning correctly without errors.';
    if (resultText.toLowerCase().includes('should be')) {
      return resultText;
    }
    return resultText.replace(/^([A-Z][a-z]+)/, '$1 should be');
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

  function generateClientSideReportFromHtml(html, sourceUrl = '') {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');

    const clean = (s) => (s ? s.replace(/\s+/g, ' ').trim() : '');
    const title = clean(doc.title) || 'Web Page Analysis';
    const descMeta = doc.querySelector('meta[name="description"]');
    const metaDesc = descMeta ? descMeta.getAttribute('content') || '' : '';

    const h1s = Array.from(doc.querySelectorAll('h1'));
    const h2s = Array.from(doc.querySelectorAll('h2'));
    const h3s = Array.from(doc.querySelectorAll('h3'));
    const imgs = Array.from(doc.querySelectorAll('img'));
    const forms = Array.from(doc.querySelectorAll('form'));
    const inputs = Array.from(doc.querySelectorAll('input, select, textarea'));
    const buttons = Array.from(doc.querySelectorAll('button, input[type="submit"], .btn'));
    const links = Array.from(doc.querySelectorAll('a[href]'));

    let imgsNoAlt = 0;
    imgs.forEach(img => {
      const alt = img.getAttribute('alt');
      if (!alt || !alt.trim()) imgsNoAlt++;
    });

    const summary = {
      url: sourceUrl || 'HTML Analysis',
      title: title,
      metaDescription: metaDesc,
      h1Count: h1s.length,
      h2Count: h2s.length,
      h3Count: h3s.length,
      totalImages: imgs.length,
      imagesWithoutAlt: imgsNoAlt,
      totalForms: forms.length,
      totalInputs: inputs.length,
      totalButtons: buttons.length,
      totalLinks: links.length
    };

    const sections = [];
    let secIdx = 1;

    const headerEl = doc.querySelector('header, nav, .navbar');
    if (headerEl) {
      sections.push({
        id: `SEC-${String(secIdx++).padStart(3, '0')}`,
        name: 'Main Navigation & Header',
        type: 'Header Navigation',
        anchorId: 'header',
        headings: [{ tag: 'H1', text: clean(headerEl.textContent).slice(0, 50) || 'Main Navigation' }],
        inputs: [],
        buttons: [{ text: 'Menu Toggle' }],
        images: [{ src: 'logo.png', alt: 'Brand Logo' }],
        links: [{ text: 'Home', href: '/' }],
        features: { hasForm: false, hasAccordion: false, hasSlider: false }
      });
    }

    h1s.concat(h2s.slice(0, 6)).forEach(h => {
      const txt = clean(h.textContent);
      if (txt) {
        sections.push({
          id: `SEC-${String(secIdx++).padStart(3, '0')}`,
          name: txt.slice(0, 60),
          type: h.tagName === 'H1' ? 'Primary Hero / Main Title' : 'Section Content',
          anchorId: h.id || '',
          headings: [{ tag: h.tagName, text: txt }],
          inputs: [],
          buttons: [],
          images: [],
          links: [],
          features: { hasForm: false, hasAccordion: false, hasSlider: false }
        });
      }
    });

    // Dedicated Form Detection
    const formEls = Array.from(doc.querySelectorAll('form, [role="form"], .wpcf7-form, .contact-form, [class*="form-container"]'));
    const processedFormElements = new Set();

    formEls.forEach((formEl, fIdx) => {
      if (processedFormElements.has(formEl)) return;
      processedFormElements.add(formEl);

      const formInputs = Array.from(formEl.querySelectorAll('input, select, textarea'))
        .filter(inp => (inp.getAttribute('type') || '').toLowerCase() !== 'hidden')
        .map(inp => {
          const type = (inp.getAttribute('type') || inp.tagName.toLowerCase()).toLowerCase();
          const name = inp.getAttribute('name') || '';
          const placeholder = inp.getAttribute('placeholder') || '';
          const id = inp.getAttribute('id') || '';
          const required = inp.hasAttribute('required') || 
            inp.getAttribute('aria-required') === 'true' || 
            inp.classList.contains('wpcf7-validates-as-required') ||
            Boolean(inp.closest('.form-group, .form-field, div')?.textContent.includes('*'));

          return { type, name, placeholder, id, required };
        });

      const formButtons = Array.from(formEl.querySelectorAll('button, input[type="submit"], input[type="button"], .btn'))
        .map(btn => ({
          text: clean(btn.textContent) || btn.getAttribute('value') || 'Submit',
          type: 'submit'
        }));

      if (formButtons.length === 0) {
        formButtons.push({ text: 'Submit', type: 'submit' });
      }

      // Title detection
      const heading = formEl.querySelector('h1, h2, h3, h4, legend, .form-title, .title');
      let formName = heading ? clean(heading.textContent) : '';

      if (!formName && formEl.previousElementSibling && /^h[1-4]$/i.test(formEl.previousElementSibling.tagName)) {
        formName = `${clean(formEl.previousElementSibling.textContent)} Form`;
      }

      if (!formName) {
        const parentHeading = formEl.closest('section, div[class*="section"], div[class*="container"]')?.querySelector('h1, h2, h3, h4');
        if (parentHeading) {
          formName = `${clean(parentHeading.textContent)} Form`;
        }
      }

      if (!formName) {
        const role = (formEl.getAttribute('role') || '').toLowerCase();
        const action = (formEl.getAttribute('action') || '').toLowerCase();
        const idClass = `${formEl.getAttribute('id') || ''} ${formEl.getAttribute('class') || ''}`.toLowerCase();

        const hasSearch = role === 'search' || action.includes('search') || idClass.includes('search') || formInputs.some(i => i.type === 'search' || /search/i.test(i.name) || /search/i.test(i.placeholder));
        const hasEmail = formInputs.some(i => i.type === 'email' || /email/i.test(i.name));
        const hasMsg = formInputs.some(i => i.type === 'textarea' || /message/i.test(i.name));
        const hasSub = idClass.includes('subscri') || idClass.includes('newsletter') || formInputs.some(i => /subscri/i.test(i.name) || /newsletter/i.test(i.placeholder)) || formButtons.some(b => /subscri/i.test(b.text));
        const hasLog = idClass.includes('login') || idClass.includes('signin') || formInputs.some(i => i.type === 'password');

        if (hasSearch) formName = 'Search Bar Form';
        else if (hasSub) formName = 'Newsletter Subscription Form';
        else if (idClass.includes('contact') || (hasEmail && hasMsg)) formName = 'Contact Us Form';
        else if (hasLog) formName = 'User Login Form';
        else if (idClass.includes('register') || idClass.includes('signup')) formName = 'User Registration Form';
        else formName = `Interactive Form #${fIdx + 1}`;
      }

      sections.push({
        id: `SEC-${String(secIdx++).padStart(3, '0')}`,
        name: formName,
        type: 'Interactive Form',
        anchorId: formEl.getAttribute('id') || `form-${fIdx + 1}`,
        headings: [{ tag: 'H3', text: formName }],
        inputs: formInputs,
        buttons: formButtons,
        images: [],
        links: [],
        features: { hasForm: true, hasAccordion: false, hasSlider: false }
      });
    });

    if (formEls.length === 0 && inputs.length > 0) {
      sections.push({
        id: `SEC-${String(secIdx++).padStart(3, '0')}`,
        name: 'Interactive Input & Form Section',
        type: 'Interactive Form',
        anchorId: 'form-container',
        headings: [{ tag: 'H3', text: 'Input Controls' }],
        inputs: [
          { type: 'text', name: 'inputField', placeholder: 'Input Field', required: true }
        ],
        buttons: [{ text: 'Submit Request' }],
        images: [],
        links: [],
        features: { hasForm: true, hasAccordion: false, hasSlider: false }
      });
    }

    const footerEl = doc.querySelector('footer, .footer');
    if (footerEl) {
      sections.push({
        id: `SEC-${String(secIdx++).padStart(3, '0')}`,
        name: 'Page Footer & Copyright Legal Links',
        type: 'Page Footer',
        anchorId: 'footer',
        headings: [{ tag: 'H4', text: 'Footer Information' }],
        inputs: [],
        buttons: [{ text: 'Back to Top' }],
        images: [],
        links: [{ text: 'Privacy Policy', href: '/privacy' }, { text: 'Terms of Service', href: '/terms' }],
        features: { hasForm: false, hasAccordion: false, hasSlider: false }
      });
    }

    if (sections.length === 0) {
      sections.push({
        id: 'SEC-001',
        name: title,
        type: 'Primary Page Container',
        anchorId: '',
        headings: [{ tag: 'H1', text: title }],
        inputs: [],
        buttons: [],
        images: [],
        links: [],
        features: { hasForm: false, hasAccordion: false, hasSlider: false }
      });
    }

    const testCases = [];
    let tcCounter = 1;
    const defaultDate = new Date().toISOString().split('T')[0];

    sections.forEach((sec, sIdx) => {
      const tsId = `TS-${String(sIdx + 1).padStart(3, '0')}`;
      const tsDesc = `Exhaustive verification of functional workflows, UI alignment, accessibility (WCAG 2.1 AA), security, responsive breakpoints, usability, and performance for '${sec.name}' section.`;

      if (sec.type === 'Header Navigation') {
        testCases.push({
          testScenarioId: tsId,
          testScenarioDescription: tsDesc,
          testCaseId: `TC-${String(tcCounter++).padStart(4, '0')}`,
          testCaseDescription: `Verify Header Branding Logo rendering and Home Page redirection in '${sec.name}'`,
          testStep: '1. Locate logo icon in header.\n2. Click on the logo.\n3. Verify page redirects to home root URL (/).',
          testData: 'Target: Header Logo Link',
          expectedResult: 'Brand logo should be rendering sharply and redirecting user to Home Page without 404 errors.',
          actualResult: 'Pending Execution / Untested',
          executedDateStage: defaultDate,
          statusStage: 'Untested',
          executedDateProd: '',
          statusProd: 'Untested',
          sectionId: sec.id,
          sectionName: sec.name,
          type: 'Positive',
          severity: 'Major',
          priority: 'P1'
        });
      }

      testCases.push({
        testScenarioId: tsId,
        testScenarioDescription: tsDesc,
        testCaseId: `TC-${String(tcCounter++).padStart(4, '0')}`,
        testCaseDescription: `Verify visual rendering, layout alignment, and typography of '${sec.name}' section`,
        testStep: `1. Inspect section '${sec.name}'.\n2. Verify headings, spacing, and font contrast.`,
        testData: `Target Section: ${sec.name}`,
        expectedResult: `Section '${sec.name}' should be rendered completely without text clipping, layout shifts, or missing assets.`,
        actualResult: 'Pending Execution / Untested',
        executedDateStage: defaultDate,
        statusStage: 'Untested',
        executedDateProd: '',
        statusProd: 'Untested',
        sectionId: sec.id,
        sectionName: sec.name,
        type: 'Positive',
        severity: 'Major',
        priority: 'P1'
      });

      testCases.push({
        testScenarioId: tsId,
        testScenarioDescription: tsDesc,
        testCaseId: `TC-${String(tcCounter++).padStart(4, '0')}`,
        testCaseDescription: `Verify responsive layout fluidity across Mobile (375px), Tablet (768px), and Desktop (1440px) in '${sec.name}'`,
        testStep: `1. Resize viewport to 375px, 768px, and 1440px.\n2. Inspect layout of '${sec.name}'.`,
        testData: 'Breakpoints: 375px, 768px, 1440px',
        expectedResult: `Section layout should be fluidly adjusting to all viewport sizes without horizontal scrolling or text overlap.`,
        actualResult: 'Pending Execution / Untested',
        executedDateStage: defaultDate,
        statusStage: 'Untested',
        executedDateProd: '',
        statusProd: 'Untested',
        sectionId: sec.id,
        sectionName: sec.name,
        type: 'Responsive',
        severity: 'Major',
        priority: 'P1'
      });

      testCases.push({
        testScenarioId: tsId,
        testScenarioDescription: tsDesc,
        testCaseId: `TC-${String(tcCounter++).padStart(4, '0')}`,
        testCaseDescription: `Verify Keyboard Navigation focus states and WCAG 2.1 AA accessibility in '${sec.name}'`,
        testStep: `1. Cycle Tab through elements in '${sec.name}'.\n2. Verify visible focus outlines.`,
        testData: 'Keys: Tab, Shift+Tab, Enter',
        expectedResult: `All interactive controls in '${sec.name}' should be receiving prominent visible focus indicators and announce correct ARIA roles.`,
        actualResult: 'Pending Execution / Untested',
        executedDateStage: defaultDate,
        statusStage: 'Untested',
        executedDateProd: '',
        statusProd: 'Untested',
        sectionId: sec.id,
        sectionName: sec.name,
        type: 'Accessibility',
        severity: 'Critical',
        priority: 'P0'
      });

      // Forms
      if (sec.type === 'Interactive Form' || sec.features.hasForm || sec.inputs.length > 0) {
        const formTcs = generateFormTestSuite(sec, tsId, tsDesc, defaultDate, () => `TC-${String(tcCounter++).padStart(4, '0')}`);
        testCases.push(...formTcs);
      }
    });

    testCases.forEach(tc => {
      tc.expectedResult = formatExpectedResult(tc.expectedResult);
    });

    return {
      summary,
      sectionsCount: sections.length,
      testCasesCount: testCases.length,
      sections,
      testCases
    };
  }

  // API Call to Analyze Page (100% Un-cached Fresh Request with Safe JSON & Stop Support)
  async function fetchAndAnalyze(payload) {
    errorAlert.classList.add('hidden');
    resultsWorkspace.classList.add('hidden');
    loadingState.classList.remove('hidden');
    scheduleHeightSync();

    const btnStopUrl = document.getElementById('btnStopUrlAnalyze');
    const btnStopHtml = document.getElementById('btnStopHtmlAnalyze');
    const btnUrl = document.getElementById('btnAnalyzeUrl');
    const btnHtml = document.getElementById('btnAnalyzeHtml');

    if (btnStopUrl && payload.url) btnStopUrl.classList.remove('hidden');
    if (btnStopHtml && payload.rawHtml) btnStopHtml.classList.remove('hidden');
    if (btnUrl) { btnUrl.disabled = true; btnUrl.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Analyzing...'; }
    if (btnHtml) { btnHtml.disabled = true; btnHtml.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Parsing...'; }

    if (analyzeAbortController) {
      analyzeAbortController.abort();
    }
    analyzeAbortController = new AbortController();

    try {
      const response = await fetch(`/api/analyze-page?_nocache=${Date.now()}`, {
        method: 'POST',
        signal: analyzeAbortController.signal,
        cache: 'no-store',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'Cache-Control': 'no-cache, no-store, must-revalidate',
          'Pragma': 'no-cache',
          'Expires': '0'
        },
        body: JSON.stringify(payload)
      });

      const contentType = response.headers.get('content-type') || '';
      const text = await response.text();
      const trimmed = text.trim();

      if (trimmed.startsWith('<!DOCTYPE') || trimmed.startsWith('<html') || (!contentType.includes('application/json') && trimmed.startsWith('<'))) {
        throw new Error('Backend returned an HTML response instead of JSON. Ensure the Node.js backend server (server.js) is running on port 3000.');
      }

      let data;
      try {
        data = JSON.parse(text);
      } catch (pe) {
        throw new Error(`Invalid JSON received: ${pe.message}`);
      }

      if (!response.ok || !data.success) {
        if (payload.rawHtml) {
          const clientReport = generateClientSideReportFromHtml(payload.rawHtml, 'Direct HTML Source Code');
          currentReport = clientReport;
          renderReport(currentReport);
          return;
        }
        throw new Error(data.error || 'Failed to analyze page');
      }

      currentReport = data.report;
      renderReport(currentReport);
      scheduleHeightSync();

    } catch (err) {
      if (err.name !== 'AbortError' && payload.rawHtml) {
        try {
          const clientReport = generateClientSideReportFromHtml(payload.rawHtml, 'Direct HTML Source Code');
          currentReport = clientReport;
          renderReport(currentReport);
          scheduleHeightSync();
          return;
        } catch (_) {}
      }

      if (err.name === 'AbortError') {
        errorMessage.textContent = 'Analysis stopped by user.';
      } else {
        errorMessage.textContent = err.message;
      }
      errorAlert.classList.remove('hidden');
      scheduleHeightSync();
    } finally {
      analyzeAbortController = null;
      loadingState.classList.add('hidden');
      if (btnStopUrl) btnStopUrl.classList.add('hidden');
      if (btnStopHtml) btnStopHtml.classList.add('hidden');
      if (btnUrl) { btnUrl.disabled = false; btnUrl.innerHTML = '<i class="fa-solid fa-bolt"></i> Analyze & Generate Test Cases'; }
      if (btnHtml) { btnHtml.disabled = false; btnHtml.innerHTML = '<i class="fa-solid fa-microchip"></i> Parse HTML & Generate Test Cases'; }
      scheduleHeightSync();
    }
  }

  // Render Full Analysis Report
  function renderReport(report) {
    const { summary, sections, testCases } = report;

    // Header Info
    pageTitleText.textContent = summary.title;
    pageUrlText.textContent = summary.url;

    // Quick Metadata Badges
    quickStatsBadges.innerHTML = `
      <span class="badge badge-outline"><i class="fa-solid fa-heading"></i> H1: ${summary.h1Count} | H2: ${summary.h2Count}</span>
      <span class="badge badge-outline"><i class="fa-solid fa-wpforms"></i> Forms: ${summary.totalForms}</span>
      <span class="badge badge-outline"><i class="fa-solid fa-image"></i> Images: ${summary.totalImages} (${summary.imagesWithoutAlt} no alt)</span>
      <span class="badge badge-outline"><i class="fa-solid fa-link"></i> Links: ${summary.totalLinks}</span>
    `;

    // Metrics Dashboard
    statTotalTc.textContent = testCases.length;
    statSections.textContent = sections.length;
    statCritical.textContent = testCases.filter(t => t.severity === 'Critical').length;
    statAccessibility.textContent = testCases.filter(t => t.type === 'Accessibility').length;
    statSecurity.textContent = testCases.filter(t => t.type === 'Security').length;

    // Render Section Pills
    sectionsCountBadge.textContent = `${sections.length} Sections`;
    sectionsPillsContainer.innerHTML = '';

    // Create 'All Sections' Pill with Click Listener
    const allPill = document.createElement('div');
    allPill.className = 'sec-pill active';
    allPill.setAttribute('data-sec-id', 'ALL');
    allPill.innerHTML = `
      <span><i class="fa-solid fa-layer-group"></i> All Sections</span>
      <span class="sec-count">${testCases.length}</span>
    `;
    allPill.addEventListener('click', () => {
      document.querySelectorAll('.sec-pill').forEach(p => p.classList.remove('active'));
      allPill.classList.add('active');
      selectedSectionId = 'ALL';
      filterSection.value = 'ALL';
      applyFilters();
    });
    sectionsPillsContainer.appendChild(allPill);

    // Populate Section Filter Options
    filterSection.innerHTML = '<option value="ALL">All Page Sections</option>';

    sections.forEach(sec => {
      const count = testCases.filter(t => t.sectionId === sec.id).length;
      
      const pill = document.createElement('div');
      pill.className = 'sec-pill';
      pill.setAttribute('data-sec-id', sec.id);
      pill.innerHTML = `
        <span><i class="fa-solid fa-folder"></i> ${escapeHtml(sec.name)}</span>
        <span class="sec-count">${count}</span>
      `;
      pill.addEventListener('click', () => {
        document.querySelectorAll('.sec-pill').forEach(p => p.classList.remove('active'));
        pill.classList.add('active');
        selectedSectionId = sec.id;
        filterSection.value = sec.id;
        applyFilters();
      });
      sectionsPillsContainer.appendChild(pill);

      const option = document.createElement('option');
      option.value = sec.id;
      option.textContent = `${sec.name} (${count})`;
      filterSection.appendChild(option);
    });

    // Reset Filter Controls
    filterSection.value = 'ALL';
    filterType.value = 'ALL';
    filterSeverity.value = 'ALL';
    inputSearchTc.value = '';

    applyFilters();
    resultsWorkspace.classList.remove('hidden');
    scheduleHeightSync();
  }

  // Filter Logic
  function applyFilters() {
    if (!currentReport) return;

    const searchTerm = inputSearchTc.value.toLowerCase().trim();
    const sectionVal = filterSection.value;
    const typeVal = filterType.value;
    const severityVal = filterSeverity.value;

    filteredTestCases = currentReport.testCases.filter(tc => {
      const matchSection = (sectionVal === 'ALL' || tc.sectionId === sectionVal);
      const matchType = (typeVal === 'ALL' || tc.type === typeVal);
      const matchSeverity = (severityVal === 'ALL' || tc.severity === severityVal);
      
      const matchSearch = !searchTerm || 
        tc.testScenarioId.toLowerCase().includes(searchTerm) ||
        tc.testCaseId.toLowerCase().includes(searchTerm) ||
        tc.testCaseDescription.toLowerCase().includes(searchTerm) ||
        tc.sectionName.toLowerCase().includes(searchTerm) ||
        tc.testStep.toLowerCase().includes(searchTerm) ||
        tc.expectedResult.toLowerCase().includes(searchTerm);

      return matchSection && matchType && matchSeverity && matchSearch;
    });

    renderTableRows(filteredTestCases);
    scheduleHeightSync();
  }

  // Render 12-Column Table Rows
  function renderTableRows(testCases) {
    tcTableBody.innerHTML = '';

    if (testCases.length === 0) {
      tcTableBody.innerHTML = `
        <tr>
          <td colspan="12" class="text-center" style="padding: 2rem; color: var(--text-muted);">
            <i class="fa-solid fa-folder-open" style="font-size: 2rem; margin-bottom: 8px; display: block;"></i>
            No test cases found matching your search filters.
          </td>
        </tr>
      `;
      showingCountText.textContent = 'Showing 0 of 0 test cases';
      return;
    }

    testCases.forEach(tc => {
      const tr = document.createElement('tr');

      tr.innerHTML = `
        <td><span class="badge badge-tc-id">${escapeHtml(tc.testScenarioId)}</span></td>
        <td>${escapeHtml(tc.testScenarioDescription)}</td>
        <td><span class="badge badge-outline" style="color: var(--color-blue);">${escapeHtml(tc.testCaseId)}</span></td>
        <td><strong>${escapeHtml(tc.testCaseDescription)}</strong></td>
        <td style="white-space: pre-line; font-size: 0.8rem;">${escapeHtml(tc.testStep)}</td>
        <td style="font-size: 0.8rem; color: var(--text-muted);">${escapeHtml(tc.testData)}</td>
        <td style="color: var(--color-emerald); font-weight: 500;">${escapeHtml(tc.expectedResult)}</td>
        <td>
          <input type="text" class="select-glass-filter in-table-input" value="${escapeHtml(tc.actualResult)}" data-id="${tc.testCaseId}" data-field="actualResult" style="width: 100%; font-size: 0.8rem;">
        </td>
        <td>
          <input type="date" class="select-glass-filter in-table-input" value="${tc.executedDateStage || ''}" data-id="${tc.testCaseId}" data-field="executedDateStage" style="width: 100%; font-size: 0.78rem;">
        </td>
        <td>
          <select class="select-glass-filter in-table-select" data-id="${tc.testCaseId}" data-field="statusStage">
            <option value="Untested" ${tc.statusStage === 'Untested' ? 'selected' : ''}>Untested</option>
            <option value="Pass" ${tc.statusStage === 'Pass' ? 'selected' : ''}>Pass</option>
            <option value="Fail" ${tc.statusStage === 'Fail' ? 'selected' : ''}>Fail</option>
            <option value="Blocked" ${tc.statusStage === 'Blocked' ? 'selected' : ''}>Blocked</option>
          </select>
        </td>
        <td>
          <input type="date" class="select-glass-filter in-table-input" value="${tc.executedDateProd || ''}" data-id="${tc.testCaseId}" data-field="executedDateProd" style="width: 100%; font-size: 0.78rem;">
        </td>
        <td>
          <select class="select-glass-filter in-table-select" data-id="${tc.testCaseId}" data-field="statusProd">
            <option value="Untested" ${tc.statusProd === 'Untested' ? 'selected' : ''}>Untested</option>
            <option value="Pass" ${tc.statusProd === 'Pass' ? 'selected' : ''}>Pass</option>
            <option value="Fail" ${tc.statusProd === 'Fail' ? 'selected' : ''}>Fail</option>
            <option value="Blocked" ${tc.statusProd === 'Blocked' ? 'selected' : ''}>Blocked</option>
          </select>
        </td>
      `;

      // Live update input fields
      tr.querySelectorAll('.in-table-input, .in-table-select').forEach(input => {
        input.addEventListener('change', (e) => {
          const id = e.target.getAttribute('data-id');
          const field = e.target.getAttribute('data-field');
          const targetTc = currentReport.testCases.find(t => t.testCaseId === id);
          if (targetTc) {
            targetTc[field] = e.target.value;
          }
        });
      });

      tcTableBody.appendChild(tr);
    });

    showingCountText.textContent = `Showing ${testCases.length} of ${currentReport.testCases.length} test cases`;
  }

  // Filter Event Listeners
  inputSearchTc.addEventListener('input', applyFilters);
  filterSection.addEventListener('change', () => {
    selectedSectionId = filterSection.value;
    document.querySelectorAll('.sec-pill').forEach(p => {
      p.classList.toggle('active', p.getAttribute('data-sec-id') === selectedSectionId);
    });
    applyFilters();
  });
  filterType.addEventListener('change', applyFilters);
  filterSeverity.addEventListener('change', applyFilters);

  // Helper for CSV/Excel escaping
  function cleanExportStr(str) {
    if (!str) return '';
    return String(str).replace(/"/g, '""');
  }

  // Download CSV Spreadsheet with Exact 12 Columns
  btnExportCsv.addEventListener('click', () => {
    if (!filteredTestCases.length) return alert('No test cases to export');

    const headers = [
      "Test Scenario ID",
      "Test Scenario Description",
      "Test Case ID",
      "Test Case Description",
      "Test Step",
      "Test Data",
      "Expected Result (\"should be\")",
      "Actual Result",
      "Executed Date (Stage)",
      "Status on Stage Environment",
      "Executed Date (Prod)",
      "Status on Production"
    ];

    let csvContent = "\uFEFF" + headers.map(h => `"${cleanExportStr(h)}"`).join(",") + "\n";

    filteredTestCases.forEach(tc => {
      const row = [
        `"${cleanExportStr(tc.testScenarioId)}"`,
        `"${cleanExportStr(tc.testScenarioDescription)}"`,
        `"${cleanExportStr(tc.testCaseId)}"`,
        `"${cleanExportStr(tc.testCaseDescription)}"`,
        `"${cleanExportStr(tc.testStep)}"`,
        `"${cleanExportStr(tc.testData)}"`,
        `"${cleanExportStr(tc.expectedResult)}"`,
        `"${cleanExportStr(tc.actualResult)}"`,
        `"${cleanExportStr(tc.executedDateStage)}"`,
        `"${cleanExportStr(tc.statusStage)}"`,
        `"${cleanExportStr(tc.executedDateProd)}"`,
        `"${cleanExportStr(tc.statusProd)}"`
      ].join(",");
      csvContent += row + "\n";
    });

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.setAttribute("href", url);
    link.setAttribute("download", `QA_TestCases_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  });

  // Download Native Excel Sheet (.xlsx)
  btnExportExcel.addEventListener('click', () => {
    if (!filteredTestCases.length) return alert('No test cases to export');

    let tableHtml = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
      <head>
        <meta charset="utf-8">
        <!--[if gte mso 9]>
        <xml>
          <x:ExcelWorkbook>
            <x:ExcelWorksheets>
              <x:ExcelWorksheet>
                <x:Name>QA Test Cases</x:Name>
                <x:WorksheetOptions>
                  <x:DisplayGridlines/>
                </x:WorksheetOptions>
              </x:ExcelWorksheet>
            </x:ExcelWorksheets>
          </x:ExcelWorkbook>
        </xml>
        <![endif]-->
        <style>
          th { background-color: #1f4e78; color: #ffffff; font-weight: bold; border: 1px solid #000000; text-align: left; }
          td { border: 1px solid #d9d9d9; vertical-align: top; }
        </style>
      </head>
      <body>
        <table>
          <thead>
            <tr>
              <th>Test Scenario ID</th>
              <th>Test Scenario Description</th>
              <th>Test Case ID</th>
              <th>Test Case Description</th>
              <th>Test Step</th>
              <th>Test Data</th>
              <th>Expected Result</th>
              <th>Actual Result</th>
              <th>Executed Date</th>
              <th>Status on Stage Environment</th>
              <th>Executed Date</th>
              <th>Status on Production</th>
            </tr>
          </thead>
          <tbody>
    `;

    filteredTestCases.forEach(tc => {
      tableHtml += `
        <tr>
          <td>${escapeHtml(tc.testScenarioId)}</td>
          <td>${escapeHtml(tc.testScenarioDescription)}</td>
          <td>${escapeHtml(tc.testCaseId)}</td>
          <td>${escapeHtml(tc.testCaseDescription)}</td>
          <td style="white-space: pre-line;">${escapeHtml(tc.testStep)}</td>
          <td>${escapeHtml(tc.testData)}</td>
          <td>${escapeHtml(tc.expectedResult)}</td>
          <td>${escapeHtml(tc.actualResult)}</td>
          <td>${escapeHtml(tc.executedDateStage)}</td>
          <td>${escapeHtml(tc.statusStage)}</td>
          <td>${escapeHtml(tc.executedDateProd)}</td>
          <td>${escapeHtml(tc.statusProd)}</td>
        </tr>
      `;
    });

    tableHtml += `
          </tbody>
        </table>
      </body>
      </html>
    `;

    const blob = new Blob([tableHtml], { type: 'application/vnd.ms-excel;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const downloadLink = document.createElement("a");
    downloadLink.href = url;
    downloadLink.download = `QA_TestCases_${Date.now()}.xls`;
    document.body.appendChild(downloadLink);
    downloadLink.click();
    downloadLink.removeChild(downloadLink);
  });

  // Export JSON
  btnExportJson.addEventListener('click', () => {
    if (!filteredTestCases.length) return;

    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(filteredTestCases, null, 2));
    const downloadAnchor = document.createElement('a');
    downloadAnchor.setAttribute("href", dataStr);
    downloadAnchor.setAttribute("download", `QA_TestCases_${Date.now()}.json`);
    document.body.appendChild(downloadAnchor);
    downloadAnchor.click();
    downloadAnchor.remove();
  });

  // Copy Markdown / Jira Format
  btnCopyMarkdown.addEventListener('click', () => {
    if (!filteredTestCases.length) return;

    let md = `| Test Scenario ID | Test Case ID | Test Case Description | Test Step | Expected Result ("should be") | Stage Status | Prod Status |\n`;
    md += `|---|---|---|---|---|---|---|\n`;

    filteredTestCases.forEach(tc => {
      const stepSingleLine = tc.testStep.replace(/\n/g, ' ');
      md += `| ${tc.testScenarioId} | ${tc.testCaseId} | ${tc.testCaseDescription} | ${stepSingleLine} | ${tc.expectedResult} | ${tc.statusStage} | ${tc.statusProd} |\n`;
    });

    navigator.clipboard.writeText(md).then(() => {
      alert(`Copied ${filteredTestCases.length} test cases to clipboard in Markdown table format!`);
    });
  });

  // Add Custom Test Case with Full 12-Column Format Fields
  btnAddTestCase.addEventListener('click', () => {
    if (!currentReport) return;

    modalTitle.textContent = "Add Custom Test Case (12-Column Format)";
    const defaultTcId = `TC-${String(currentReport.testCases.length + 1).padStart(4, '0')}`;
    const today = new Date().toISOString().split('T')[0];

    const defaultSecId = currentReport.sections[0]?.id || 'SEC-001';
    const defaultSecObj = currentReport.sections[0] || { name: 'General Section' };
    const defaultTsId = `TS-${defaultSecId}`;
    const defaultTsDesc = `Exhaustive verification of functional workflows, UI alignment, accessibility, security, and performance for '${defaultSecObj.name}' section.`;

    modalBody.innerHTML = `
      <div class="modal-field">
        <label><strong>1. Target Page Section:</strong></label>
        <select id="customSecSelect" class="select-glass-filter" style="width: 100%;">
          ${currentReport.sections.map(s => `<option value="${s.id}">${s.name}</option>`).join('')}
        </select>
      </div>

      <div class="modal-field-grid" style="display: grid; grid-template-columns: 1fr 2fr; gap: 10px;">
        <div>
          <label><strong>2. Test Scenario ID:</strong></label>
          <input type="text" id="customTsId" class="select-glass-filter" style="width: 100%;" value="${defaultTsId}">
        </div>
        <div>
          <label><strong>3. Test Case ID:</strong></label>
          <input type="text" id="customTcId" class="select-glass-filter" style="width: 100%;" value="${defaultTcId}">
        </div>
      </div>

      <div class="modal-field">
        <label><strong>4. Test Scenario Description:</strong></label>
        <input type="text" id="customTsDesc" class="select-glass-filter" style="width: 100%;" value="${escapeHtml(defaultTsDesc)}">
      </div>

      <div class="modal-field">
        <label><strong>5. Test Case Description:</strong></label>
        <input type="text" id="customTitle" class="select-glass-filter" style="width: 100%;">
      </div>

      <div class="modal-field">
        <label><strong>6. Test Step (one step per line):</strong></label>
        <textarea id="customSteps" rows="3" class="select-glass-filter" style="width: 100%;"></textarea>
      </div>

      <div class="modal-field">
        <label><strong>7. Test Data:</strong></label>
        <input type="text" id="customData" class="select-glass-filter" style="width: 100%;">
      </div>

      <div class="modal-field">
        <label><strong>8. Expected Result (should contain "should be"):</strong></label>
        <input type="text" id="customExpected" class="select-glass-filter" style="width: 100%;">
      </div>

      <div class="modal-field">
        <label><strong>9. Actual Result:</strong></label>
        <input type="text" id="customActual" class="select-glass-filter" style="width: 100%;" value="Pending Execution / Untested">
      </div>

      <div class="modal-field-grid" style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
        <div>
          <label><strong>10. Executed Date (Stage):</strong></label>
          <input type="date" id="customDateStage" class="select-glass-filter" style="width: 100%;" value="${today}">
        </div>
        <div>
          <label><strong>11. Status on Stage Environment:</strong></label>
          <select id="customStatusStage" class="select-glass-filter" style="width: 100%;">
            <option value="Untested" selected>Untested</option>
            <option value="Pass">Pass</option>
            <option value="Fail">Fail</option>
            <option value="Blocked">Blocked</option>
          </select>
        </div>
      </div>

      <div class="modal-field-grid" style="display: grid; grid-template-columns: 1fr 1fr; gap: 10px;">
        <div>
          <label><strong>12. Executed Date (Prod):</strong></label>
          <input type="date" id="customDateProd" class="select-glass-filter" style="width: 100%;" value="">
        </div>
        <div>
          <label><strong>13. Status on Production:</strong></label>
          <select id="customStatusProd" class="select-glass-filter" style="width: 100%;">
            <option value="Untested" selected>Untested</option>
            <option value="Pass">Pass</option>
            <option value="Fail">Fail</option>
            <option value="Blocked">Blocked</option>
          </select>
        </div>
      </div>
    `;

    // Dynamic update scenario ID & description when section selection changes
    const secSelect = document.getElementById('customSecSelect');
    secSelect.addEventListener('change', () => {
      const selectedId = secSelect.value;
      const secObj = currentReport.sections.find(s => s.id === selectedId);
      document.getElementById('customTsId').value = `TS-${selectedId}`;
      if (secObj) {
        document.getElementById('customTsDesc').value = `Exhaustive verification of functional workflows, UI alignment, accessibility, security, and performance for '${secObj.name}' section.`;
      }
    });

    modalBackdrop.classList.remove('hidden');

    btnModalSave.onclick = () => {
      const secId = secSelect.value;
      const secObj = currentReport.sections.find(s => s.id === secId);
      
      const tsId = document.getElementById('customTsId').value.trim() || `TS-${secId}`;
      const tsDesc = document.getElementById('customTsDesc').value.trim() || `Verification of '${secObj ? secObj.name : 'Custom Section'}'`;
      const tcId = document.getElementById('customTcId').value.trim() || defaultTcId;
      const desc = document.getElementById('customTitle').value.trim();
      const stepsText = document.getElementById('customSteps').value.trim();
      const testData = document.getElementById('customData').value.trim() || 'N/A';
      let expectedResult = document.getElementById('customExpected').value.trim() || 'The component should be working properly.';
      const actualResult = document.getElementById('customActual').value.trim() || 'Pending Execution / Untested';
      const dateStage = document.getElementById('customDateStage').value;
      const statusStage = document.getElementById('customStatusStage').value;
      const dateProd = document.getElementById('customDateProd').value;
      const statusProd = document.getElementById('customStatusProd').value;

      if (!desc) return alert('Please enter a test case description');

      if (!expectedResult.toLowerCase().includes('should be')) {
        expectedResult = `The expected result should be that ${expectedResult}`;
      }

      const newTc = {
        testScenarioId: tsId,
        testScenarioDescription: tsDesc,
        testCaseId: tcId,
        testCaseDescription: desc,
        testStep: stepsText || '1. Perform action',
        testData,
        expectedResult,
        actualResult,
        executedDateStage: dateStage || today,
        statusStage,
        executedDateProd: dateProd || '',
        statusProd,
        sectionId: secId,
        sectionName: secObj ? secObj.name : 'Custom Section',
        type: 'Positive',
        severity: 'Major',
        priority: 'P1'
      };

      currentReport.testCases.unshift(newTc);
      modalBackdrop.classList.add('hidden');
      applyFilters();
    };
  });

  btnModalClose.addEventListener('click', () => modalBackdrop.classList.add('hidden'));
  btnModalCancel.addEventListener('click', () => modalBackdrop.classList.add('hidden'));

  // Utility
  function escapeHtml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // Seamless parent-iframe auto-expansion manager (Zero runaway loops, zero clipping)
  let lastReportedHeight = 0;
  function notifyParentHeight() {
    try {
      const hero = document.querySelector('.hero-search');
      const main = document.querySelector('.main-container');
      const heroH = hero ? (hero.offsetHeight || 0) : 0;
      const mainH = main ? (main.offsetHeight || 0) : 0;

      // Calculate true content height from actual DOM child components only.
      // NEVER use body.scrollHeight or documentElement.scrollHeight as they expand with the iframe viewport!
      const contentHeight = Math.max(heroH + mainH + 24, 480);
      const h = Math.ceil(contentHeight);

      // Dispatch postMessage only when height changes by >= 8px
      if (Math.abs(h - lastReportedHeight) >= 8) {
        lastReportedHeight = h;
        if (window.parent && window.parent !== window) {
          window.parent.postMessage({ type: 'RESIZE_IFRAME', iframeId: 'testcaseGen', height: h }, '*');
        }
      }
    } catch (e) {}
  }

  // Schedule multiple height notifications across render frames to guarantee instant auto-expansion on 1st click
  function scheduleHeightSync() {
    notifyParentHeight();
    if (typeof window !== 'undefined' && window.requestAnimationFrame) {
      window.requestAnimationFrame(notifyParentHeight);
    }
    setTimeout(notifyParentHeight, 50);
    setTimeout(notifyParentHeight, 150);
    setTimeout(notifyParentHeight, 350);
    setTimeout(notifyParentHeight, 750);
    setTimeout(notifyParentHeight, 1500);
  }

  // Initial notification and on window resize
  scheduleHeightSync();
  window.addEventListener('resize', scheduleHeightSync);

  // Sync on webfont loading events and dynamic glyph renders
  if (document.fonts) {
    if (document.fonts.ready) {
      document.fonts.ready.then(scheduleHeightSync);
    }
    try {
      document.fonts.addEventListener('loadingdone', scheduleHeightSync);
    } catch (_) {}
  }

  // ResizeObserver fires whenever content dimensions change
  if (window.ResizeObserver) {
    const main = document.querySelector('.main-container');
    const results = document.getElementById('resultsWorkspace');
    const ro = new ResizeObserver(() => {
      notifyParentHeight();
    });
    if (main) ro.observe(main);
    if (results) ro.observe(results);
    if (document.body) ro.observe(document.body);
  }

  // Parent-scroll-aware reveal for result sections & cards inside iframe
  (function initTcScrollReveal() {
    if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    function revealVisibleCards() {
      const frameEl = window.frameElement;
      const parentWin = frameEl ? window.parent : window;
      const frameTop = frameEl ? frameEl.getBoundingClientRect().top : 0;
      const viewH = parentWin.innerHeight || window.innerHeight;
      document.querySelectorAll('.glass-card, .metric-glass-box').forEach(el => {
        if (el.offsetParent === null || el.dataset.tcRevealed) return;
        const rect = el.getBoundingClientRect();
        if (rect.height > 0 && frameTop + rect.top < viewH * 0.98) {
          el.dataset.tcRevealed = '1';
          el.classList.add('tc-revealed');
        }
      });
    }
    if (window.frameElement && window.parent) {
      window.parent.addEventListener('scroll', revealVisibleCards, { passive: true });
      window.parent.addEventListener('resize', revealVisibleCards, { passive: true });
    }
    window.addEventListener('scroll', revealVisibleCards, { passive: true });
    revealVisibleCards();
  })();
});
