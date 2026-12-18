// WebMCP (Web Model Context Protocol) Polyfill for Autonomous AI Agents & Browsers
(function() {
  if (typeof window !== 'undefined' && !window.modelContext) {
    window.modelContext = {
      manifestUrl: '/webmcp.json',
      getTools: async function() {
        try {
          const res = await fetch('/webmcp.json');
          const data = await res.json();
          return data.tools || [];
        } catch(e) {
          return [];
        }
      }
    };
    if (typeof navigator !== 'undefined' && !navigator.modelContext) {
      try {
        Object.defineProperty(navigator, 'modelContext', {
          value: window.modelContext,
          configurable: true,
          enumerable: true
        });
      } catch(e) {}
    }
  }
})();

function escapeHtml(s) {
  if (s === null || s === undefined) return "";
  return String(s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
// Theme Toggle (Dark Mode / Light Mode)
function syncThemeToIframes(theme) {
  const currentTheme = theme || document.documentElement.getAttribute('data-theme') || 'light';
  const isDark = currentTheme === 'dark';
  ['seoComparatorIframe', 'testcaseGenIframe'].forEach(id => {
    const iframe = document.getElementById(id);
    if (!iframe) return;
    try {
      const doc = iframe.contentDocument || iframe.contentWindow?.document;
      if (doc && doc.documentElement) {
        if (doc.documentElement.getAttribute('data-theme') !== currentTheme) {
          doc.documentElement.setAttribute('data-theme', currentTheme);
        }
        doc.documentElement.classList.toggle('dark', isDark);
      }
    } catch (_) {}
    try {
      iframe.contentWindow?.postMessage({ type: 'SET_THEME', theme: currentTheme }, '*');
    } catch (_) {}
  });
}

function applyRootTheme(theme) {
  const resolved = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', resolved);
  document.documentElement.classList.toggle('dark', resolved === 'dark');
  syncThemeToIframes(resolved);
  return resolved;
}

function initTheme() {
  try {
    const saved = sessionStorage.getItem('siteauditor_theme');
    const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    const currentTheme = saved || (prefersDark ? 'dark' : 'light');
    applyRootTheme(currentTheme);
  } catch (_) {}
}

function toggleTheme() {
  const current = (document.documentElement.getAttribute('data-theme') === 'dark' || document.documentElement.classList.contains('dark')) ? 'dark' : 'light';
  const next = current === 'dark' ? 'light' : 'dark';
  applyRootTheme(next);
  try {
    sessionStorage.setItem('siteauditor_theme', next);
  } catch (_) {}
  trackGtmEvent('theme_toggled', { theme: next });
}

if (typeof window !== 'undefined' && window.matchMedia) {
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', e => {
    if (!sessionStorage.getItem('siteauditor_theme')) {
      applyRootTheme(e.matches ? 'dark' : 'light');
    }
  });
}

// Immediately initialize theme on script evaluation
initTheme();
// Google Tag Manager & Google Analytics 4 Event Dispatcher
function trackGtmEvent(eventName, params = {}) {
  try {
    window.dataLayer = window.dataLayer || [];
    window.dataLayer.push({
      event: eventName,
      ...params,
      timestamp: Date.now()
    });
    if (typeof window.gtag === 'function') {
      window.gtag('event', eventName, params);
    }
  } catch (e) {
    // Ignore tracking errors in headless/offline modes
  }
}

let eventSource = null;

// Google PageSpeed client API key fallback (FREE - 25,000 queries/day)
const CLIENT_PSI_API_KEY = "AIzaSyAx5fZ3XPk9hTxkXlGe5N32NIo85aU9XXI";

// Safe JSON fetch wrapper that guards against HTML error pages (e.g. Cloudflare Pages 404/SPA fallbacks)
async function safeFetchJson(url, options = {}) {
  const res = await fetch(url, options);
  const contentType = (res.headers.get("content-type") || "").toLowerCase();
  const text = await res.text();
  const trimmed = text.trim();

  if (trimmed.startsWith("<!DOCTYPE") || trimmed.startsWith("<html") || (!contentType.includes("application/json") && trimmed.startsWith("<"))) {
    throw new Error("Server returned an HTML page instead of API JSON data. Ensure the backend server is running.");
  }

  let data;
  try {
    data = JSON.parse(text);
  } catch (err) {
    throw new Error(`Invalid JSON received from server: ${err.message}`);
  }

  if (!res.ok) {
    throw new Error(data.error || data.message || `Request failed with HTTP status ${res.status}`);
  }

  return data;
}

// Transform Google PageSpeed Insights REST API response to SiteAuditor 360 data format
function formatPsiResult(apiData, strategy) {
  const lighthouseResult = apiData.lighthouseResult || {};
  const audits = lighthouseResult.audits || {};
  const categories = lighthouseResult.categories || {};

  const scoreToStatus = (score) => {
    if (score === null || score === undefined) return "average";
    if (score >= 0.9) return "good";
    if (score >= 0.5) return "average";
    return "poor";
  };

  const getMetric = (id) => {
    const a = audits[id];
    if (!a) return null;
    return { value: a.numericValue, displayValue: a.displayValue, status: scoreToStatus(a.score) };
  };

  const crux = apiData.loadingExperience?.metrics || {};
  const cruxCategory = (key) => {
    const m = crux[key];
    if (!m) return null;
    return { percentile: m.percentile, category: m.category?.toLowerCase() || "average" };
  };

  return {
    scores: {
      performance: Math.round((categories.performance?.score || 0) * 100),
      accessibility: Math.round((categories.accessibility?.score || 0) * 100),
      bestPractices: Math.round((categories["best-practices"]?.score || 0) * 100),
      seo: Math.round((categories.seo?.score || 0) * 100),
    },
    coreWebVitals: {
      fcp: getMetric("first-contentful-paint"),
      lcp: getMetric("largest-contentful-paint"),
      tbt: getMetric("total-blocking-time"),
      cls: getMetric("cumulative-layout-shift"),
      speedIndex: getMetric("speed-index"),
      inp: getMetric("interaction-to-next-paint")
    },
    cruxData: {
      overallCategory: apiData.loadingExperience?.overall_category || null,
      fcp: cruxCategory("FIRST_CONTENTFUL_PAINT_MS"),
      lcp: cruxCategory("LARGEST_CONTENTFUL_PAINT_MS"),
      cls: cruxCategory("CUMULATIVE_LAYOUT_SHIFT_SCORE"),
      inp: cruxCategory("INTERACTION_TO_NEXT_PAINT"),
      ttfb: cruxCategory("EXPERIMENTAL_TIME_TO_FIRST_BYTE")
    },
    opportunities: Object.values(audits || {})
      .filter(a => a.details && a.details.type === "opportunity" && a.score !== null && a.score < 1)
      .sort((a, b) => (a.score || 0) - (b.score || 0))
      .map(a => ({ title: a.title, description: a.description, savings: a.displayValue || "N/A" }))
  };
}

// ─── GLOBAL ABORT CONTROLLERS & STOP HANDLERS ───
let pagespeedAbortController = null;
let a11yClassicAbortController = null;
let w3cAbortController = null;
let a11y2AbortController = null;
let secHeadersAbortController = null;
let seoAbortController = null;

function stopSinglePagespeed() {
  if (pagespeedAbortController) {
    pagespeedAbortController.abort();
    pagespeedAbortController = null;
  }
  const loader = document.getElementById("pagespeedLoader");
  if (loader) loader.classList.add("hidden");
  const stopBtn = document.getElementById("pagespeedStopBtn");
  if (stopBtn) stopBtn.classList.add("hidden");
  const btn = document.getElementById("pagespeedRunBtn");
  if (btn) { btn.disabled = false; btn.textContent = "Check Page Speed"; }
  const mobileStatus = document.getElementById("singleMobileStatus");
  const desktopStatus = document.getElementById("singleDesktopStatus");
  if (mobileStatus) { mobileStatus.textContent = "Stopped"; mobileStatus.style.color = "var(--color-orange)"; }
  if (desktopStatus) { desktopStatus.textContent = "Stopped"; desktopStatus.style.color = "var(--color-orange)"; }
}

let deadlinkCrawlAborted = false;
let deadlinkChunkAbortController = null;

function stopSingleDeadlinks() {
  deadlinkCrawlAborted = true;
  if (eventSource) {
    eventSource.close();
    eventSource = null;
  }
  if (deadlinkChunkAbortController) {
    deadlinkChunkAbortController.abort();
    deadlinkChunkAbortController = null;
  }
  const btn = document.getElementById("deadlinksRunBtn");
  if (btn) { btn.disabled = false; btn.textContent = "Check Links"; }
  const stopBtn = document.getElementById("deadlinksStopBtn");
  if (stopBtn) stopBtn.classList.add("hidden");
  const statusEls = [document.getElementById("crawlerStatusText"), document.getElementById("singleCrawlerStatusText")].filter(Boolean);
  statusEls.forEach(el => {
    el.textContent = "Link check stopped.";
    el.style.color = "var(--color-orange)";
    el.style.animation = "none";
  });
}

function stopSingleA11yClassic() {
  if (a11yClassicAbortController) {
    a11yClassicAbortController.abort();
    a11yClassicAbortController = null;
  }
  const loader = document.getElementById("a11yClassicLoader");
  if (loader) loader.classList.add("hidden");
  const stopBtn = document.getElementById("a11yClassicStopBtn");
  if (stopBtn) stopBtn.classList.add("hidden");
  const btn = document.getElementById("a11yClassicRunBtn");
  if (btn) { btn.disabled = false; btn.textContent = "Run Accessibility Audit"; }
}

function stopSingleW3c() {
  if (w3cAbortController) {
    w3cAbortController.abort();
    w3cAbortController = null;
  }
  const loader = document.getElementById("w3cLoader");
  if (loader) loader.classList.add("hidden");
  const stopBtn = document.getElementById("w3cStopBtn");
  if (stopBtn) stopBtn.classList.add("hidden");
  const btn = document.getElementById("w3cRunBtn");
  if (btn) { btn.disabled = false; btn.textContent = "Validate HTML"; }
  const statusBadges = [document.getElementById("w3cStatusBadge"), document.getElementById("singleW3cStatusBadge")].filter(Boolean);
  statusBadges.forEach(el => { el.textContent = "Stopped"; el.className = "status-badge"; });
}

function stopSingleSecurity() {
  securityScanCancelled = true;
  if (securityEventSource) {
    securityEventSource.close();
    securityEventSource = null;
  }
  const btn = document.getElementById("securityRunBtn");
  if (btn) { btn.disabled = false; btn.textContent = "Start Security Scan"; }
  const stopBtn = document.getElementById("securityStopBtn");
  if (stopBtn) stopBtn.classList.add("hidden");
  const statusEls = [document.getElementById("securityStatusText"), document.getElementById("singleSecurityStatusText")].filter(Boolean);
  statusEls.forEach(el => {
    el.textContent = "Security scan stopped.";
    el.style.color = "var(--color-orange)";
  });
}

function stopAccessibilityTest2() {
  if (a11y2AbortController) {
    a11y2AbortController.abort();
    a11y2AbortController = null;
  }
  const loader = document.getElementById("a11y2Loader");
  if (loader) loader.classList.add("hidden");
  const stopBtn = document.getElementById("a11y2StopBtn");
  if (stopBtn) stopBtn.classList.add("hidden");
  const runBtn = document.getElementById("a11y2RunBtn");
  if (runBtn) { runBtn.disabled = false; runBtn.textContent = "Run WCAG Audit"; }
  const errorBanner = document.getElementById("a11y2Error");
  if (errorBanner) {
    errorBanner.classList.remove("hidden");
    const errMsg = document.getElementById("a11y2ErrorMsg");
    if (errMsg) errMsg.textContent = "Accessibility audit stopped.";
  }
}

function stopSecurityHeadersScan() {
  if (secHeadersAbortController) {
    secHeadersAbortController.abort();
    secHeadersAbortController = null;
  }
  const loader = document.getElementById("secHeadersLoader");
  if (loader) loader.classList.add("hidden");
  const stopBtn = document.getElementById("secHeadersStopBtn");
  if (stopBtn) stopBtn.classList.add("hidden");
  const runBtn = document.getElementById("secHeadersRunBtn");
  if (runBtn) { runBtn.disabled = false; runBtn.textContent = "Check Headers"; }
  const errorBanner = document.getElementById("secHeadersError");
  if (errorBanner) {
    errorBanner.classList.remove("hidden");
    const errMsg = document.getElementById("secErrorMsg");
    if (errMsg) errMsg.textContent = "Security headers check stopped.";
    const errTitle = document.getElementById("secErrorTitle");
    if (errTitle) errTitle.textContent = "Check Stopped";
  }
}

function stopSingleSeo() {
  if (seoAbortController) {
    seoAbortController.abort();
    seoAbortController = null;
  }
  const loader = document.getElementById("seoLoading");
  if (loader) loader.classList.add("hidden");
  const stopBtn = document.getElementById("btnStopSeo");
  if (stopBtn) stopBtn.classList.add("hidden");
  const runBtn = document.getElementById("btnRunSeo");
  if (runBtn) {
    runBtn.disabled = false;
    runBtn.innerHTML = '<span>Start SEO Audit</span><svg class="btn-arrow" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>';
  }
}

function stopSeoComparator() {
  const iframe = document.getElementById("seoComparatorIframe");
  if (iframe) {
    try {
      if (iframe.contentWindow && typeof iframe.contentWindow.stopActiveComparison === 'function') {
        iframe.contentWindow.stopActiveComparison();
      } else {
        iframe.src = iframe.src;
      }
    } catch (_) {
      iframe.src = iframe.src;
    }
  }
}

function stopTestcaseGenerator() {
  const iframe = document.getElementById("testcaseGenIframe");
  if (iframe) {
    try {
      if (iframe.contentWindow && typeof iframe.contentWindow.stopActiveAnalysis === 'function') {
        iframe.contentWindow.stopActiveAnalysis();
      } else {
        iframe.src = iframe.src;
      }
    } catch (_) {
      iframe.src = iframe.src;
    }
  }
}

function stopFullAudit() {
  stopSinglePagespeed();
  stopSingleDeadlinks();
  stopSingleA11yClassic();
  stopSingleW3c();
  stopSingleSecurity();
  const stopBtn = document.getElementById("stopFullAuditBtn");
  if (stopBtn) stopBtn.classList.add("hidden");
  const analyzeBtn = document.getElementById("analyzeBtn");
  if (analyzeBtn) {
    analyzeBtn.disabled = false;
    analyzeBtn.textContent = "Analyze";
  }
}


// ─── ACCESSIBILITY & KEYBOARD NAVIGATION (ENTER, TAB, ARROWS, ESCAPE) ───
document.addEventListener("DOMContentLoaded", () => {
  // 1. Enter key support on all tool inputs
  const enterBindings = [
    { id: "pagespeedUrlInput", handler: runSinglePagespeed },
    { id: "deadlinksUrlInput", handler: runSingleDeadlinks },
    { id: "a11yClassicUrlInput", handler: runSingleA11yClassic },
    { id: "w3cUrlInput", handler: runSingleW3c },
    { id: "securityUrlInput", handler: runSingleSecurity },
    { id: "a11y2UrlInput", handler: runAccessibilityTest2 },
    { id: "secHeadersUrlInput", handler: runSecurityHeadersScan },
    { id: "singleSeoUrl", handler: runSingleSeo }
  ];

  const w3cForm = document.querySelector("#w3cView form");
  if (w3cForm) w3cForm.setAttribute("novalidate", "novalidate");
  const secForm = document.querySelector("#securityView form");
  if (secForm) secForm.setAttribute("novalidate", "novalidate");

  enterBindings.forEach(({ id, handler }) => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          handler();
        }
      });
    }
  });

  // 1b. Live URL input synchronization across all tool search boxes
  const allToolInputs = [
    "pagespeedUrlInput",
    "deadlinksUrlInput",
    "a11yClassicUrlInput",
    "w3cUrlInput",
    "securityUrlInput",
    "a11y2UrlInput",
    "secHeadersUrlInput",
    "singleSeoUrl",
    "ieTargetUrl"
  ];

  allToolInputs.forEach(inputId => {
    const el = document.getElementById(inputId);
    if (el) {
      el.addEventListener("input", (e) => {
        const val = e.target.value;
        allToolInputs.forEach(otherId => {
          if (otherId !== inputId) {
            const otherEl = document.getElementById(otherId);
            if (otherEl && otherEl.value !== val) {
              otherEl.value = val;
            }
          }
        });
      });
    }
  });

  // 2. Test selector chips - Keyboard toggle with Enter or Space
  document.querySelectorAll(".test-chip").forEach(chip => {
    chip.setAttribute("tabindex", "0");
    chip.setAttribute("role", "checkbox");
    const checkbox = chip.querySelector("input[type=checkbox]");
    if (checkbox) {
      chip.setAttribute("aria-checked", checkbox.checked ? "true" : "false");
      checkbox.addEventListener("change", (e) => {
        chip.classList.toggle("active", e.target.checked);
        chip.setAttribute("aria-checked", e.target.checked ? "true" : "false");
      });
    }

    chip.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        if (checkbox) {
          checkbox.checked = !checkbox.checked;
          checkbox.dispatchEvent(new Event("change"));
        }
      }
    });
  });

  // 3. Tab Switcher Navigation - Keyboard arrow keys, Enter, and Space across all 11 tabs
  const navTabs = [
    document.getElementById("tabPagespeed"),
    document.getElementById("tabDeadlinks"),
    document.getElementById("tabA11yClassic"),
    document.getElementById("tabW3c"),
    document.getElementById("tabSecurity"),
    document.getElementById("tabA11y2"),
    document.getElementById("tabSecHeaders"),
    document.getElementById("tabSeo"),
    document.getElementById("tabImageExtractor"),
    document.getElementById("tabSeoComparator"),
    document.getElementById("tabTestcaseGen")
  ].filter(Boolean);

  navTabs.forEach((tab, index) => {
    tab.setAttribute("role", "tab");
    tab.setAttribute("aria-selected", tab.classList.contains("active") ? "true" : "false");
    tab.addEventListener("keydown", (e) => {
      if (e.key === "ArrowRight" || e.key === "ArrowDown") {
        e.preventDefault();
        const next = navTabs[(index + 1) % navTabs.length];
        next.focus();
        next.click();
      } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
        e.preventDefault();
        const prev = navTabs[(index - 1 + navTabs.length) % navTabs.length];
        prev.focus();
        prev.click();
      }
    });
  });

  // 5. Accordion headers - Keyboard toggle with Enter or Space
  document.querySelectorAll(".accordion-header").forEach(header => {
    header.setAttribute("tabindex", "0");
    header.setAttribute("role", "button");
    header.setAttribute("aria-expanded", "false");
    header.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        header.click();
        const isOpen = header.closest(".accordion-section")?.classList.contains("open");
        header.setAttribute("aria-expanded", isOpen ? "true" : "false");
      }
    });
  });

  // 6. W3C filter labels - Keyboard toggle with Enter or Space
  document.querySelectorAll(".w3c-filter-label").forEach(label => {
    label.setAttribute("tabindex", "0");
    label.setAttribute("role", "button");
    label.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        label.click();
      }
    });
  });

  // 7. Global Modal Keydown Listener (Escape key to close, Tab trapping)
  document.addEventListener("keydown", (e) => {
    const modalBackdrop = document.getElementById("a11y2ModalBackdrop");
    if (!modalBackdrop || modalBackdrop.classList.contains("hidden")) return;

    if (e.key === "Escape") {
      e.preventDefault();
      closeA11y2Modal();
      return;
    }

    if (e.key === "Tab") {
      const focusable = modalBackdrop.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])');
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];

      if (e.shiftKey) {
        if (document.activeElement === first) {
          e.preventDefault();
          last.focus();
        }
      } else {
        if (document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    }
  });
});

function toggleAccordion(id) {
  const content = document.getElementById(id);
  const section = content.closest('.accordion-section');
  section.classList.toggle('open');
}

function filterW3c(type, el) {
  // Update active state of labels
  document.querySelectorAll('.w3c-filter-label').forEach(label => label.classList.remove('active'));
  el.classList.add('active');

  const cards = document.querySelectorAll('.w3c-card');
  cards.forEach(card => {
    if (type === 'all') {
      card.classList.remove('hidden');
    } else {
      if (card.classList.contains(`w3c-item-${type}`)) {
        card.classList.remove('hidden');
      } else {
        card.classList.add('hidden');
      }
    }
  });
  if (typeof window.__refreshScrollReveals === "function") {
    requestAnimationFrame(window.__refreshScrollReveals);
  }
}

function isTestEnabled(id) {
  return document.getElementById(id).checked;
}

function syncGlobalUrl(url) {
  if (!url) return;
  const allToolInputs = [
    "urlInput",
    "pagespeedUrlInput",
    "deadlinksUrlInput",
    "a11yClassicUrlInput",
    "w3cUrlInput",
    "securityUrlInput",
    "a11y2UrlInput",
    "secHeadersUrlInput",
    "singleSeoUrl",
    "ieTargetUrl"
  ];
  allToolInputs.forEach(id => {
    const el = document.getElementById(id);
    if (el && el.value !== url) {
      el.value = url;
    }
  });
}

async function runFullAudit() {
  let url = document.getElementById("urlInput").value.trim();
  if (!url) return alert("Please enter a URL");

  if (!/^https?:\/\//i.test(url)) {
    url = 'https://' + url;
    document.getElementById("urlInput").value = url;
  }
  syncGlobalUrl(url);

  const runPagespeed = isTestEnabled("chkPagespeed");
  const runDeadlinks = isTestEnabled("chkDeadlinks");
  const runA11y = isTestEnabled("chkAccessibility");
  const runW3c = isTestEnabled("chkW3c");
  const runSecurity = isTestEnabled("chkSecurity");

  if (!runPagespeed && !runDeadlinks && !runA11y && !runW3c && !runSecurity) {
    return alert("Please select at least one test to run.");
  }

  trackGtmEvent('audit_initiated', {
    audit_type: 'full_audit',
    target_url: url,
    options: { pagespeed: runPagespeed, deadlinks: runDeadlinks, a11y: runA11y, w3c: runW3c, security: runSecurity }
  });

  // Reset UI
  document.getElementById("loader").classList.remove("hidden");
  document.getElementById("results").classList.add("hidden");

  // Show/hide sections based on selection
  document.getElementById("pagespeedBlock").style.display = runPagespeed ? "" : "none";
  document.getElementById("deadlinkBlock").style.display = runDeadlinks ? "" : "none";
  document.getElementById("accessibilityBlock").style.display = runA11y ? "" : "none";
  document.getElementById("w3cBlock").style.display = runW3c ? "" : "none";
  document.getElementById("securityBlock").style.display = runSecurity ? "" : "none";

  if (runDeadlinks) {
    document.getElementById("crawlerTableBody").innerHTML = "";
    document.getElementById("crawlerEmptyState").style.display = "block";
    document.getElementById("crawledCount").textContent = "0";
    document.getElementById("queuedCount").textContent = "0";
    document.getElementById("brokenCount").textContent = "0";
    const statusEl = document.getElementById("crawlerStatusText");
    statusEl.textContent = "🕷️ Crawling in progress...";
    statusEl.style.color = "var(--color-blue)";
    statusEl.style.animation = "pulse 1.5s infinite";
  }

  if (runPagespeed) {
    resetPanel("mobile");
    resetPanel("desktop");
    document.getElementById("mobileStatus").textContent = "⏳ Scanning...";
    document.getElementById("desktopStatus").textContent = "⏳ Waiting...";
  }

  if (runA11y) {
    document.getElementById("waveSummary").innerHTML = "<p style='padding:16px; color:#94a3b8;'>⏳ Scanning...</p>";
  }

  if (runW3c) {
    document.getElementById("w3cStatusText").textContent = "⏳ Scanning...";
    document.getElementById("w3cStatusText").style.color = "var(--color-blue)";
    document.getElementById("w3cStatusBadge").textContent = "⏳ Scanning...";
    document.getElementById("w3cStatusBadge").className = "status-badge scanning";
    document.getElementById("w3cCountTotal").textContent = "0";
    document.getElementById("w3cCountErrors").textContent = "0";
    document.getElementById("w3cCountWarnings").textContent = "0";
    document.getElementById("w3cIssues").innerHTML = "";
    document.getElementById("w3cBlock").classList.remove("open");
  }

  if (runSecurity) {
    document.getElementById("securityScoreText").textContent = "⏳ Scanning...";
    document.getElementById("securityScoreText").style.color = "var(--color-primary)";
    document.getElementById("securityStatusText").textContent = "Connecting to security services...";
    document.getElementById("securityStatusText").style.color = "var(--color-text-secondary)";
    document.getElementById("securityTableBody").innerHTML = "";
    document.getElementById("securityEmptyState").style.display = "block";
    document.getElementById("securityEmptyState").textContent = "Waiting for results...";
  }

  document.getElementById("results").classList.remove("hidden");
  document.getElementById("loader").classList.add("hidden");

  const stopBtn = document.getElementById("stopFullAuditBtn");
  const analyzeBtn = document.getElementById("analyzeBtn");
  if (stopBtn) stopBtn.classList.remove("hidden");
  if (analyzeBtn) {
    analyzeBtn.disabled = true;
    analyzeBtn.textContent = "Auditing...";
  }

  // Run audits concurrently for maximum performance
  const parallelTasks = [];

  if (runPagespeed) {
    parallelTasks.push(fetchPageSpeedForPanel(url, "mobile"));
    parallelTasks.push(fetchPageSpeedForPanel(url, "desktop"));
  }

  if (runA11y) {
    parallelTasks.push(fetchAccessibility(url));
  }

  if (runW3c) {
    parallelTasks.push(runW3C(url));
  }

  // Background streaming tasks
  if (runDeadlinks) {
    startCrawler(url);
  }

  if (runSecurity) {
    startSecurityScan(url);
  }

  try {
    if (parallelTasks.length > 0) {
      await Promise.allSettled(parallelTasks);
    }
  } finally {
    if (stopBtn) stopBtn.classList.add("hidden");
    if (analyzeBtn) {
      analyzeBtn.disabled = false;
      analyzeBtn.textContent = "Analyze";
    }
  }
}

function resetPanel(prefix) {
  const cap = prefix.charAt(0).toUpperCase() + prefix.slice(1);
  const prefixes = [prefix, "single" + cap];

  prefixes.forEach(p => {
    const scoreEl = document.getElementById(`${p}Score`);
    const meterEl = document.getElementById(`${p}Meter`);
    const metricsEl = document.getElementById(`${p}Metrics`);
    const oppsEl = document.getElementById(`${p}Opps`);

    if (scoreEl) {
      scoreEl.textContent = "-";
      scoreEl.style.color = "var(--color-text-secondary)";
    }
    if (meterEl) {
      meterEl.style.strokeDashoffset = 126;
      meterEl.style.stroke = "var(--color-border)";
    }
    if (metricsEl) metricsEl.innerHTML = "";
    if (oppsEl) oppsEl.innerHTML = "";
  });
}

async function fetchPageSpeedForPanel(url, strategy, signal = null) {
  const cap = strategy.charAt(0).toUpperCase() + strategy.slice(1);
  const statusEls = [
    document.getElementById(`${strategy}Status`),
    document.getElementById(`single${cap}Status`)
  ].filter(Boolean);

  statusEls.forEach(el => {
    el.textContent = "⏳ Scanning...";
    el.style.color = "var(--color-blue)";
  });

  try {
    let data = null;
    try {
      data = await safeFetchJson(`/pagespeed?url=${encodeURIComponent(url)}&strategy=${strategy}&_t=${Date.now()}`, { signal });
    } catch (endpointErr) {
      if (endpointErr.name === 'AbortError') throw endpointErr;
      console.warn(`Local /pagespeed endpoint failed or returned non-JSON (${endpointErr.message}). Falling back to Google PageSpeed Insights REST API...`);
      // Direct client fallback to Google PageSpeed Insights API
      const directUrl = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(url)}&strategy=${strategy}&category=performance&category=accessibility&category=best-practices&category=seo&key=${CLIENT_PSI_API_KEY}`;
      const directRes = await fetch(directUrl, { signal });
      const directJson = await directRes.json();
      if (!directRes.ok || !directJson.lighthouseResult) {
        throw new Error(directJson.error?.message || "Google PageSpeed API request failed");
      }
      data = formatPsiResult(directJson, strategy);
    }

    renderPanel(strategy, data);
    recordQualivoraResult('pagespeed', {
      name: 'Performance Audit (PageSpeed)',
      url,
      score: Math.round(data.scores?.performance ?? 0),
      summary: `${strategy.toUpperCase()}: Performance ${Math.round(data.scores?.performance ?? 0)}/100, SEO ${data.scores?.seo ?? 0}/100, A11y ${data.scores?.accessibility ?? 0}/100`,
      status: 'Completed'
    });
    statusEls.forEach(el => {
      el.textContent = "✅ Done";
      el.style.color = "var(--color-green)";
    });
  } catch (e) {
    if (e.name === 'AbortError') {
      statusEls.forEach(el => {
        el.textContent = "⏹ Halted";
        el.style.color = "var(--color-orange)";
      });
      return;
    }
    console.error("PageSpeed " + strategy + " error:", e);
    statusEls.forEach(el => {
      el.textContent = "❌ Error";
      el.style.color = "var(--color-red)";
    });
  }
}

function renderPanel(prefix, data) {
  const cap = prefix.charAt(0).toUpperCase() + prefix.slice(1);
  const prefixes = [prefix, "single" + cap];

  prefixes.forEach(p => {
    const meterEl = document.getElementById(p + "Meter");
    const scoreEl = document.getElementById(p + "Score");
    if (!meterEl || !scoreEl) return;

    // Score gauge
    const score = Math.round(data.scores.performance);
    scoreEl.textContent = score;
    const offset = 126 - (126 * (score / 100));
    meterEl.style.strokeDashoffset = offset;

    let color = 'var(--color-red)';
    if (score >= 90) color = 'var(--color-green)';
    else if (score >= 50) color = 'var(--color-orange)';
    meterEl.style.stroke = color;
    scoreEl.style.color = color;

    // Category scores row
    const catScores = [
      { label: 'A11y', val: data.scores.accessibility },
      { label: 'Best Practices', val: data.scores.bestPractices },
      { label: 'SEO', val: data.scores.seo }
    ];
    const catEl = document.getElementById(p + "Metrics");
    
    // CrUX real-user data banner
    let cruxHtml = '';
    if (data.cruxData && data.cruxData.overallCategory) {
      const cat = data.cruxData.overallCategory;
      const catColor = cat === 'FAST' ? 'good' : (cat === 'AVERAGE' ? 'average' : 'poor');
      const catLabel = cat === 'FAST' ? 'Passed' : (cat === 'AVERAGE' ? 'Needs Improvement' : 'Failed');
      cruxHtml = '<div class="crux-banner ' + catColor + '"><span class="metric-icon status-' + catColor + '" style="width:10px;height:10px;"></span> Core Web Vitals: <strong>' + catLabel + '</strong></div>';
    }

    // Category score badges
    let catHtml = '<div class="cat-scores">';
    catScores.forEach(function(c) {
      let sc = c.val;
      let cl = sc >= 90 ? 'good' : (sc >= 50 ? 'average' : 'poor');
      catHtml += '<div class="cat-badge ' + cl + '"><span>' + sc + '</span>' + c.label + '</div>';
    });
    catHtml += '</div>';

    // Core Web Vitals metrics (lab data)
    const metricKeys = [
      { key: 'fcp', label: 'FCP' }, { key: 'lcp', label: 'LCP' },
      { key: 'tbt', label: 'TBT' }, { key: 'cls', label: 'CLS' },
      { key: 'speedIndex', label: 'SI' }, { key: 'inp', label: 'INP' }
    ];

    let metricsHtml = '<div class="mini-metrics-grid">';
    metricKeys.forEach(function(m) {
      const d = data.coreWebVitals[m.key];
      if (!d) return; // skip if metric not available (e.g. INP)
      metricsHtml += '<div class="mini-metric-item"><span class="metric-icon status-' + d.status + '" style="width:10px;height:10px;"></span><span class="mini-label">' + m.label + '</span><span class="mini-value ' + d.status + '">' + (d.displayValue || '-') + '</span></div>';
    });
    metricsHtml += '</div>';

    if (catEl) catEl.innerHTML = cruxHtml + catHtml + metricsHtml;

    // Opportunities
    const oppsContainer = document.getElementById(p + "Opps");
    if (oppsContainer) {
      const opps = data.opportunities || [];
      if (opps.length === 0) {
        oppsContainer.innerHTML = "<p style='color:var(--color-text-secondary); font-size:13px; padding:8px 0;'>No opportunities found.</p>";
      } else {
        let oppsHtml = '';
        opps.slice(0, 5).forEach(function(o) {
          oppsHtml += '<div class="mini-opp"><span class="metric-icon status-average" style="width:8px;height:8px;flex-shrink:0;margin-top:4px;"></span><div><div style="font-size:13px; color:var(--color-blue); font-weight:500;">' + o.title + '</div><div style="font-size:11px; color:var(--color-text-secondary);">' + o.savings + '</div></div></div>';
        });
        oppsContainer.innerHTML = oppsHtml;
      }
    }
  });
}

function startCrawler(url) {
  if (eventSource) {
    eventSource.close();
    eventSource = null;
  }
  if (deadlinkChunkAbortController) {
    deadlinkChunkAbortController.abort();
    deadlinkChunkAbortController = null;
  }
  deadlinkCrawlAborted = false;
  eventSource = new EventSource("/api/crawl?url=" + encodeURIComponent(url) + "&maxPages=0&_t=" + Date.now());
  let brokenCounter = 0;

  // Link type icons
  var typeIcons = { a: '🔗', img: '🖼️', link: '📄', script: '⚙️', iframe: '🪟', page: '📑' };

  const statusEls = [document.getElementById("crawlerStatusText"), document.getElementById("singleCrawlerStatusText")].filter(Boolean);
  const crawledEls = [document.getElementById("crawledCount"), document.getElementById("singleCrawledCount")].filter(Boolean);
  const queuedEls = [document.getElementById("queuedCount"), document.getElementById("singleQueuedCount")].filter(Boolean);
  const brokenEls = [document.getElementById("brokenCount"), document.getElementById("singleBrokenCount")].filter(Boolean);
  const currentUrlEls = [document.getElementById("crawlerCurrentUrl"), document.getElementById("singleCrawlerCurrentUrl")].filter(Boolean);
  const tbodies = [document.getElementById("crawlerTableBody"), document.getElementById("singleCrawlerTableBody")].filter(Boolean);
  const emptyStates = [document.getElementById("crawlerEmptyState"), document.getElementById("singleCrawlerEmptyState")].filter(Boolean);

  function appendBrokenRow(data) {
    brokenCounter++;
    brokenEls.forEach(el => el.textContent = brokenCounter);
    emptyStates.forEach(el => el.style.display = "none");

    const statusStr = String(data.status || "Error");
    let badgeBg = "#d93025";
    if (statusStr.indexOf("Timeout") >= 0) badgeBg = "#e37400";
    else if (statusStr.indexOf("DNS") >= 0) badgeBg = "#7b2fa6";
    else if (statusStr.indexOf("Network") >= 0) badgeBg = "#5f6368";
    else if (statusStr.indexOf("403") >= 0) badgeBg = "#e37400";
    else if (statusStr.indexOf("301") >= 0 || statusStr.indexOf("302") >= 0) badgeBg = "#1a73e8";

    const typeIcon = typeIcons[data.linkType] || '🔗';
    let linkText = String(data.linkText || '—');
    if (linkText.length > 50) linkText = linkText.substring(0, 50) + '…';

    let shortUrl = String(data.url || '');
    if (shortUrl.length > 60) shortUrl = shortUrl.substring(0, 60) + '…';
    let shortSource = String(data.source || '');
    if (shortSource.length > 50) shortSource = shortSource.substring(0, 50) + '…';

    const rowHtml = '<td><span class="err-status" style="background:' + badgeBg + ';">' + escapeHtml(statusStr) + '</span></td>' +
      '<td><span title="Type: ' + escapeHtml(data.linkType || 'a') + '">' + typeIcon + '</span> ' + escapeHtml(linkText) + '</td>' +
      '<td><a href="' + escapeHtml(data.url || '') + '" target="_blank" rel="noopener noreferrer" style="color:var(--color-red); font-weight:500; word-break:break-all; font-size:12px;" title="' + escapeHtml(data.url || '') + '">' + escapeHtml(shortUrl) + '</a></td>' +
      '<td><a href="' + escapeHtml(data.source || '') + '" target="_blank" rel="noopener noreferrer" style="color:var(--color-blue); font-size:12px; word-break:break-all;" title="' + escapeHtml(data.source || '') + '">' + escapeHtml(shortSource) + '</a></td>';

    tbodies.forEach(tb => {
      const tr = document.createElement("tr");
      tr.innerHTML = rowHtml;
      tb.appendChild(tr);
    });
  }

  function finishCrawler(totalChecked, brokenFound) {
    const deadlinksStopBtn = document.getElementById("deadlinksStopBtn");
    if (deadlinksStopBtn) deadlinksStopBtn.classList.add("hidden");
    const deadlinksRunBtn = document.getElementById("deadlinksRunBtn");
    if (deadlinksRunBtn) { deadlinksRunBtn.disabled = false; deadlinksRunBtn.textContent = "Check Links"; }
    const checkedNum = Number(totalChecked ?? 0);
    const brokenNum = Number(brokenFound ?? brokenCounter);
    crawledEls.forEach(el => el.textContent = checkedNum);
    brokenEls.forEach(el => el.textContent = brokenNum);
    statusEls.forEach(el => {
      el.textContent = `Link check complete — ${checkedNum} links checked, ${brokenNum} broken`;
      el.style.color = "var(--color-green)";
      el.style.animation = "none";
    });
    queuedEls.forEach(el => el.textContent = "0");
    currentUrlEls.forEach(el => el.textContent = "Complete");
    const dlScore = brokenNum === 0 ? 100 : Math.max(0, Math.round(100 - (brokenNum / Math.max(checkedNum, 1)) * 100));
    recordQualivoraResult('deadlinks', {
      name: 'Dead Link Checker',
      url,
      score: dlScore,
      summary: `${checkedNum} links checked, ${brokenNum} broken`,
      status: brokenNum > 0 ? `${brokenNum} Broken` : 'Clean'
    });
  }

  async function continueChunks(state) {
    let chunkState = state;
    while (!deadlinkCrawlAborted && chunkState && Array.isArray(chunkState.nextQueue) && chunkState.nextQueue.length > 0) {
      deadlinkChunkAbortController = new AbortController();
      const resp = await fetch("/api/crawl", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: deadlinkChunkAbortController.signal,
        body: JSON.stringify({
          startUrl: url,
          hostname: chunkState.hostname,
          queue: chunkState.nextQueue,
          visited: chunkState.visited,
          totalChecked: chunkState.totalChecked,
          brokenFound: chunkState.brokenFound
        })
      });
      if (!resp.ok) {
        throw new Error(`Crawler continuation failed (HTTP ${resp.status})`);
      }
      const resData = await resp.json();
      if (deadlinkCrawlAborted) return;

      if (Array.isArray(resData.broken)) {
        resData.broken.forEach(appendBrokenRow);
      }
      crawledEls.forEach(el => el.textContent = resData.totalChecked ?? 0);
      queuedEls.forEach(el => el.textContent = (resData.nextQueue || []).length);
      if (resData.lastUrl) {
        currentUrlEls.forEach(el => el.textContent = "Checking: " + resData.lastUrl);
      }

      if (resData.done || !resData.nextQueue || resData.nextQueue.length === 0) {
        finishCrawler(resData.totalChecked, resData.brokenFound);
        return;
      }
      chunkState = resData;
    }
    if (!deadlinkCrawlAborted && chunkState) {
      finishCrawler(chunkState.totalChecked, chunkState.brokenFound);
    }
  }

  eventSource.onmessage = function(e) {
    if (deadlinkCrawlAborted) return;
    let data;
    try { data = JSON.parse(e.data); } catch (_) { return; }

    if (data.type === 'status') {
      statusEls.forEach(el => el.textContent = '🕷️ ' + data.message);
    }

    if (data.type === 'progress') {
      crawledEls.forEach(el => el.textContent = data.scanned);
      queuedEls.forEach(el => el.textContent = data.queued);
      if (data.currentUrl) {
        currentUrlEls.forEach(el => el.textContent = "Checking: " + data.currentUrl);
      }
    }

    if (data.type === 'broken') {
      appendBrokenRow(data);
    }

    if (data.type === 'chunk') {
      if (eventSource) { eventSource.close(); eventSource = null; }
      continueChunks(data).catch(err => {
        if (err.name === 'AbortError' || deadlinkCrawlAborted) return;
        const deadlinksStopBtn = document.getElementById("deadlinksStopBtn");
        if (deadlinksStopBtn) deadlinksStopBtn.classList.add("hidden");
        const deadlinksRunBtn = document.getElementById("deadlinksRunBtn");
        if (deadlinksRunBtn) { deadlinksRunBtn.disabled = false; deadlinksRunBtn.textContent = "Check Links"; }
        statusEls.forEach(el => {
          el.textContent = `Link check error: ${err.message}`;
          el.style.color = "var(--color-red)";
          el.style.animation = "none";
        });
      });
    }

    if (data.type === 'done') {
      if (eventSource) { eventSource.close(); eventSource = null; }
      const total = data.totalChecked ?? data.totalScanned ?? Number(crawledEls[0]?.textContent || 0);
      const broken = data.brokenFound ?? data.totalBroken ?? brokenCounter;
      finishCrawler(total, broken);
    }

    if (data.type === 'error') {
      if (eventSource) { eventSource.close(); eventSource = null; }
      const deadlinksStopBtn = document.getElementById("deadlinksStopBtn");
      if (deadlinksStopBtn) deadlinksStopBtn.classList.add("hidden");
      const deadlinksRunBtn = document.getElementById("deadlinksRunBtn");
      if (deadlinksRunBtn) { deadlinksRunBtn.disabled = false; deadlinksRunBtn.textContent = "Check Links"; }
      statusEls.forEach(el => {
        el.textContent = `Link check error: ${data.message}`;
        el.style.color = "var(--color-red)";
        el.style.animation = "none";
      });
    }
  };

  eventSource.onerror = () => {
    if (eventSource) { eventSource.close(); eventSource = null; }
    if (deadlinkCrawlAborted) return;
    const deadlinksStopBtn = document.getElementById("deadlinksStopBtn");
    if (deadlinksStopBtn) deadlinksStopBtn.classList.add("hidden");
    const deadlinksRunBtn = document.getElementById("deadlinksRunBtn");
    if (deadlinksRunBtn) { deadlinksRunBtn.disabled = false; deadlinksRunBtn.textContent = "Check Links"; }
    statusEls.forEach(el => {
      el.textContent = "Could not connect to the link crawler service. Please try again.";
      el.style.color = "var(--color-red)";
      el.style.animation = "none";
    });
  };
}

// ─── ACCESSIBILITY (AXE-CORE & WAVE DIAGNOSTICS DASHBOARD) ───
window.a11yClassicStore = {
  data: null,
  filters: {
    waveSummary: { tab: 'all', search: '', activeCard: 'errors' },
    singleWaveSummary: { tab: 'all', search: '', activeCard: 'errors' }
  }
};

function safeEscapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function fetchAccessibility(url, signal = null) {
  const summaryTargets = [
    document.getElementById("waveSummary"),
    document.getElementById("singleWaveSummary")
  ].filter(Boolean);

  try {
    const data = await safeFetchJson(`/api/accessibility?url=${encodeURIComponent(url)}&_t=${Date.now()}`, { signal });

    if (data.error) {
      summaryTargets.forEach(el => {
        el.innerHTML = `<div style="padding:20px; background:#fef2f2; border:1px solid #fecaca; border-radius:10px; color:#b91c1c;">
          <strong>Accessibility Scan Notice:</strong> ${safeEscapeHtml(data.error)}
        </div>`;
      });
      return;
    }

    window.a11yClassicStore.data = data;

    summaryTargets.forEach(el => {
      renderWaveDashboard(el.id, data);
    });
    const errCount = Number(data.summary?.errors ?? data.errors?.length ?? 0);
    const alertCount = Number(data.summary?.alerts ?? data.alerts?.length ?? 0);
    const a11yClsScore = Math.max(0, 100 - errCount * 8 - alertCount * 2);
    recordQualivoraResult('a11yClassic', {
      name: 'Accessibility Audit',
      url,
      score: a11yClsScore,
      summary: `${errCount} errors, ${alertCount} contrast/alert findings`,
      status: errCount > 0 ? `${errCount} Errors` : 'Passed'
    });

  } catch (e) {
    if (e.name === 'AbortError') {
      summaryTargets.forEach(el => {
        el.innerHTML = `<div style="padding:16px; background:#fef3c7; border:1px solid #fde68a; border-radius:10px; color:#92400e;">
          <strong>Halted:</strong> Accessibility audit stopped by user.
        </div>`;
      });
      return;
    }
    console.warn("Axe-Core error", e);
    summaryTargets.forEach(el => {
      el.innerHTML = `<div style="padding:20px; background:#fef2f2; border:1px solid #fecaca; border-radius:10px; color:#b91c1c;">
        <strong>Error:</strong> Failed to fetch accessibility audit data (${safeEscapeHtml(e.message)}).
      </div>`;
    });
  }
}

function renderWaveDashboard(containerId, data) {
  const container = document.getElementById(containerId);
  if (!container) return;

  const s = data.summary || {};
  const isDedicatedTab = containerId === "singleWaveSummary";
  const state = window.a11yClassicStore.filters[containerId] || { tab: 'all', search: '', activeCard: 'errors' };

  // Calculate score colors
  const aimScore = typeof s.aimScore === 'number' ? s.aimScore : 0;
  const scorePct = Math.min(100, Math.max(0, aimScore * 10));
  let scoreTheme = "aim-pill-green";
  let scoreGradient = "linear-gradient(90deg, #10b981, #059669)";
  if (aimScore < 7.0) {
    scoreTheme = "aim-pill-red";
    scoreGradient = "linear-gradient(90deg, #ef4444, #dc2626)";
  } else if (aimScore < 9.0) {
    scoreTheme = "aim-pill-amber";
    scoreGradient = "linear-gradient(90deg, #f59e0b, #d97706)";
  }

  // WAVE cards
  const cardsHtml = `
    <div class="wave-grid">
      <div class="wave-item red ${state.activeCard === 'errors' ? 'active' : ''}" role="button" tabindex="0" onclick="handleWaveCardClick('${containerId}', 'errors')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();handleWaveCardClick('${containerId}','errors');}">
        <span class="wave-count">❌ ${s.errors || 0}</span>
        <div class="wave-label">Errors</div>
        <div class="wave-sub">${s.errorNodes || s.errors || 0} element(s) affected</div>
      </div>

      <div class="wave-item red ${state.activeCard === 'contrast' ? 'active' : ''}" role="button" tabindex="0" onclick="handleWaveCardClick('${containerId}', 'contrast')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();handleWaveCardClick('${containerId}','contrast');}">
        <span class="wave-count">🔴 ${s.contrastErrors || 0}</span>
        <div class="wave-label">Contrast Errors</div>
        <div class="wave-sub">${s.contrastErrorNodes || s.contrastErrors || 0} low-contrast element(s)</div>
      </div>

      <div class="wave-item orange ${state.activeCard === 'alerts' ? 'active' : ''}" role="button" tabindex="0" onclick="handleWaveCardClick('${containerId}', 'alerts')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();handleWaveCardClick('${containerId}','alerts');}">
        <span class="wave-count">⚠️ ${s.alerts || 0}</span>
        <div class="wave-label">Alerts</div>
        <div class="wave-sub">${s.alertNodes || s.alerts || 0} to review</div>
      </div>

      <div class="wave-item green ${state.activeCard === 'features' ? 'active' : ''}" role="button" tabindex="0" onclick="handleWaveCardClick('${containerId}', 'features')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();handleWaveCardClick('${containerId}','features');}">
        <span class="wave-count">✅ ${s.features || 0}</span>
        <div class="wave-label">Features</div>
        <div class="wave-sub">${s.positiveFeatures || s.features || 0} passed checks</div>
      </div>

      <div class="wave-item blue ${state.activeCard === 'structure' ? 'active' : ''}" role="button" tabindex="0" onclick="handleWaveCardClick('${containerId}', 'structure')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();handleWaveCardClick('${containerId}','structure');}">
        <span class="wave-count">🏗️ ${s.structure || 0}</span>
        <div class="wave-label">Structure</div>
        <div class="wave-sub">${(data.domData?.headings?.length || 0)} headings, ${(data.domData?.totalLandmarks || 0)} landmarks</div>
      </div>

      <div class="wave-item purple ${state.activeCard === 'aria' ? 'active' : ''}" role="button" tabindex="0" onclick="handleWaveCardClick('${containerId}', 'aria')" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();handleWaveCardClick('${containerId}','aria');}">
        <span class="wave-count">🟣 ${s.aria || 0}</span>
        <div class="wave-label">ARIA</div>
        <div class="wave-sub">${s.aria || 0} attributes deployed</div>
      </div>
    </div>

    <div class="aim-score">
      <div class="aim-score-header">
        <h4>AIM Score: ${aimScore.toFixed(1)}/10</h4>
        <span class="aim-compliance-pill ${scoreTheme}">
          ${safeEscapeHtml(data.complianceStatus || 'Automated Evaluation')}
        </span>
        <span style="font-size:13px; color:#64748b; font-weight:600;">(WCAG Health: ${data.score || 0}/100)</span>
      </div>
      <div class="progress-bar">
        <div class="progress-fill" style="width: ${scorePct}%; background: ${scoreGradient};"></div>
      </div>
    </div>
  `;

  if (isDedicatedTab) {
    // In Dedicated Tab 4, render the full diagnostic explorer right below
    container.innerHTML = cardsHtml + `
      <div class="a11y-explorer-container" id="${containerId}_explorer">
        ${renderWaveExplorerHtml(containerId, data, state)}
      </div>
    `;
  } else {
    // In Tab 1 (Full Audit), render cards + score + an expandable accordion for deep inspection
    container.innerHTML = cardsHtml + `
      <div style="margin-top:24px; text-align:center;">
        <button type="button" class="a11y-action-btn" style="background:#f8fafc; font-weight:700; padding:10px 20px; font-size:13px;" onclick="toggleWaveAccordion('${containerId}')">
          <span id="${containerId}_btnText">🔍 View Detailed Accessibility Findings & Heading Tree (${s.errors || 0} Rules, ${s.errorNodes || 0} Elements)</span>
          <span id="${containerId}_toggleIcon" style="margin-left:6px;">▼</span>
        </button>
      </div>
      <div id="${containerId}_drawer" style="display:none; margin-top:20px;">
        <div class="a11y-explorer-container" id="${containerId}_explorer">
          ${renderWaveExplorerHtml(containerId, data, state)}
        </div>
      </div>
    `;
  }
}

function renderWaveExplorerHtml(containerId, data, state) {
  const s = data.summary || {};
  const items = data.items || [];
  const domData = data.domData || {};
  const activeTab = state.tab || 'all';
  const search = (state.search || '').toLowerCase().trim();

  // Counts
  const totalViolations = items.filter(i => i.status === 'Fail').length;
  const contrastCount = items.filter(i => {
    const rid = String(i.ruleId || i.id || '').toLowerCase();
    return (i.category === 'Color & Contrast' || rid.includes('contrast') || rid.includes('color')) && i.status === 'Fail';
  }).length;
  const criticalCount = items.filter(i => i.status === 'Fail' && (i.severity === 'Critical' || i.severity === 'Serious')).length;
  const alertsCount = items.filter(i => i.status === 'Manual Review').length;
  const passedCount = items.filter(i => i.status === 'Pass').length;
  const headingsCount = domData.headings ? domData.headings.length : 0;

  // Filter items
  let filteredItems = [];
  let isStructureView = activeTab === 'structure';

  if (!isStructureView) {
    if (activeTab === 'all') {
      filteredItems = items.filter(i => i.status === 'Fail');
    } else if (activeTab === 'contrast') {
      filteredItems = items.filter(i => {
        const rid = String(i.ruleId || i.id || '').toLowerCase();
        return (i.category === 'Color & Contrast' || rid.includes('contrast') || rid.includes('color')) && i.status === 'Fail';
      });
    } else if (activeTab === 'critical') {
      filteredItems = items.filter(i => i.status === 'Fail' && (i.severity === 'Critical' || i.severity === 'Serious'));
    } else if (activeTab === 'alerts') {
      filteredItems = items.filter(i => i.status === 'Manual Review');
    } else if (activeTab === 'features') {
      filteredItems = items.filter(i => i.status === 'Pass');
    } else if (activeTab === 'aria') {
      filteredItems = items.filter(i => {
        const rid = String(i.ruleId || i.id || '').toLowerCase();
        return i.category === 'ARIA' || rid.includes('aria');
      });
    }

    if (search) {
      filteredItems = filteredItems.filter(i => {
        const text = `${i.issue || i.title || ''} ${i.description || ''} ${i.ruleId || i.id || ''} ${i.element || i.selector || ''} ${i.wcag || ''} ${i.recommendation || i.fix || ''}`.toLowerCase();
        return text.includes(search);
      });
    }
  }

  // Toolbar HTML
  const toolbarHtml = `
    <div class="a11y-toolbar">
      <div class="a11y-pills-row">
        <button type="button" class="a11y-filter-pill ${activeTab === 'all' ? 'active' : ''}" onclick="switchWaveFilter('${containerId}', 'all')">
          <span>All Violations</span>
          <span class="pill-badge">${totalViolations}</span>
        </button>
        <button type="button" class="a11y-filter-pill ${activeTab === 'contrast' ? 'active' : ''}" onclick="switchWaveFilter('${containerId}', 'contrast')">
          <span>Contrast Errors</span>
          <span class="pill-badge">${contrastCount}</span>
        </button>
        <button type="button" class="a11y-filter-pill ${activeTab === 'critical' ? 'active' : ''}" onclick="switchWaveFilter('${containerId}', 'critical')">
          <span>Critical &amp; Serious</span>
          <span class="pill-badge">${criticalCount}</span>
        </button>
        <button type="button" class="a11y-filter-pill ${activeTab === 'alerts' ? 'active' : ''}" onclick="switchWaveFilter('${containerId}', 'alerts')">
          <span>Alerts / Review</span>
          <span class="pill-badge">${alertsCount}</span>
        </button>
        <button type="button" class="a11y-filter-pill ${activeTab === 'features' ? 'active' : ''}" onclick="switchWaveFilter('${containerId}', 'features')">
          <span>Passed Checks</span>
          <span class="pill-badge">${passedCount}</span>
        </button>
        <button type="button" class="a11y-filter-pill ${activeTab === 'structure' ? 'active' : ''}" onclick="switchWaveFilter('${containerId}', 'structure')">
          <span>Heading Hierarchy &amp; Landmarks</span>
          <span class="pill-badge">${headingsCount}</span>
        </button>
      </div>

      <div class="a11y-toolbar-actions">
        <input type="text" class="a11y-search-input" placeholder="🔍 Search by selector, rule, or tag..." value="${safeEscapeHtml(state.search || '')}" oninput="handleWaveSearchInput('${containerId}', this.value)" />
        <button type="button" class="a11y-action-btn" onclick="exportWaveCsv('${containerId}')" title="Download CSV Report">
          <span>📥</span> CSV Report
        </button>
        <button type="button" class="a11y-action-btn" onclick="copyWaveSummaryReport('${containerId}')" title="Copy Summary to Clipboard">
          <span>📋</span> Copy Summary
        </button>
      </div>
    </div>
  `;

  let contentHtml = '';

  if (isStructureView) {
    // Render Heading Outline Tree & Landmarks Table
    contentHtml = renderStructureOutlineHtml(domData);
  } else {
    // Render Violation / Passed Items
    if (filteredItems.length === 0) {
      contentHtml = `
        <div style="padding:48px 20px; text-align:center; background:#ffffff; border:1px solid var(--color-border); border-radius:12px;">
          <div style="font-size:36px; margin-bottom:8px;">🎉</div>
          <h4 style="margin:0 0 6px 0; color:var(--color-text);">No Issues Found Under Selected Filter</h4>
          <p style="margin:0; font-size:13px; color:#64748b;">All automated checks for this category passed without violations.</p>
        </div>
      `;
    } else {
      contentHtml = filteredItems.map((item, idx) => renderIssueCardHtml(item, idx, containerId)).join('');
    }

    // Append Manual Review QA Checklist when viewing Alerts or All
    if (activeTab === 'alerts' || activeTab === 'all') {
      contentHtml += renderManualReviewChecklistHtml(data.manualReviewItems || []);
    }
  }

  return toolbarHtml + `<div id="${containerId}_content_area">${contentHtml}</div>`;
}

function renderIssueCardHtml(item, idx, containerId) {
  const cardId = `${containerId}_card_${idx}`;
  const sev = (item.severity || 'Moderate').toLowerCase();
  let badgeClass = 'a11y-badge-moderate';
  if (sev === 'critical') badgeClass = 'a11y-badge-critical';
  else if (sev === 'serious') badgeClass = 'a11y-badge-serious';
  else if (sev === 'minor') badgeClass = 'a11y-badge-minor';
  if (item.status === 'Pass') badgeClass = 'a11y-badge-pass';
  if (item.status === 'Manual Review') badgeClass = 'a11y-badge-review';

  const occurrences = item.occurrences || (item.nodes ? item.nodes.length : 1);
  const nodes = item.nodes || [];

  const nodesHtml = nodes.length > 0 ? `
    <div class="a11y-nodes-title">
      <span>Failing Elements (${nodes.length})</span>
      <span style="font-size:11px; font-weight:normal; color:#64748b;">Click selector to copy</span>
    </div>
    ${nodes.map((node, nIdx) => `
      <div class="a11y-node-item">
        <div class="a11y-node-selector">
          <span>🎯 <strong>Selector:</strong> ${safeEscapeHtml(node.target || 'N/A')}</span>
          <button type="button" class="a11y-node-copy-btn" onclick="copyA11yText(this, '${safeEscapeHtml(node.target || '')}')">Copy Selector</button>
        </div>
        ${node.html ? `<div class="a11y-node-html">${safeEscapeHtml(node.html)}</div>` : ''}
        ${node.summary ? `<div class="a11y-node-summary"><strong>Diagnosis:</strong> ${safeEscapeHtml(node.summary)}</div>` : ''}
      </div>
    `).join('')}
  ` : '';

  return `
    <div class="a11y-card ${idx < 3 ? 'open' : ''}" id="${cardId}">
      <div class="a11y-card-header" onclick="toggleA11yCard('${cardId}')" role="button" tabindex="0">
        <div class="a11y-card-title-group">
          <span class="a11y-badge ${badgeClass}">${safeEscapeHtml(item.status === 'Pass' ? 'PASS' : item.severity || 'ISSUE')}</span>
          <span class="a11y-wcag-tag">${safeEscapeHtml(item.category || 'General')}</span>
          <span class="a11y-wcag-tag">${safeEscapeHtml(item.wcag || 'WCAG 2.1')}</span>
          <h4 class="a11y-card-title">${safeEscapeHtml(item.issue || item.ruleId)}</h4>
        </div>
        <div style="display:flex; align-items:center; gap:12px;">
          <span style="font-size:12px; font-weight:600; color:#64748b; white-space:nowrap;">
            ${occurrences} element${occurrences > 1 ? 's' : ''}
          </span>
          <span class="a11y-card-arrow" style="font-size:12px; color:#94a3b8; transition:transform 0.2s;">▼</span>
        </div>
      </div>
      <div class="a11y-card-body">
        <div class="a11y-callout-grid">
          <div class="a11y-callout a11y-callout-why">
            <h5>Why It Matters</h5>
            <p style="margin:0;">${safeEscapeHtml(item.whyItMatters || item.description)}</p>
          </div>
          <div class="a11y-callout a11y-callout-how">
            <h5>Remediation Guide</h5>
            <p style="margin:0;">${safeEscapeHtml(item.recommendation || 'Follow WCAG guidelines to fix element.')}</p>
          </div>
        </div>
        ${nodesHtml}
        ${item.helpUrl ? `
          <div style="margin-top:14px; text-align:right;">
            <a href="${safeEscapeHtml(item.helpUrl)}" target="_blank" rel="noopener noreferrer" style="font-size:12px; font-weight:600; color:#2563eb; text-decoration:none;">
              Learn more in official Axe / WCAG spec &rarr;
            </a>
          </div>
        ` : ''}
      </div>
    </div>
  `;
}

function renderStructureOutlineHtml(domData) {
  const headings = domData.headings || [];
  const headingIssues = domData.headingIssues || [];
  const landmarks = domData.landmarks || {};

  const issuesHtml = headingIssues.length > 0 ? `
    <div style="margin-bottom:20px;">
      <h5 style="margin:0 0 10px 0; font-size:13px; text-transform:uppercase; color:#64748b; letter-spacing:0.04em;">Heading Hierarchy Alerts (${headingIssues.length})</h5>
      ${headingIssues.map(issue => `
        <div class="a11y-alert-banner" style="${issue.type === 'info' ? 'background:#eff6ff; border-color:#bfdbfe; color:#1e40af;' : ''}">
          <span style="font-size:16px;">${issue.type === 'info' ? 'ℹ️' : '⚠️'}</span>
          <div>
            <strong>${safeEscapeHtml(issue.title)}:</strong> ${safeEscapeHtml(issue.message)}
          </div>
        </div>
      `).join('')}
    </div>
  ` : `
    <div class="a11y-alert-banner" style="background:#f0fdf4; border-color:#bbf7d0; color:#15803d; margin-bottom:20px;">
      <span>✅</span> <strong>Clean Heading Hierarchy:</strong> Document has a valid H1 and follows sequential heading order without skipped levels.
    </div>
  `;

  const landmarksHtml = `
    <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap:12px; margin-bottom:24px;">
      <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:12px; text-align:center;">
        <div style="font-size:20px; font-weight:700; color:#0f172a;">${landmarks.header || 0}</div>
        <div style="font-size:12px; color:#64748b; font-weight:600;">&lt;header&gt; Banner</div>
      </div>
      <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:12px; text-align:center;">
        <div style="font-size:20px; font-weight:700; color:#0f172a;">${landmarks.nav || 0}</div>
        <div style="font-size:12px; color:#64748b; font-weight:600;">&lt;nav&gt; Navigation</div>
      </div>
      <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:12px; text-align:center;">
        <div style="font-size:20px; font-weight:700; color:#0f172a;">${landmarks.main || 0}</div>
        <div style="font-size:12px; color:#64748b; font-weight:600;">&lt;main&gt; Content</div>
      </div>
      <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:12px; text-align:center;">
        <div style="font-size:20px; font-weight:700; color:#0f172a;">${landmarks.footer || 0}</div>
        <div style="font-size:12px; color:#64748b; font-weight:600;">&lt;footer&gt; Contentinfo</div>
      </div>
      <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:12px; text-align:center;">
        <div style="font-size:20px; font-weight:700; color:#0f172a;">${landmarks.aside || 0}</div>
        <div style="font-size:12px; color:#64748b; font-weight:600;">&lt;aside&gt; Sidebar</div>
      </div>
      <div style="background:#f8fafc; border:1px solid #e2e8f0; border-radius:8px; padding:12px; text-align:center;">
        <div style="font-size:20px; font-weight:700; color:#0f172a;">${landmarks.lists || 0}</div>
        <div style="font-size:12px; color:#64748b; font-weight:600;">&lt;ul&gt; / &lt;ol&gt; Lists</div>
      </div>
    </div>
  `;

  const treeHtml = headings.length > 0 ? `
    <div class="a11y-heading-tree">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:14px; border-bottom:1px solid #f1f5f9; padding-bottom:10px;">
        <h5 style="margin:0; font-size:13px; font-weight:700; color:var(--color-text);">Document Heading Tree (${headings.length} Headings)</h5>
        <span style="font-size:11px; color:#64748b;">Lang: <strong>${safeEscapeHtml(domData.lang || 'N/A')}</strong></span>
      </div>
      ${headings.map(h => {
        const indent = Math.min(100, Math.max(0, (h.level - 1) * 24));
        return `
          <div class="a11y-heading-item" style="padding-left: ${indent + 8}px;">
            <span class="a11y-heading-tag a11y-tag-${h.tag}">${h.tag.toUpperCase()}</span>
            <span style="font-weight:600; color:${h.isEmpty ? '#ef4444' : 'var(--color-text)'};">
              ${safeEscapeHtml(h.text)}
              ${h.isEmpty ? ' <span style="font-size:11px; font-weight:normal; color:#ef4444;">(Empty Heading)</span>' : ''}
            </span>
          </div>
        `;
      }).join('')}
    </div>
  ` : `
    <div style="padding:32px; text-align:center; background:#ffffff; border:1px solid var(--color-border); border-radius:12px;">
      <p style="margin:0; color:#64748b;">No heading tags (H1-H6) detected on this page.</p>
    </div>
  `;

  return `
    <div style="background:#ffffff; border:1px solid var(--color-border); border-radius:12px; padding:24px;">
      <h4 style="margin:0 0 16px 0; font-size:16px; color:var(--color-text);">Document Outline &amp; Landmark Structure</h4>
      ${landmarksHtml}
      ${issuesHtml}
      ${treeHtml}
    </div>
  `;
}

function renderManualReviewChecklistHtml(manualItems) {
  const items = manualItems && manualItems.length > 0 ? manualItems : [
    {
      title: "Audio & Video Captions & Transcripts Accuracy",
      wcag: "1.2.2 Captions (Prerecorded) / 1.2.3 Audio Description",
      level: "A / AA",
      category: "Media",
      description: "Automated scanners verify tag existence, but human QA review is required to verify that captions are accurate, synchronous, and include sound effects.",
      testMethod: "Play each video and verify that closed captions faithfully transcribe dialogue and sound effects."
    },
    {
      title: "Keyboard Tab Flow & Focus Traps",
      wcag: "2.1.1 Keyboard / 2.1.2 No Keyboard Trap",
      level: "A",
      category: "Keyboard",
      description: "Ensure focus indicator moves intuitively (top-to-bottom, left-to-right) and that modals trap and release focus properly without getting stuck.",
      testMethod: "Unplug your mouse and navigate the full page using only Tab, Shift+Tab, Enter, and Spacebar."
    },
    {
      title: "Meaningful Alternative Text Context",
      wcag: "1.1.1 Non-text Content",
      level: "A",
      category: "Images",
      description: "Automated checks confirm alt attributes exist, but human QA judgment is needed to ensure the text accurately describes the image's context and meaning.",
      testMethod: "Review key images to verify alt text conveys genuine informative intent rather than generic filenames."
    },
    {
      title: "Color as Sole Meaning / Differentiator",
      wcag: "1.4.1 Use of Color",
      level: "A",
      category: "Color & Contrast",
      description: "Ensure required form fields, error messages, and chart trends are communicated with text labels or icons, not color alone.",
      testMethod: "View the page in grayscale to confirm all cues remain perceptible."
    }
  ];

  return `
    <div style="margin-top:24px; background:#fffdf5; border:1px solid #fef08a; border-radius:12px; padding:20px;">
      <div style="display:flex; align-items:center; gap:8px; margin-bottom:12px;">
        <span style="font-size:20px;">📋</span>
        <h4 style="margin:0; font-size:15px; color:#854d0e;">Manual QA Review Checklist (Items Requiring Human Testing)</h4>
      </div>
      <p style="font-size:13px; color:#713f12; margin:0 0 16px 0; line-height:1.5;">
        Automated scanners evaluate approximately 30% to 50% of WCAG success criteria. A passing automated score must be supplemented with manual assistive technology verification.
      </p>
      <div style="display:grid; grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); gap:14px;">
        ${items.map(item => `
          <div style="background:#ffffff; border:1px solid #fde047; border-radius:8px; padding:14px;">
            <div style="display:flex; justify-content:space-between; align-items:flex-start; margin-bottom:6px;">
              <strong style="font-size:13px; color:#0f172a;">${safeEscapeHtml(item.title)}</strong>
              <span class="a11y-wcag-tag" style="background:#fef9c3; border-color:#fef08a; color:#854d0e;">${safeEscapeHtml(item.level || 'A')}</span>
            </div>
            <p style="font-size:12px; color:#475569; margin:0 0 8px 0; line-height:1.4;">${safeEscapeHtml(item.description)}</p>
            <div style="font-size:11px; background:#f8fafc; border-radius:4px; padding:6px 8px; color:#334155;">
              <strong>QA Method:</strong> ${safeEscapeHtml(item.testMethod || 'Inspect with assistive tools.')}
            </div>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

function handleWaveCardClick(containerId, categoryKey) {
  const store = window.a11yClassicStore;
  if (!store || !store.data) return;

  const state = store.filters[containerId] || { tab: 'all', search: '', activeCard: 'errors' };
  state.activeCard = categoryKey;

  if (categoryKey === 'errors') state.tab = 'all';
  else if (categoryKey === 'contrast') state.tab = 'contrast';
  else if (categoryKey === 'alerts') state.tab = 'alerts';
  else if (categoryKey === 'features') state.tab = 'features';
  else if (categoryKey === 'structure') state.tab = 'structure';
  else if (categoryKey === 'aria') state.tab = 'aria';

  store.filters[containerId] = state;

  // If in Tab 1 and drawer is collapsed, open it automatically
  const drawer = document.getElementById(`${containerId}_drawer`);
  if (drawer && drawer.style.display === 'none') {
    drawer.style.display = 'block';
    const btnText = document.getElementById(`${containerId}_btnText`);
    const toggleIcon = document.getElementById(`${containerId}_toggleIcon`);
    if (btnText) btnText.textContent = 'Hide Detailed Accessibility Findings';
    if (toggleIcon) toggleIcon.textContent = '▲';
  }

  renderWaveDashboard(containerId, store.data);

  // Smooth scroll to explorer
  const explorer = document.getElementById(`${containerId}_explorer`);
  if (explorer) {
    explorer.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
}

function switchWaveFilter(containerId, tabKey) {
  const store = window.a11yClassicStore;
  if (!store || !store.data) return;

  const state = store.filters[containerId] || { tab: 'all', search: '', activeCard: 'errors' };
  state.tab = tabKey;
  store.filters[containerId] = state;

  renderWaveDashboard(containerId, store.data);
}

function handleWaveSearchInput(containerId, query) {
  const store = window.a11yClassicStore;
  if (!store || !store.data) return;

  const state = store.filters[containerId] || { tab: 'all', search: '', activeCard: 'errors' };
  state.search = query;
  store.filters[containerId] = state;

  const contentArea = document.getElementById(`${containerId}_content_area`);
  if (contentArea) {
    const tempHtml = renderWaveExplorerHtml(containerId, store.data, state);
    const parser = new DOMParser();
    const doc = parser.parseFromString(tempHtml, 'text/html');
    const newContent = doc.getElementById(`${containerId}_content_area`);
    if (newContent) {
      contentArea.innerHTML = newContent.innerHTML;
    }
  }
}

function toggleWaveAccordion(containerId) {
  const drawer = document.getElementById(`${containerId}_drawer`);
  const btnText = document.getElementById(`${containerId}_btnText`);
  const toggleIcon = document.getElementById(`${containerId}_toggleIcon`);
  if (!drawer) return;

  const isHidden = drawer.style.display === 'none';
  drawer.style.display = isHidden ? 'block' : 'none';
  if (btnText) {
    const s = window.a11yClassicStore.data?.summary || {};
    btnText.textContent = isHidden ? 'Hide Detailed Accessibility Findings' : `🔍 View Detailed Accessibility Findings & Heading Tree (${s.errors || 0} Rules, ${s.errorNodes || 0} Elements)`;
  }
  if (toggleIcon) {
    toggleIcon.textContent = isHidden ? '▲' : '▼';
  }
}

function toggleA11yCard(cardId) {
  const card = document.getElementById(cardId);
  if (!card) return;
  card.classList.toggle('open');
}

function copyA11yText(btn, text) {
  if (!text) return;
  navigator.clipboard.writeText(text).then(() => {
    const orig = btn.textContent;
    btn.textContent = 'Copied!';
    btn.style.background = '#dcfce7';
    btn.style.color = '#15803d';
    setTimeout(() => {
      btn.textContent = orig;
      btn.style.background = '';
      btn.style.color = '';
    }, 1500);
  }).catch(() => {
    prompt('Copy to clipboard: Ctrl+C, Enter', text);
  });
}

function exportWaveCsv(containerId) {
  const data = window.a11yClassicStore?.data;
  if (!data || !data.items) {
    alert('No accessibility data available to export.');
    return;
  }

  const items = data.items;
  const headers = ['Rule ID', 'Issue Title', 'Severity', 'Status', 'WCAG Criterion', 'Category', 'Occurrences', 'Target Selector', 'Why It Matters', 'Remediation'];
  
  const rows = items.map(i => [
    `"${(i.ruleId || '').replace(/"/g, '""')}"`,
    `"${(i.issue || '').replace(/"/g, '""')}"`,
    `"${(i.severity || '').replace(/"/g, '""')}"`,
    `"${(i.status || '').replace(/"/g, '""')}"`,
    `"${(i.wcag || '').replace(/"/g, '""')}"`,
    `"${(i.category || '').replace(/"/g, '""')}"`,
    i.occurrences || (i.nodes ? i.nodes.length : 1),
    `"${(i.element || '').replace(/"/g, '""')}"`,
    `"${(i.whyItMatters || '').replace(/"/g, '""')}"`,
    `"${(i.recommendation || '').replace(/"/g, '""')}"`
  ]);

  const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
  const encodedUri = encodeURI(csvContent);
  const link = document.createElement('a');
  link.setAttribute('href', encodedUri);
  link.setAttribute('download', `accessibility-audit-${(new URL(data.url).hostname || 'report')}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function copyWaveSummaryReport(containerId) {
  const data = window.a11yClassicStore?.data;
  if (!data) return;

  const s = data.summary || {};
  const violations = (data.items || []).filter(i => i.status === 'Fail');

  let reportText = `SiteAuditor 360 - Automated Accessibility Audit Report\n`;
  reportText += `Target URL: ${data.url}\n`;
  reportText += `Date: ${new Date(data.timestamp).toLocaleString()}\n`;
  reportText += `AIM Score: ${s.aimScore}/10 (WCAG Compliance Score: ${data.score}/100)\n`;
  reportText += `Compliance Status: ${data.complianceStatus}\n\n`;
  reportText += `Summary Findings:\n`;
  reportText += `- Errors: ${s.errors} distinct rules (${s.errorNodes || s.errors} affected elements)\n`;
  reportText += `- Contrast Errors: ${s.contrastErrors} rules (${s.contrastErrorNodes || s.contrastErrors} affected elements)\n`;
  reportText += `- Alerts (Manual Review): ${s.alerts} rules (${s.alertNodes || s.alerts} elements)\n`;
  reportText += `- Passing Features: ${s.features} checks\n`;
  reportText += `- Structural Elements: ${s.structure} (Headings & Landmarks)\n`;
  reportText += `- ARIA Attributes: ${s.aria} deployed\n\n`;

  if (violations.length > 0) {
    reportText += `Top Violations Detected:\n`;
    violations.slice(0, 15).forEach((v, idx) => {
      reportText += `${idx + 1}. [${v.severity.toUpperCase()}] ${v.issue} (${v.wcag})\n`;
      reportText += `   Fix: ${v.recommendation}\n`;
      if (v.element && v.element !== 'N/A') reportText += `   Selector: ${v.element}\n`;
    });
  }

  navigator.clipboard.writeText(reportText).then(() => {
    alert('Accessibility Summary copied to clipboard!');
  }).catch(() => {
    prompt('Copy report:', reportText);
  });
}

function escapeHtmlStr(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// ─── W3C VALIDATION ───
async function runW3C(url, signal = null) {
  const statusTexts = [document.getElementById("w3cStatusText"), document.getElementById("singleW3cStatusText")].filter(Boolean);
  const statusBadges = [document.getElementById("w3cStatusBadge"), document.getElementById("singleW3cStatusBadge")].filter(Boolean);
  const totalEls = [document.getElementById("w3cCountTotal"), document.getElementById("singleW3cCountTotal")].filter(Boolean);
  const errorEls = [document.getElementById("w3cCountErrors"), document.getElementById("singleW3cCountErrors")].filter(Boolean);
  const warningEls = [document.getElementById("w3cCountWarnings"), document.getElementById("singleW3cCountWarnings")].filter(Boolean);
  const issueContainers = [document.getElementById("w3cIssues"), document.getElementById("singleW3cIssues")].filter(Boolean);

  try {
    let data = null;
    try {
      data = await safeFetchJson(`/api/w3c?url=${encodeURIComponent(url)}&_t=${Date.now()}`, { signal });
    } catch (apiErr) {
      if (apiErr.name === 'AbortError' || signal?.aborted) throw apiErr;
      // Fallback directly to official W3C Nu HTML Checker browser-accessible endpoint
      const directUrl = `https://validator.w3.org/nu/?out=json&doc=${encodeURIComponent(url)}`;
      const directData = await safeFetchJson(directUrl, { signal });
      const msgs = Array.isArray(directData.messages) ? directData.messages : [];
      const errors = msgs.filter(m => m.type === "error" || m.type === "non-document-error");
      const warnings = msgs.filter(m => m.type === "info");
      data = {
        source: "w3c-nu-direct",
        summary: {
          total: msgs.length,
          errors: errors.length,
          warnings: warnings.length
        },
        issues: msgs.map(m => ({
          type: m.type === "non-document-error" ? "error" : (m.type || "info"),
          subType: m.subType || "",
          message: m.message || "Validation notice",
          line: m.lastLine || m.firstLine || "N/A",
          extract: m.extract || ""
        }))
      };
    }

    if (!data || data.error || !data.summary || !Array.isArray(data.issues)) {
      const errMsg = (data && data.error) ? data.error : "Unexpected response from W3C validation service.";
      totalEls.forEach(el => el.textContent = "0");
      errorEls.forEach(el => el.textContent = "0");
      warningEls.forEach(el => el.textContent = "0");
      statusTexts.forEach(el => {
        el.textContent = "❌ Validation Failed";
        el.style.color = "var(--color-red)";
      });
      statusBadges.forEach(el => {
        el.textContent = "❌ Failed";
        el.className = "status-badge";
      });
      issueContainers.forEach(el => {
        el.innerHTML = `<p style="padding:16px; color:var(--color-red);">${escapeHtmlStr(errMsg)}</p>`;
      });
      return;
    }

    const sourceLabel = data.source === "html5-standards-engine"
      ? "HTML5 Standards Engine"
      : "W3C Nu HTML Checker";

    statusTexts.forEach(el => {
      el.textContent = `✅ Scan Complete (${sourceLabel})`;
      el.style.color = "var(--color-green)";
    });
    statusBadges.forEach(el => {
      el.textContent = "✅ Complete";
      el.className = "status-badge complete";
    });

    // Update Counts
    totalEls.forEach(el => el.textContent = data.summary.total);
    errorEls.forEach(el => el.textContent = data.summary.errors);
    warningEls.forEach(el => el.textContent = data.summary.warnings);

    // Issues (HTML-escaped to prevent DOM/layout corruption from tags inside W3C messages)
    let issuesHtml = "";
    if (data.issues.length === 0) {
      issuesHtml = "<p style='color:var(--color-green); font-weight:500; padding: 20px;'>No validation issues found! 🎉</p>";
    } else {
      data.issues.forEach((i, index) => {
        const isErr = i.type === 'error';
        const typeClass = isErr ? 'error' : 'info';
        const typeLabel = isErr ? 'ERROR' : (i.subType === 'info' ? 'INFO' : 'WARNING');
        const headingColor = isErr ? '#dc2626' : '#d97706';
        issuesHtml += `
          <div class="w3c-card w3c-item-${typeClass}">
            <h4 style="color: ${headingColor}">#${index + 1} &mdash; ${typeLabel}</h4>
            <p>${escapeHtmlStr(i.message)}</p>
            <small style="color:#94a3b8; display:block; margin-top:4px;">Line: ${escapeHtmlStr(i.line)}</small>
            ${i.extract ? `<pre>${escapeHtmlStr(i.extract)}</pre>` : ''}
          </div>
        `;
      });
    }

    issueContainers.forEach(el => {
      el.innerHTML = issuesHtml;
    });

    // Automatically open the accordion in classic view if issues found
    const w3cBlock = document.getElementById("w3cBlock");
    if (w3cBlock && data.summary.total > 0) {
      w3cBlock.classList.add("open");
    }
    const w3cErrs = Number(data.summary?.errors || 0);
    const w3cWarns = Number(data.summary?.warnings || 0);
    const w3cScore = w3cErrs === 0 ? 100 : Math.max(0, 100 - w3cErrs * 10 - w3cWarns * 2);
    recordQualivoraResult('w3c', {
      name: 'W3C Validator',
      url,
      score: w3cScore,
      summary: `${w3cErrs} HTML errors, ${w3cWarns} warnings (${sourceLabel})`,
      status: w3cErrs === 0 ? 'Valid' : `${w3cErrs} Errors`
    });

  } catch(e) {
    if (e.name === 'AbortError' || signal?.aborted) {
      statusTexts.forEach(el => {
        el.textContent = "⏹ Validation Stopped";
        el.style.color = "var(--color-orange)";
      });
      statusBadges.forEach(el => {
        el.textContent = "⏹ Stopped";
        el.className = "status-badge";
      });
      return;
    }
    console.error("W3C error", e);
    statusTexts.forEach(el => {
      el.textContent = "❌ Validation Failed";
      el.style.color = "var(--color-red)";
    });
    statusBadges.forEach(el => {
      el.textContent = "❌ Failed";
      el.className = "status-badge";
    });
    issueContainers.forEach(el => {
      el.innerHTML = `<p style='color:var(--color-red); padding:16px;'>Could not connect to W3C API: ${escapeHtmlStr(e.message || 'Validation request failed')}</p>`;
    });
  }
}

// ─── SECURITY SCAN (SSE STREAMING + JSON FALLBACK) ───
let securityEventSource = null;
let securityScanCancelled = false;

function startSecurityScan(url) {
  if (securityEventSource) {
    securityEventSource.close();
    securityEventSource = null;
  }
  securityScanCancelled = false;
  const stopBtn = document.getElementById("securityStopBtn");
  if (stopBtn) stopBtn.classList.remove("hidden");
  const runBtn = document.getElementById("securityRunBtn");
  if (runBtn) { runBtn.disabled = true; runBtn.textContent = "Scanning..."; }

  const scoreTexts = [document.getElementById("securityScoreText"), document.getElementById("singleSecurityScoreText")].filter(Boolean);
  const statusEls = [document.getElementById("securityStatusText"), document.getElementById("singleSecurityStatusText")].filter(Boolean);
  const tbodies = [document.getElementById("securityTableBody"), document.getElementById("singleSecurityTableBody")].filter(Boolean);
  const empties = [document.getElementById("securityEmptyState"), document.getElementById("singleSecurityEmptyState")].filter(Boolean);

  function appendFindingRow(item) {
    empties.forEach(el => el.style.display = "none");

    let color = "#2563eb";
    if (item.severity === "Critical") color = "#dc2626";
    else if (item.severity === "High") color = "#ea580c";
    else if (item.severity === "Medium") color = "#d97706";

    const rowHtml = `
      <td><span style="color:white; background:${color}; padding:3px 8px; border-radius:4px; font-size:12px; font-weight:bold;">${escapeHtmlStr(item.severity || "Info")}</span></td>
      <td style="font-weight:500;">${escapeHtmlStr(item.name || "Security Check")}</td>
      <td style="font-size:13px; color:var(--color-text-secondary);">${escapeHtmlStr(item.details || "")}</td>
    `;

    tbodies.forEach(tb => {
      const tr = document.createElement("tr");
      tr.innerHTML = rowHtml;
      tb.appendChild(tr);
    });
  }

  function applyFinalScore(finalScore, findingsList) {
    const safeScore = Math.max(0, Math.min(100, Number(finalScore ?? 0)));
    if (stopBtn) stopBtn.classList.add("hidden");
    if (runBtn) { runBtn.disabled = false; runBtn.textContent = "Start Security Scan"; }
    statusEls.forEach(el => {
      el.textContent = "Security scan complete.";
      el.style.color = "var(--color-green)";
    });
    scoreTexts.forEach(el => {
      el.textContent = `${safeScore}/100`;
      if (safeScore >= 90) el.style.color = "var(--color-green)";
      else if (safeScore >= 50) el.style.color = "var(--color-orange)";
      else el.style.color = "var(--color-red)";
    });
    if (Array.isArray(findingsList) && findingsList.length === 0) {
      empties.forEach(el => {
        el.textContent = "No security issues found in the checks performed.";
        el.style.display = "block";
      });
    }
    recordQualivoraResult('security', {
      name: 'Security Scan',
      url,
      score: safeScore,
      summary: `${Array.isArray(findingsList) ? findingsList.length : 0} security checks/findings recorded`,
      status: safeScore >= 80 ? 'Passed' : 'Attention'
    });
  }

  let receivedDone = false;
  securityEventSource = new EventSource(`/api/security?url=${encodeURIComponent(url)}&_t=${Date.now()}`);

  securityEventSource.onmessage = function(e) {
    let data;
    try {
      data = JSON.parse(e.data);
    } catch (_) {
      return;
    }

    if (data.type === 'status') {
      statusEls.forEach(el => el.textContent = data.message);
    }

    if (data.type === 'finding') {
      appendFindingRow(data);
      if (typeof data.currentScore === 'number') {
        scoreTexts.forEach(el => el.textContent = `${Math.max(0, Math.min(100, data.currentScore))}/100`);
      }
    }

    if (data.type === 'done') {
      receivedDone = true;
      if (securityEventSource) {
        securityEventSource.close();
        securityEventSource = null;
      }
      applyFinalScore(data.score, data.findings);
    }

    if (data.type === 'error') {
      receivedDone = true;
      if (securityEventSource) {
        securityEventSource.close();
        securityEventSource = null;
      }
      if (stopBtn) stopBtn.classList.add("hidden");
      if (runBtn) { runBtn.disabled = false; runBtn.textContent = "Start Security Scan"; }
      statusEls.forEach(el => {
        el.textContent = "Error: " + data.message;
        el.style.color = "var(--color-red)";
      });
    }
  };

  securityEventSource.onerror = async function() {
    if (securityEventSource) {
      securityEventSource.close();
      securityEventSource = null;
    }
    if (receivedDone || securityScanCancelled) return;

    // Automatic JSON fallback when SSE streaming is interrupted by proxy/network
    try {
      statusEls.forEach(el => {
        el.textContent = "Switching to direct security check...";
        el.style.color = "var(--color-text-secondary)";
      });
      const jsonReport = await safeFetchJson(`/api/security?url=${encodeURIComponent(url)}&format=json&_t=${Date.now()}`);
      if (securityScanCancelled) return;
      tbodies.forEach(tb => tb.innerHTML = "");
      (jsonReport.findings || []).forEach(appendFindingRow);
      applyFinalScore(jsonReport.score, jsonReport.findings || []);
    } catch (fallbackErr) {
      if (securityScanCancelled) return;
      if (stopBtn) stopBtn.classList.add("hidden");
      if (runBtn) { runBtn.disabled = false; runBtn.textContent = "Start Security Scan"; }
      statusEls.forEach(el => {
        el.textContent = `Security scan failed: ${fallbackErr.message || "Could not reach target host."}`;
        el.style.color = "var(--color-red)";
      });
      scoreTexts.forEach(el => {
        el.textContent = "Error";
        el.style.color = "var(--color-red)";
      });
    }
  };
}

// ═══════════════════════════════════════════════════════════════
// DEDICATED SINGLE-TOOL RUNNERS FOR TABS 2 - 6
// ═══════════════════════════════════════════════════════════════

async function runSinglePagespeed() {
  let url = document.getElementById("pagespeedUrlInput")?.value.trim();
  if (!url) {
    alert("Enter a website URL to check PageSpeed.");
    return;
  }
  if (!/^https?:\/\//i.test(url)) {
    url = "https://" + url;
    document.getElementById("pagespeedUrlInput").value = url;
  }
  syncGlobalUrl(url);

  const loader = document.getElementById("pagespeedLoader");
  const results = document.getElementById("pagespeedResults");
  const btn = document.getElementById("pagespeedRunBtn");
  const stopBtn = document.getElementById("pagespeedStopBtn");

  if (loader) loader.classList.remove("hidden");
  if (results) results.classList.add("hidden");
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Checking...";
  }
  if (stopBtn) stopBtn.classList.remove("hidden");

  resetPanel("mobile");
  resetPanel("desktop");

  const mobileStatus = document.getElementById("singleMobileStatus");
  const desktopStatus = document.getElementById("singleDesktopStatus");
  if (mobileStatus) { mobileStatus.textContent = "Checking..."; mobileStatus.style.color = "var(--color-blue)"; }
  if (desktopStatus) { desktopStatus.textContent = "Waiting..."; desktopStatus.style.color = "var(--color-blue)"; }

  pagespeedAbortController = new AbortController();

  try {
    await Promise.allSettled([
      fetchPageSpeedForPanel(url, "mobile", pagespeedAbortController.signal),
      fetchPageSpeedForPanel(url, "desktop", pagespeedAbortController.signal)
    ]);
  } finally {
    if (stopBtn) stopBtn.classList.add("hidden");
    pagespeedAbortController = null;
    if (loader) loader.classList.add("hidden");
    if (results) results.classList.remove("hidden");
    if (btn) {
      btn.disabled = false;
      btn.textContent = "Check Page Speed";
    }
  }
}

function runSingleDeadlinks() {
  let url = document.getElementById("deadlinksUrlInput")?.value.trim();
  if (!url) {
    alert("Enter a website URL to check links.");
    return;
  }
  if (!/^https?:\/\//i.test(url)) {
    url = "https://" + url;
    document.getElementById("deadlinksUrlInput").value = url;
  }
  syncGlobalUrl(url);

  const depthSelect = document.getElementById("singleCrawlDepth");
  if (depthSelect) {
    const classicDepth = document.getElementById("crawlDepth");
    if (classicDepth) classicDepth.value = depthSelect.value;
  }

  const results = document.getElementById("deadlinksResults");
  if (results) results.classList.remove("hidden");

  const deadlinksStopBtn = document.getElementById("deadlinksStopBtn");
  if (deadlinksStopBtn) deadlinksStopBtn.classList.remove("hidden");
  const deadlinksRunBtn = document.getElementById("deadlinksRunBtn");
  if (deadlinksRunBtn) {
    deadlinksRunBtn.disabled = true;
    deadlinksRunBtn.textContent = "Checking...";
  }

  // Reset crawler UI
  const singleTbody = document.getElementById("singleCrawlerTableBody");
  if (singleTbody) singleTbody.innerHTML = "";
  const singleEmpty = document.getElementById("singleCrawlerEmptyState");
  if (singleEmpty) singleEmpty.style.display = "block";
  const singleCrawled = document.getElementById("singleCrawledCount");
  if (singleCrawled) singleCrawled.textContent = "0";
  const singleQueued = document.getElementById("singleQueuedCount");
  if (singleQueued) singleQueued.textContent = "0";
  const singleBroken = document.getElementById("singleBrokenCount");
  if (singleBroken) singleBroken.textContent = "0";
  const singleStatus = document.getElementById("singleCrawlerStatusText");
  if (singleStatus) {
    singleStatus.textContent = "Crawling links...";
    singleStatus.style.color = "var(--color-blue)";
    singleStatus.style.animation = "pulse 1.5s infinite";
  }

  // Also reset classic crawler UI if present
  const classicTbody = document.getElementById("crawlerTableBody");
  if (classicTbody) classicTbody.innerHTML = "";
  const classicEmpty = document.getElementById("crawlerEmptyState");
  if (classicEmpty) classicEmpty.style.display = "block";
  const crawledCount = document.getElementById("crawledCount");
  if (crawledCount) crawledCount.textContent = "0";
  const queuedCount = document.getElementById("queuedCount");
  if (queuedCount) queuedCount.textContent = "0";
  const brokenCount = document.getElementById("brokenCount");
  if (brokenCount) brokenCount.textContent = "0";
  const classicStatus = document.getElementById("crawlerStatusText");
  if (classicStatus) {
    classicStatus.textContent = "🕷️ Crawling in progress...";
    classicStatus.style.color = "var(--color-blue)";
    classicStatus.style.animation = "pulse 1.5s infinite";
  }

  startCrawler(url);
}

async function runSingleA11yClassic() {
  let url = document.getElementById("a11yClassicUrlInput")?.value.trim();
  if (!url) {
    alert("Enter a website URL to run the accessibility audit.");
    return;
  }
  if (!/^https?:\/\//i.test(url)) {
    url = "https://" + url;
    document.getElementById("a11yClassicUrlInput").value = url;
  }
  syncGlobalUrl(url);

  const loader = document.getElementById("a11yClassicLoader");
  const results = document.getElementById("a11yClassicResults");
  const btn = document.getElementById("a11yClassicRunBtn");
  const stopBtn = document.getElementById("a11yClassicStopBtn");

  if (loader) loader.classList.remove("hidden");
  if (results) results.classList.add("hidden");
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Checking...";
  }
  if (stopBtn) stopBtn.classList.remove("hidden");

  a11yClassicAbortController = new AbortController();

  try {
    await fetchAccessibility(url, a11yClassicAbortController.signal);
  } finally {
    if (stopBtn) stopBtn.classList.add("hidden");
    a11yClassicAbortController = null;
    if (loader) loader.classList.add("hidden");
    if (results) results.classList.remove("hidden");
    if (btn) {
      btn.disabled = false;
      btn.textContent = "Run Accessibility Audit";
    }
  }
}

async function runSingleW3c() {
  let url = document.getElementById("w3cUrlInput")?.value.trim();
  if (!url) {
    alert("Enter a website URL to validate its HTML.");
    return;
  }
  if (!/^https?:\/\//i.test(url)) {
    url = "https://" + url;
    document.getElementById("w3cUrlInput").value = url;
  }
  syncGlobalUrl(url);

  const loader = document.getElementById("w3cLoader");
  const results = document.getElementById("w3cResults");
  const btn = document.getElementById("w3cRunBtn");
  const stopBtn = document.getElementById("w3cStopBtn");
  const allFilter = document.getElementById("singleW3cFilterAll");

  if (allFilter) filterSingleW3c("all", allFilter);
  document.querySelectorAll("#singleW3cCountTotal, #singleW3cCountErrors, #singleW3cCountWarnings").forEach(el => { el.textContent = "0"; });
  const issuesBox = document.getElementById("singleW3cIssues");
  if (issuesBox) issuesBox.innerHTML = "";
  const badge = document.getElementById("singleW3cStatusBadge");
  if (badge) { badge.textContent = "⏳ Validating"; badge.className = "status-badge"; }
  const stText = document.getElementById("singleW3cStatusText");
  if (stText) { stText.textContent = ""; }

  if (loader) loader.classList.remove("hidden");
  if (results) results.classList.add("hidden");
  if (btn) {
    btn.disabled = true;
    btn.textContent = "Validating...";
  }
  if (stopBtn) stopBtn.classList.remove("hidden");

  w3cAbortController = new AbortController();

  try {
    await runW3C(url, w3cAbortController.signal);
  } finally {
    if (stopBtn) stopBtn.classList.add("hidden");
    w3cAbortController = null;
    if (loader) loader.classList.add("hidden");
    if (results) results.classList.remove("hidden");
    if (btn) {
      btn.disabled = false;
      btn.textContent = "Validate HTML";
    }
  }
}

function filterSingleW3c(type, el) {
  window.__singleW3cActiveType = type || 'all';
  document.querySelectorAll('#singleW3cFilterAll, #singleW3cFilterError, #singleW3cFilterInfo').forEach(label => {
    label.classList.remove('active', 'bg-light-primary', 'text-light-on-primary');
    label.classList.add('border', 'border-light-outline-variant', 'dark:border-dark-outline-variant', 'text-light-on-surface', 'dark:text-dark-on-surface');
  });
  if (el) {
    el.classList.add('active', 'bg-light-primary', 'text-light-on-primary');
    el.classList.remove('border', 'border-light-outline-variant', 'dark:border-dark-outline-variant', 'text-light-on-surface', 'dark:text-dark-on-surface');
  }

  const q = (document.getElementById('w3cSearchInput')?.value || '').toLowerCase().trim();
  const cards = document.querySelectorAll('#singleW3cIssues .w3c-card');
  cards.forEach(card => {
    const matchesType = window.__singleW3cActiveType === 'all' || card.classList.contains(`w3c-item-${window.__singleW3cActiveType}`);
    const matchesSearch = !q || card.textContent.toLowerCase().includes(q);
    if (matchesType && matchesSearch) {
      card.classList.remove('hidden');
    } else {
      card.classList.add('hidden');
    }
  });
  if (typeof window.__refreshScrollReveals === "function") {
    requestAnimationFrame(window.__refreshScrollReveals);
  }
}

function runSingleSecurity() {
  let url = document.getElementById("securityUrlInput")?.value.trim();
  if (!url) {
    alert("Enter a website URL to run a security scan.");
    return;
  }
  if (!/^https?:\/\//i.test(url)) {
    url = "https://" + url;
    document.getElementById("securityUrlInput").value = url;
  }
  syncGlobalUrl(url);

  const results = document.getElementById("securityResults");
  if (results) results.classList.remove("hidden");

  // Reset single security UI
  const singleScore = document.getElementById("singleSecurityScoreText");
  if (singleScore) {
    singleScore.textContent = "⏳ Scanning...";
    singleScore.style.color = "var(--color-primary)";
  }
  const singleStatus = document.getElementById("singleSecurityStatusText");
  if (singleStatus) {
    singleStatus.textContent = "Connecting to security services...";
    singleStatus.style.color = "var(--color-text-secondary)";
  }
  const singleTbody = document.getElementById("singleSecurityTableBody");
  if (singleTbody) singleTbody.innerHTML = "";
  const singleEmpty = document.getElementById("singleSecurityEmptyState");
  if (singleEmpty) {
    singleEmpty.style.display = "block";
    singleEmpty.textContent = "Waiting for results...";
  }

  // Also reset classic security UI
  const classicScore = document.getElementById("securityScoreText");
  if (classicScore) {
    classicScore.textContent = "⏳ Scanning...";
    classicScore.style.color = "var(--color-primary)";
  }
  const classicStatus = document.getElementById("securityStatusText");
  if (classicStatus) {
    classicStatus.textContent = "Connecting to security services...";
    classicStatus.style.color = "var(--color-text-secondary)";
  }
  const classicTbody = document.getElementById("securityTableBody");
  if (classicTbody) classicTbody.innerHTML = "";
  const classicEmpty = document.getElementById("securityEmptyState");
  if (classicEmpty) {
    classicEmpty.style.display = "block";
    classicEmpty.textContent = "Waiting for results...";
  }

  startSecurityScan(url);
}

// ═══════════════════════════════════════════════════════════════
// ACCESSIBILITY TESTING 2 CONTROLLER (SKYNET & WCAG 2.2 ENGINE)
// ═══════════════════════════════════════════════════════════════

let currentA11y2Report = null;
let activeA11y2Category = "All";

const tabConfig = {
  pagespeed: { tabId: "tabPagespeed", viewId: "pagespeedView", inputId: "pagespeedUrlInput", breadcrumb: "Overview" },
  deadlinks: { tabId: "tabDeadlinks", viewId: "deadlinksView", inputId: "deadlinksUrlInput", breadcrumb: "Dead Link Checker" },
  a11yClassic: { tabId: "tabA11yClassic", viewId: "a11yClassicView", inputId: "a11yClassicUrlInput", breadcrumb: "Accessibility Audit" },
  w3c: { tabId: "tabW3c", viewId: "w3cView", inputId: "w3cUrlInput", breadcrumb: "W3C Validator" },
  security: { tabId: "tabSecurity", viewId: "securityView", inputId: "securityUrlInput", breadcrumb: "Security Scan" },
  a11y2: { tabId: "tabA11y2", viewId: "a11y2View", inputId: "a11y2UrlInput", breadcrumb: "Accessibility WCAG Audit" },
  secHeaders: { tabId: "tabSecHeaders", viewId: "secHeadersView", inputId: "secHeadersUrlInput", breadcrumb: "Security Headers" },
  seo: { tabId: "tabSeo", viewId: "seoView", inputId: "singleSeoUrl", breadcrumb: "SEO Audit" },
  imageExtractor: { tabId: "tabImageExtractor", viewId: "imageExtractorView", inputId: "ieTargetUrl", breadcrumb: "Image Extractor" },
  seoComparator: { tabId: "tabSeoComparator", viewId: "seoComparatorView", inputId: "pagespeedUrlInput", breadcrumb: "SEO Meta Comparator" },
  testcaseGen: { tabId: "tabTestcaseGen", viewId: "testcaseGenView", inputId: "pagespeedUrlInput", breadcrumb: "QA Test Case Generator" },
  reports: { tabId: "tabReports", viewId: "reportsView", inputId: null, breadcrumb: "Reports" }
};

const tabRoutes = {
  pagespeed: "/",
  deadlinks: "/dead-links/",
  a11yClassic: "/accessibility/",
  w3c: "/w3c-validator/",
  security: "/security-scan/",
  a11y2: "/accessibility-2/",
  secHeaders: "/security-headers/",
  seo: "/seo-audit/",
  imageExtractor: "/image-extractor/",
  seoComparator: "/seo-meta-comparator/",
  testcaseGen: "/qa-testcase-generator/",
  reports: "/#reports"
};

const routeToTab = {
  "/": "pagespeed",
  "/pagespeed": "pagespeed",
  "/pagespeed/": "pagespeed",
  "/dead-links": "deadlinks",
  "/dead-links/": "deadlinks",
  "/deadlinks": "deadlinks",
  "/deadlinks/": "deadlinks",
  "/accessibility": "a11yClassic",
  "/accessibility/": "a11yClassic",
  "/w3c-validator": "w3c",
  "/w3c-validator/": "w3c",
  "/w3c": "w3c",
  "/w3c/": "w3c",
  "/security-scan": "security",
  "/security-scan/": "security",
  "/security": "security",
  "/security/": "security",
  "/accessibility-2": "a11y2",
  "/accessibility-2/": "a11y2",
  "/a11y2": "a11y2",
  "/a11y2/": "a11y2",
  "/security-headers": "secHeaders",
  "/security-headers/": "secHeaders",
  "/seo-audit": "seo",
  "/seo-audit/": "seo",
  "/seo": "seo",
  "/seo/": "seo",
  "/image-extractor": "imageExtractor",
  "/image-extractor/": "imageExtractor",
  "/seo-meta-comparator": "seoComparator",
  "/seo-meta-comparator/": "seoComparator",
  "/qa-testcase-generator": "testcaseGen",
  "/qa-testcase-generator/": "testcaseGen",
  "/reports": "reports",
  "/reports/": "reports"
};

const tabTitles = {
  pagespeed: "Qualivora — Every Website. Better Quality.",
  deadlinks: "Dead Links Checker — Qualivora",
  a11yClassic: "Accessibility Audit — Qualivora",
  w3c: "W3C HTML Validator — Qualivora",
  security: "Security Scan — Qualivora",
  a11y2: "Accessibility WCAG Audit — Qualivora",
  secHeaders: "Security Headers — Qualivora",
  seo: "SEO Audit — Qualivora",
  imageExtractor: "Image Extractor — Qualivora",
  seoComparator: "SEO Meta Comparator — Qualivora",
  testcaseGen: "QA Test Case Generator — Qualivora",
  reports: "Unified Audit Reports — Qualivora"
};

window.qualivoraSessionReports = window.qualivoraSessionReports || {};

function recordQualivoraResult(toolKey, entry) {
  if (!toolKey || !entry) return;
  window.qualivoraSessionReports[toolKey] = {
    ...entry,
    toolKey,
    timestamp: new Date().toISOString()
  };
  updateQualivoraDashboardSummary();
  renderQualivoraSessionReports();
}

function updateQualivoraDashboardSummary() {
  const r = window.qualivoraSessionReports || {};
  const perfScore = r.pagespeed?.score;
  const seoScore = r.seo?.score;
  const secScore = r.secHeaders?.score ?? r.security?.score;
  const a11yScore = r.a11y2?.score ?? r.a11yClassic?.score;

  const setTile = (elId, score, subId, subText) => {
    const el = document.getElementById(elId);
    const sub = subId ? document.getElementById(subId) : null;
    if (el) el.textContent = typeof score === 'number' ? String(score) : '—';
    if (sub && subText) sub.textContent = subText;
  };

  setTile('dashPerfScore', perfScore, 'dashPerfSub', r.pagespeed ? 'Lighthouse checked' : 'Not run yet');
  setTile('dashSeoScore', seoScore, 'dashSeoSub', r.seo ? r.seo.status : 'Not run yet');
  setTile('dashSecScore', secScore, 'dashSecSub', (r.secHeaders || r.security) ? (r.secHeaders?.status || r.security?.status) : 'Not run yet');
  setTile('dashA11yScore', a11yScore, 'dashA11ySub', (r.a11y2 || r.a11yClassic) ? (r.a11y2?.status || r.a11yClassic?.status) : 'Not run yet');

  const numericScores = Object.values(r).map(x => x.score).filter(s => typeof s === 'number');
  const avg = numericScores.length ? Math.round(numericScores.reduce((a, b) => a + b, 0) / numericScores.length) : null;
  const overallBadge = document.getElementById('dashOverallBadge');
  const overallDesc = document.getElementById('dashOverallDesc');
  const completedCount = Object.keys(r).length;

  if (overallBadge) {
    overallBadge.textContent = avg !== null ? `${avg} / 100` : '-- / 100';
  }
  if (overallDesc) {
    if (completedCount > 0) {
      const latest = Object.values(r).sort((a, b) => b.timestamp.localeCompare(a.timestamp))[0];
      overallDesc.innerHTML = `Recorded <strong class="text-light-on-surface dark:text-dark-on-surface">${completedCount}</strong> live engine ${completedCount === 1 ? 'audit' : 'audits'} this session (latest: <span class="font-mono text-mono-sm text-light-on-surface dark:text-dark-on-surface">${escapeHtml(latest.url || 'target URL')}</span>).`;
    } else {
      overallDesc.textContent = 'Run an audit above or open any tool in the sidebar to capture live website telemetry in this session.';
    }
  }
}

function renderQualivoraSessionReports() {
  const container = document.getElementById('reportsTableBody');
  const emptyEl = document.getElementById('reportsEmptyState');
  const countEl = document.getElementById('reportsCompletedCount');
  const avgEl = document.getElementById('reportsAvgScore');
  const urlEl = document.getElementById('reportsLastUrl');
  if (!container) return;

  const entries = Object.values(window.qualivoraSessionReports || {}).sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  if (countEl) countEl.textContent = `${entries.length} / 11`;
  const numericScores = entries.map(e => e.score).filter(s => typeof s === 'number');
  if (avgEl) avgEl.textContent = numericScores.length ? `${Math.round(numericScores.reduce((a, b) => a + b, 0) / numericScores.length)} / 100` : '-- / 100';
  if (urlEl) urlEl.textContent = entries[0]?.url || 'No target audited yet';

  if (entries.length === 0) {
    container.innerHTML = '';
    if (emptyEl) emptyEl.classList.remove('hidden');
    return;
  }
  if (emptyEl) emptyEl.classList.add('hidden');
  container.innerHTML = entries.map(e => {
    const scoreStr = typeof e.score === 'number' ? `${e.score} / 100` : 'Recorded';
    const badgeCls = (typeof e.score === 'number' && e.score >= 85)
      ? 'bg-passed-container text-on-passed-container'
      : (typeof e.score === 'number' && e.score >= 60)
        ? 'bg-medium-container text-on-medium-container'
        : (typeof e.score === 'number')
          ? 'bg-critical-container text-on-critical-container'
          : 'bg-info-container text-on-info-container';
    return `
      <tr>
        <td class="py-gutter-md pr-gutter-md font-label text-label-md text-light-on-surface dark:text-dark-on-surface">${escapeHtml(e.name)}</td>
        <td class="py-gutter-md pr-gutter-md font-mono text-mono-sm text-light-on-surface-variant dark:text-dark-on-surface-variant max-w-xs truncate">${escapeHtml(e.url || '—')}</td>
        <td class="py-gutter-md pr-gutter-md"><span class="inline-flex px-gutter-sm py-0.5 rounded-full ${badgeCls} font-label text-label-sm">${escapeHtml(scoreStr)}</span></td>
        <td class="py-gutter-md pr-gutter-md font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">${escapeHtml(e.summary || e.status || '')}</td>
        <td class="py-gutter-md text-right"><button type="button" onclick="switchMainTab('${escapeHtml(e.toolKey)}', true, event)" class="px-gutter-sm py-1 rounded border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-primary dark:text-dark-primary hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container">Open Tool</button></td>
      </tr>
    `;
  }).join('');
}

function exportQualivoraSessionJson() {
  const entries = Object.values(window.qualivoraSessionReports || {});
  if (!entries.length) {
    alert('Run at least one audit before exporting the session report.');
    return;
  }
  const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), audits: entries }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `qualivora-session-report-${Date.now()}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function closeMobileSidebarIfOpen() {
  const nav = document.getElementById('sidebar-nav');
  const toggle = document.getElementById('mobile-nav-toggle');
  if (!nav || !toggle) return;
  if (window.innerWidth < 1024 && !nav.classList.contains('hidden')) {
    nav.classList.add('hidden');
    nav.classList.remove('flex');
    toggle.setAttribute('aria-expanded', 'false');
  }
}

function navigateToOverviewSection(sectionId, event) {
  if (event && event.preventDefault) event.preventDefault();
  switchMainTab('pagespeed', true, null);
  closeMobileSidebarIfOpen();
  setTimeout(() => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    if (sectionId === 'performance-section') {
      const inp = document.getElementById('pagespeedUrlInput');
      if (inp) inp.focus({ preventScroll: true });
    }
  }, 60);
}

function switchMainTab(tabName, updateUrl = true, event = null) {
  if (event && event.preventDefault) {
    event.preventDefault();
  }
  const currentTab = (tabConfig[tabName] && tabName !== "classic") ? tabName : "pagespeed";
  const ACTIVE_SIDEBAR_CLS = ['active', 'bg-light-primary-container', 'text-light-on-primary-container'];
  const INACTIVE_SIDEBAR_CLS = ['text-dark-on-surface-variant', 'hover:bg-dark-surface-container-high', 'hover:text-dark-on-surface'];

  // Capture existing URL from any input
  let activeUrl = "";
  Object.values(tabConfig).forEach(cfg => {
    if (!cfg.inputId) return;
    const el = document.getElementById(cfg.inputId);
    if (el && el.value.trim() && el.value.trim() !== "https://example.com") {
      activeUrl = activeUrl || el.value.trim();
    }
  });

  // Deactivate all tabs and hide all views
  Object.values(tabConfig).forEach(cfg => {
    const tabEl = document.getElementById(cfg.tabId);
    const viewEl = document.getElementById(cfg.viewId);
    if (tabEl) {
      ACTIVE_SIDEBAR_CLS.forEach(c => tabEl.classList.remove(c));
      INACTIVE_SIDEBAR_CLS.forEach(c => tabEl.classList.add(c));
      tabEl.removeAttribute("aria-current");
      tabEl.setAttribute("aria-selected", "false");
    }
    if (viewEl) {
      if (viewEl.style.display) viewEl.style.display = "";
      viewEl.classList.add("hidden");
    }
  });

  // Activate target tab and view
  const target = tabConfig[currentTab];
  if (target) {
    const activeTabEl = document.getElementById(target.tabId);
    const activeViewEl = document.getElementById(target.viewId);
    const targetInputEl = target.inputId ? document.getElementById(target.inputId) : null;

    if (activeTabEl) {
      INACTIVE_SIDEBAR_CLS.forEach(c => activeTabEl.classList.remove(c));
      ACTIVE_SIDEBAR_CLS.forEach(c => activeTabEl.classList.add(c));
      activeTabEl.setAttribute("aria-current", "page");
      activeTabEl.setAttribute("aria-selected", "true");
    }
    if (activeViewEl) {
      if (activeViewEl.style.display) activeViewEl.style.display = "";
      activeViewEl.classList.remove("hidden");
      activeViewEl.classList.remove("tab-entering");
      void activeViewEl.offsetWidth;
      activeViewEl.classList.add("tab-entering");
    }

    const breadcrumbEl = document.getElementById("activeBreadcrumbTitle");
    if (breadcrumbEl && target.breadcrumb) {
      breadcrumbEl.textContent = target.breadcrumb;
    }

    if (activeUrl && targetInputEl && (!targetInputEl.value.trim() || targetInputEl.value.trim() === "https://example.com")) {
      targetInputEl.value = activeUrl;
    }
  }

  closeMobileSidebarIfOpen();

  if (currentTab === 'reports') {
    renderQualivoraSessionReports();
  }

  // Update browser address bar and history state if requested
  if (updateUrl && typeof window !== "undefined" && window.history && window.history.pushState) {
    const targetRoute = tabRoutes[currentTab] || "/";
    if (targetRoute.startsWith("/#")) {
      window.history.pushState({ tab: currentTab }, "", targetRoute);
    } else {
      const currentPath = window.location.pathname.replace(/\/+$/, '') || '/';
      const targetPath = targetRoute.replace(/\/+$/, '') || '/';
      if (currentPath !== targetPath || window.location.hash) {
        window.history.pushState({ tab: currentTab }, "", targetRoute);
      }
    }
    if (tabTitles[currentTab]) {
      document.title = tabTitles[currentTab];
    }
  }

  // Trigger iframe lazy-loading, height & theme adjustment if switching to embedded modules
  if (currentTab === "seoComparator" || currentTab === "testcaseGen") {
    const iframeId = currentTab === "seoComparator" ? "seoComparatorIframe" : "testcaseGenIframe";
    const iframe = document.getElementById(iframeId);
    if (iframe) {
      const dataSrc = iframe.getAttribute("data-src");
      if (dataSrc && (!iframe.src || iframe.src.endsWith("about:blank") || iframe.src === "about:blank")) {
        iframe.src = dataSrc;
      }
      if (iframe._pendingHeight) {
        setIframeHeightStable(iframe, iframe._pendingHeight, currentTab === "testcaseGen" ? 535 : 520);
      }
    }
    if (typeof syncThemeToIframes === "function") {
      syncThemeToIframes();
    }
    if (typeof syncAllIframesHeight === "function") {
      syncAllIframesHeight();
      setTimeout(syncAllIframesHeight, 50);
      setTimeout(syncAllIframesHeight, 200);
      setTimeout(syncAllIframesHeight, 600);
    }
  }

  if (event) {
    try {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (_) {
      window.scrollTo(0, 0);
    }
  }

  if (typeof window.lucide !== "undefined") {
    try { window.lucide.createIcons(); } catch (_) {}
  }

  if (typeof window.__refreshScrollReveals === "function") {
    requestAnimationFrame(window.__refreshScrollReveals);
  }
}

document.addEventListener('DOMContentLoaded', () => {
  if (typeof window.lucide !== 'undefined') {
    try { window.lucide.createIcons(); } catch (_) {}
  }
  const mobileBtn = document.getElementById('mobile-nav-toggle');
  const sidebarNav = document.getElementById('sidebar-nav');
  if (mobileBtn && sidebarNav) {
    mobileBtn.addEventListener('click', () => {
      const isHidden = sidebarNav.classList.contains('hidden');
      sidebarNav.classList.toggle('hidden', !isHidden);
      sidebarNav.classList.toggle('flex', isHidden);
      mobileBtn.setAttribute('aria-expanded', String(isHidden));
    });
  }

  // Header search quick-jump across tools and reports
  const searchInput = document.getElementById('headerToolSearch');
  const searchDropdown = document.getElementById('headerSearchResults');
  if (searchInput && searchDropdown) {
    const searchItems = [
      { key: 'pagespeed', label: 'Overview & Performance Audit', desc: 'PageSpeed & Core Web Vitals' },
      { key: 'seo', label: 'SEO Audit', desc: 'Meta tags, canonicals, schema' },
      { key: 'secHeaders', label: 'Security Headers', desc: 'CSP, HSTS & Scott Helme grading' },
      { key: 'security', label: 'Security Scan', desc: 'SSL, TLS, ciphers & infrastructure' },
      { key: 'a11yClassic', label: 'Accessibility Audit', desc: 'Contrast, alt text, ARIA & landmarks' },
      { key: 'a11y2', label: 'WCAG Audit', desc: 'Chromium WCAG 2.0 / 2.1 / 2.2 check' },
      { key: 'deadlinks', label: 'Dead Link Checker', desc: 'Site-wide 4xx/5xx link crawler' },
      { key: 'w3c', label: 'W3C Validator', desc: 'HTML5 Nu Checker diagnostics' },
      { key: 'imageExtractor', label: 'Image Extractor', desc: 'Formats, dimensions & broken images' },
      { key: 'seoComparator', label: 'SEO Meta Comparator', desc: 'Side-by-side meta comparison' },
      { key: 'testcaseGen', label: 'QA Test Case Generator', desc: 'Positive, negative & UI test suites' },
      { key: 'reports', label: 'Session Reports', desc: 'Unified summary of executed audits' }
    ];

    const renderMatches = (query) => {
      const q = (query || '').trim().toLowerCase();
      if (!q) {
        searchDropdown.classList.add('hidden');
        return;
      }
      const matches = searchItems.filter(it => it.label.toLowerCase().includes(q) || it.desc.toLowerCase().includes(q));
      if (!matches.length) {
        searchDropdown.innerHTML = `<div class="px-3 py-2 text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">No matching tools found</div>`;
      } else {
        searchDropdown.innerHTML = matches.slice(0, 6).map(m => `
          <button type="button" data-jump-tab="${m.key}" class="w-full text-left px-3 py-2 hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container flex flex-col">
            <span class="font-label text-label-md text-light-on-surface dark:text-dark-on-surface">${escapeHtml(m.label)}</span>
            <span class="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">${escapeHtml(m.desc)}</span>
          </button>
        `).join('');
      }
      searchDropdown.classList.remove('hidden');
    };

    searchInput.addEventListener('input', (e) => renderMatches(e.target.value));
    searchInput.addEventListener('focus', (e) => { if (e.target.value.trim()) renderMatches(e.target.value); });
    searchDropdown.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-jump-tab]');
      if (!btn) return;
      switchMainTab(btn.getAttribute('data-jump-tab'), true, e);
      searchInput.value = '';
      searchDropdown.classList.add('hidden');
    });
    document.addEventListener('click', (e) => {
      if (!searchInput.contains(e.target) && !searchDropdown.contains(e.target)) {
        searchDropdown.classList.add('hidden');
      }
    });
    searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const firstBtn = searchDropdown.querySelector('[data-jump-tab]');
        if (firstBtn) {
          e.preventDefault();
          firstBtn.click();
        }
      } else if (e.key === 'Escape') {
        searchDropdown.classList.add('hidden');
      }
    });
  }
});

// Handle browser Back / Forward buttons & URL popstate
if (typeof window !== "undefined") {
  window.addEventListener('popstate', (e) => {
    const path = window.location.pathname.replace(/\/+$/, '') || '/';
    const matchingTab = (e.state && e.state.tab) || routeToTab[path] || routeToTab[window.location.pathname];
    if (matchingTab) {
      switchMainTab(matchingTab, false);
    }
  });

  // Initialize route sync on DOM load if landed on a specific URL or hash
  document.addEventListener('DOMContentLoaded', () => {
    const hash = window.location.hash.replace(/^#/, '');
    if (hash && tabConfig[hash]) {
      switchMainTab(hash, false);
      return;
    }
    const path = window.location.pathname.replace(/\/+$/, '') || '/';
    const matchingTab = routeToTab[path] || routeToTab[window.location.pathname];
    if (matchingTab && matchingTab !== "pagespeed") {
      switchMainTab(matchingTab, false);
    }
  });
}

// ─── GLOBAL ON-SCROLL REVEAL ANIMATIONS (EVERY PAGE & SECTION) ───────────────
(function initGlobalScrollAnimations() {
  if (typeof window === "undefined" || typeof document === "undefined") return;

  const prefersReducedMotion =
    window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if (prefersReducedMotion || typeof IntersectionObserver === "undefined") return;

  const REVEAL_GROUPS = [
    { selector: ".seo-section-title, .seo-section-subtitle, .detailed-section-title", stagger: 45, maxDelay: 180 },
    { selector: ".seo-feature-card", stagger: 55, maxDelay: 275 },
    { selector: ".seo-step-card", stagger: 85, maxDelay: 255 },
    { selector: ".faq-item", stagger: 45, maxDelay: 225 },
    {
      selector: ".performance-section, .diagnose-section, .a11y2-categories-section, .a11y2-manual-section, .sec-panel, .detailed-seo-card, .w3c-card, .speed-panel, .card:not(.hidden)",
      stagger: 55,
      maxDelay: 240
    },
    { selector: ".metric-card, .a11y2-score-card, .score-card, .engine-card, .summary-stat-card", stagger: 45, maxDelay: 225 },
    { selector: ".trust-badges-strip, .app-footer", stagger: 0, maxDelay: 0 }
  ];

  let observer = null;
  let setupScheduled = false;

  function isVisible(el) {
    return el && el.offsetParent !== null && !el.closest(".hidden");
  }

  function revealIfInView(el) {
    if (!el || el.classList.contains("is-revealed")) return false;
    if (!isVisible(el)) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width === 0 && rect.height === 0) return false;
    if (rect.top < window.innerHeight * 0.96) {
      el.classList.add("is-revealed");
      if (observer) observer.unobserve(el);
      return true;
    }
    return false;
  }

  function setupReveals() {
    setupScheduled = false;
    if (!observer) {
      observer = new IntersectionObserver(
        entries => {
          entries.forEach(entry => {
            if (entry.isIntersecting) {
              entry.target.classList.add("is-revealed");
              observer.unobserve(entry.target);
            }
          });
        },
        { threshold: 0.06, rootMargin: "0px 0px -28px 0px" }
      );
    }

    REVEAL_GROUPS.forEach(({ selector, stagger, maxDelay }) => {
      const nodes = document.querySelectorAll(selector);
      let visibleIdx = 0;
      nodes.forEach(el => {
        if (!isVisible(el)) return;
        if (el.dataset.scrollRevealInit) {
          revealIfInView(el);
          return;
        }
        el.dataset.scrollRevealInit = "1";
        if (stagger > 0) {
          const delay = Math.min((visibleIdx % 6) * stagger, maxDelay);
          el.style.setProperty("--reveal-delay", `${delay}ms`);
          visibleIdx++;
        }
        el.classList.add("scroll-reveal");
        if (!revealIfInView(el)) {
          observer.observe(el);
        }
      });
    });
  }

  function scheduleSetup() {
    if (setupScheduled) return;
    setupScheduled = true;
    requestAnimationFrame(setupReveals);
  }

  function refreshReveals() {
    scheduleSetup();
    document.querySelectorAll(".scroll-reveal:not(.is-revealed)").forEach(revealIfInView);
  }

  window.__refreshScrollReveals = refreshReveals;

  function startObserver() {
    if (!document.body) return;
    new MutationObserver(mutations => {
      for (const m of mutations) {
        if (m.type === "childList" && m.addedNodes.length > 0) {
          scheduleSetup();
          return;
        }
        if (m.type === "attributes" && m.target && !m.target.classList.contains("hidden")) {
          scheduleSetup();
          return;
        }
      }
    }).observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class"]
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => {
      setupReveals();
      startObserver();
    });
  } else {
    setupReveals();
    startObserver();
  }

  window.addEventListener("scroll", refreshReveals, { passive: true });
  window.addEventListener("resize", refreshReveals, { passive: true });
})();


async function runAccessibilityTest2() {
  let url = document.getElementById("a11y2UrlInput").value.trim();
  if (!url) {
    alert("Enter a website URL to run the WCAG audit.");
    return;
  }

  if (!/^https?:\/\//i.test(url)) {
    url = "https://" + url;
    document.getElementById("a11y2UrlInput").value = url;
  }
  syncGlobalUrl(url);

  // Reset UI components
  const loader = document.getElementById("a11y2Loader");
  const results = document.getElementById("a11y2Results");
  const errorBanner = document.getElementById("a11y2Error");
  const runBtn = document.getElementById("a11y2RunBtn");
  const stopBtn = document.getElementById("a11y2StopBtn");

  loader.classList.remove("hidden");
  results.classList.add("hidden");
  errorBanner.classList.add("hidden");
  runBtn.disabled = true;
  runBtn.textContent = "Checking...";
  if (stopBtn) stopBtn.classList.remove("hidden");

  // Progressive Step Simulation
  const setStepState = (stepId, state) => {
    const el = document.getElementById(stepId);
    if (!el) return;
    el.className = `progress-step ${state}`;
    const icon = el.querySelector(".step-icon");
    if (state === "done") icon.textContent = "✔";
    else if (state === "active") icon.textContent = "⏳";
    else icon.textContent = "○";
  };

  setStepState("step1", "done");
  setStepState("step2", "active");
  setStepState("step3", "pending");
  setStepState("step4", "pending");
  setStepState("step5", "pending");

  const progressTimer1 = setTimeout(() => {
    setStepState("step2", "done");
    setStepState("step3", "active");
  }, 600);

  const progressTimer2 = setTimeout(() => {
    setStepState("step3", "done");
    setStepState("step4", "active");
  }, 1200);

  const progressTimer3 = setTimeout(() => {
    setStepState("step4", "done");
    setStepState("step5", "active");
  }, 1800);

  a11y2AbortController = new AbortController();

  try {
    const data = await safeFetchJson(`/api/accessibility2/scan?url=${encodeURIComponent(url)}&_t=${Date.now()}`, { signal: a11y2AbortController.signal });
    clearTimeout(progressTimer1);
    clearTimeout(progressTimer2);
    clearTimeout(progressTimer3);

    // Fast-complete remaining steps
    setStepState("step2", "done");
    setStepState("step3", "done");
    setStepState("step4", "done");
    setStepState("step5", "done");

    currentA11y2Report = data;
    renderA11y2Report(data);

    loader.classList.add("hidden");
    results.classList.remove("hidden");

  } catch (err) {
    clearTimeout(progressTimer1);
    clearTimeout(progressTimer2);
    clearTimeout(progressTimer3);
    loader.classList.add("hidden");
    errorBanner.classList.remove("hidden");
    const errorTitle = document.getElementById("a11y2ErrorTitle");
    const errorMsg = document.getElementById("a11y2ErrorMsg");
    if (err.name === 'AbortError' || a11y2AbortController?.signal?.aborted) {
      if (errorTitle) errorTitle.textContent = "Audit Stopped";
      if (errorMsg) errorMsg.textContent = "Accessibility audit stopped.";
    } else {
      if (errorTitle) errorTitle.textContent = "Audit Failed";
      if (errorMsg) errorMsg.textContent = err.message || "Could not complete the accessibility audit. Check that the URL is public and try again.";
    }
    console.error("A11y2 Scan Error:", err);
  } finally {
    if (stopBtn) stopBtn.classList.add("hidden");
    a11y2AbortController = null;
    runBtn.disabled = false;
    runBtn.textContent = "Run WCAG Audit";
  }
}

function renderA11y2Report(report) {
  // Action bar metadata
  document.getElementById("a11y2ScannedUrl").textContent = report.url;
  document.getElementById("a11y2ScanTimestamp").textContent = new Date(report.timestamp).toLocaleString();

  // Score circular meter & badge
  const score = report.score || 0;
  const scoreValueEl = document.getElementById("a11y2ScoreValue");
  const scoreCircleEl = document.getElementById("a11y2ScoreCircle");
  const badgeEl = document.getElementById("a11y2ComplianceBadge");

  scoreValueEl.textContent = score;

  // Circle circumference for r=50 is 2 * PI * 50 = ~314.159
  const circumference = 314.159;
  const offset = circumference - (score / 100) * circumference;
  scoreCircleEl.style.strokeDasharray = `${circumference} ${circumference}`;
  scoreCircleEl.style.strokeDashoffset = offset;

  let scoreTheme = "red";
  if (score >= 90) scoreTheme = "green";
  else if (score >= 70) scoreTheme = "amber";

  scoreCircleEl.setAttribute("data-theme", scoreTheme);
  scoreValueEl.setAttribute("data-theme", scoreTheme);

  badgeEl.textContent = report.complianceStatus || "Status Available";
  badgeEl.className = `compliance-badge badge-${scoreTheme}`;
  recordQualivoraResult('a11y2', {
    name: 'Accessibility WCAG Audit',
    url: report.url,
    score: Number(score || 0),
    summary: `${report.summary?.failed || 0} violations, ${report.summary?.passed || 0} passed (${report.complianceStatus || 'WCAG 2.2'})`,
    status: report.complianceStatus || 'Completed'
  });

  // Counter cards
  const s = report.summary || {};
  document.getElementById("a11y2TotalChecks").textContent = s.totalChecks || 0;
  document.getElementById("a11y2PassedChecks").textContent = s.passed || 0;
  document.getElementById("a11y2FailedChecks").textContent = s.failed || 0;
  document.getElementById("a11y2Warnings").textContent = s.warnings || 0;
  document.getElementById("a11y2ManualReview").textContent = s.manualReview || 0;

  // Category filter pills
  renderA11y2CategoryPills(report.categories || {});

  // Manual Review Checklist
  renderA11y2ManualCards(report.manualReviewItems || []);

  // Filter and populate table
  activeA11y2Category = "All";
  applyA11y2Filters();
}

function renderA11y2CategoryPills(categories) {
  const container = document.getElementById("a11y2CategoryPills");
  container.innerHTML = "";

  // "All" category pill
  const allCount = currentA11y2Report.items ? currentA11y2Report.items.length : 0;
  const allPill = document.createElement("button");
  allPill.className = `category-pill ${activeA11y2Category === 'All' ? 'active' : ''}`;
  allPill.innerHTML = `<span>All Categories</span> <span class="count-badge">${allCount}</span>`;
  allPill.onclick = () => selectA11y2Category("All", allPill);
  container.appendChild(allPill);

  // Category icons mapping
  const categoryIcons = {
    "Images": "🖼️",
    "Links": "🔗",
    "Buttons": "🔘",
    "Forms": "📝",
    "Headings": "📑",
    "ARIA": "🟣",
    "Color & Contrast": "🎨",
    "Keyboard": "⌨️",
    "Structure": "🏗️",
    "Tables": "📊",
    "Media": "🎬",
    "Other": "⚙️"
  };

  Object.entries(categories).forEach(([cat, data]) => {
    if (data.total === 0) return; // Skip empty categories
    const pill = document.createElement("button");
    pill.className = `category-pill ${activeA11y2Category === cat ? 'active' : ''}`;
    const icon = categoryIcons[cat] || "🏷️";
    const failBadge = data.failed > 0 ? `<span class="count-badge fail">${data.failed} fails</span>` : `<span class="count-badge pass">✔ pass</span>`;
    pill.innerHTML = `<span>${icon} ${cat}</span> ${failBadge}`;
    pill.onclick = () => selectA11y2Category(cat, pill);
    container.appendChild(pill);
  });
}

function selectA11y2Category(cat, pillEl) {
  activeA11y2Category = cat;
  document.querySelectorAll("#a11y2CategoryPills .category-pill").forEach(p => p.classList.remove("active"));
  if (pillEl) pillEl.classList.add("active");
  applyA11y2Filters();
}

function applyA11y2Filters() {
  if (!currentA11y2Report || !currentA11y2Report.items) return;

  const statusFilter = document.getElementById("a11y2StatusFilter").value;
  const severityFilter = document.getElementById("a11y2SeverityFilter").value;
  const searchText = (document.getElementById("a11y2TableSearch").value || "").toLowerCase().trim();

  const tbody = document.getElementById("a11y2TableBody");
  const emptyEl = document.getElementById("a11y2EmptyTable");
  tbody.innerHTML = "";

  const filtered = currentA11y2Report.items.filter(item => {
    // Category match
    if (activeA11y2Category !== "All" && item.category !== activeA11y2Category) {
      return false;
    }
    // Status match
    if (statusFilter !== "all" && item.status !== statusFilter) {
      return false;
    }
    // Severity match
    if (severityFilter !== "all" && item.severity !== severityFilter) {
      return false;
    }
    // Keyword search match
    if (searchText) {
      const matchIssue = (item.issue || "").toLowerCase().includes(searchText);
      const matchDesc = (item.description || "").toLowerCase().includes(searchText);
      const matchElement = (item.element || "").toLowerCase().includes(searchText);
      const matchWcag = (item.wcag || "").toLowerCase().includes(searchText);
      if (!matchIssue && !matchDesc && !matchElement && !matchWcag) {
        return false;
      }
    }
    return true;
  });

  if (filtered.length === 0) {
    emptyEl.classList.remove("hidden");
    return;
  }
  emptyEl.classList.add("hidden");

  filtered.forEach(item => {
    const tr = document.createElement("tr");

    // Status styling
    let statusClass = "status-tag-pass";
    if (item.status === "Fail") statusClass = "status-tag-fail";
    else if (item.status === "Manual Review") statusClass = "status-tag-manual";
    else if (item.status === "Warning") statusClass = "status-tag-warning";

    // Severity styling
    let sevClass = "sev-minor";
    if (item.severity === "Critical") sevClass = "sev-critical";
    else if (item.severity === "Serious") sevClass = "sev-serious";
    else if (item.severity === "Moderate") sevClass = "sev-moderate";

    const escapeHtml = (s) => (s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const shortSelector = item.element && item.element.length > 35 ? item.element.substring(0, 35) + "..." : (item.element || "—");

    tr.innerHTML = `
      <td>
        <div class="table-issue-name">${escapeHtml(item.issue)}</div>
        <small class="table-category-tag">${escapeHtml(item.category)}</small>
      </td>
      <td><span class="status-tag ${statusClass}">${escapeHtml(item.status)}</span></td>
      <td><span class="sev-tag ${sevClass}">${escapeHtml(item.severity)}</span></td>
      <td>
        <div style="font-weight:600; font-size:12px;">${escapeHtml(item.wcag)}</div>
        <span class="wcag-level-badge">Level ${escapeHtml(item.level)}</span>
      </td>
      <td><span class="disability-pill">${escapeHtml(item.disability)}</span></td>
      <td><div class="table-desc">${escapeHtml(item.description)}</div></td>
      <td><code class="element-code" title="${escapeHtml(item.element)}">${escapeHtml(shortSelector)}</code></td>
      <td>
        <button class="btn-inspect-issue" onclick="openA11y2Modal('${item.id}')">View Details</button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

function renderA11y2ManualCards(cards) {
  const container = document.getElementById("a11y2ManualCards");
  container.innerHTML = "";

  cards.forEach((card, idx) => {
    const div = document.createElement("div");
    div.className = "manual-check-card";
    div.innerHTML = `
      <div class="card-head">
        <h5>#${idx + 1} &mdash; ${card.title}</h5>
        <span class="manual-wcag-badge">${card.wcag}</span>
      </div>
      <p class="card-desc">${card.description}</p>
      <div class="card-method">
        <strong>How to Test:</strong> ${card.testMethod}
      </div>
      <div class="card-meta">
        <span>Impacts: <strong>${card.disability}</strong></span> &bull; 
        <span>Level: <strong>${card.level}</strong></span>
      </div>
    `;
    container.appendChild(div);
  });
}

// ─── MODAL CONTROLLER ───
let a11y2LastFocusedEl = null;

function openA11y2Modal(itemId) {
  if (!currentA11y2Report || !currentA11y2Report.items) return;
  const item = currentA11y2Report.items.find(i => i.id === itemId);
  if (!item) return;

  a11y2LastFocusedEl = document.activeElement;

  document.getElementById("modalIssueTitle").textContent = item.issue;

  const isFail = item.status === "Fail";
  const badgesContainer = document.getElementById("modalBadges");
  badgesContainer.innerHTML = `
    <span class="status-tag ${isFail ? 'status-tag-fail' : 'status-tag-manual'}">${escapeHtml(item.status)}</span>
    <span class="sev-tag sev-${(item.severity || 'minor').toLowerCase()}">${escapeHtml(item.severity)}</span>
    <span class="wcag-level-badge">Level ${escapeHtml(item.level)}</span>
  `;

  document.getElementById("modalDescription").textContent = item.description;
  document.getElementById("modalWhyItMatters").textContent = item.whyItMatters;
  document.getElementById("modalWcag").textContent = item.wcag;
  document.getElementById("modalLevel").textContent = `Level ${item.level}`;
  document.getElementById("modalDisability").textContent = item.disability;
  document.getElementById("modalOccurrences").textContent = `${item.occurrences || 1} instance(s)`;

  // Selector
  const selectorEl = document.getElementById("modalSelector");
  if (item.element && item.element !== "N/A") {
    document.getElementById("modalSelectorSection").classList.remove("hidden");
    selectorEl.textContent = item.element;
  } else {
    document.getElementById("modalSelectorSection").classList.add("hidden");
  }

  // HTML Snippet
  const htmlSec = document.getElementById("modalHtmlSection");
  if (item.htmlSnippet) {
    htmlSec.classList.remove("hidden");
    document.getElementById("modalHtmlSnippet").textContent = item.htmlSnippet;
  } else {
    htmlSec.classList.add("hidden");
  }

  // Recommendation
  document.getElementById("modalRecommendation").textContent = item.recommendation;

  // Help URL
  const helpEl = document.getElementById("modalHelpLink");
  if (item.helpUrl) {
    helpEl.href = item.helpUrl;
    helpEl.style.display = "inline-block";
  } else {
    helpEl.style.display = "none";
  }

  const backdrop = document.getElementById("a11y2ModalBackdrop");
  backdrop.classList.remove("hidden");

  // Focus modal close button for screen readers & keyboard navigation
  setTimeout(() => {
    const closeBtn = backdrop.querySelector(".modal-close-btn");
    if (closeBtn) closeBtn.focus();
  }, 50);
}

function closeA11y2Modal(e) {
  if (e && e.target !== e.currentTarget && !e.target.classList.contains("modal-close-btn") && !e.target.closest(".modal-close-btn") && !e.target.closest(".btn-secondary")) return;
  const backdrop = document.getElementById("a11y2ModalBackdrop");
  backdrop.classList.add("hidden");

  if (a11y2LastFocusedEl && typeof a11y2LastFocusedEl.focus === "function") {
    a11y2LastFocusedEl.focus();
  }
}

function copyModalSelector() {
  const code = document.getElementById("modalSelector").textContent;
  if (!code) return;
  navigator.clipboard.writeText(code).then(() => {
    const btn = document.querySelector(".btn-copy-code");
    const orig = btn.textContent;
    btn.textContent = "Copied! ✔";
    btn.style.background = "var(--color-green)";
    btn.style.color = "#ffffff";
    setTimeout(() => {
      btn.textContent = orig;
      btn.style.background = "";
      btn.style.color = "";
    }, 1800);
  });
}

// ─── PDF REPORT DOWNLOAD ───
async function downloadAccessibilityReportPdf() {
  if (!currentA11y2Report) {
    alert("No active report available to download.");
    return;
  }

  const btn = document.getElementById("a11y2DownloadPdfBtn");
  const origText = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = `<span class="spinner" style="width:14px;height:14px;display:inline-block;margin-right:6px;"></span> Generating PDF...`;

  try {
    const response = await fetch("/api/accessibility2/report-pdf", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(currentA11y2Report)
    });

    if (!response.ok) {
      throw new Error("Failed to generate PDF on server. Fallback to print.");
    }

    const blob = await response.blob();
    const downloadUrl = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = downloadUrl;
    let hostname = "website";
    try { hostname = new URL(currentA11y2Report.url).hostname; } catch (_) {}
    a.download = `Accessibility-Report-${hostname}-${Date.now()}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(downloadUrl);
  } catch (err) {
    console.warn("PDF API download failed, falling back to window.print():", err);
    window.print();
  } finally {
    btn.disabled = false;
    btn.innerHTML = origText;
  }
}

// ═══════════════════════════════════════════════════════════════
// SECURITY HEADERS CONTROLLER (SECURITYHEADERS.COM / SCOTT HELME)
// ═══════════════════════════════════════════════════════════════

let currentSecHeadersReport = null;

async function runSecurityHeadersScan() {
  let url = document.getElementById("secHeadersUrlInput").value.trim();
  if (!url) {
    alert("Enter a website URL to check security headers.");
    return;
  }

  if (!/^https?:\/\//i.test(url)) {
    url = "https://" + url;
    document.getElementById("secHeadersUrlInput").value = url;
  }
  syncGlobalUrl(url);

  const hideResults = document.getElementById("secHideResults")?.checked || false;
  const followRedirects = document.getElementById("secFollowRedirects")?.checked ?? true;

  const loader = document.getElementById("secHeadersLoader");
  const results = document.getElementById("secHeadersResults");
  const errorBanner = document.getElementById("secHeadersError");
  const runBtn = document.getElementById("secHeadersRunBtn");
  const stopBtn = document.getElementById("secHeadersStopBtn");

  loader.classList.remove("hidden");
  results.classList.add("hidden");
  errorBanner.classList.add("hidden");
  runBtn.disabled = true;
  runBtn.textContent = "Checking...";
  if (stopBtn) stopBtn.classList.remove("hidden");

  secHeadersAbortController = new AbortController();

  try {
    const queryParams = new URLSearchParams({
      url: url,
      followRedirects: String(followRedirects),
      hideResults: String(hideResults)
    });

    const data = await safeFetchJson(`/api/security-headers/scan?${queryParams.toString()}`, { signal: secHeadersAbortController.signal });
    currentSecHeadersReport = data;
    renderSecurityHeadersReport(data);

    loader.classList.add("hidden");
    results.classList.remove("hidden");

    // Scroll smoothly to results
    results.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (err) {
    console.error("Security headers scan failed:", err);
    loader.classList.add("hidden");
    errorBanner.classList.remove("hidden");
    const errorTitle = document.getElementById("secErrorTitle");
    const errorMsg = document.getElementById("secErrorMsg");
    if (err.name === 'AbortError' || secHeadersAbortController?.signal?.aborted) {
      if (errorTitle) errorTitle.textContent = "Check Stopped";
      if (errorMsg) errorMsg.textContent = "Security headers check stopped.";
    } else {
      if (errorTitle) errorTitle.textContent = "Unable to Check Security Headers";
      if (errorMsg) errorMsg.textContent = err.message || "Could not connect to the target URL.";
    }
  } finally {
    if (stopBtn) stopBtn.classList.add("hidden");
    secHeadersAbortController = null;
    runBtn.disabled = false;
    runBtn.textContent = "Check Headers";
  }
}

function renderSecurityHeadersReport(report) {
  // 1. Meta pills
  document.getElementById("secScannedUrlPill").textContent = report.url;
  document.getElementById("secScannedTimePill").textContent = report.reportTime;

  // 2. Summary Panel
  const badgeEl = document.getElementById("secGradeBadge");
  badgeEl.textContent = report.grade;
  badgeEl.className = "sec-grade-badge " + `grade-${report.grade.toLowerCase().replace('+', 'plus')}`;

  const siteLink = document.getElementById("secReportSiteLink");
  siteLink.href = report.url;
  siteLink.textContent = report.url;

  document.getElementById("secReportIp").textContent = report.ipAddress || "N/A";
  document.getElementById("secReportTimestamp").textContent = report.reportTime;

  // Header badges (the 6 pills)
  const badgesContainer = document.getElementById("secSummaryBadgesList");
  badgesContainer.innerHTML = (report.summaryBadges || []).map(b => {
    return `<span class="sec-badge-pill ${b.status}">${escapeSecHtml(b.name)}</span>`;
  }).join("");

  // Advanced assessment text
  document.getElementById("secAdvancedText").textContent = report.advancedSummary;
  const gradeScoreMap = { 'A+': 100, 'A': 92, 'B': 80, 'B+': 85, 'C': 70, 'D': 55, 'E': 40, 'F': 25 };
  const missingCount = (report.missingHeaders || []).length;
  recordQualivoraResult('secHeaders', {
    name: 'Security Headers',
    url: report.url,
    score: gradeScoreMap[report.grade] ?? 75,
    summary: `Grade ${report.grade || '-'} · ${missingCount} missing core header${missingCount === 1 ? '' : 's'}`,
    status: `Grade ${report.grade || '-'}`
  });

  // 3. Missing Headers Panel
  const missingContainer = document.getElementById("secMissingHeadersContainer");
  if (!report.missingHeaders || report.missingHeaders.length === 0) {
    missingContainer.innerHTML = `<p class="sec-all-present-msg">All 6 core security headers are properly implemented! 🎉</p>`;
  } else {
    missingContainer.innerHTML = report.missingHeaders.map(m => `
      <div class="sec-missing-card">
        <div class="sec-missing-title">${escapeSecHtml(m.name || m.headerName)}</div>
        <p class="sec-missing-desc">${escapeSecHtml(m.description || m.missingText)}</p>
      </div>
    `).join("");
  }

  // 4. Raw Headers Table
  const rawBody = document.getElementById("secRawHeadersBody");
  rawBody.innerHTML = (report.rawHeaders || []).map(h => `
    <tr>
      <td class="sec-raw-key ${h.type}">${escapeSecHtml(h.name)}</td>
      <td class="sec-raw-val">${escapeSecHtml(h.value)}</td>
    </tr>
  `).join("");

  // 5. Upcoming Headers
  const upcomingContainer = document.getElementById("secUpcomingHeadersContainer");
  upcomingContainer.innerHTML = (report.upcomingHeaders || []).map(u => `
    <div class="sec-upcoming-item">
      <div class="sec-upcoming-name">${escapeSecHtml(u.name)}</div>
      <p class="sec-upcoming-desc">${escapeSecHtml(u.description)}</p>
    </div>
  `).join("");

  // 6. Additional Information
  const additionalContainer = document.getElementById("secAdditionalInfoContainer");
  additionalContainer.innerHTML = (report.additionalInfo || []).map(a => `
    <div class="sec-info-card ${a.type}">
      <div class="sec-info-title">${escapeSecHtml(a.name)}</div>
      <p class="sec-info-text">${escapeSecHtml(a.text)}</p>
    </div>
  `).join("");
}

function escapeSecHtml(str) {
  if (!str) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

function copyRawHeaders() {
  if (!currentSecHeadersReport || !currentSecHeadersReport.rawHeaders) {
    alert("No raw headers to copy.");
    return;
  }

  const rawText = currentSecHeadersReport.rawHeaders
    .map(h => `${h.name}: ${h.value}`)
    .join("\n");

  navigator.clipboard.writeText(rawText).then(() => {
    const btn = document.querySelector(".btn-copy-raw-headers");
    if (btn) {
      const orig = btn.innerHTML;
      btn.innerHTML = "Copied! ✔";
      setTimeout(() => { btn.innerHTML = orig; }, 2000);
    }
  }).catch(() => {
    alert("Failed to copy headers to clipboard.");
  });
}

async function downloadSecurityHeadersPdf() {
  if (!currentSecHeadersReport) {
    alert("Please run a security headers scan first.");
    return;
  }

  const btn = document.getElementById("secDownloadPdfBtn");
  const origText = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = `<span class="spinner" style="width:14px;height:14px;display:inline-block;border-width:2px;vertical-align:middle;margin-right:6px;"></span> Generating PDF...`;

  try {
    const response = await fetch("/api/security-headers/report-pdf", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(currentSecHeadersReport)
    });

    if (!response.ok) {
      throw new Error("Failed to generate PDF on server. Fallback to print.");
    }

    const blob = await response.blob();
    const downloadUrl = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = downloadUrl;
    let hostname = "website";
    try { hostname = new URL(currentSecHeadersReport.url).hostname; } catch (_) {}
    a.download = `Security-Headers-Report-${hostname}-${Date.now()}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(downloadUrl);
  } catch (err) {
    console.warn("Security headers PDF download failed, falling back to window.print():", err);
    window.print();
  } finally {
    btn.disabled = false;
    btn.innerHTML = origText;
  }
}

// ═══════════════════════════════════════════════════════════════
// TECHNICAL SEO AUDIT CONTROLLER
// ═══════════════════════════════════════════════════════════════
async function runSingleSeo() {
  let url = document.getElementById("singleSeoUrl").value.trim();
  if (!url) {
    alert("Please enter a website URL to audit for SEO.");
    return;
  }

  if (!/^https?:\/\//i.test(url)) {
    url = "https://" + url;
    document.getElementById("singleSeoUrl").value = url;
  }
  syncGlobalUrl(url);

  const loader = document.getElementById("seoLoading");
  const results = document.getElementById("seoResults");
  const runBtn = document.getElementById("btnRunSeo");
  const stopBtn = document.getElementById("btnStopSeo");

  if (loader) loader.classList.remove("hidden");
  if (results) results.classList.add("hidden");
  if (runBtn) {
    runBtn.disabled = true;
    runBtn.innerHTML = "<span>Auditing Technical SEO...</span>";
  }
  if (stopBtn) stopBtn.classList.remove("hidden");

  seoAbortController = new AbortController();

  const seoErrBox = document.getElementById("seoErrorCard");
  if (seoErrBox) seoErrBox.classList.add("hidden");

  try {
    const data = await safeFetchJson(`/api/seo/scan?url=${encodeURIComponent(url)}`, { signal: seoAbortController.signal });

    renderSeoResults(data);
    if (results) results.classList.remove("hidden");
  } catch (err) {
    if (err.name === 'AbortError' || seoAbortController?.signal?.aborted) {
      console.log("SEO audit stopped by user");
    } else {
      if (seoErrBox) {
        const errMsg = document.getElementById("seoErrorMessage");
        if (errMsg) errMsg.textContent = err.message || "Failed to scan target URL.";
        seoErrBox.classList.remove("hidden");
      } else {
        alert("SEO Audit Error: " + (err.message || "Failed to scan SEO"));
      }
    }
  } finally {
    if (stopBtn) stopBtn.classList.add("hidden");
    seoAbortController = null;
    if (loader) loader.classList.add("hidden");
    if (runBtn) {
      runBtn.disabled = false;
      runBtn.innerHTML = '<span>Start SEO Audit</span><svg class="btn-arrow" xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="5" y1="12" x2="19" y2="12"></line><polyline points="12 5 19 12 12 19"></polyline></svg>';
    }
  }
}

function switchSeoSubTab(subTabName) {
  const tabs = ['summary', 'headers', 'images', 'links', 'social', 'tools', 'audit'];
  tabs.forEach(name => {
    const btn = document.getElementById(`btnSeoSub${name.charAt(0).toUpperCase() + name.slice(1)}`);
    const view = document.getElementById(`seoSubView_${name}`);
    if (btn) {
      if (name === subTabName) btn.classList.add('active');
      else btn.classList.remove('active');
    }
    if (view) {
      if (name === subTabName) view.classList.remove('hidden');
      else view.classList.add('hidden');
    }
  });
}

function renderSeoResults(data) {
  if (!data) return;
  // Always activate SUMMARY subtab initially
  switchSeoSubTab('summary');

  // Update Issues Count Badge on sub-tabs
  const subIssuesCount = document.getElementById('seoSubIssuesCount');
  if (subIssuesCount) subIssuesCount.textContent = data.summary?.issuesCount ?? (data.issues?.length || 0);

  // ─── 1. SUMMARY SUB-TAB (Screenshots 1, 2, 3) ───
  // Title
  const sumTitle = document.getElementById('seoSumTitle');
  const sumTitleLen = document.getElementById('seoSumTitleLen');
  const titleContent = data.meta?.title?.content || '';
  const titleLen = data.meta?.title?.length ?? titleContent.length;
  if (sumTitle) sumTitle.textContent = titleContent || '(Missing Title)';
  if (sumTitleLen) {
    sumTitleLen.textContent = `${titleLen} characters`;
    sumTitleLen.className = 'seo-field-len' + (titleLen >= 30 && titleLen <= 65 ? '' : (titleLen === 0 ? ' danger' : ' warning'));
  }

  // Description
  const sumDesc = document.getElementById('seoSumDesc');
  const sumDescLen = document.getElementById('seoSumDescLen');
  const descContent = data.meta?.description?.content || '';
  const descLen = data.meta?.description?.length ?? descContent.length;
  if (sumDesc) sumDesc.textContent = descContent || '(Missing Meta Description)';
  if (sumDescLen) {
    sumDescLen.textContent = `${descLen} characters`;
    sumDescLen.className = 'seo-field-len' + (descLen >= 70 && descLen <= 165 ? '' : (descLen === 0 ? ' danger' : ' warning'));
  }

  // Keywords
  const sumKeywords = document.getElementById('seoSumKeywords');
  const sumKeywordsCount = document.getElementById('seoSumKeywordsCount');
  if (sumKeywords) sumKeywords.textContent = data.meta?.keywords?.raw || '(None declared)';
  if (sumKeywordsCount) sumKeywordsCount.textContent = `${data.meta?.keywords?.count || 0} values`;

  // URL & Canonical
  const sumUrl = document.getElementById('seoSumUrl');
  if (sumUrl) { sumUrl.textContent = data.url || ''; sumUrl.href = data.url || '#'; }
  const sumCanon = document.getElementById('seoSumCanonical');
  const canonHref = data.meta?.canonical?.href || '';
  if (sumCanon) {
    sumCanon.textContent = canonHref || '(None designated)';
    sumCanon.href = canonHref || '#';
  }

  // Robots Tag
  const sumRobots = document.getElementById('seoSumRobots');
  if (sumRobots) sumRobots.textContent = data.meta?.robots?.tagDisplay || 'INDEX, FOLLOW';

  // Author & Publisher & Lang
  const sumAuthor = document.getElementById('seoSumAuthor');
  if (sumAuthor) sumAuthor.textContent = data.meta?.author || '(None declared)';
  const sumPublisher = document.getElementById('seoSumPublisher');
  if (sumPublisher) {
    sumPublisher.textContent = data.meta?.publisher || '(None declared)';
    sumPublisher.href = data.meta?.publisher || '#';
  }
  const sumLang = document.getElementById('seoSumLang');
  if (sumLang) sumLang.textContent = data.meta?.lang || '(None declared)';

  // Headings & Assets Table Grid (Screenshot 1)
  const gH1 = document.getElementById('seoGridH1'); if (gH1) gH1.textContent = data.headings?.h1Count ?? 0;
  const gH2 = document.getElementById('seoGridH2'); if (gH2) gH2.textContent = data.headings?.h2Count ?? 0;
  const gH3 = document.getElementById('seoGridH3'); if (gH3) gH3.textContent = data.headings?.h3Count ?? 0;
  const gH4 = document.getElementById('seoGridH4'); if (gH4) gH4.textContent = data.headings?.h4Count ?? 0;
  const gH5 = document.getElementById('seoGridH5'); if (gH5) gH5.textContent = data.headings?.h5Count ?? 0;
  const gH6 = document.getElementById('seoGridH6'); if (gH6) gH6.textContent = data.headings?.h6Count ?? 0;
  const gImg = document.getElementById('seoGridImages'); if (gImg) gImg.textContent = data.images?.total ?? 0;
  const gLnk = document.getElementById('seoGridLinks'); if (gLnk) gLnk.textContent = data.links?.total ?? 0;

  // Bottom Links (Screenshot 1)
  const robotsLink = document.getElementById('seoRobotsLink');
  if (robotsLink) robotsLink.href = data.meta?.robotsUrl || '#';
  const sitemapLink = document.getElementById('seoSitemapLink');
  if (sitemapLink) sitemapLink.href = data.meta?.sitemapUrl || '#';

  // ALL LINKS
  const allLinksList = document.getElementById('seoAllLinksList');
  if (allLinksList) {
    if (!data.allLinks || data.allLinks.length === 0) {
      allLinksList.innerHTML = '<div style="font-size:12px; color:var(--color-text-secondary);">No &lt;link&gt; tags detected.</div>';
    } else {
      allLinksList.innerHTML = data.allLinks.map(l => `
        <div class="seo-code-item">
          <span class="seo-code-key">${escapeHtml(l.rel || '')} :</span>
          <a href="${escapeHtml(l.href || '')}" target="_blank" rel="noopener noreferrer" class="seo-code-val">🔗 ${escapeHtml(l.href || '')}</a>
        </div>
      `).join('');
    }
  }

  // ALL METAS
  const allMetasList = document.getElementById('seoAllMetasList');
  if (allMetasList) {
    if (!data.allMetas || data.allMetas.length === 0) {
      allMetasList.innerHTML = '<div style="font-size:12px; color:var(--color-text-secondary);">No &lt;meta&gt; tags detected.</div>';
    } else {
      allMetasList.innerHTML = data.allMetas.map(m => `
        <div class="seo-code-item">
          <span class="seo-code-key">${escapeHtml(m.key || '')} :</span>
          <span class="seo-code-val text-val">${escapeHtml(m.content || '')}</span>
        </div>
      `).join('');
    }
  }

  // ALL SCRIPTS
  const allScriptsList = document.getElementById('seoAllScriptsList');
  if (allScriptsList) {
    if (!data.allScripts || data.allScripts.length === 0) {
      allScriptsList.innerHTML = '<div style="font-size:12px; color:var(--color-text-secondary);">No external &lt;script&gt; tags detected.</div>';
    } else {
      allScriptsList.innerHTML = data.allScripts.map(s => `
        <div class="seo-code-item">
          <span class="seo-code-key">${escapeHtml(s.type || '')} :</span>
          <a href="${escapeHtml(s.src || '')}" target="_blank" rel="noopener noreferrer" class="seo-code-val">🌐 ${escapeHtml(s.src || '')}</a>
        </div>
      `).join('');
    }
  }

  // XFN / Rel attr.
  const xfnList = document.getElementById('seoXfnList');
  if (xfnList) {
    if (!data.xfnLinks || data.xfnLinks.length === 0) {
      xfnList.innerHTML = '<div style="font-size:12px; color:var(--color-text-secondary);">No hyperlinks with rel attribute detected.</div>';
    } else {
      xfnList.innerHTML = data.xfnLinks.map(x => `
        <div class="seo-code-item">
          <span class="seo-code-key">${escapeHtml(x.rel || '')} :</span>
          <a href="${escapeHtml(x.href || '#')}" target="_blank" rel="noopener noreferrer" class="seo-code-val">${escapeHtml(x.text || '')}</a>
        </div>
      `).join('');
    }
  }

  // ─── 2. HEADERS SUB-TAB ───
  const h1H = document.getElementById('seoH1CountHead'); if (h1H) h1H.textContent = data.headings?.h1Count ?? 0;
  const h2H = document.getElementById('seoH2CountHead'); if (h2H) h2H.textContent = data.headings?.h2Count ?? 0;
  const h3H = document.getElementById('seoH3CountHead'); if (h3H) h3H.textContent = data.headings?.h3Count ?? 0;
  const h4H = document.getElementById('seoH4CountHead'); if (h4H) h4H.textContent = data.headings?.h4Count ?? 0;
  const h5H = document.getElementById('seoH5CountHead'); if (h5H) h5H.textContent = data.headings?.h5Count ?? 0;
  const h6H = document.getElementById('seoH6CountHead'); if (h6H) h6H.textContent = data.headings?.h6Count ?? 0;
  const hTot = document.getElementById('seoTotalHeadCount'); if (hTot) hTot.textContent = data.headings?.totalHeadings ?? 0;

  const headingsFullTree = document.getElementById('seoHeadingsFullTree');
  if (headingsFullTree) {
    if (!data.headings?.outline || data.headings.outline.length === 0) {
      headingsFullTree.innerHTML = '<div style="font-size:13px; color:var(--color-text-secondary); padding:8px;">No headings (H1-H6) detected in page body.</div>';
    } else {
      headingsFullTree.innerHTML = data.headings.outline.map(h => `
        <div class="heading-tree-item" style="margin-left: ${((h.level || 1) - 1) * 22}px;">
          <span class="heading-tag-badge ${h.tag}">${(h.tag || '').toUpperCase()}</span>
          <span class="heading-tree-text">${escapeHtml(h.text || '')}</span>
        </div>
      `).join('');
    }
  }

  // ─── 3. IMAGES SUB-TAB ───
  const imgTot = document.getElementById('seoImgStatTotal'); if (imgTot) imgTot.textContent = data.images?.total ?? 0;
  const imgWAlt = document.getElementById('seoImgStatWithAlt'); if (imgWAlt) imgWAlt.textContent = data.images?.withAlt ?? (data.images?.total - (data.images?.missingAlt || 0)) ?? 0;
  const imgWoAlt = document.getElementById('seoImgStatWithoutAlt'); if (imgWoAlt) imgWoAlt.textContent = data.images?.missingAlt ?? 0;
  const imgWTit = document.getElementById('seoImgStatWithTitle'); if (imgWTit) imgWTit.textContent = data.images?.withTitle ?? 0;
  const imgWoTit = document.getElementById('seoImgStatWithoutTitle'); if (imgWoTit) imgWoTit.textContent = data.images?.withoutTitle ?? 0;
  const imgListCnt = document.getElementById('seoImagesListCount'); if (imgListCnt) imgListCnt.textContent = data.images?.list?.length || 0;

  const imgTable = document.getElementById('seoImagesTableContainer');
  if (imgTable) {
    if (!data.images?.list || data.images.list.length === 0) {
      imgTable.innerHTML = '<div style="padding:20px; text-align:center; color:var(--color-text-secondary);">No &lt;img&gt; elements found on this page.</div>';
    } else {
      imgTable.innerHTML = `
        <table class="data-table" style="width:100%; border-collapse:collapse; font-size:12px;">
          <thead>
            <tr style="background:#f8fafc; border-bottom:1px solid #e2e8f0; text-align:left;">
              <th style="padding:8px 10px; width:60px;">Preview</th>
              <th style="padding:8px 10px;">Image Source</th>
              <th style="padding:8px 10px;">Alt Attribute</th>
              <th style="padding:8px 10px;">Title Attribute</th>
            </tr>
          </thead>
          <tbody>
            ${data.images.list.map(img => `
              <tr style="border-bottom:1px solid #f1f5f9;">
                <td style="padding:8px 10px;">
                  <img src="${escapeHtml(img.src || '')}" alt="${escapeHtml(img.alt || '')}" style="width:40px; height:40px; object-fit:cover; border-radius:4px; border:1px solid #e2e8f0;" onerror="this.style.display='none'">
                </td>
                <td style="padding:8px 10px; word-break:break-all;">
                  <a href="${escapeHtml(img.src || '')}" target="_blank" rel="noopener noreferrer" style="color:#2563eb; text-decoration:none;">${escapeHtml(img.src || '')}</a>
                </td>
                <td style="padding:8px 10px;">
                  ${img.hasAlt ? `<span style="color:#10b981; font-weight:600;">✓ ${escapeHtml(img.alt || '')}</span>` : '<span style="color:#dc2626; font-weight:700;">Missing ALT</span>'}
                </td>
                <td style="padding:8px 10px; color:var(--color-text-secondary);">
                  ${img.hasTitle ? escapeHtml(img.title || '') : '<span style="color:#94a3b8;">/</span>'}
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `;
    }
  }

  // ─── 4. LINKS SUB-TAB ───
  const lmTot = document.getElementById('seoLmTotal'); if (lmTot) lmTot.textContent = data.links?.total ?? 0;
  const lmUniq = document.getElementById('seoLmUnique'); if (lmUniq) lmUniq.textContent = data.links?.unique ?? 0;
  const lmIntUniq = document.getElementById('seoLmInternalUnique'); if (lmIntUniq) lmIntUniq.textContent = data.links?.internalUnique ?? 0;
  const lmWoTitle = document.getElementById('seoLmWithoutTitle'); if (lmWoTitle) lmWoTitle.textContent = data.links?.withoutTitle ?? 0;

  const detailedLinksList = document.getElementById('seoDetailedLinksList');
  if (detailedLinksList) {
    if (!data.links?.list || data.links.list.length === 0) {
      detailedLinksList.innerHTML = '<div style="font-size:13px; color:var(--color-text-secondary);">No links detected.</div>';
    } else {
      detailedLinksList.innerHTML = data.links.list.map(l => {
        const isAnchor = l.href === '# (anchor)';
        const hrefDisplay = isAnchor ? '# (anchor)' : l.href;
        const titleDisplay = l.hasTitle ? escapeHtml(l.title || '') : '<span class="missing-slash">/</span>';
        const moreOccurrences = (l.occurrences || 1) > 1 ? `<div class="seo-link-occurrence">We found ${l.occurrences - 1} more occurence(s) of this link.</div>` : '';

        return `
          <div class="seo-link-card">
            ${isAnchor ? `<div style="font-weight:700; color:#0f172a; font-size:13px;"># (anchor)</div>` : `<a href="${escapeHtml(l.href || '')}" target="_blank" rel="noopener noreferrer" class="seo-link-href">${escapeHtml(hrefDisplay || '')}</a>`}
            <div class="seo-link-title-line">Title: ${titleDisplay}</div>
            ${moreOccurrences}
          </div>
        `;
      }).join('');
    }
  }

  // ─── 5. SOCIAL SUB-TAB ───
  const og = data.openGraph || {};
  const tw = data.twitterCard || {};

  const ogTypeEl = document.getElementById('seoOgType'); if (ogTypeEl) ogTypeEl.textContent = og.type || 'website';
  const ogUrlEl = document.getElementById('seoOgUrl'); if (ogUrlEl) { ogUrlEl.textContent = og.url || data.url || ''; ogUrlEl.href = og.url || data.url || '#'; }
  const ogTitleEl = document.getElementById('seoOgTitle'); if (ogTitleEl) ogTitleEl.textContent = og.title || '(None)';
  const ogDescEl = document.getElementById('seoOgDesc'); if (ogDescEl) ogDescEl.textContent = og.description || '(None)';
  const ogSiteEl = document.getElementById('seoOgSiteName'); if (ogSiteEl) ogSiteEl.textContent = og.siteName || '(None)';
  const ogLocaleEl = document.getElementById('seoOgLocale'); if (ogLocaleEl) ogLocaleEl.textContent = og.locale || '(None)';

  const ogImgPreview = document.getElementById('seoOgImagePreview');
  const ogImgUrl = document.getElementById('seoOgImageUrl');
  if (og.image) {
    if (ogImgPreview) ogImgPreview.innerHTML = `<img src="${escapeHtml(og.image)}" alt="OG Image Preview" onerror="this.outerHTML='<div class=&quot;text-muted&quot;>Image failed</div>'">`;
    if (ogImgUrl) ogImgUrl.innerHTML = `<a href="${escapeHtml(og.image)}" target="_blank" rel="noopener noreferrer" style="color:#2563eb;">${escapeHtml(og.image)}</a>`;
  } else {
    if (ogImgPreview) ogImgPreview.innerHTML = '<span class="text-muted">No Image</span>';
    if (ogImgUrl) ogImgUrl.textContent = 'None declared';
  }

  // Twitter Card
  const twCardEl = document.getElementById('seoTwCard'); if (twCardEl) twCardEl.textContent = tw.card || 'summary';
  const twSiteEl = document.getElementById('seoTwSite'); if (twSiteEl) twSiteEl.textContent = tw.site || '(None)';
  const twCreatorEl = document.getElementById('seoTwCreator'); if (twCreatorEl) twCreatorEl.textContent = tw.creator || '(None)';
  const twTitleEl = document.getElementById('seoTwTitle'); if (twTitleEl) twTitleEl.textContent = tw.title || '(None)';
  const twDescEl = document.getElementById('seoTwDesc'); if (twDescEl) twDescEl.textContent = tw.description || '(None)';

  const twImgPreview = document.getElementById('seoTwImagePreview');
  const twImgUrl = document.getElementById('seoTwImageUrl');
  if (tw.image) {
    if (twImgPreview) twImgPreview.innerHTML = `<img src="${escapeHtml(tw.image)}" alt="Twitter Card Preview" onerror="this.outerHTML='<div class=&quot;text-muted&quot;>Image failed</div>'">`;
    if (twImgUrl) twImgUrl.innerHTML = `<a href="${escapeHtml(tw.image)}" target="_blank" rel="noopener noreferrer" style="color:#2563eb;">${escapeHtml(tw.image)}</a>`;
  } else {
    if (twImgPreview) twImgPreview.innerHTML = '<span class="text-muted">No Image</span>';
    if (twImgUrl) twImgUrl.textContent = 'None declared';
  }

  // ─── 6. TOOLS SUB-TAB ───
  const toolsGrid = document.getElementById('seoToolsGrid');
  if (toolsGrid && data.tools) {
    toolsGrid.innerHTML = data.tools.map(t => `
      <a href="${escapeHtml(t.url)}" target="_blank" rel="noopener noreferrer" class="seo-tool-card">
        <div class="seo-tool-top">
          <span class="seo-tool-icon">${t.icon || '🔗'}</span>
          <span class="seo-tool-title">${escapeHtml(t.name || '')}</span>
        </div>
        <div class="seo-tool-desc">${escapeHtml(t.desc || '')}</div>
        <div style="font-size:11px; color:#2563eb; font-weight:600; margin-top:auto;">Open Validator &rarr;</div>
      </a>
    `).join('');
  }

  // ─── 7. FULL AUDIT & ISSUES SUB-TAB ───
  const gradeBox = document.getElementById("seoGradeBox");
  const gradeLetter = document.getElementById("seoGradeLetter");
  const grade = data.grade || 'B';
  if (gradeLetter) gradeLetter.textContent = grade;

  const gradeClasses = { "A+": "grade-a-plus", "A": "grade-a", "B": "grade-b", "C": "grade-c", "D": "grade-d", "F": "grade-f" };
  if (gradeBox) gradeBox.className = `sec-grade-badge ${gradeClasses[grade] || "grade-b"}`;

  const siteUrlPill = document.getElementById("seoSiteUrlPill");
  if (siteUrlPill) siteUrlPill.textContent = data.url || '';

  const siteLink = document.getElementById("seoSiteUrl");
  if (siteLink) { siteLink.textContent = data.url || ''; siteLink.href = data.url || '#'; }

  const scorePill = document.getElementById("seoScorePill");
  if (scorePill) scorePill.textContent = `${data.score ?? 80} / 100`;
  const seoScoreNum = Number(data.score ?? 80);
  const seoIssCnt = Number(data.summary?.issuesCount ?? (data.issues?.length || 0));
  recordQualivoraResult('seo', {
    name: 'SEO Audit',
    url: data.url,
    score: seoScoreNum,
    summary: `Grade ${data.grade || 'B'} · ${seoIssCnt} issue${seoIssCnt === 1 ? '' : 's'} detected`,
    status: `Grade ${data.grade || 'B'}`
  });

  const issuesPill = document.getElementById("seoIssuesPill");
  if (issuesPill) issuesPill.textContent = `${data.summary?.issuesCount ?? (data.issues?.length || 0)} Issues`;

  const passesPill = document.getElementById("seoPassesPill");
  if (passesPill) passesPill.textContent = `${data.summary?.passesCount ?? (data.passes?.length || 0)} Passed`;

  const timePill = document.getElementById("seoTimePill");
  if (timePill) timePill.textContent = `Audited: ${new Date(data.scanTime || Date.now()).toLocaleTimeString()} (${data.durationMs || 0}ms)`;

  // Signals
  const indexBadge = document.getElementById("seoIndexableBadge");
  if (indexBadge) {
    const isNoIndex = Boolean(data.meta?.robots?.isNoIndex);
    indexBadge.textContent = isNoIndex ? "noindex Active" : "Indexable";
    indexBadge.className = isNoIndex ? "badge badge-fail" : "badge badge-pass";
  }

  const canonBadge = document.getElementById("seoCanonicalBadge");
  if (canonBadge) {
    const canonStatus = data.meta?.canonical?.status || (data.meta?.canonical?.href ? "valid" : "missing");
    if (canonStatus === "valid") {
      canonBadge.textContent = "Canonical Valid"; canonBadge.className = "badge badge-pass";
    } else if (canonStatus === "missing") {
      canonBadge.textContent = "Missing Canonical"; canonBadge.className = "badge badge-warning";
    } else {
      canonBadge.textContent = "Canonical Error"; canonBadge.className = "badge badge-fail";
    }
  }

  const h1Badge = document.getElementById("seoH1Badge");
  if (h1Badge) {
    const h1Count = data.headings?.h1Count ?? 0;
    if (h1Count === 1) {
      h1Badge.textContent = "Single H1 (Optimal)"; h1Badge.className = "badge badge-pass";
    } else if (h1Count === 0) {
      h1Badge.textContent = "Missing H1"; h1Badge.className = "badge badge-fail";
    } else {
      h1Badge.textContent = `${h1Count} H1 Headings`; h1Badge.className = "badge badge-warning";
    }
  }

  const schemaBadge = document.getElementById("seoSchemaBadge");
  if (schemaBadge) {
    const hasSchema = Boolean(data.structuredData?.hasJsonLd);
    const typesCount = data.structuredData?.types?.length || 0;
    if (hasSchema) {
      schemaBadge.textContent = `Schema (${typesCount > 0 ? typesCount : "JSON-LD"})`;
      schemaBadge.className = "badge badge-pass";
    } else {
      schemaBadge.textContent = "No Schema Markup";
      schemaBadge.className = "badge";
    }
  }

  // SERP Preview
  const serpUrl = document.getElementById("serpUrlPreview");
  if (serpUrl) serpUrl.textContent = data.url || '';
  const serpTitle = document.getElementById("serpTitlePreview");
  if (serpTitle) serpTitle.textContent = data.meta?.title?.content || "(No Title Defined)";
  const serpSnippet = document.getElementById("serpSnippetPreview");
  if (serpSnippet) serpSnippet.textContent = data.meta?.description?.content || "(No meta description provided. Search engines will extract automated text snippets.)";

  // Stat Cards
  const titleLenEl = document.getElementById("seoTitleLength");
  if (titleLenEl) titleLenEl.textContent = `${data.meta?.title?.length ?? (data.meta?.title?.content?.length || 0)} chars`;
  const titleStatusEl = document.getElementById("seoTitleStatus");
  if (titleStatusEl) titleStatusEl.textContent = (data.meta?.title?.status === "good" || data.meta?.title?.isOptimal) ? "Optimal (40-60 chars)" : `Status: ${data.meta?.title?.status || 'Active'}`;

  const descLenEl = document.getElementById("seoDescLength");
  if (descLenEl) descLenEl.textContent = `${data.meta?.description?.length ?? (data.meta?.description?.content?.length || 0)} chars`;
  const descStatusEl = document.getElementById("seoDescStatus");
  if (descStatusEl) descStatusEl.textContent = (data.meta?.description?.status === "good" || data.meta?.description?.isOptimal) ? "Optimal (120-160 chars)" : `Status: ${data.meta?.description?.status || 'Active'}`;

  const headTotalEl = document.getElementById("seoHeadingsTotal");
  if (headTotalEl) headTotalEl.textContent = `${data.headings?.totalHeadings ?? 0}`;
  const headSubEl = document.getElementById("seoHeadingsSub");
  if (headSubEl) headSubEl.textContent = `H1: ${data.headings?.h1Count ?? 0} | H2: ${data.headings?.h2Count ?? 0} | H3: ${data.headings?.h3Count ?? 0}`;

  const imgCountEl = document.getElementById("seoImagesCount");
  if (imgCountEl) imgCountEl.textContent = `${data.images?.total ?? 0}`;
  const imgSubEl = document.getElementById("seoImagesSub");
  if (imgSubEl) imgSubEl.textContent = `Missing Alt: ${data.images?.missingAlt ?? 0}`;

  const wordCountEl = document.getElementById("seoWordCount");
  if (wordCountEl) wordCountEl.textContent = `~${data.meta?.wordCount ?? 0} words`;

  const linksCountEl = document.getElementById("seoLinksCount");
  const internalL = data.links?.internal ?? 0;
  const externalL = data.links?.external ?? 0;
  if (linksCountEl) linksCountEl.textContent = `${internalL + externalL}`;
  const linksSubEl = document.getElementById("seoLinksSub");
  if (linksSubEl) linksSubEl.textContent = `Internal: ${internalL} | External: ${externalL}`;

  // Issues List
  const issuesContainer = document.getElementById("seoIssuesContainer");
  const issuesCountNum = document.getElementById("seoIssuesCountNum");
  const issuesList = data.issues || [];
  if (issuesCountNum) issuesCountNum.textContent = issuesList.length;

  if (issuesContainer) {
    if (issuesList.length === 0) {
      issuesContainer.innerHTML = '<div class="seo-pass-item"><span style="font-size:18px;">🎉</span><div><strong style="color:#15803d;">Zero Technical SEO Issues Found!</strong><div style="font-size:13px; color:#166534;">The page meets core Google Search Central technical standards.</div></div></div>';
    } else {
      issuesContainer.innerHTML = issuesList.map(iss => {
        const isCrit = iss.severity === "Critical";
        const isWarn = iss.severity === "Warning" || iss.severity === "Medium" || iss.severity === "High";
        const cls = isCrit ? "" : (isWarn ? "warning" : "low");
        const icon = isCrit ? "🚨" : (isWarn ? "⚠️" : "ℹ️");
        const badgeBg = isCrit ? "#fee2e2" : (isWarn ? "#fef3c7" : "#e0f2fe");
        const badgeColor = isCrit ? "#b91c1c" : (isWarn ? "#b45309" : "#0369a1");

        return `
          <div class="seo-issue-item ${cls}">
            <span style="font-size:20px; line-height:1;">${icon}</span>
            <div style="flex:1;">
              <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:4px; flex-wrap:wrap; gap:6px;">
                <strong style="font-size:14px; color:#0f172a;">${escapeHtml(iss.title || '')}</strong>
                <div style="display:flex; gap:6px;">
                  <span style="background:${badgeBg}; color:${badgeColor}; font-size:11px; font-weight:700; padding:2px 8px; border-radius:9999px;">${escapeHtml(iss.severity || 'Info')}</span>
                  <span style="background:#f1f5f9; color:#475569; font-size:11px; font-weight:600; padding:2px 8px; border-radius:9999px;">${escapeHtml(iss.category || 'General')}</span>
                </div>
              </div>
              <p style="margin:0 0 8px 0; font-size:13px; color:#475569; line-height:1.5;">${escapeHtml(iss.description || iss.message || '')}</p>
              ${(iss.recommendation || iss.fix) ? `
              <div style="background:#f8fafc; border-left:3px solid #3b82f6; padding:6px 10px; font-size:12px; color:#1e293b; border-radius:0 4px 4px 0;">
                <strong>Fix:</strong> ${escapeHtml(iss.recommendation || iss.fix)}
              </div>` : ''}
            </div>
          </div>
        `;
      }).join("");
    }
  }

  // Passes List
  const passesContainer = document.getElementById("seoPassesContainer");
  const passesCountNum = document.getElementById("seoPassesCountNum");
  const passesList = data.passes || [];
  if (passesCountNum) passesCountNum.textContent = passesList.length;

  if (passesContainer) {
    passesContainer.innerHTML = passesList.map(p => `
      <div class="seo-pass-item">
        <span style="color:#10b981; font-weight:bold; font-size:16px;">✓</span>
        <div>
          <strong style="font-size:13px; color:#15803d;">${escapeHtml(p.title || '')}</strong>
          <div style="font-size:12px; color:#166534;">${escapeHtml(p.description || p.message || '')}</div>
        </div>
      </div>
    `).join("");
  }
}

// ═══════════════════════════════════════════════════════════════════
// TAB 10: NODE IMAGE LINK EXTRACTOR (AURA PRO MODULE)
// ═══════════════════════════════════════════════════════════════════
let ieImagesData = [];
let ieActiveEventSource = null;
let ieCurrentFilter = 'all';
let ieCurrentSearch = '';

function initImageExtractorModule() {
  const form = document.getElementById('ieForm');
  const targetUrlInput = document.getElementById('ieTargetUrl');
  const maxPagesInput = document.getElementById('ieMaxPages');
  const concurrencyInput = document.getElementById('ieConcurrency');
  const delayMsInput = document.getElementById('ieDelayMs');
  const btnStart = document.getElementById('ieBtnStart');
  const btnCancel = document.getElementById('ieBtnCancel');
  const btnLoader = document.getElementById('ieBtnLoader');
  const btnLabel = document.getElementById('ieBtnLabel');
  const advToggle = document.getElementById('ieAdvancedToggle');
  const advPanel = document.getElementById('ieAdvancedPanel');
  const advArrow = document.getElementById('ieAdvancedArrow');

  if (btnLoader) btnLoader.classList.add('hidden');
  if (btnCancel) btnCancel.classList.add('hidden');
  if (btnLabel) btnLabel.textContent = 'Extract Images';

  if (advToggle && advPanel) {
    advToggle.addEventListener('click', () => {
      advPanel.classList.toggle('hidden');
      if (advArrow) advArrow.textContent = advPanel.classList.contains('hidden') ? '▼' : '▲';
    });
  }

  const btnClearLog = document.getElementById('ieBtnClearLog');
  const consoleLog = document.getElementById('ieConsoleLog');
  if (btnClearLog && consoleLog) {
    btnClearLog.addEventListener('click', () => {
      consoleLog.innerHTML = '<div style="color:#94a3b8;">&gt;_ Console cleared.</div>';
    });
  }

  let ieConsoleErrorCount = 0;

  function logToIeConsole(msg, type = 'info') {
    if (consoleLog) {
      const entry = document.createElement('div');
      const time = new Date().toTimeString().split(' ')[0];
      let color = '#e2e8f0';
      if (type === 'warning') color = '#f59e0b';
      if (type === 'error') color = '#ef4444';
      if (type === 'success') color = '#10b981';
      if (type === 'system') color = '#38bdf8';
      entry.style.color = color;
      entry.innerHTML = `<span style="color:#64748b;">[${time}]</span> ${escapeHtml(msg)}`;
      consoleLog.appendChild(entry);
      consoleLog.scrollTop = consoleLog.scrollHeight;
    }

    // Surface console event outside in the Asset Inventory live status banner
    const actEl = document.getElementById('ieLatestActivity');
    if (actEl) {
      actEl.textContent = msg;
      if (type === 'warning' || type === 'error') {
        actEl.style.color = '#f59e0b';
      } else if (type === 'success') {
        actEl.style.color = '#10b981';
      } else {
        actEl.style.color = 'var(--color-text-secondary)';
      }
    }

    if (type === 'warning' || type === 'error') {
      ieConsoleErrorCount++;
      const badge = document.getElementById('ieConsoleErrorBadge');
      if (badge) {
        badge.textContent = `⚠️ ${ieConsoleErrorCount} Issues Logged`;
        badge.classList.remove('hidden');
      }
    }
  }

  function resetIeUI() {
    if (ieRenderRaf) {
      cancelAnimationFrame(ieRenderRaf);
      ieRenderRaf = null;
    }
    iePendingMetrics = false;
    ieImagesData = [];
    ieConsoleErrorCount = 0;

    const actEl = document.getElementById('ieLatestActivity');
    if (actEl) {
      actEl.textContent = 'Auditing target website... Waiting for crawler data stream.';
      actEl.style.color = 'var(--color-text-secondary)';
    }

    const badge = document.getElementById('ieConsoleErrorBadge');
    if (badge) {
      badge.classList.add('hidden');
      badge.textContent = '0 Issues';
    }

    const tb = document.getElementById('ieTableBody');
    if (tb) {
      tb.innerHTML = `
        <tr>
          <td colspan="5" style="text-align:center; padding:40px; color:var(--color-text-secondary);">
            <div style="font-size:32px; margin-bottom:8px;">📥</div>
            <div>Auditing target website... Waiting for crawler data stream.</div>
          </td>
        </tr>
      `;
    }
    const statPages = document.getElementById('ieStatPages'); if (statPages) statPages.textContent = '0';
    const statImages = document.getElementById('ieStatImages'); if (statImages) statImages.textContent = '0';
    const statVer = document.getElementById('ieStatVerified'); if (statVer) statVer.textContent = '0';
    const statBrk = document.getElementById('ieStatBroken'); if (statBrk) statBrk.textContent = '0';
    const fltBrk = document.getElementById('ieFilterBrokenCount'); if (fltBrk) fltBrk.textContent = '0';

    ['All', 'Logo', 'Video', 'Webp', 'Png', 'Jpg', 'Svg', 'Avif', 'Other'].forEach(f => {
      const el = document.getElementById(`ieCnt${f}`);
      if (el) el.textContent = '0';
    });

    const progBar = document.getElementById('ieProgressBar'); if (progBar) progBar.style.width = '0%';
    const scanPercent = document.getElementById('ieScanPercent'); if (scanPercent) scanPercent.textContent = '0%';
    const progWrap = document.getElementById('ieProgressWrapper'); if (progWrap) progWrap.classList.remove('hidden');

    const btnCsv = document.getElementById('ieBtnExportCsv'); if (btnCsv) btnCsv.disabled = true;
    const btnJson = document.getElementById('ieBtnExportJson'); if (btnJson) btnJson.disabled = true;

    document.querySelectorAll('.ie-filter-btn').forEach(b => b.classList.remove('active'));
    const allBtn = document.querySelector('.ie-filter-btn[data-filter="all"]');
    if (allBtn) allBtn.classList.add('active');
    ieCurrentFilter = 'all';
  }

  function stopIeScan(isSuccess = false) {
    if (ieRenderRaf) {
      cancelAnimationFrame(ieRenderRaf);
      ieRenderRaf = null;
    }
    iePendingMetrics = false;
    if (ieActiveEventSource) {
      ieActiveEventSource.close();
      ieActiveEventSource = null;
    }
    if (btnLoader) btnLoader.classList.add('hidden');
    if (btnLabel) btnLabel.textContent = 'Extract Images';
    if (btnCancel) btnCancel.classList.add('hidden');
    const scanStatus = document.getElementById('ieScanStatus');
    if (scanStatus) {
      if (isSuccess || ieImagesData.length > 0) {
        scanStatus.textContent = 'Image extraction complete.';
      } else {
        scanStatus.textContent = 'Extraction stopped.';
      }
    }
    if (!isSuccess && ieImagesData.length === 0) {
      logToIeConsole('Audit stream closed.', 'warning');
    }

    if (ieImagesData.length > 0) {
      const btnCsv = document.getElementById('ieBtnExportCsv'); if (btnCsv) btnCsv.disabled = false;
      const btnJson = document.getElementById('ieBtnExportJson'); if (btnJson) btnJson.disabled = false;
    }
  }

  function formatBytes(bytes) {
    if (bytes === null || bytes === undefined) return 'Unknown Size';
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  }

  function updateIeMetrics() {
    const statImages = document.getElementById('ieStatImages');
    if (statImages) statImages.textContent = ieImagesData.length;

    let verified = 0, broken = 0;
    let webp = 0, png = 0, jpg = 0, svg = 0, avif = 0, other = 0, logos = 0, videos = 0;

    ieImagesData.forEach(img => {
      const isBrk = (img.status !== null && (img.status < 200 || img.status >= 400)) || Boolean(img.error);
      if (isBrk) {
        broken++;
      } else if (img.status !== null && img.status >= 200 && img.status < 400) {
        verified++;
      }

      if (img.isLogo) logos++;
      if (img.isVideo || ['mp4', 'webm', 'ogg', 'mov', 'm4v', 'avi', 'mkv', 'video-embed', 'video'].includes((img.format || '').toLowerCase())) videos++;

      const fmt = (img.format || '').toLowerCase();
      const u = (img.url || '').toLowerCase();
      if (fmt.includes('svg') || u.includes('.svg') || img.isInlineSvg) svg++;
      else if (fmt.includes('webp') || u.includes('.webp')) webp++;
      else if (fmt.includes('png') || u.includes('.png')) png++;
      else if (fmt.includes('jpg') || fmt.includes('jpeg') || u.includes('.jpg') || u.includes('.jpeg')) jpg++;
      else if (fmt.includes('avif') || u.includes('.avif')) avif++;
      else other++;
    });

    const statVer = document.getElementById('ieStatVerified'); if (statVer) statVer.textContent = verified;
    const statBrk = document.getElementById('ieStatBroken'); if (statBrk) statBrk.textContent = broken;
    const fltBrk = document.getElementById('ieFilterBrokenCount'); if (fltBrk) fltBrk.textContent = broken;

    const cntAll = document.getElementById('ieCntAll'); if (cntAll) cntAll.textContent = ieImagesData.length;
    const cntL = document.getElementById('ieCntLogo'); if (cntL) cntL.textContent = logos;
    const cntV = document.getElementById('ieCntVideo'); if (cntV) cntV.textContent = videos;
    const cntW = document.getElementById('ieCntWebp'); if (cntW) cntW.textContent = webp;
    const cntP = document.getElementById('ieCntPng'); if (cntP) cntP.textContent = png;
    const cntJ = document.getElementById('ieCntJpg'); if (cntJ) cntJ.textContent = jpg;
    const cntS = document.getElementById('ieCntSvg'); if (cntS) cntS.textContent = svg;
    const cntA = document.getElementById('ieCntAvif'); if (cntA) cntA.textContent = avif;
    const cntO = document.getElementById('ieCntOther'); if (cntO) cntO.textContent = other;
  }

  let ieRenderRaf = null;
  let iePendingMetrics = false;

  function scheduleIeTableRender() {
    iePendingMetrics = true;
    if (!ieRenderRaf) {
      ieRenderRaf = requestAnimationFrame(() => {
        ieRenderRaf = null;
        if (iePendingMetrics) {
          iePendingMetrics = false;
          updateIeMetrics();
          renderIeTable();
        }
      });
    }
  }

  function renderIeTable() {
    const tb = document.getElementById('ieTableBody');
    if (!tb) return;

    const filtered = ieImagesData.filter(img => {
      const q = ieCurrentSearch.toLowerCase();
      const matchSearch = q === '' ||
        img.url.toLowerCase().includes(q) ||
        (img.format && img.format.toLowerCase().includes(q)) ||
        (img.error && img.error.toLowerCase().includes(q)) ||
        (img.pages && img.pages.some(p => p.toLowerCase().includes(q)));
      if (!matchSearch) return false;

      const isBroken = (img.status !== null && (img.status < 200 || img.status >= 400)) || Boolean(img.error);
      if (ieCurrentFilter === 'all') return true;
      if (ieCurrentFilter === 'broken') return isBroken;
      if (ieCurrentFilter === 'logo') return Boolean(img.isLogo);
      if (ieCurrentFilter === 'video') return Boolean(img.isVideo) || ['mp4', 'webm', 'ogg', 'mov', 'm4v', 'avi', 'mkv', 'video-embed', 'video'].includes((img.format || '').toLowerCase());

      const fmt = (img.format || '').toLowerCase();
      const u = (img.url || '').toLowerCase();
      if (ieCurrentFilter === 'svg') return fmt.includes('svg') || u.includes('.svg') || img.isInlineSvg;
      if (ieCurrentFilter === 'webp') return fmt.includes('webp') || u.includes('.webp');
      if (ieCurrentFilter === 'png') return fmt.includes('png') || u.includes('.png');
      if (ieCurrentFilter === 'jpg') return fmt.includes('jpg') || fmt.includes('jpeg') || u.includes('.jpg') || u.includes('.jpeg');
      if (ieCurrentFilter === 'avif') return fmt.includes('avif') || u.includes('.avif');
      if (ieCurrentFilter === 'other') return !fmt.includes('svg') && !fmt.includes('webp') && !fmt.includes('png') && !fmt.includes('jpg') && !fmt.includes('jpeg') && !fmt.includes('avif') && !u.includes('.svg') && !img.isVideo;

      return fmt === ieCurrentFilter;
    });

    if (filtered.length === 0) {
      tb.innerHTML = `
        <tr>
          <td colspan="5" style="text-align:center; padding:30px; color:var(--color-text-secondary);">
            <div style="font-size:28px; margin-bottom:6px;">📭</div>
            <div>No media assets match the current filter or search criteria.</div>
          </td>
        </tr>
      `;
      return;
    }

    const MAX_RENDER_LIMIT = 500;
    const renderList = filtered.slice(0, MAX_RENDER_LIMIT);

    let rowsHtml = renderList.map(img => {
      const isBroken = (img.status !== null && (img.status < 200 || img.status >= 400)) || Boolean(img.error);
      const fmt = (img.format || '').toLowerCase();
      const uLower = (img.url || '').toLowerCase();
      const isSvg = fmt.includes('svg') || uLower.includes('.svg') || img.isInlineSvg;

      let preview = '';
      if (isBroken) {
        preview = '<span style="font-size:20px;" title="Broken media or failed request">⚠️</span>';
      } else if (img.isVideo) {
        preview = '<span style="font-size:22px;" title="Video Asset">🎬</span>';
      } else if (img.isAudio) {
        preview = '<span style="font-size:22px;" title="Audio Asset">🎵</span>';
      } else if (img.format === 'lottie') {
        preview = '<span style="font-size:22px;" title="Lottie Animation">✨</span>';
      } else if (isSvg) {
        if (img.svgDataUri) {
          preview = `<img src="${img.svgDataUri}" alt="SVG" style="width:40px; height:40px; object-fit:contain; border-radius:4px; border:1px solid #e2e8f0; background:#f8fafc; cursor:pointer;" onclick="openIeLightbox('${escapeHtml(img.svgDataUri)}', 'svg')">`;
        } else if (img.url.startsWith('http')) {
          preview = `<img src="${escapeHtml(img.url)}" alt="SVG" style="width:40px; height:40px; object-fit:contain; border-radius:4px; border:1px solid #e2e8f0; background:#f8fafc; cursor:pointer;" onclick="openIeLightbox('${escapeHtml(img.url)}', 'svg')" onerror="this.outerHTML='<span style=\\'font-size:20px;\\'>🎨</span>'">`;
        } else {
          preview = '<span style="font-size:20px;" title="Vector Graphic">🎨</span>';
        }
      } else {
        preview = `<img src="${escapeHtml(img.url)}" alt="Preview" style="width:40px; height:40px; object-fit:cover; border-radius:4px; border:1px solid #e2e8f0; cursor:pointer;" onclick="openIeLightbox('${escapeHtml(img.url)}', '${escapeHtml(img.format || 'img')}')" onerror="this.outerHTML='<span>⚠️</span>'">`;
      }

      let statusBadge = '<span class="badge" style="background:#f1f5f9; color:#64748b;">Checking...</span>';
      if (isBroken) {
        const errText = img.status ? `HTTP ${img.status}` : (img.error ? 'Error' : 'Failed');
        statusBadge = `<span class="badge badge-fail" title="${escapeHtml(img.error || 'Request failed')}">${errText}</span>`;
      } else if (img.status !== null) {
        if (img.status >= 200 && img.status < 400) {
          statusBadge = `<span class="badge badge-pass">HTTP ${img.status}</span>`;
        } else {
          statusBadge = `<span class="badge badge-fail">HTTP ${img.status === 0 ? 'Error' : img.status}</span>`;
        }
      }

      let pagesHtml = '<span style="color:#94a3b8;">Direct link</span>';
      if (img.pages && img.pages.length > 0) {
        try {
          const u = new URL(img.pages[0]);
          pagesHtml = `<a href="${escapeHtml(img.pages[0])}" target="_blank" rel="noopener noreferrer" style="color:#2563eb; text-decoration:none;">${escapeHtml(u.pathname || '/')}</a>`;
          if (img.pages.length > 1) {
            pagesHtml += ` <span style="font-size:11px; background:#f1f5f9; padding:1px 5px; border-radius:8px; color:#475569;">+${img.pages.length - 1} more</span>`;
          }
        } catch (_) {
          pagesHtml = `<a href="${escapeHtml(img.pages[0])}" target="_blank" rel="noopener noreferrer" style="color:#2563eb;">${escapeHtml(img.pages[0])}</a>`;
        }
      }

      let formatBadge = `<span class="badge" style="background:#e0f2fe; color:#0369a1; text-transform:uppercase; font-size:11px;">${escapeHtml(img.format || 'unknown')}</span>`;
      if (isBroken) {
        const typeName = img.isVideo ? 'VIDEO' : (img.isLogo ? 'LOGO' : 'MEDIA');
        formatBadge = `<span class="badge" style="background:#fee2e2; color:#dc2626; text-transform:uppercase; font-size:11px;">BROKEN ${typeName}</span>`;
      } else if (img.isVideo) {
        formatBadge = `<span class="badge" style="background:#f3e8ff; color:#7e22ce; text-transform:uppercase; font-size:11px;">🎬 VIDEO (${escapeHtml(img.format || 'mp4')})</span>`;
      } else if (img.isLogo) {
        formatBadge = `<span class="badge" style="background:#ecfdf5; color:#047857; text-transform:uppercase; font-size:11px;">🏷️ LOGO (${escapeHtml(img.format || 'svg')})</span>`;
      } else if (img.isAudio) {
        formatBadge = `<span class="badge" style="background:#fef3c7; color:#b45309; text-transform:uppercase; font-size:11px;">🎵 AUDIO (${escapeHtml(img.format || 'mp3')})</span>`;
      } else if (isSvg) {
        formatBadge = `<span class="badge" style="background:#fef3c7; color:#b45309; text-transform:uppercase; font-size:11px;">SVG</span>`;
      }

      const sizeStr = img.size ? formatBytes(img.size) : '--';

      return `
        <tr style="border-bottom:1px solid #f1f5f9;">
          <td style="padding:8px 10px; text-align:center;">${preview}</td>
          <td style="padding:8px 10px; word-break:break-all;">
            <div style="display:flex; align-items:center; gap:6px;">
              <a href="${escapeHtml(img.url)}" target="_blank" rel="noopener noreferrer" style="color:${isBroken ? '#dc2626' : '#2563eb'}; text-decoration:none; font-weight:500;">${escapeHtml(img.url)}</a>
              <button onclick="copyToClipboard('${escapeHtml(img.url)}', this)" style="background:none; border:none; cursor:pointer; font-size:12px;" title="Copy URL">📋</button>
            </div>
            ${img.error ? `<div style="font-size:11px; color:#ef4444; margin-top:2px;">⚠️ ${escapeHtml(img.error)}</div>` : ''}
          </td>
          <td style="padding:8px 10px;">
            ${formatBadge}
          </td>
          <td style="padding:8px 10px;">${statusBadge}</td>
          <td style="padding:8px 10px;">${pagesHtml}</td>
        </tr>
      `;
    }).join('');

    if (filtered.length > MAX_RENDER_LIMIT) {
      rowsHtml += `
        <tr id="ieLimitNote">
          <td colspan="5" style="text-align:center; padding:12px 16px; background:#f8fafc; color:#64748b; font-size:12px; border-top:1px dashed #cbd5e1;">
            ⚡ <strong>Ultra-fast view:</strong> Displaying first ${MAX_RENDER_LIMIT} of ${filtered.length.toLocaleString()} items at 60 FPS. Filter with the format buttons or search box, or click <strong>Export CSV / JSON</strong> for complete data.
          </td>
        </tr>
      `;
    }

    tb.innerHTML = rowsHtml;
  }

  function startIeScan(url, maxPages, concurrency, delayMs) {
    if (btnLoader) btnLoader.classList.remove('hidden');
    if (btnLabel) btnLabel.textContent = 'Auditing...';
    if (btnCancel) btnCancel.classList.remove('hidden');

    logToIeConsole(`Initializing deep image scan for: ${url}`, 'system');

    const q = new URLSearchParams({ url, maxPages, concurrency, delayMs });
    ieActiveEventSource = new EventSource(`/api/image-extractor/stream?${q.toString()}`);

    ieActiveEventSource.addEventListener('info', (e) => {
      try {
        const d = JSON.parse(e.data);
        logToIeConsole(d.message, d.level === 'warning' ? 'warning' : 'info');
        const st = document.getElementById('ieScanStatus');
        if (st && d.message.startsWith('Scanning page:')) st.textContent = d.message;
      } catch (_) {}
    });

    const handleScraped = (e) => {
      try {
        const d = JSON.parse(e.data);
        const p = document.getElementById('ieStatPages'); if (p) p.textContent = d.totalPagesCrawled;
        const i = document.getElementById('ieStatImages'); if (i) i.textContent = d.totalUniqueImages;
        logToIeConsole(`Scraped ${d.url} (found ${d.imagesFound} images)`, 'success');
      } catch (_) {}
    };

    ieActiveEventSource.addEventListener('page-scraped', handleScraped);
    ieActiveEventSource.addEventListener('page-crawled', handleScraped);

    ieActiveEventSource.addEventListener('image-checked', (e) => {
      try {
        const d = JSON.parse(e.data);
        const existingIdx = ieImagesData.findIndex(im => im.url === d.url);
        const item = { url: d.url, pages: d.pages, format: d.format, status: d.status, size: d.size, error: d.error, isLogo: d.isLogo, isVideo: d.isVideo, isAudio: d.isAudio };
        if (existingIdx > -1) ieImagesData[existingIdx] = item;
        else ieImagesData.push(item);

        if (d.checkedCount && d.totalCount) {
          const pct = Math.round((d.checkedCount / d.totalCount) * 100);
          const pb = document.getElementById('ieProgressBar'); if (pb) pb.style.width = `${pct}%`;
          const sp = document.getElementById('ieScanPercent'); if (sp) sp.textContent = `${pct}%`;
          const st = document.getElementById('ieScanStatus'); if (st) st.textContent = `Analyzing image formats & links (${d.checkedCount}/${d.totalCount})`;
        } else if (ieImagesData.length > 0) {
          const st = document.getElementById('ieScanStatus'); if (st) st.textContent = `Discovered ${ieImagesData.length} media assets...`;
        }

        scheduleIeTableRender();
      } catch (_) {}
    });

    const handleDone = (e) => {
      try {
        let d = {};
        try { d = JSON.parse(e.data); } catch (_) {}
        const totalImgs = d.totalImagesFound || (d.images ? d.images.length : ieImagesData.length);
        const totalPgs = d.totalPagesCrawled || parseInt(document.getElementById('ieStatPages')?.textContent || '1', 10);
        logToIeConsole(`Scan complete! Audited ${totalImgs} images across ${totalPgs} pages.`, 'success');
        if (d.images && d.images.length > 0) ieImagesData = d.images;
        const pb = document.getElementById('ieProgressBar'); if (pb) pb.style.width = '100%';
        const sp = document.getElementById('ieScanPercent'); if (sp) sp.textContent = '100%';
        const st = document.getElementById('ieScanStatus'); if (st) st.textContent = 'Audit complete.';
        if (ieRenderRaf) {
          cancelAnimationFrame(ieRenderRaf);
          ieRenderRaf = null;
        }
        updateIeMetrics();
        renderIeTable();
        stopIeScan(true);
        const brokenImgs = ieImagesData.filter(im => Number(im.status) >= 400 || im.error).length;
        const ieScore = ieImagesData.length ? Math.max(0, Math.round(100 - (brokenImgs / ieImagesData.length) * 100)) : 100;
        recordQualivoraResult('imageExtractor', {
          name: 'Image Extractor',
          url: targetUrlInput ? targetUrlInput.value.trim() : '',
          score: ieScore,
          summary: `${ieImagesData.length} media assets across ${totalPgs} pages (${brokenImgs} broken)`,
          status: brokenImgs > 0 ? `${brokenImgs} Broken` : 'All OK'
        });
      } catch (_) {}
    };

    ieActiveEventSource.addEventListener('done', handleDone);
    ieActiveEventSource.addEventListener('complete', handleDone);

    ieActiveEventSource.addEventListener('error', (e) => {
      // If images have already been received and stream finished, finalize gracefully
      if (ieImagesData.length > 0) {
        handleDone({ data: JSON.stringify({ totalImagesFound: ieImagesData.length, totalPagesCrawled: parseInt(document.getElementById('ieStatPages')?.textContent || '1', 10), images: ieImagesData }) });
        return;
      }
      let msg = 'Stream connection terminated.';
      try { const d = JSON.parse(e.data); msg = d.message || msg; } catch (_) {}
      logToIeConsole(msg, 'error');
      const st = document.getElementById('ieScanStatus'); if (st) st.textContent = 'Scan encountered an issue.';
      stopIeScan(false);
    });
  }

  let isIeSubmitting = false;
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (isIeSubmitting) return;
      isIeSubmitting = true;
      setTimeout(() => { isIeSubmitting = false; }, 400);

      if (ieActiveEventSource) {
        stopIeScan(false);
      }

      let url = targetUrlInput ? targetUrlInput.value.trim() : '';
      if (!url) return;
      if (!/^https?:\/\//i.test(url)) {
        url = 'https://' + url;
        if (targetUrlInput) targetUrlInput.value = url;
      }
      syncGlobalUrl(url);

      const maxP = maxPagesInput ? (parseInt(maxPagesInput.value, 10) || 500) : 500;
      const conc = concurrencyInput ? (parseInt(concurrencyInput.value, 10) || 5) : 5;
      const del = delayMsInput ? (parseInt(delayMsInput.value, 10) || 150) : 150;

      resetIeUI();
      startIeScan(url, maxP, conc, del);
    });
  }

  if (btnCancel) {
    btnCancel.addEventListener('click', () => {
      logToIeConsole('Scan cancelled by user.', 'warning');
      stopIeScan();
    });
  }

  // Filter tabs
  const filterTabsContainer = document.getElementById('ieFilterTabs');
  if (filterTabsContainer) {
    filterTabsContainer.addEventListener('click', (e) => {
      const btn = e.target.closest('.ie-filter-btn');
      if (btn) {
        document.querySelectorAll('.ie-filter-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        ieCurrentFilter = btn.getAttribute('data-filter') || 'all';
        renderIeTable();
      }
    });
  }


  // Search input (Debounced for silky-smooth filtering)
  const searchInput = document.getElementById('ieSearchInput');
  if (searchInput) {
    let ieSearchDebounce = null;
    searchInput.addEventListener('input', (e) => {
      ieCurrentSearch = e.target.value.trim();
      if (ieSearchDebounce) clearTimeout(ieSearchDebounce);
      ieSearchDebounce = setTimeout(renderIeTable, 120);
    });
  }

  // Export CSV
  const btnCsv = document.getElementById('ieBtnExportCsv');
  if (btnCsv) {
    btnCsv.addEventListener('click', () => {
      if (ieImagesData.length === 0) return;
      const headers = ['Image URL', 'Media Format', 'HTTP Status', 'Status Detail', 'Referencing Pages'];
      const rows = ieImagesData.map(img => {
        const url = (img.url || '').replace(/"/g, '""');
        const fmt = (img.isVideo ? 'VIDEO' : (img.isLogo ? 'LOGO' : (img.format || 'IMAGE'))).toUpperCase();
        const status = img.status !== null && img.status !== undefined ? img.status : '';
        const isBroken = (img.status !== null && (img.status < 200 || img.status >= 400)) || Boolean(img.error);
        const detail = isBroken ? (img.error || `HTTP ${img.status}`) : 'Verified OK';
        const pages = (img.pages || []).join(' ; ').replace(/"/g, '""');
        return `"${url}","${fmt}","${status}","${detail}","${pages}"`;
      });
      const csvContent = '\uFEFF' + [headers.join(','), ...rows].join('\r\n');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
      const downloadUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.setAttribute('href', downloadUrl);
      a.setAttribute('download', `media_audit_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(downloadUrl);
    });
  }

  // Export JSON
  const btnJson = document.getElementById('ieBtnExportJson');
  if (btnJson) {
    btnJson.addEventListener('click', () => {
      if (ieImagesData.length === 0) return;
      const cleanData = ieImagesData.map(img => {
        const isBroken = (img.status !== null && (img.status < 200 || img.status >= 400)) || Boolean(img.error);
        return {
          url: img.url,
          format: img.format || 'unknown',
          isLogo: Boolean(img.isLogo),
          isVideo: Boolean(img.isVideo),
          status: img.status,
          statusText: isBroken ? (img.error || `HTTP ${img.status}`) : 'OK',
          pages: img.pages || []
        };
      });
      const blob = new Blob([JSON.stringify(cleanData, null, 2)], { type: 'application/json;charset=utf-8;' });
      const downloadUrl = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.setAttribute('href', downloadUrl);
      a.setAttribute('download', `media_inventory_${new Date().toISOString().slice(0, 10)}.json`);
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(downloadUrl);
    });
  }
}

// Lightbox helper for Image Extractor
window.openIeLightbox = function(url, format) {
  const lb = document.getElementById('ieLightbox');
  const img = document.getElementById('ieLightboxImg');
  const cap = document.getElementById('ieLightboxCaption');
  if (lb && img && cap) {
    img.src = url;
    cap.textContent = `${url} (${(format || 'image').toUpperCase()})`;
    lb.classList.remove('hidden');
  }
};

// Auto-initialize Image Extractor when DOM is loaded
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initImageExtractorModule);
} else {
  initImageExtractorModule();
}

// ═══════════════════════════════════════════════════════════════
// SEAMLESS IFRAME AUTO-RESIZING & FULL-WIDTH CONTAINER MANAGER
// ═══════════════════════════════════════════════════════════════
function setIframeHeightStable(iframe, targetHeight, fallbackMin = 480) {
  if (!iframe) return;
  const desiredHeight = Math.max(Math.ceil(targetHeight), fallbackMin);
  const currentHeight = parseInt(iframe.style.height || iframe.offsetHeight || 0, 10);
  // DEADZONE: Only update height if difference is >= 8px to prevent micro-expansion loops
  if (Math.abs(currentHeight - desiredHeight) >= 8) {
    iframe.style.height = desiredHeight + 'px';
  }
}

function syncAllIframesHeight() {
  const iframes = [
    { id: 'seoComparatorIframe', fallbackMin: 520 },
    { id: 'testcaseGenIframe', fallbackMin: 480 }
  ];

  iframes.forEach(({ id, fallbackMin }) => {
    const iframe = document.getElementById(id);
    if (!iframe) return;

    try {
      const doc = iframe.contentDocument || iframe.contentWindow?.document;
      if (doc && doc.body) {
        // Sync theme attribute to iframe document
        const currentTheme = document.documentElement.getAttribute('data-theme') || 'light';
        if (doc.documentElement && doc.documentElement.getAttribute('data-theme') !== currentTheme) {
          doc.documentElement.setAttribute('data-theme', currentTheme);
        }

        // If iframe or container is hidden (display: none), skip measuring height
        if (iframe.offsetParent === null) return;

        // Suppress inner vertical scrollbar so parent page manages scrolling smoothly
        if (doc.documentElement && doc.documentElement.style.overflowY !== 'hidden') {
          doc.documentElement.style.overflowY = 'hidden';
        }
        if (doc.body && doc.body.style.overflowY !== 'hidden') {
          doc.body.style.overflowY = 'hidden';
        }
        if (doc.body.style.minHeight !== 'auto') {
          doc.body.style.minHeight = 'auto';
        }

        let calculatedHeight = 0;
        if (id === 'seoComparatorIframe') {
          const hero = doc.querySelector('.hero-search');
          const tabs = doc.querySelector('.tabs-navigation');
          const main = doc.querySelector('.animated-entry') || doc.querySelector('main');
          if (hero && tabs && main) {
            calculatedHeight = 10 + (hero.offsetHeight || 0) + (tabs.offsetHeight || 0) + (main.offsetHeight || 0) + 60;
          } else {
            const app = doc.querySelector('.app-container');
            if (app && app.offsetHeight > 50) {
              calculatedHeight = app.offsetHeight + 10;
            } else {
              calculatedHeight = fallbackMin;
            }
          }
        } else if (id === 'testcaseGenIframe') {
          const hero = doc.querySelector('.hero-search');
          const main = doc.querySelector('.main-container');
          const heroH = hero ? (hero.offsetHeight || 0) : 0;
          const mainH = main ? (main.offsetHeight || 0) : 0;
          calculatedHeight = heroH + mainH + 24;
        } else {
          calculatedHeight = (doc.body && doc.body.offsetHeight > 50) ? doc.body.scrollHeight : fallbackMin;
        }

        const trueHeight = Math.max(Math.ceil(calculatedHeight), fallbackMin);
        setIframeHeightStable(iframe, trueHeight, fallbackMin);
      }
    } catch (e) {
      // In case of cross-origin or security restrictions
    }
  });
}

// Listen to postMessage from embedded tools
window.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'RESIZE_IFRAME') {
    const targetId = event.data.iframeId === 'testcaseGen' 
      ? 'testcaseGenIframe' 
      : (event.data.iframeId === 'seoComparator' ? 'seoComparatorIframe' : null);

    if (targetId) {
      const iframe = document.getElementById(targetId);
      if (iframe && typeof event.data.height === 'number') {
        const fallback = targetId === 'testcaseGenIframe' ? 480 : 520;
        iframe._pendingHeight = event.data.height;
        if (iframe.offsetParent === null) return;
        setIframeHeightStable(iframe, event.data.height, fallback);
      }
    }
  }
});

// Sync on window resize & orientation change (Debounced with passive flag)
let resizeDebounceTimer = null;
window.addEventListener('resize', () => {
  if (resizeDebounceTimer) clearTimeout(resizeDebounceTimer);
  resizeDebounceTimer = setTimeout(syncAllIframesHeight, 100);
}, { passive: true });

// Attach onload event and live height synchronization observers to iframes
['seoComparatorIframe', 'testcaseGenIframe'].forEach(id => {
  const iframe = document.getElementById(id);
  if (iframe) {
    iframe.addEventListener('load', () => {
      syncThemeToIframes();
      syncAllIframesHeight();
      try {
        const doc = iframe.contentDocument || iframe.contentWindow?.document;
        if (doc && window.ResizeObserver) {
          const ro = new ResizeObserver(() => {
            syncAllIframesHeight();
          });
          const main = doc.querySelector('.main-container');
          if (main) ro.observe(main);
          const results = doc.getElementById('resultsWorkspace');
          if (results) ro.observe(results);
          const app = doc.querySelector('.app-container');
          if (app) ro.observe(app);
        }
      } catch (_) {}
    });
  }
});
