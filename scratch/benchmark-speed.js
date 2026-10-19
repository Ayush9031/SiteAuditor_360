import http from 'http';
import https from 'https';

console.log("=================================================");
console.log("⚡ BENCHMARKING PERFORMANCE & OUTPUT SPEED");
console.log("=================================================");

async function testImageExtractorStreamSpeed() {
  const startTime = Date.now();
  let firstChunkTime = null;
  let firstImageTime = null;
  let completedTime = null;
  let imagesFound = 0;
  let imagesChecked = 0;

  return new Promise((resolve, reject) => {
    const req = http.get('http://localhost:3000/api/image-extractor/stream?url=https://example.com&maxPages=2&concurrency=8&delayMs=20', (res) => {
      let buffer = '';

      res.on('data', (chunk) => {
        if (!firstChunkTime) {
          firstChunkTime = Date.now() - startTime;
        }
        buffer += chunk.toString();
        const lines = buffer.split('\n\n');
        buffer = lines.pop(); // keep last incomplete line

        for (const line of lines) {
          if (line.includes('event: image-checked')) {
            if (!firstImageTime) {
              firstImageTime = Date.now() - startTime;
            }
            imagesChecked++;
          }
          if (line.includes('event: page-scraped')) {
            imagesFound++;
          }
          if (line.includes('event: done')) {
            completedTime = Date.now() - startTime;
          }
        }
      });

      res.on('end', () => {
        const totalDuration = completedTime || (Date.now() - startTime);
        console.log(`\n🖼️ Image Extractor Stream Benchmark:`);
        console.log(`   - Time to first SSE event: ${firstChunkTime}ms`);
        console.log(`   - Total crawl & audit completed in: ${totalDuration}ms`);
        console.log(`   - Pages Scraped: ${imagesFound}`);
        console.log(`   - Images Checked: ${imagesChecked}`);
        resolve({ firstChunkTime, totalDuration });
      });
    });

    req.on('error', reject);
    req.setTimeout(15000, () => {
      req.destroy();
      reject(new Error("Timeout waiting for Image Extractor stream"));
    });
  });
}

async function testSecurityScanSpeed() {
  const startTime = Date.now();
  let firstFindingTime = null;
  let completedTime = null;
  let findingsCount = 0;

  return new Promise((resolve, reject) => {
    const req = http.get('http://localhost:3000/api/security?url=https://example.com', (res) => {
      let buffer = '';

      res.on('data', (chunk) => {
        buffer += chunk.toString();
        const lines = buffer.split('\n\n');
        buffer = lines.pop();

        for (const line of lines) {
          if (line.includes('"type":"finding"') && !firstFindingTime) {
            firstFindingTime = Date.now() - startTime;
          }
          if (line.includes('"type":"finding"')) {
            findingsCount++;
          }
          if (line.includes('"type":"done"')) {
            completedTime = Date.now() - startTime;
          }
        }
      });

      res.on('end', () => {
        const totalDuration = completedTime || (Date.now() - startTime);
        console.log(`\n🛡️ Parallel Security Scan Benchmark:`);
        console.log(`   - Time to first finding streamed: ${firstFindingTime}ms`);
        console.log(`   - Total scan duration: ${totalDuration}ms`);
        console.log(`   - Total findings streamed: ${findingsCount}`);
        resolve({ firstFindingTime, totalDuration });
      });
    });

    req.on('error', reject);
    req.setTimeout(15000, () => {
      req.destroy();
      reject(new Error("Timeout waiting for Security scan"));
    });
  });
}

async function testSeoScanSpeed() {
  const startTime = Date.now();
  return new Promise((resolve, reject) => {
    http.get('http://localhost:3000/api/seo/scan?url=https://example.com&refresh=true', (res) => {
      let data = '';
      res.on('data', chunk => data += chunk);
      res.on('end', () => {
        const duration = Date.now() - startTime;
        console.log(`\n🔍 Technical SEO Audit Benchmark:`);
        console.log(`   - Response time: ${duration}ms`);
        resolve(duration);
      });
    }).on('error', reject);
  });
}

async function runAllBenchmarks() {
  try {
    await testImageExtractorStreamSpeed();
    await testSecurityScanSpeed();
    await testSeoScanSpeed();
    console.log("\n=================================================");
    console.log("🚀 ALL PERFORMANCE BENCHMARKS COMPLETED SUCCESSFULLY");
    console.log("=================================================\n");
  } catch (err) {
    console.error("Benchmark failed:", err);
    process.exit(1);
  }
}

runAllBenchmarks();
