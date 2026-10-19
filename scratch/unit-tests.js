import { validateSafePublicUrl } from '../ssrfGuard.js';
import { analyzeSecurityHeaders } from '../securityHeadersEngine.js';
import { enrichAxeResults } from '../a11yRulesMapper.js';
import fetch from 'node-fetch';

let passed = 0;
let failed = 0;
const failures = [];

function assert(condition, testName, expected, actual) {
  if (condition) {
    passed++;
    console.log(`  ✔ [PASS] ${testName}`);
  } else {
    failed++;
    const errMsg = `[FAIL] ${testName} | Expected: ${expected} | Actual: ${actual}`;
    failures.push(errMsg);
    console.error(`  ❌ ${errMsg}`);
  }
}

async function runUnitTests() {
  console.log("=================================================");
  console.log("🔬 RUNNING QA UNIT & INTEGRATION TEST SUITE");
  console.log("=================================================\n");

  // ─── SUITE 1: SSRF GUARD SECURITY UNIT TESTS ───
  console.log("🛡️ Suite 1: SSRF Guard Security Validation");
  
  const ssrfTestCases = [
    { url: 'http://localhost:3000', expectedValid: false, desc: 'Block localhost' },
    { url: 'http://127.0.0.1:8080', expectedValid: false, desc: 'Block 127.0.0.1 loopback' },
    { url: 'http://169.254.169.254/latest/meta-data', expectedValid: false, desc: 'Block AWS/GCP cloud metadata IP' },
    { url: 'http://10.0.0.5', expectedValid: false, desc: 'Block 10.x.x.x private network' },
    { url: 'http://192.168.1.1', expectedValid: false, desc: 'Block 192.168.x.x router IP' },
    { url: 'file:///etc/passwd', expectedValid: false, desc: 'Block file:// protocol scheme' },
    { url: 'javascript:alert(1)', expectedValid: false, desc: 'Block javascript: pseudo-protocol' },
    { url: 'https://example.com', expectedValid: true, desc: 'Allow legitimate public https domain' },
    { url: 'http://example.com', expectedValid: true, desc: 'Allow legitimate public http domain' }
  ];

  for (const tc of ssrfTestCases) {
    const res = await validateSafePublicUrl(tc.url);
    assert(
      res.ok === tc.expectedValid,
      `SSRF Guard: ${tc.desc} (${tc.url})`,
      `ok: ${tc.expectedValid}`,
      `ok: ${res.ok} (error: ${res.error})`
    );
  }

  // ─── SUITE 2: SECURITY HEADERS ENGINE UNIT TESTS ───
  console.log("\n🛡️ Suite 2: Security Headers Grading & Analysis");

  // Scenario A: Test live scan of example.com (Missing most security headers -> Grade F)
  try {
    const reportExample = await analyzeSecurityHeaders('https://example.com', { followRedirects: true });
    assert(reportExample.grade === 'F', 'example.com evaluates to Grade F', 'F', reportExample.grade);
    assert(reportExample.missingHeaders.length >= 4, 'Missing security headers detected', '>=4', reportExample.missingHeaders.length);
    assert(Array.isArray(reportExample.summaryBadges) && reportExample.summaryBadges.length === 6, 'Provides 6 summary badges', 6, reportExample.summaryBadges.length);
  } catch (err) {
    assert(false, 'analyzeSecurityHeaders execution for example.com', 'success', err.message);
  }

  // Scenario B: Test live scan of github.com (Hardened security headers -> Grade A or A+)
  try {
    const reportGithub = await analyzeSecurityHeaders('https://github.com', { followRedirects: true });
    assert(['A+', 'A', 'B'].includes(reportGithub.grade), 'github.com receives high grade (A/B)', 'A+, A, or B', reportGithub.grade);
    assert(reportGithub.presentHeaders.length >= 3, 'Multiple security headers present on github.com', '>=3', reportGithub.presentHeaders.length);
  } catch (err) {
    assert(false, 'analyzeSecurityHeaders execution for github.com', 'success', err.message);
  }

  // ─── SUITE 3: ACCESSIBILITY RULES MAPPER UNIT TESTS ───
  console.log("\n♿ Suite 3: Accessibility Engine & WCAG Mapper");

  const mockAxeResults = {
    violations: [
      {
        id: 'color-contrast',
        impact: 'serious',
        description: 'Ensures the contrast between foreground and background colors meets WCAG 2 AA contrast ratio thresholds',
        help: 'Elements must have sufficient color contrast',
        helpUrl: 'https://dequeuniversity.com/rules/axe/4.4/color-contrast',
        tags: ['wcag2aa', 'wcag143'],
        nodes: [{ html: '<button style="color:#ccc;background:#fff">Submit</button>', target: ['button'] }]
      },
      {
        id: 'image-alt',
        impact: 'critical',
        description: 'Ensures <img> elements have alternate text or a role of none or presentation',
        help: 'Images must have alternate text',
        helpUrl: 'https://dequeuniversity.com/rules/axe/4.4/image-alt',
        tags: ['wcag2a', 'wcag111'],
        nodes: [{ html: '<img src="banner.jpg">', target: ['img.banner'] }]
      }
    ],
    passes: [
      { id: 'document-title', description: 'Document has a <title> element', tags: ['wcag2a', 'wcag242'] }
    ],
    incomplete: [
      { id: 'aria-allowed-role', description: 'ARIA role must be appropriate for the element', tags: ['wcag2a'] }
    ]
  };

  const a11yEnriched = enrichAxeResults(mockAxeResults, 'https://example.com');
  assert(typeof a11yEnriched.score === 'number', 'Calculates numeric accessibility score', 'number', typeof a11yEnriched.score);
  assert(a11yEnriched.summary.failed === 2, 'Counts violation items correctly', 2, a11yEnriched.summary.failed);
  assert(a11yEnriched.summary.passed >= 1, 'Counts pass criteria correctly', '>=1', a11yEnriched.summary.passed);
  assert(Array.isArray(a11yEnriched.manualReviewItems) && a11yEnriched.manualReviewItems.length > 0, 'Includes essential manual review checklist', 'true', Array.isArray(a11yEnriched.manualReviewItems));

  // ─── SUITE 4: SERVER REST API ENDPOINT INTEGRATION TESTS ───
  console.log("\n🌐 Suite 4: Server REST API Endpoints Integration");

  // 4a. Health / Static check
  try {
    const resHome = await fetch('http://localhost:3000/');
    assert(resHome.status === 200, 'GET / serves HTTP 200 OK', 200, resHome.status);
  } catch (e) {
    assert(false, 'GET / connection check', 200, e.message);
  }

  // 4b. Security Headers API
  try {
    const resSec = await fetch('http://localhost:3000/api/security-headers/scan?url=https://example.com');
    const secData = await resSec.json();
    assert(resSec.status === 200 && typeof secData.grade === 'string', 'GET /api/security-headers/scan returns grade', 'grade: string', `status: ${resSec.status}, grade: ${secData.grade}`);
  } catch (e) {
    assert(false, 'GET /api/security-headers/scan check', 200, e.message);
  }

  // 4c. PageSpeed API
  try {
    const resPs = await fetch('http://localhost:3000/pagespeed?url=https://example.com&strategy=mobile');
    const psData = await resPs.json();
    const isValid = (resPs.status === 200 && psData.scores && typeof psData.scores.performance === 'number') || (psData.error && typeof psData.error === 'string');
    assert(isValid, 'GET /pagespeed returns scores or graceful API quota message', 'valid response', psData.scores ? 'scores present' : psData.error);
  } catch (e) {
    assert(false, 'GET /pagespeed check', 200, e.message);
  }

  // 4d. W3C API
  try {
    const resW3c = await fetch('http://localhost:3000/api/w3c?url=https://example.com');
    const w3cData = await resW3c.json();
    assert(resW3c.status === 200 && Array.isArray(w3cData.issues), 'GET /api/w3c returns issues array', 'array', typeof w3cData.issues);
  } catch (e) {
    assert(false, 'GET /api/w3c check', 200, e.message);
  }

  // 4e. Accessibility API (Axe-Core WAVE)
  try {
    const resA11y = await fetch('http://localhost:3000/api/accessibility?url=https://example.com');
    const a11yData = await resA11y.json();
    assert(resA11y.status === 200 && a11yData.summary && typeof a11yData.summary.aimScore === 'number', 'GET /api/accessibility returns aimScore', 'number', typeof a11yData.summary?.aimScore);
  } catch (e) {
    assert(false, 'GET /api/accessibility check', 200, e.message);
  }

  // ─── SUITE 5: TECHNICAL SEO AUDIT ENGINE & ENDPOINT ───
  console.log("\n🔍 Suite 5: Technical SEO Audit Engine & REST API");
  try {
    const { analyzeSeo } = await import('../seoEngine.js');
    const seoResult = await analyzeSeo('https://example.com');
    assert(typeof seoResult.score === 'number' && seoResult.score >= 0 && seoResult.score <= 100, 'SEO Engine: Score is between 0 and 100', '0-100', seoResult.score);
    assert(['A+', 'A', 'B', 'C', 'D', 'F'].includes(seoResult.grade), 'SEO Engine: Grade is valid A-F', 'valid grade', seoResult.grade);
    assert(Array.isArray(seoResult.issues) && seoResult.issues.length > 0, 'SEO Engine: Detects technical SEO issues', '>0', seoResult.issues.length);
    assert(Array.isArray(seoResult.passes) && seoResult.passes.length > 0, 'SEO Engine: Detects passed SEO checks', '>0', seoResult.passes.length);
    assert(typeof seoResult.meta.title.length === 'number', 'SEO Engine: Extracts title tag length', 'number', typeof seoResult.meta.title.length);

    // Test API route
    const resSeo = await fetch('http://localhost:3000/api/seo/scan?url=https://example.com');
    const apiSeoData = await resSeo.json();
    assert(resSeo.status === 200 && apiSeoData.score === seoResult.score, 'GET /api/seo/scan returns matching score', seoResult.score, apiSeoData.score);
  } catch (e) {
    assert(false, 'Technical SEO Engine check', 'success', e.message);
  }

  console.log("\n=================================================");
  console.log(`TEST SUMMARY: ${passed} Passed | ${failed} Failed`);
  console.log("=================================================");

  if (failed > 0) {
    console.error("Failures:\n" + failures.join("\n"));
    process.exit(1);
  }
}

runUnitTests().catch(err => {
  console.error("Test runner exception:", err);
  process.exit(1);
});
