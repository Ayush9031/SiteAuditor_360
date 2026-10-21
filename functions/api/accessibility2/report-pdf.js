export async function onRequest(context) {
  if (context.request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'POST required' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }

  try {
    const report = await context.request.json();
    const safeStr = (s) => (s || '').toString().replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const s = report.summary || {};
    const score = report.score || 0;
    const scoreColor = score >= 90 ? '#059669' : (score >= 70 ? '#d97706' : '#dc2626');

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Accessibility Audit Report - ${safeStr(report.url)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; margin: 40px; color: #1e293b; line-height: 1.5; }
    .header { border-bottom: 2px solid #e2e8f0; padding-bottom: 20px; margin-bottom: 30px; display: flex; justify-content: space-between; align-items: center; }
    .title { font-size: 24px; font-weight: 800; color: #0f172a; margin: 0; }
    .score-badge { font-size: 32px; font-weight: 900; color: ${scoreColor}; }
    .summary-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 15px; margin-bottom: 30px; }
    .stat-card { background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 15px; text-align: center; }
    .stat-val { font-size: 22px; font-weight: bold; margin-bottom: 4px; }
    .stat-lbl { font-size: 12px; color: #64748b; text-transform: uppercase; font-weight: 600; }
    table { width: 100%; border-collapse: collapse; margin-top: 20px; font-size: 13px; }
    th { background: #f1f5f9; text-align: left; padding: 10px; border-bottom: 2px solid #cbd5e1; }
    td { padding: 10px; border-bottom: 1px solid #e2e8f0; }
    .badge-fail { color: #dc2626; font-weight: bold; }
    .badge-pass { color: #059669; font-weight: bold; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1 class="title">WCAG 2.2 Accessibility Audit Report</h1>
      <div style="color:#64748b; font-size:14px; margin-top:4px;">Target URL: <strong>${safeStr(report.url)}</strong></div>
      <div style="color:#94a3b8; font-size:12px;">Audited: ${safeStr(report.timestamp || new Date().toISOString())}</div>
    </div>
    <div style="text-align:right;">
      <div class="score-badge">${score} / 100</div>
      <div style="font-size:13px; font-weight:600; color:#475569;">${safeStr(report.complianceStatus || 'WCAG 2.2 Evaluation')}</div>
    </div>
  </div>

  <div class="summary-grid">
    <div class="stat-card">
      <div class="stat-val" style="color:#0f172a;">${s.totalChecks || 0}</div>
      <div class="stat-lbl">Total Checks</div>
    </div>
    <div class="stat-card">
      <div class="stat-val" style="color:#059669;">${s.passed || 0}</div>
      <div class="stat-lbl">Passed</div>
    </div>
    <div class="stat-card">
      <div class="stat-val" style="color:#dc2626;">${s.failed || 0}</div>
      <div class="stat-lbl">Failed</div>
    </div>
    <div class="stat-card">
      <div class="stat-val" style="color:#d97706;">${s.manualReview || 0}</div>
      <div class="stat-lbl">Manual Review</div>
    </div>
  </div>

  <h2>Rule Verification Details</h2>
  <table>
    <thead>
      <tr>
        <th>Status</th>
        <th>Rule / Criterion</th>
        <th>Category</th>
        <th>Impact / Severity</th>
        <th>Summary</th>
      </tr>
    </thead>
    <tbody>
      ${(report.items || []).map(item => `
        <tr>
          <td class="${item.status === 'Pass' ? 'badge-pass' : 'badge-fail'}">${safeStr(item.status)}</td>
          <td><strong>${safeStr(item.title)}</strong><br><span style="color:#64748b; font-size:11px;">${safeStr(item.wcagCriterion || '')}</span></td>
          <td>${safeStr(item.category || '')}</td>
          <td>${safeStr(item.severity || item.impact || 'Info')}</td>
          <td>${safeStr(item.description || item.failureSummary || '')}</td>
        </tr>
      `).join('')}
    </tbody>
  </table>
</body>
</html>`;

    return new Response(html, {
      status: 200,
      headers: {
        'Content-Type': 'text/html; charset=utf-8',
        'Content-Disposition': 'inline; filename="accessibility-report.html"',
        'Access-Control-Allow-Origin': '*'
      }
    });

  } catch (err) {
    return new Response(JSON.stringify({ error: err.message || 'PDF Generation failed' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }
}
