const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
(async () => {
 const config = { window: {} };
 vm.runInNewContext(fs.readFileSync('assets/feature-flags.js','utf8'),config);
 assert.equal(config.window.SYNESTHESHARE_FEATURES.voteRegionFilter,false);
 const browser=await chromium.launch({channel:'chrome',headless:true});
 try {
  const page=await browser.newPage();
  await page.route(/^https?:/,route=>route.abort());
  await page.goto(pathToFileURL(path.resolve('debug.html')).href);
  assert.equal(await page.locator('#previewVoteRegion').count(),0);
  await page.goto(pathToFileURL(path.resolve('admin-votes.html')).href);
  const links=page.locator('nav a');
  assert.equal(await links.count(),4);
  assert(!(await links.first().getAttribute('href')).includes('previewVoteRegion'));
  await page.locator('#previewVoteRegion').check();
  const urls=await links.evaluateAll(links=>links.map(link=>link.href));
  assert(urls.every(url=>new URL(url).searchParams.get('previewVoteRegion')==='1'));
  await page.locator('#previewVoteRegion').uncheck();
  assert(!(await links.first().getAttribute('href')).includes('previewVoteRegion'));
  for(const file of ['result.html','result-en.html']) {
   const html=fs.readFileSync(file,'utf8');
   const declarations=html.slice(html.indexOf('const isDebugPreview ='),html.indexOf('const isNeonSnapshot ='));
   for(const query of ['?previewVoteRegion=1','?debug=1&previewVoteRegion=1','?adminVotes=1','?adminVotes=1&previewVoteRegion=1']) {
    const state={params:new URLSearchParams(query)};
    vm.runInNewContext(declarations+';globalThis.enabled=isVoteRegionPreview;',state);
    assert.equal(state.enabled,query==='?adminVotes=1&previewVoteRegion=1');
   }
   assert(html.includes('if (window.SYNESTHESHARE_FEATURES?.voteRegionFilter === true || isVoteRegionPreview)'));
   assert(html.includes("!isAdminVoteSnapshot"));
   assert(!html.includes('Debug-only synthetic regional counts'));
  }
  console.log('PASS: admin checkbox controls all four theme links; normal/type debug stays disabled; flag false; no external requests.');
 } finally {await browser.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
