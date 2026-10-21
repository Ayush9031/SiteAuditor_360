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
    const grade = report.grade || 'C';
    const score = report.score || 0;

    const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Security Headers Audit Report - ${safeStr(report.url)}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; margin: 40px; color: #1e293b; line-height: 1.5; }
    .header { border-bottom: 2px solid #e2e8f0; padding-bottom: 20px; margin-bottom: 30px; display: flex; justify-content: space-between; align-items: center; }
    .title { font-size: 24px; font-weight: 800; color: #0f172a; margin: 0; }
    .grade-badge { font-size: 40px; font-weight: 900; }
    .grade-A, .grade-A\\+ { color: #059669; }
    .grade-B { color: #2563eb; }
    .grade-C, .grade-D { color: #d97706; }
    .grade-F { color: #dc2626; }
    table { width: 100%; border-collapse: collapse; margin-top: 20px; font-size: 13px; }
    th { background: #f1f5f9; text-align: left; padding: 10px; border-bottom: 2px solid #cbd5e1; }
    td { padding: 10px; border-bottom: 1px solid #e2e8f0; }
    .badge-pass { color: #059669; font-weight: bold; }
    .badge-fail { color: #dc2626; font-weight: bold; }
    .badge-warn { color: #d97706; font-weight: bold; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <h1 class="title">Security Headers Audit Report</h1>
      <div style="color:#64748b; font-size:14px; margin-top:4px;">Target URL: <strong>${safeStr(report.url)}</strong></div>
      <div style="color:#94a3b8; font-size:12px;">Audited: ${safeStr(report.timestamp || new Date().toISOString())}</div>
    </div>
    <div style="text-align:right;">
      <div class="grade-badge grade-${safeStr(grade).replace('+', '\\+')}">${safeStr(grade)}</div>
      <div style="font-size:13px; font-weight:600; color:#475569;">Score: ${score} / 100</div>
    </div>
  </div>

  <h2>Evaluated HTTP Security Headers</h2>
  <table>
    <thead>
      <tr>
        <th>Header</th>
        <th>Status</th>
        <th>Configured Value</th>
        <th>Recommendation</th>
      </tr>
    </thead>
    <tbody>
      ${Object.entries(report.headers || {}).map(([name, data]) => `
        <tr>
          <td><strong>${safeStr(name)}</strong></td>
          <td class="${data.status === 'present' ? 'badge-pass' : (data.status === 'warning' ? 'badge-warn' : 'badge-fail')}">${safeStr(data.status)}</td>
          <td style="font-family:monospace; font-size:11px;">${safeStr(data.value || '(Missing)')}</td>
          <td>${safeStr(data.recommendation || '')}</td>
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
        'Content-Disposition': 'inline; filename="security-headers-report.html"',
        'Access-Control-Allow-Origin': '*'
      }
    });

  } catch (err) {
    return new Response(JSON.stringify({ error: err.message || 'Report generation failed' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }
}
