export async function onRequest(context) {
  const { searchParams } = new URL(context.request.url);
  const url = searchParams.get('url');
  const strategy = searchParams.get('strategy') || 'mobile';

  if (!url) {
    return new Response(JSON.stringify({ error: 'URL required' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }

  try {
    const psiUrl = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(url)}&strategy=${strategy}&category=performance&category=accessibility&category=best-practices&category=seo`;
    const resp = await fetch(psiUrl, {
      headers: { 'Accept': 'application/json' }
    });

    if (!resp.ok) {
      const errText = await resp.text();
      let errMsg = `PageSpeed API returned status ${resp.status}`;
      try {
        const errJson = JSON.parse(errText);
        errMsg = errJson.error?.message || errMsg;
      } catch (_) {}
      return new Response(JSON.stringify({ error: errMsg }), {
        status: resp.status,
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
      });
    }

    const apiData = await resp.json();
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

    const result = {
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

    return new Response(JSON.stringify(result), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Cache-Control': 'public, max-age=1800'
      }
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: err.message || 'PageSpeed inspection failed' }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }
}
