export async function onRequest(context) {
  const url = new URL(context.request.url);
  const path = url.pathname;

  return new Response(JSON.stringify({
    error: `Endpoint '${path}' requires a running SiteAuditor backend server (Node.js/Puppeteer). Please start the local server with 'npm start' or connect your backend host.`
  }), {
    status: 503,
    headers: {
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*'
    }
  });
}
