import fetch from 'node-fetch';

let passed = 0;
let failed = 0;

function assert(cond, name, expected, actual) {
  if (cond) {
    passed++;
    console.log(`  ✔ [PASS] ${name}`);
  } else {
    failed++;
    console.error(`  ❌ [FAIL] ${name} | Expected: ${expected} | Actual: ${actual}`);
  }
}

async function testDetailedSeoAndExtractor() {
  console.log("=================================================");
  console.log("🧪 TESTING DETAILED SEO EXTENSION & IMAGE EXTRACTOR");
  console.log("=================================================\n");

  // 1. Detailed SEO Scan on example.com
  console.log("🔍 Test 1: Detailed SEO Fields Verification");
  try {
    const res = await fetch("http://localhost:3000/api/seo/scan?url=https://example.com&refresh=true");
    assert(res.status === 200, "GET /api/seo/scan HTTP 200", 200, res.status);
    const data = await res.json();

    // Check all Detailed SEO specific structures
    assert(Array.isArray(data.allLinks), "data.allLinks is array", "true", Array.isArray(data.allLinks));
    assert(Array.isArray(data.allMetas), "data.allMetas is array", "true", Array.isArray(data.allMetas));
    assert(Array.isArray(data.allScripts), "data.allScripts is array", "true", Array.isArray(data.allScripts));
    assert(Array.isArray(data.xfnLinks), "data.xfnLinks is array", "true", Array.isArray(data.xfnLinks));
    
    // Headings
    assert(typeof data.headings.h1Count === 'number', "headings.h1Count is number", "number", typeof data.headings.h1Count);
    assert(typeof data.headings.counts === 'object', "headings.counts is object", "object", typeof data.headings.counts);
    
    // Images Detailed
    assert(typeof data.images.total === 'number', "images.total is number", "number", typeof data.images.total);
    assert(typeof data.images.withAlt === 'number', "images.withAlt is number", "number", typeof data.images.withAlt);
    assert(typeof data.images.missingAlt === 'number', "images.missingAlt is number", "number", typeof data.images.missingAlt);
    assert(typeof data.images.withTitle === 'number', "images.withTitle is number", "number", typeof data.images.withTitle);
    assert(typeof data.images.withoutTitle === 'number', "images.withoutTitle is number", "number", typeof data.images.withoutTitle);
    assert(Array.isArray(data.images.list), "images.list is array", "true", Array.isArray(data.images.list));

    // Links Detailed (Screenshot 4)
    assert(typeof data.links.total === 'number', "links.total is number", "number", typeof data.links.total);
    assert(typeof data.links.unique === 'number', "links.unique is number", "number", typeof data.links.unique);
    assert(typeof data.links.internalUnique === 'number', "links.internalUnique is number", "number", typeof data.links.internalUnique);
    assert(typeof data.links.withoutTitle === 'number', "links.withoutTitle is number", "number", typeof data.links.withoutTitle);
    assert(Array.isArray(data.links.list), "links.list is array", "true", Array.isArray(data.links.list));

    // Social Detailed (Screenshot 5)
    assert(typeof data.openGraph === 'object', "openGraph is object", "object", typeof data.openGraph);
    assert(typeof data.twitterCard === 'object', "twitterCard is object", "object", typeof data.twitterCard);

    // Tools
    assert(Array.isArray(data.tools) && data.tools.length >= 5, "tools list provided", ">=5", data.tools?.length);
  } catch (err) {
    assert(false, "Detailed SEO scan", "success", err.message);
  }

  // 2. Image Extractor Endpoint
  console.log("\n🖼️ Test 2: Image Extractor SSE API Endpoint");
  try {
    const resIe = await fetch("http://localhost:3000/api/image-extractor/stream?url=https://example.com&maxPages=2&concurrency=1");
    assert(resIe.status === 200, "GET /api/image-extractor/stream returns 200", 200, resIe.status);
    const contentType = resIe.headers.get("content-type");
    assert(contentType && contentType.includes("text/event-stream"), "SSE text/event-stream header set", "text/event-stream", contentType);

    // Read initial chunk of SSE
    const reader = resIe.body;
    let receivedData = false;
    for await (const chunk of reader) {
      const text = chunk.toString();
      if (text.includes("event:") || text.includes(": keep-alive") || text.includes("data:")) {
        receivedData = true;
        break;
      }
    }
    assert(receivedData, "Received SSE data stream chunks", "true", receivedData);
  } catch (err) {
    assert(false, "Image Extractor stream test", "success", err.message);
  }

  // 3. Static HTML UI verification for all 10 tabs and SEO subtabs
  console.log("\n📱 Test 3: Static HTML & UI Structure Verification");
  try {
    const resHtml = await fetch("http://localhost:3000/");
    const html = await resHtml.text();

    assert(html.includes("10 Audit Engines Active"), "Header indicates 10 engines active", "true", html.includes("10 Audit Engines Active"));
    assert(html.includes("tabImageExtractor"), "tabImageExtractor button present", "true", html.includes("tabImageExtractor"));
    assert(html.includes("id=\"imageExtractorView\""), "imageExtractorView container present", "true", html.includes("id=\"imageExtractorView\""));
    assert(html.includes("seoSubView_summary"), "seoSubView_summary present", "true", html.includes("seoSubView_summary"));
    assert(html.includes("seoSubView_headers"), "seoSubView_headers present", "true", html.includes("seoSubView_headers"));
    assert(html.includes("seoSubView_images"), "seoSubView_images present", "true", html.includes("seoSubView_images"));
    assert(html.includes("seoSubView_links"), "seoSubView_links present", "true", html.includes("seoSubView_links"));
    assert(html.includes("seoSubView_social"), "seoSubView_social present", "true", html.includes("seoSubView_social"));
    assert(html.includes("seoSubView_tools"), "seoSubView_tools present", "true", html.includes("seoSubView_tools"));
    assert(html.includes("seoSubView_audit"), "seoSubView_audit present", "true", html.includes("seoSubView_audit"));
  } catch (err) {
    assert(false, "Static HTML verification", "success", err.message);
  }

  console.log("\n=================================================");
  console.log(`TEST SUMMARY: ${passed} Passed | ${failed} Failed`);
  console.log("=================================================");

  if (failed > 0) {
    process.exit(1);
  }
}

testDetailedSeoAndExtractor().catch(err => {
  console.error("Test failed with exception:", err);
  process.exit(1);
});
