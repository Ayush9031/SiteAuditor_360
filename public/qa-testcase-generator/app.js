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

  // Demo Sample URL
  btnSampleUrl.addEventListener('click', () => {
    inputUrl.value = 'http://3.209.68.239/atu/contact-us.php';
    urlForm.dispatchEvent(new Event('submit'));
  });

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
    if (analyzeAbortController) {
      analyzeAbortController.abort();
      analyzeAbortController = null;
    }
    const btnStopUrl = document.getElementById('btnStopUrlAnalyze');
    const btnStopHtml = document.getElementById('btnStopHtmlAnalyze');
    const btnUrl = document.getElementById('btnAnalyzeUrl');
    const btnHtml = document.getElementById('btnAnalyzeHtml');

    if (btnStopUrl) btnStopUrl.classList.add('hidden');
    if (btnStopHtml) btnStopHtml.classList.add('hidden');
    if (btnUrl) { btnUrl.disabled = false; btnUrl.innerHTML = '<i class="fa-solid fa-bolt"></i> Analyze & Generate Test Cases'; }
    if (btnHtml) { btnHtml.disabled = false; btnHtml.innerHTML = '<i class="fa-solid fa-microchip"></i> Parse HTML & Generate Test Cases'; }
    if (loadingState) loadingState.classList.add('hidden');

    errorMessage.textContent = 'Analysis stopped by user.';
    errorAlert.classList.remove('hidden');
    scheduleHeightSync();
  }
  window.stopAnalysis = stopAnalysis;
  window.stopActiveAnalysis = stopAnalysis;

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

    if (forms.length > 0) {
      sections.push({
        id: `SEC-${String(secIdx++).padStart(3, '0')}`,
        name: 'Interactive Input & Form Section',
        type: 'Interactive Form',
        anchorId: 'form',
        headings: [{ tag: 'H3', text: 'Contact / Form Container' }],
        inputs: [
          { type: 'text', name: 'fullname', placeholder: 'Full Name', required: true },
          { type: 'email', name: 'email', placeholder: 'Email Address', required: true }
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

    if (btnStopUrl) btnStopUrl.classList.remove('hidden');
    if (btnStopHtml) btnStopHtml.classList.remove('hidden');
    if (btnUrl) { btnUrl.disabled = true; btnUrl.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Analyzing...'; }
    if (btnHtml) { btnHtml.disabled = true; btnHtml.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Parsing...'; }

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
      if (payload.rawHtml) {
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

  // Seamless parent-iframe auto-expansion manager (Zero clipping, zero CLS)
  let lastReportedHeight = 0;
  function notifyParentHeight() {
    try {
      const hero = document.querySelector('.hero-search');
      const main = document.querySelector('.main-container');
      const results = document.getElementById('resultsWorkspace');
      const body = document.body;
      const docEl = document.documentElement;

      const bodyScroll = body ? body.scrollHeight : 0;
      const bodyOffset = body ? body.offsetHeight : 0;
      const docScroll = docEl ? docEl.scrollHeight : 0;
      const heroH = hero ? (hero.offsetHeight || 0) : 0;
      const mainScroll = main ? (main.scrollHeight || main.offsetHeight || 0) : 0;
      const combined = heroH + mainScroll;

      // Comprehensive height calculation: never artificially constrain to 535px when content is present
      const contentHeight = Math.max(bodyScroll, bodyOffset, docScroll, combined, 535);
      const h = Math.ceil(contentHeight) + 20;

      // Dispatch postMessage whenever height changes by >= 2px
      if (Math.abs(h - lastReportedHeight) >= 2) {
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
});
