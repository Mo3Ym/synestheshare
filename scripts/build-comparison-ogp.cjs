const { readFileSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const { deflateSync } = require('node:zlib');
const sharp = require('sharp');

const output = path.resolve(__dirname, '../assets/ogp');
const logo = readFileSync(path.resolve(__dirname, '../images/logo.png')).toString('base64');
for (const language of ['ja', 'en']) {
  const english = language === 'en';
  const title = english ? 'We compared our colors' : 'ふたりの色を比べてみました';
  const question = english ? 'Do you and a friend see the same colors?' : 'あなたと友達は、同じ色を感じていますか？';
  const label = english ? 'Color match' : '色の一致率';
  const labels = english ? ['You', 'Friend'] : ['あなた', '友達'];
  const background = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
    <defs><linearGradient id="ground" x2="1" y2="1"><stop stop-color="#fbf1f3"/><stop offset=".55" stop-color="#f4edfb"/><stop offset="1" stop-color="#e8effb"/></linearGradient></defs>
    <rect width="1200" height="630" fill="url(#ground)"/>
    <path d="M0 510Q290 425 590 538t610-34M0 555Q350 478 650 567t550-15" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="2"/>
    <image x="30" y="22" width="235" height="48" href="data:image/png;base64,${logo}"/>
    <g font-family="${english ? 'Outfit,Arial,sans-serif' : 'Noto Sans JP,Meiryo,sans-serif'}" fill="#30344b" text-anchor="middle">
      <text x="600" y="135" font-size="${english ? 48 : 43}" font-weight="600">${title}</text>
      <text x="162" y="239" font-size="25">${labels[0]}</text>
      <text x="162" y="389" font-size="25">${labels[1]}</text>
      <text x="600" y="468" font-size="25" fill="#605777">${label}</text>
      <text x="600" y="592" font-size="${english ? 32 : 30}">${question}</text>
    </g>
  </svg>`;
  const image = sharp(Buffer.from(background));
  const base = image.clone().removeAlpha().raw().toBuffer().then(pixels =>
    writeFileSync(path.join(output, `comparison-v1-${language}.rgb.deflate`), deflateSync(pixels)));
  const fallback = sharp(Buffer.from(background.replace(
    /<text x="162"[^>]*>[^<]*<\/text>|<text x="600" y="468"[^>]*>[^<]*<\/text>/g, '',
  ).replace('</svg>', `<g opacity=".75">
    <circle cx="498" cy="329" r="83" fill="#ff7f7f"/><circle cx="600" cy="329" r="83" fill="#8edfff"/>
    <circle cx="702" cy="329" r="83" fill="#9272ff"/>
  </g></svg>`))).png().toFile(path.join(output, `comparison-fallback-${language}.png`));
  Promise.all([base, fallback]).catch(error => { console.error(error); process.exitCode = 1; });
}
