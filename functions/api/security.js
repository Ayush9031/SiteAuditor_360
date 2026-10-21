export async function onRequest(context) {
  const { searchParams } = new URL(context.request.url);
  const targetUrl = searchParams.get('url');

  if (!targetUrl) {
    return new Response(JSON.stringify({ error: 'URL is required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }

  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();

  const sendEvent = async (data) => {
    try {
      await writer.write(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
    } catch (_) {}
  };

  (async () => {
    try {
      let parsed;
      try {
        parsed = new URL(targetUrl);
      } catch (e) {
        await sendEvent({ type: 'error', message: 'Invalid URL provided' });
        await writer.close();
        return;
      }

      await sendEvent({ type: 'status', message: 'Analyzing SSL/TLS and security headers...' });

      let score = 100;
      const findings = [];

      const addFinding = async (name, severity, details) => {
        const penalties = { Critical: 20, High: 12, Medium: 6, Low: 2, Info: 0 };
        if (penalties[severity]) score = Math.max(10, score - penalties[severity]);
        findings.push({ name, severity, details });
        await sendEvent({ type: 'finding', name, severity, details, currentScore: score });
      };

      // 1. HTTPS Protocol Validation
      if (parsed.protocol === 'https:') {
        await addFinding('[Transport] HTTPS Active & Enforced', 'Info', 'Site is accessed over TLS encrypted channel.');
      } else {
        await addFinding('[Transport] Plaintext HTTP Protocol', 'Critical', 'Traffic is transmitted unencrypted over HTTP. Man-in-the-middle attacks possible.');
      }

      // 2. Fetch Live Headers
      try {
        const resp = await fetch(targetUrl, {
          method: 'GET',
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36 (SiteAuditor-SecScan/1.0)'
          }
        });

        const headers = resp.headers;

        // Content-Security-Policy
        const csp = headers.get('content-security-policy');
        if (csp) {
          await addFinding('[CSP] Content-Security-Policy Configured', 'Info', 'Policy restricts execution of unauthorized scripts and frame injection.');
        } else {
          await addFinding('[CSP] Missing Content-Security-Policy', 'High', 'No CSP header found. Increases vulnerability to Cross-Site Scripting (XSS).');
        }

        // Strict-Transport-Security (HSTS)
        const hsts = headers.get('strict-transport-security');
        if (hsts) {
          await addFinding('[HSTS] Strict-Transport-Security Active', 'Info', `HSTS configured: ${hsts.substring(0, 45)}`);
        } else if (parsed.protocol === 'https:') {
          await addFinding('[HSTS] Missing Strict-Transport-Security', 'Medium', 'No HSTS header declared. Browsers may attempt initial insecure HTTP downgrade.');
        }

        // X-Frame-Options
        const xfo = headers.get('x-frame-options');
        if (xfo) {
          await addFinding('[Clickjacking] X-Frame-Options Active', 'Info', `Frame embedding restricted via ${xfo}.`);
        } else if (!csp || !csp.includes('frame-ancestors')) {
          await addFinding('[Clickjacking] Missing Frame Protection', 'Medium', 'Site does not restrict framing via X-Frame-Options or CSP frame-ancestors.');
        }

        // X-Content-Type-Options
        const xcto = headers.get('x-content-type-options');
        if (xcto && xcto.toLowerCase().includes('nosniff')) {
          await addFinding('[MIME] X-Content-Type-Options: nosniff', 'Info', 'Prevents browser MIME-type sniffing attacks.');
        } else {
          await addFinding('[MIME] Missing X-Content-Type-Options', 'Low', 'Header should be set to "nosniff" to avoid malicious payload execution.');
        }

        // Server disclosure
        const srv = headers.get('server');
        if (srv && /\d+\.\d+/.test(srv)) {
          await addFinding('[Information Disclosure] Server Version Revealed', 'Low', `Header reveals web server version: ${srv}`);
        }

        // Powered-By disclosure
        const pby = headers.get('x-powered-by');
        if (pby) {
          await addFinding('[Information Disclosure] X-Powered-By Header Present', 'Low', `Reveals backend stack: ${pby}`);
        }

      } catch (netErr) {
        await addFinding('[Network] Target Connection Notice', 'Medium', `Target responded slowly or had connection limitations: ${netErr.message}`);
      }

      await sendEvent({ type: 'done', score, findings });
    } catch (err) {
      await sendEvent({ type: 'error', message: err.message });
    } finally {
      await writer.close();
    }
  })();

  return new Response(readable, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*'
    }
  });
}
