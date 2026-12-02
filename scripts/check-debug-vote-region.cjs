const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
(async () => {
 const config = { window: {} };
 vm.runInNewContext(fs.readFileSync('assets/feature-flags.js','utf8'), config);
 assert.equal(config.window.SYNESTHESHARE_FEATURES.voteRegionFilter, false);
 const browser = await chromium.launch({channel:'chrome',headless:true});
 try {
 const page = await browser.newPage({viewport:{width:390,height:844}});
 await page.route(/^https?:/, route => route.abort());
 await page.goto(pathToFileURL(path.resolve('debug.html')).href);
 const links = page.locator('#typeRows tr').first().locator('a');
 assert.equal(await links.count(),4);
 assert(!(await links.first().getAttribute('href')).includes('previewVoteRegion'));
 await page.locator('#previewVoteRegion').check();
 const urls = await links.evaluateAll(links => links.map(link => link.href));
 assert(urls.every(url => new URL(url).searchParams.get('previewVoteRegion') === '1'));
 await page.locator('#previewVoteRegion').uncheck();
 assert(!(await links.first().getAttribute('href')).includes('previewVoteRegion'));
 for(const english of [false,true]) for(const url of urls) {
  const target = new URL(url);
  if(english) target.pathname = target.pathname.replace('result.html','result-en.html');
  const errors=[]; const onError=e=>errors.push(e.message);page.on('pageerror',onError);
  await page.goto(target.href);
  await page.locator('#vote').waitFor();
  assert.equal(await page.locator('.vote-region-controls').count(),6);
  assert.match(await page.locator('.vote-source-note').innerText(),english ? /sample data/ : /サンプルデータ/);
  const a=page.locator('[data-vote-item="A"]');
  await a.locator('.vote-legend-toggle').click();
  await a.locator('[data-vote-region="overseas"]').click();
  assert.equal(await a.locator('[aria-pressed="true"]').getAttribute('data-vote-region'),'overseas');
  const b=page.locator('[data-vote-item="B"]');
  await b.locator('.vote-legend-toggle').click();
  await b.locator('[data-vote-region="overseas"]').click();
  assert.equal(await b.locator('.vote-region-empty').isVisible(),true);
  assert.deepEqual(errors,[]); page.off('pageerror',onError);
 }
 // Neither normal debug nor a preview parameter on a regular result enables the feature.
 const normal=new URL(urls[0]);normal.searchParams.delete('previewVoteRegion');
 await page.goto(normal.href); await page.locator('#vote').waitFor();
 assert.equal(await page.locator('.vote-region-controls').count(),0);
 normal.searchParams.delete('debug');normal.searchParams.set('previewVoteRegion','1');
 await page.goto(normal.href);
 assert.equal(await page.evaluate(()=>isVoteRegionPreview),false);
 console.log('PASS: debug checkbox, all four sense types in Japanese/English, sample/zero votes, default false and debug-only override; external requests blocked.');
 } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});
