(() => {
  const card = document.querySelector('.try-card');
  const firstControls = card.querySelector('.try-a-controls');
  const secondControls = card.querySelector('.try-d-controls');
  const next = document.querySelector('.try-next');
  const alphabetLink = document.querySelector('.theme-card[href^="alphabet"]');
  const alphabetHref = alphabetLink.getAttribute('href');
  const english = document.documentElement.lang === 'en';
  const voteCountFormat = new Intl.NumberFormat(document.documentElement.lang);

  // The Japanese names are the field names in Firestore statistics.
  const colors = [
    ['#ff7f7f', '赤', 'Red'], ['#ffae66', '橙', 'Orange'], ['#f5dc72', '黄', 'Yellow'],
    ['#a8d85c', '黄緑', 'Lime'], ['#67bf92', '緑', 'Green'], ['#4da8e8', '青', 'Blue'],
    ['#8edfff', '水色', 'Sky blue'], ['#9272ff', '紫', 'Purple'], ['#ee9fd0', 'ピンク', 'Pink'],
    ['#9f6f4f', '茶色', 'Brown'], ['#2b2d38', '黒', 'Black'], ['#9698a8', 'グレー', 'Gray'],
    ['#fffdf9', '白', 'White'],
  ].map(([hex, key, en]) => ({ hex, key, name: english ? en : key }));

  async function readDistribution(letter) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4000);
    try {
      const url = `https://firestore.googleapis.com/v1/projects/synestheshare/databases/(default)/documents/statistics/${letter}`;
      const response = await fetch(url, { signal: controller.signal });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error('Statistics unavailable');
      const { fields } = await response.json();
      const counts = colors.map(({ key }) => Number(fields?.[key]?.integerValue || 0));
      return counts.some(count => count > 0) ? counts : null;
    } finally {
      clearTimeout(timeout);
    }
  }

  function colorText(color) {
    const name = document.createElement('span');
    name.style.color = ['黒', '茶色'].includes(color.key) ? '#fff' : color.hex;
    name.textContent = english ? color.name.toLowerCase() : color.name;
    return name;
  }

  function buildVoteLegend(rows, total, letterName) {
    const meta = document.createElement('div');
    meta.className = 'try-vote-meta';
    const legend = document.createElement('div');
    legend.className = 'try-legend';
    rows.slice(0, 3).forEach((row, index) => {
      const item = document.createElement('span');
      item.className = 'try-legend-item';
      item.style.setProperty('--swatch', row.hex);
      item.setAttribute('role', 'img');
      item.setAttribute('aria-label', `${row.name} ${row.pct}%`);
      item.textContent = `${row.pct}%`;
      if (index === 2 && rows.length > 3) {
        const more = document.createElement('span');
        more.setAttribute('aria-hidden', 'true');
        more.textContent = '　･･･';
        item.append(more);
      }
      legend.append(item);
    });

    const breakdown = document.createElement('ul');
    breakdown.className = 'try-vote-breakdown';
    breakdown.id = `try-vote-breakdown-${letterName}`;
    breakdown.hidden = true;
    const voteLabel = count => english
      ? `${voteCountFormat.format(count)} ${count === 1 ? 'vote' : 'votes'}`
      : `${voteCountFormat.format(count)}票`;

    for (const row of rows) {
      const detail = document.createElement('li');
      const label = document.createElement('span');
      label.className = 'try-legend-item';
      label.style.setProperty('--swatch', row.hex);
      label.textContent = row.name;
      const value = document.createElement('span');
      value.textContent = `${voteLabel(row.count)} · ${row.pct}%`;
      detail.append(label, value);
      breakdown.append(detail);
    }

    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'try-vote-total';
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-controls', breakdown.id);
    const totalText = document.createElement('span');
    totalText.textContent = english ? voteLabel(total) : `計${voteLabel(total)}`;
    toggle.append(totalText);
    toggle.addEventListener('click', () => {
      breakdown.hidden = !breakdown.hidden;
      toggle.setAttribute('aria-expanded', String(!breakdown.hidden));
    });
    meta.append(legend, toggle);
    return [meta, breakdown];
  }

  function draw(feedback, letterName, counts, choice) {
    const total = counts.reduce((sum, count) => sum + count, 0);
    const rows = colors.map((color, i) => ({ ...color, count: counts[i], share: counts[i] * 100 / total }))
      .filter(row => row.share > 0).sort((a, b) => b.share - a.share || a.key.localeCompare(b.key));
    // Match the result page's whole percentages while retaining exact segment widths.
    rows.forEach(row => { row.pct = Math.floor(row.share); });
    const remainder = 100 - rows.reduce((sum, row) => sum + row.pct, 0);
    [...rows].sort((a, b) => (b.share - b.pct) - (a.share - a.pct))
      .slice(0, remainder).forEach(row => row.pct++);

    const summary = document.createElement('p');
    summary.className = 'try-summary';
    summary.textContent = english ? `Colors people see in ${letterName}` : `みんなが${letterName}に感じた色`;
    const selected = rows.find(row => row.key === choice);
    const chosen = colors.find(color => color.key === choice);
    const badge = document.createElement('div');
    badge.className = 'vote-letter-badge';
    if (chosen.key === '白') badge.dataset.bright = '1';
    badge.style.background = chosen.hex;
    badge.style.color = badge.dataset.bright ? '#9698a8' : '#fffdf9';
    badge.textContent = letterName;
    badge.setAttribute('role', 'img');
    badge.setAttribute('aria-label', english ? `Your ${letterName}: ${chosen.name}` : `あなたの${letterName}：${chosen.name}`);

    const bar = document.createElement('div');
    bar.className = 'try-track';
    let offset = 0;
    for (const [index, row] of rows.entries()) {
      const segment = document.createElement('span');
      segment.style.setProperty('--share', row.share + '%');
      segment.style.setProperty('--delay', index * 40 + 'ms');
      segment.style.setProperty('--swatch', row.hex);
      bar.append(segment);
      if (row === selected) {
        const marker = document.createElement('div');
        marker.className = 'try-marker';
        marker.textContent = english ? 'You' : 'あなた';
        marker.style.setProperty('--marker', (offset + row.share / 2) + '%');
        marker.style.setProperty('--marker-delay', 750 + index * 40 + 'ms');
        bar.append(marker);
      }
      offset += row.share;
    }
    const lastSegmentDelay = (rows.length - 1) * 40 + 'ms';
    feedback.style.setProperty('--last-segment-delay', lastSegmentDelay);
    feedback.classList.add('has-results');
    card.classList.add('has-results');
    if (letterName === 'D') {
      next.style.setProperty('--last-segment-delay', lastSegmentDelay);
    }
    const result = document.createElement('p');
    result.className = 'try-match';
    const comparison = selected ?? rows[0];
    const percentage = document.createElement('strong');
    percentage.className = 'try-match-percent';
    percentage.textContent = comparison.pct ? `${comparison.pct}%` : '<1%';
    const letter = document.createElement('strong');
    letter.textContent = letterName;
    if (selected) {
      const color = colorText(selected);
      if (english) result.append(percentage, ' of people saw the same ', color, ' in ', letter, ' as you.');
      else result.append(percentage, 'の人が、', document.createElement('wbr'), letter, 'にあなたと同じ', document.createElement('wbr'), color, 'を感じていました！');
    } else {
      const popularColor = colorText(comparison);
      const chosenColor = colorText(chosen);
      const wrapOpportunity = document.createElement('wbr');
      if (english) result.append(percentage, ' saw ', popularColor, ' in ', letter, '.', wrapOpportunity, ' You saw ', chosenColor, '.');
      else result.append(percentage, 'が', popularColor, 'を選ぶ', letter, 'に、', wrapOpportunity, 'あなたは', document.createElement('wbr'), chosenColor, 'を見ていました！');
    }
    const results = document.createElement('div');
    results.className = 'try-results';
    const chart = document.createElement('div');
    chart.className = 'try-vote-chart';
    chart.append(badge, bar, ...buildVoteLegend(rows, total, letterName));
    results.append(summary, chart, result);
    feedback.replaceChildren(results);
    return result;
  }

  const answers = Array(10).fill('-');

  function setupQuestion(controls, feedback, letter) {
    const palette = controls.querySelector('.try-palette');
    for (const color of colors) {
      const label = document.createElement('label');
      label.className = 'try-choice';
      label.style.setProperty('--swatch', color.hex);
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = `try-color-${letter}`;
      input.value = color.key;
      input.setAttribute('aria-label', color.name);
      label.title = color.name;
      const orb = document.createElement('span');
      orb.className = 'type-palette-dot try-orb';
      if (color.key === '白') orb.dataset.bright = '1';
      orb.setAttribute('aria-hidden', 'true');
      orb.textContent = letter;
      label.append(input, orb);
      palette.append(label);
    }

    palette.addEventListener('change', async ({ target }) => {
      const choice = target.value;
      const colorIndex = colors.findIndex(color => color.key === choice);
      // A and D are the first and fourth items in the 10-letter picker.
      answers[letter === 'A' ? 0 : 3] = '0123456789ABC'[colorIndex];
      const alphabetUrl = new URL(alphabetHref, location.href);
      alphabetUrl.searchParams.set('mode', '10');
      alphabetUrl.searchParams.set('r', answers.join(''));
      alphabetLink.href = alphabetUrl.href;
      palette.querySelectorAll('input').forEach(input => { input.disabled = true; });
      palette.classList.add('has-choice');
      feedback.hidden = false;
      feedback.textContent = english ? 'Loading responses…' : 'みんなの回答を読み込み中…';
      let result;
      try {
        const counts = await readDistribution(letter);
        if (counts) result = draw(feedback, letter, counts, choice);
        else feedback.textContent = english ? 'No votes yet.' : '投票結果はまだありません。';
      } catch {
        feedback.textContent = english ? 'Could not load the vote results.' : '投票結果を取得できませんでした。';
      }
      if (letter === 'D') next.classList.add('is-ready');
      if (letter === 'A') {
        await Promise.allSettled((result?.getAnimations() || []).map(animation => animation.finished));
        await new Promise(resolve => setTimeout(resolve, 1000));
        firstControls.classList.add('is-leaving');
        await Promise.allSettled(firstControls.getAnimations().map(animation => animation.finished));
        firstControls.hidden = true;
        secondControls.hidden = false;
      }
    }, { once: true });
  }

  setupQuestion(firstControls, document.getElementById('try-feedback-a'), 'A');
  setupQuestion(secondControls, document.getElementById('try-feedback-d'), 'D');

  // A new visit to the theme chooser starts a new diagnosis.
  window.addEventListener('pagehide', () => alphabetLink.setAttribute('href', alphabetHref));
})();
