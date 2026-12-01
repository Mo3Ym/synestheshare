const SynestheComparison = (() => {
  const ids = '0123456789ABC';
  const colors = ['#ff7f7f','#ffae66','#f5dc72','#a8d85c','#67bf92','#4da8e8','#8edfff','#9272ff','#ee9fd0','#9f6f4f','#2b2d38','#9698a8','#fffdf9'];
  const items = {
    '10': [...'ABCDEFGXYZ'],
    '26': [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'],
    number: [...'1234567890'],
    subject: ['language','math','science','social','english'],
  };
  const theme = mode => mode === '10' || mode === '26' ? 'alphabet' : mode;
  function answer(mode, encoded) {
    if (!Object.hasOwn(items, mode) || !encoded || encoded.length > items[mode].length ||
        !/^[0-9A-C-]+$/i.test(encoded) || !/[0-9A-C]/i.test(encoded)) return null;
    const r = encoded.toUpperCase().padEnd(items[mode].length, '-');
    return { mode, r, colors: Object.fromEntries(items[mode].flatMap((item, index) => {
      const color = colors[ids.indexOf(r[index])];
      return color ? [[item, color]] : [];
    })) };
  }
  function fromToken(token) {
    const match = token?.match(/^(10|26|number|subject):([0-9A-C-]{1,26})$/i);
    return match ? answer(match[1].toLowerCase(), match[2]) : null;
  }
  function colorDistance(first, second) {
    return [1,3,5].reduce((sum, pos) => sum + (parseInt(first.slice(pos,pos+2),16) - parseInt(second.slice(pos,pos+2),16)) ** 2, 0);
  }
  function toOKLab(hex) {
    const [r, g, b] = [1, 3, 5].map(index => {
      const channel = parseInt(hex.slice(index, index + 2), 16) / 255;
      return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
    });
    const l = Math.cbrt(.4122214708*r + .5363325363*g + .0514459929*b);
    const m = Math.cbrt(.2119034982*r + .6806995451*g + .1073969566*b);
    const s = Math.cbrt(.0883024619*r + .2817188376*g + .6299787005*b);
    return [
      .2104542553*l + .793617785*m - .0040720468*s,
      1.9779984951*l - 2.428592205*m + .4505937099*s,
      .0259040371*l + .7827717662*m - .808675766*s,
    ];
  }
  const paletteLab = new Map(colors.map(color => [color, toOKLab(color)]));
  function paletteColors(value) {
    return [...new Set([value].flat())].filter(color => paletteLab.has(color));
  }
  function average(values) {
    return values.reduce((sum, value) => sum + value, 0) / values.length;
  }
  function pickDifference(first, second, readShares) {
    if (!first || !second || theme(first.mode) !== theme(second.mode) || !Object.hasOwn(items, first.mode)) return null;
    const candidates = items[first.mode].flatMap(item => {
      const a = paletteColors(first.colors[item]), b = paletteColors(second.colors[item]);
      if (!a.length || !b.length || a.some(color => b.includes(color))) return [];
      const distance = average(a.flatMap(color => {
        const lab = paletteLab.get(color);
        return b.map(other => Math.hypot(...paletteLab.get(other).map((value, i) => value - lab[i])));
      }));
      const shares = readShares(item);
      const gap = shares ? Math.abs(average(a.map(color => shares.get(color) ?? 0)) -
        average(b.map(color => shares.get(color) ?? 0))) : 0;
      return [{ item, a, b, shares, gap, distance }];
    });
    const useVotes = candidates.every(candidate => candidate.shares);
    // Stable sorting preserves the theme's item order when both scores tie.
    candidates.sort((a, b) => (useVotes && Math.abs(b.gap - a.gap) > 1e-9 ? b.gap - a.gap : b.distance - a.distance));
    const best = candidates[0];
    return best ? { ...best, shares: useVotes ? best.shares : null } : null;
  }
  function compare(first, second) {
    if (!first || !second || theme(first.mode) !== theme(second.mode)) return null;
    const rows = items[first.mode].flatMap(item => {
      const a = first.colors[item], b = second.colors[item];
      return a && b ? [{ item, a, b, same: a === b, distance: colorDistance(a,b) }] : [];
    });
    const matches = rows.filter(row => row.same);
    const differences = rows.filter(row => !row.same).sort((a,b) => b.distance - a.distance);
    const featured = new Set();
    if (rows.length > 5) {
      if (matches.length) featured.add(matches[0]);
      if (differences.length) featured.add(differences[0]);
      for (let i = 1; featured.size < 5; i++) {
        if (matches[i]) featured.add(matches[i]);
        if (featured.size < 5 && differences[i]) featured.add(differences[i]);
      }
    }
    return { first, second, rows, matches, differences, shown: rows.length <= 5 ? rows : rows.filter(row => featured.has(row)),
      rate: rows.length ? Math.round(matches.length * 100 / rows.length) : null };
  }
  function fromParams(params) {
    return compare(answer(params.get('mode') || '10', params.get('r')), fromToken(params.get('compare')));
  }
  function url(base, pair, language, pathname) {
    const target = new URL(pathname, base);
    target.searchParams.set('mode', pair.first.mode);
    target.searchParams.set('r', pair.first.r);
    target.searchParams.set('compare', `${pair.second.mode}:${pair.second.r}`);
    if (language === 'en') target.searchParams.set('lang', 'en');
    return target;
  }
  function imageUrl(base, pair, language) {
    const target = url(base, pair, language, '/api/og');
    target.searchParams.set('cv', '2');
    return target;
  }
  function metadata(base, pair, language) {
    const english = language === 'en';
    const item = pair.first.mode === 'subject' ? (english ? 'school subjects' : '教科')
      : pair.first.mode === 'number' ? (english ? 'numbers' : '数字') : (english ? 'letters' : '文字');
    return {
      title: english ? 'Our colors | SynestheShare' : 'ふたりの色｜SynestheShare',
      description: english ? `Our color match was ${pair.rate}%. Explore what colors you and a friend see in ${item}.`
        : `友達との色の一致率は${pair.rate}%。${item}に感じる色の共通点や違いを発見しよう。`,
      page: url(base, pair, language, english ? '/result-en' : '/result').href,
      image: imageUrl(base, pair, language).href,
    };
  }
  return { theme, answer, fromToken, compare, pickDifference, fromParams, imageUrl, metadata };
})();

if (typeof module !== 'undefined') module.exports = SynestheComparison;
