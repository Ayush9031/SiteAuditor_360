export async function onRequest(context) {
  const { searchParams } = new URL(context.request.url);
  let targetUrl = (searchParams.get('url') || '').trim();
  const format = (searchParams.get('format') || '').toLowerCase();
  const accept = (context.request.headers.get('accept') || '').toLowerCase();
  const wantsJson = format === 'json' || (accept.includes('application/json') && !accept.includes('text/event-stream'));

  if (!targetUrl) {
    return new Response(JSON.stringify({ error: 'URL is required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }

  if (!/^https?:\/\//i.test(targetUrl)) {
    targetUrl = `https://${targetUrl}`;
  }

  let parsed;
  try {
    parsed = new URL(targetUrl);
  } catch (e) {
    return new Response(JSON.stringify({ error: 'Invalid URL provided' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }

  const runScan = async (onEvent) => {
    let score = 100;
    const findings = [];
    const penalties = { Critical: 20, High: 12, Medium: 6, Low: 2, Info: 0 };

    const addFinding = async (name, severity, details) => {
      if (penalties[severity]) {
        score = Math.max(0, score - penalties[severity]);
      }
      const item = { name, severity, details };
      findings.push(item);
      if (onEvent) {
        await onEvent({ type: 'finding', ...item, currentScore: score });
      }
    };

    if (onEvent) {
      await onEvent({ type: 'status', message: 'Analyzing SSL/TLS, DNS/Shodan intel, and security headers...' });
    }

    // 1. Transport & HTTPS check
    if (parsed.protocol === 'https:') {
      await addFinding('[Transport] HTTPS Active & Enforced', 'Info', 'Site is accessed over a TLS-encrypted HTTPS channel.');
    } else {
      await addFinding('[Transport] Plaintext HTTP Protocol', 'Critical', 'Traffic is transmitted unencrypted over HTTP. Man-in-the-middle attacks are possible.');
    }

    const hostname = parsed.hostname;

    // 2. Parallel Network Intel (DNS + Shodan), Live Headers, and Qualys SSL Labs
    const runNetworkIntel = async () => {
      let address = null;
      try {
        const dnsResp = await fetch(`https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(hostname)}&type=A`, {
          headers: { Accept: 'application/dns-json' },
          signal: AbortSignal.timeout(4500)
        });
        if (dnsResp.ok) {
          const dnsData = await dnsResp.json();
          const aRecord = Array.isArray(dnsData.Answer) ? dnsData.Answer.find(a => a.type === 1 && a.data) : null;
          if (aRecord) {
            address = aRecord.data;
            await addFinding('[DNS Intelligence] Resolved Host IP', 'Info', `Hostname ${hostname} resolves to ${address}.`);
          }
        }
      } catch (_) {}

      if (address) {
        try {
          const shodanResp = await fetch(`https://internetdb.shodan.io/${encodeURIComponent(address)}`, {
            signal: AbortSignal.timeout(5000)
          });
          if (shodanResp.ok) {
            const shodan = await shodanResp.json();
            const ports = Array.isArray(shodan.ports) ? shodan.ports : [];
            const vulns = Array.isArray(shodan.vulns) ? shodan.vulns : [];
            if (ports.length > 0) {
              const risky = ports.some(p => [21, 22, 23, 3306, 3389, 5432, 6379, 27017].includes(p));
              await addFinding(
                '[Shodan Platform] Exposed Infrastructure Ports',
                risky ? 'High' : 'Info',
                `Discovered ${ports.length} open port(s) on ${address}: ${ports.join(', ')}`
              );
            }
            if (vulns.length > 0) {
              await addFinding(
                '[Shodan Platform] Active CVE Definitions',
                'Critical',
                `Mapped ${vulns.length} known CVE(s): ${vulns.slice(0, 5).join(', ')}`
              );
            } else {
              await addFinding('[Shodan Platform] CVE Analysis Clean', 'Info', `Zero active CVEs mapped to ${address} in Shodan InternetDB.`);
            }
          } else if (shodanResp.status === 404) {
            await addFinding('[Shodan Platform] No Exposed CVEs Indexed', 'Info', `IP ${address} has no exposed services or CVEs indexed in Shodan InternetDB.`);
          }
        } catch (_) {}
      }
    };

    const runLiveHeaders = async () => {
      try {
        let resp;
        try {
          resp = await fetch(targetUrl, {
            method: 'GET',
            redirect: 'follow',
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
              'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
            },
            signal: AbortSignal.timeout(6500)
          });
        } catch (getErr) {
          resp = await fetch(targetUrl, {
            method: 'HEAD',
            redirect: 'follow',
            headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
            signal: AbortSignal.timeout(5000)
          });
        }

        const headers = resp.headers;
        if (parsed.protocol === 'http:' && resp.url && resp.url.startsWith('https://')) {
          await addFinding('[Transport] HTTP Redirects to HTTPS', 'Info', `Insecure URL automatically upgraded to ${resp.url}.`);
        }

        const csp = headers.get('content-security-policy');
        if (csp) {
          await addFinding('[CSP] Content-Security-Policy Configured', 'Info', 'Policy restricts execution of unauthorized scripts and frame injection.');
        } else {
          await addFinding('[CSP] Missing Content-Security-Policy', 'High', 'No CSP header found. Increases exposure to Cross-Site Scripting (XSS).');
        }

        const hsts = headers.get('strict-transport-security');
        if (hsts) {
          await addFinding('[HSTS] Strict-Transport-Security Active', 'Info', `HSTS configured: ${hsts.substring(0, 60)}`);
        } else if (parsed.protocol === 'https:') {
          await addFinding('[HSTS] Missing Strict-Transport-Security', 'Medium', 'No HSTS header declared. Browsers may attempt initial insecure HTTP downgrade.');
        }

        const xfo = headers.get('x-frame-options');
        if (xfo) {
          await addFinding('[Clickjacking] X-Frame-Options Active', 'Info', `Frame embedding restricted via ${xfo}.`);
        } else if (!csp || !csp.toLowerCase().includes('frame-ancestors')) {
          await addFinding('[Clickjacking] Missing Frame Protection', 'Medium', 'Site does not restrict framing via X-Frame-Options or CSP frame-ancestors.');
        }

        const xcto = headers.get('x-content-type-options');
        if (xcto && xcto.toLowerCase().includes('nosniff')) {
          await addFinding('[MIME] X-Content-Type-Options: nosniff', 'Info', 'Prevents browser MIME-type sniffing attacks.');
        } else {
          await addFinding('[MIME] Missing X-Content-Type-Options', 'Low', 'Header should be set to "nosniff" to avoid MIME-confusion attacks.');
        }

        const refPol = headers.get('referrer-policy');
        if (refPol) {
          await addFinding('[Privacy] Referrer-Policy Configured', 'Info', `Referrer leakage restricted via: ${refPol}`);
        } else {
          await addFinding('[Privacy] Missing Referrer-Policy', 'Low', 'Consider setting Referrer-Policy (e.g. strict-origin-when-cross-origin).');
        }

        const permPol = headers.get('permissions-policy');
        if (permPol) {
          await addFinding('[Browser Isolation] Permissions-Policy Active', 'Info', 'Restricts powerful browser features (camera, microphone, geolocation).');
        }

        const srv = headers.get('server');
        if (srv && /\d+\.\d+/.test(srv)) {
          await addFinding('[Information Disclosure] Server Version Revealed', 'Low', `Server header reveals software version: ${srv}`);
        }

        const pby = headers.get('x-powered-by');
        if (pby) {
          await addFinding('[Information Disclosure] X-Powered-By Header Present', 'Low', `Reveals backend technology stack: ${pby}`);
        }

        const setCookie = headers.get('set-cookie');
        if (setCookie) {
          const lowerCookie = setCookie.toLowerCase();
          if (parsed.protocol === 'https:' && (!lowerCookie.includes('secure') || !lowerCookie.includes('httponly'))) {
            await addFinding('[Cookies] Weak Session Cookie Flags', 'Medium', 'Set-Cookie header detected without both Secure and HttpOnly attributes.');
          } else {
            await addFinding('[Cookies] Cookie Security Attributes Present', 'Info', 'Cookies enforce Secure/HttpOnly protections.');
          }
        }
      } catch (netErr) {
        await addFinding('[Live Headers] Target Connection Notice', 'Medium', `Could not retrieve live HTTP headers: ${netErr.message}`);
      }
    };

    const runSslLabs = async () => {
      if (parsed.protocol !== 'https:') return;
      try {
        const sslResp = await fetch(
          `https://api.ssllabs.com/api/v3/analyze?host=${encodeURIComponent(hostname)}&fromCache=on&maxAge=48`,
          { signal: AbortSignal.timeout(4500) }
        );
        if (sslResp.ok) {
          const sslData = await sslResp.json();
          if (sslData && Array.isArray(sslData.endpoints) && sslData.endpoints.length > 0 && sslData.endpoints[0].grade) {
            const grade = sslData.endpoints[0].grade;
            await addFinding(
              '[Qualys SSL Labs] Verified TLS Integrity',
              grade.startsWith('A') ? 'Info' : 'High',
              `Qualys SSL Labs assigned a [${grade}] TLS rating for ${hostname}.`
            );
          } else {
            await addFinding('[Qualys SSL Labs] Cached Assessment Pending', 'Info', 'TLS connection succeeded, but Qualys SSL Labs does not have a recent cached grade for this host.');
          }
        } else {
          await addFinding('[Qualys SSL Labs] Check Unavailable', 'Info', `Qualys SSL Labs returned HTTP ${sslResp.status}; external TLS grade could not be retrieved right now.`);
        }
      } catch (_) {
        await addFinding('[Qualys SSL Labs] Check Timed Out', 'Info', 'Qualys SSL Labs did not respond in time; external TLS grade could not be checked during this run.');
      }
    };

    await Promise.allSettled([runNetworkIntel(), runLiveHeaders(), runSslLabs()]);

    const finalScore = Math.max(0, Math.min(100, score));
    const risk = finalScore > 85 ? 'Low' : finalScore > 65 ? 'Medium' : 'High';
    return { score: finalScore, findings, risk };
  };

  if (wantsJson) {
    try {
      const result = await runScan(null);
      return new Response(JSON.stringify({ type: 'done', ...result }), {
        status: 200,
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
          'Access-Control-Allow-Origin': '*'
        }
      });
    } catch (err) {
      return new Response(JSON.stringify({ error: err.message || 'Security scan failed' }), {
        status: 500,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
      });
    }
  }

  const { readable, writable } = new TransformStream();
  const writer = writable.getWriter();
  const encoder = new TextEncoder();

  const sendEvent = async (data) => {
    try {
      await writer.write(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
    } catch (_) {}
  };

  const streamPromise = (async () => {
    try {
      const result = await runScan(sendEvent);
      await sendEvent({ type: 'status', message: 'Dynamic Security Audit Complete.' });
      await sendEvent({ type: 'done', ...result });
    } catch (err) {
      await sendEvent({ type: 'error', message: err.message || 'Security scan failed' });
    } finally {
      try { await writer.close(); } catch (_) {}
    }
  })();

  if (typeof context.waitUntil === 'function') {
    context.waitUntil(streamPromise);
  }

  return new Response(readable, {
    status: 200,
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'Access-Control-Allow-Origin': '*'
    }
  });
}
