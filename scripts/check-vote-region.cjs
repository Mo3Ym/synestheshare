const fs = require('node:fs');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
(async () => {
 const browser = await chromium.launch({ channel: 'chrome', headless: true });
 try {
 for (const english of [false, true]) {
  const html = fs.readFileSync(english ? 'result-en.html' : 'result.html', 'utf8');
  // Compile every inline script, without executing any network or voting code.
  for (const match of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) {
   if (match[1].includes('importmap') || match[1].includes('ld+json')) continue;
   if (match[1].includes('type="module"')) new vm.SourceTextModule(match[2]);
   else new vm.Script(match[2]);
  }
  const stats = html.slice(html.indexOf('function statsToVotes('), html.indexOf('\n/*', html.indexOf('function statsToVotes(')));
  const build = html.slice(html.indexOf('function buildVoteSection('), html.indexOf('\n/*', html.indexOf('function buildVoteSection(')));
  const bind = html.slice(html.indexOf('function bindVoteBars('), html.indexOf('\nfunction renderWithoutStats', html.indexOf('function bindVoteBars(')));
  for (const enabled of [false, true]) {
   const page = await browser.newPage({ viewport: { width: 360, height: 800 } });
   await page.setContent('<main></main>');
   const result = await page.evaluate(({stats, build, bind, enabled}) => {
    window.SYNESTHESHARE_FEATURES = {voteRegionFilter: enabled};
    const NAME_TO_HEX = {'赤':'#ff0000','青':'#0000ff','黄':'#ffff00','緑':'#00ff00'};
    const colorMap = {A:'#ff0000', B:'#0000ff', C:'#00ff00', D:'#ffff00'};
    const letters = Object.keys(colorMap);
    const isVoteRegionPreview = false;
    const isAdminVoteSnapshot = false, isSubjectMode = false, isNumberMode = false;
    const RANK_ICON = '', MAJORITY_ICON = '';
    const calcMostUnique = () => ({}), findMostEmpathy = () => ({});
    const isBright = () => false, textColorFor = () => '#000', itemLabel = x => x;
    const cardHeading = () => '', voteSourceNote = () => '';
    const voteCountFormat = new Intl.NumberFormat('en');
    eval(stats + '\nwindow.convertVotes = statsToVotes;');
    const data = {A:{'赤':20,'overseas:赤':5,'unclassified:赤':2,'青':10,'overseas:青':4,'黄':2,'緑':1},B:{'青':3},C:{'緑':1},D:{'黄':1}};
    const DUMMY_VOTES = window.convertVotes(data);
    window.voteRegionVotes = {all: DUMMY_VOTES, domestic: window.convertVotes(data,'domestic'), overseas: window.convertVotes(data,'overseas')};
    eval(build + '\nwindow.buildVotes = buildVoteSection;');
    eval(bind + '\nwindow.bindVotes = bindVoteBars;');
    document.querySelector('main').innerHTML = window.buildVotes(letters);
    window.bindVotes();
    return {domestic: window.voteRegionVotes.domestic.A.find(v=>v.color==='#ff0000').count, overseas: window.voteRegionVotes.overseas.A.find(v=>v.color==='#ff0000').count, sum: DUMMY_VOTES.A.reduce((n,v)=>n+v.pct,0)};
   }, {stats, build, bind, enabled});
   assert.deepEqual(result,{domestic:13,overseas:5,sum:100});
   assert.equal(await page.locator('[data-vote-region]').count(),enabled?12:0);
   const a = page.locator('[data-vote-item="A"]'), b = page.locator('[data-vote-item="B"]');
   await a.locator('.vote-legend-toggle').click();
   if (enabled) {
    const unchanged = await b.innerHTML();
    await a.locator('[data-vote-region="domestic"]').click();
    assert.match(await a.locator('.vote-total').innerText(),/22/);
    assert.equal(await b.innerHTML(),unchanged);
    assert.equal(await a.locator('[aria-pressed="true"]').getAttribute('data-vote-region'),'domestic');
    await b.locator('.vote-legend-toggle').click();
    await b.locator('[data-vote-region="overseas"]').click();
    assert.match(await b.locator('.vote-total').innerText(),/0/);
    assert.equal(await b.locator('.vote-region-empty').isVisible(),true);
    await b.locator('[data-vote-region="all"]').click();
    assert.match(await b.locator('.vote-total').innerText(),/3/);
    await page.locator('.vote-more-btn').click();
    const d=page.locator('[data-vote-item="D"]');
    await d.locator('.vote-legend-toggle').click();
    await d.locator('[data-vote-region="domestic"]').click();
    assert.match(await d.locator('.vote-total').innerText(),/1/);
   }
   await page.close();
  }
 }
 console.log('PASS: Japanese/English, flag on/off, regional counts, rounding, independent rows, zero votes, legacy counts, hidden rows; no network/database access.');
 } finally { await browser.close(); }
})().catch(error=>{console.error(error);process.exitCode=1;});

