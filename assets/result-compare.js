(() => {
  // Set to false to restore the result pages without the comparison entry point.
  const enabled = false;
  if (!enabled) return;

  const english = document.documentElement.lang === 'en';
  const strings = english ? {
    title: 'Compare colors with a friend', link: 'Friend’s result link',
    previewDescription: 'The same symbol can bring different colors to mind.', unanswered: 'No color yet',
    previewPartial: 'First three answers you both gave',
    compare: 'Compare', invalid: 'Paste a valid SynestheShare result link.', wrongTheme: 'Choose a result from the same theme.',
    agreement: 'Color match', empty: 'There are no items you both answered.',
    matched: (same, total) => `${same} of ${total} answers you both gave matched.`,
    palette: 'Colors you both chose', none: 'You each chose different colors for the shared items.',
    difference: 'Where your colors differ', rare: 'A rare match',
    rareNote: (item, color, pct) => `You both chose ${color} for ${item}. It was chosen by ${pct} of voters.`,
    details: 'See every answer you both gave', yours: 'You', friend: 'Friend', shared: 'Shared result', other: 'Compared result',
    same: 'Same', different: 'Different', send: 'Share comparison', copied: 'Comparison copied.',
    copyLabel: 'Copy this comparison link', message: pct => `Our color match is ${pct}% on SynestheShare!`,
  } : {
    title: '友達と色を比べる', link: '友達の結果リンク',
    previewDescription: `同じ${isSubjectMode ? '教科' : isNumberMode ? '数字' : '文字'}でも、感じる色は違うかもしれません。`,
    unanswered: '色なし', previewPartial: '2人とも答えた項目のうち、最初の3件',
    compare: '比較', invalid: 'SynestheShareの結果リンクを入力してください。', wrongTheme: '同じテーマの結果リンクを入力してください。',
    agreement: '友達との一致率', empty: '2人とも答えた項目がありません。',
    matched: (same, total) => `2人とも答えた${total}件のうち、${same}件が同じ色`,
    palette: '2人が同じ色を感じた項目', none: '2人が同じ色を選んだ項目はありません。',
    difference: '答えが分かれた一つ', rare: '2人だけの珍しい一致',
    rareNote: (item, color, pct) => `2人とも「${item}」に${color}。投票でこの色を選んだ人は${pct}でした。`,
    details: '2人とも答えた項目をすべて見る', yours: 'あなた', friend: '友達', shared: '共有元', other: '比較相手',
    same: '同じ色', different: '違う色', send: '比較結果を送る', copied: '比較結果をコピーしました。',
    copyLabel: '比較結果のリンクをコピー', message: pct => `SynestheShareで、私たちの色感覚は${pct}%一致しました！`,
  };
  const publicOrigin = 'https://synestheshare.pages.dev';
  const mode = isSubjectMode ? 'subject' : isNumberMode ? 'number' : isFullMode ? '26' : '10';
  const keysForMode = { '10': LETTERS_10, '26': LETTERS_26, number: [...'1234567890'], subject: Object.keys(SUBJECT_LABELS) };
  const ownAnswer = letters.map(item => COLOR_IDS[PRESET_COLORS.indexOf(colorMap[item])] ?? '-').join('');
  if (!/[0-9A-C]/.test(ownAnswer)) return;

  const theme = value => value === '10' || value === '26' ? 'alphabet' : value;
  function parseAnswer(mode, answer) {
    if (!Object.hasOwn(keysForMode, mode) || answer?.length !== keysForMode[mode].length ||
        !/^[0-9A-C-]+$/.test(answer) || !/[0-9A-C]/.test(answer)) return null;
    return {
      mode, answer,
      colors: Object.fromEntries(keysForMode[mode].map((item, index) => [item, PRESET_COLORS[parseInt(answer[index], 16)]])),
    };
  }

  function readLink(value) {
    let url;
    try { url = new URL(value.trim()); } catch { return null; }
    if (![publicOrigin, shareOrigin].includes(url.origin) ||
        !/\/result(?:-en)?(?:\.html)?\/?$/.test(url.pathname)) return null;
    const linkMode = url.searchParams.get('mode') || '10';
    let answer = url.searchParams.get('r');
    if (answer === null && Object.hasOwn(keysForMode, linkMode)) {
      answer = keysForMode[linkMode].map(item => {
        const hex = url.searchParams.get(item);
        return /^#[\da-f]{6}$/i.test(hex) ? COLOR_IDS[PRESET_COLORS.indexOf(snapToPreset(hex.toLowerCase()))] ?? '-' : '-';
      }).join('');
    }
    return parseAnswer(linkMode, answer);
  }

  function resultLink(mode, answer) {
    const url = new URL(english ? '/result-en' : '/result', shareOrigin);
    url.searchParams.set('mode', mode);
    url.searchParams.set('r', answer);
    return url;
  }

  function orb(item, color) {
    const label = item ? itemLabel(item, true) : '';
    if (!color) return `<span class="type-palette-dot compare-orb is-empty" aria-hidden="true">${label}</span>`;
    return `<span class="type-palette-dot compare-orb"${isBright(color) ? ' data-bright="1"' : ''} style="background-color:${color};color:${textColorFor(color)}" aria-hidden="true">${label}</span>`;
  }

  function voteShare(item, color) {
    const votes = DUMMY_VOTES[item] || [];
    if (votes.reduce((total, vote) => total + (vote.count ?? 0), 0) < 30) return null;
    return votes.find(vote => vote.color === color) ?? null;
  }

  const percentages = new Intl.NumberFormat(document.documentElement.lang, { style: 'percent', maximumFractionDigits: 1 });
  function rarePercent(exact) {
    if (exact < 0.1) return english ? 'less than 0.1%' : '0.1%未満';
    return percentages.format(exact / 100);
  }

  const linked = params.get('compare')?.match(/^(10|26|number|subject):([0-9A-C-]+)$/);
  const linkedResult = linked && parseAnswer(linked[1], linked[2]);
  const shared = linkedResult && theme(linkedResult.mode) === theme(mode);
  const firstLabel = shared ? strings.shared : strings.yours;
  const secondLabel = shared ? strings.other : strings.friend;
  const previewSize = 3;
  const ownItems = letters.filter(item => colorMap[item]);
  let card, preview, reveal, comparison, shareStatus, manualCopy, shareButton, friend, matchRate;

  function renderPreview(rows) {
    const example = rows === undefined;
    const pairs = example ? ownItems.slice(0, previewSize).map((item, index) => {
      const first = colorMap[item];
      const second = index === 1 ? PRESET_COLORS[first === PRESET_COLORS[5] ? 2 : 5] : first;
      return { item, first, second, same: first === second };
    }) : rows.slice(0, previewSize);
    if (pairs.length < previewSize) {
      const remaining = ownItems.filter(item => !pairs.some(pair => pair.item === item));
      pairs.push(...remaining.slice(0, previewSize - pairs.length).map(item => ({ item, first: colorMap[item] })));
    }
    const caption = rows?.length > previewSize ? strings.previewPartial : '';
    preview.innerHTML = `
      <div class="compare-row-labels" aria-hidden="true"><span>${firstLabel}</span><span>${secondLabel}</span></div>
      <ul class="compare-pairs">
        ${Array.from({ length: previewSize }, (_, index) => {
          const { item, first, second, same } = pairs[index] || {};
          const label = item
            ? `aria-label="${itemLabel(item)} · ${firstLabel} ${getColorName(first)} · ${secondLabel} ${second ? `${getColorName(second)} · ${same ? strings.same : strings.different}` : strings.unanswered}"`
            : 'aria-hidden="true"';
          const connector = second ? (same ? ' is-match' : '') : ' is-pending';
          return `<li ${label}>${orb(item, first)}<span class="compare-connector${connector}" aria-hidden="true"></span>${orb(item, second)}</li>`;
        }).join('')}
      </ul>
      ${caption ? `<figcaption>${caption}</figcaption>` : ''}`;
  }

  function renderComparison(keepDetails = false) {
    const rows = letters.filter(item => colorMap[item] && friend.colors[item]).map(item => {
      const first = colorMap[item], second = friend.colors[item];
      return { item, first, second, same: first === second, firstVote: voteShare(item, first), secondVote: voteShare(item, second) };
    });
    if (!keepDetails) renderPreview(rows);
    if (!rows.length) {
      comparison.innerHTML = `<p class="compare-empty" role="status">${strings.empty}</p>`;
      shareButton.hidden = true;
      return;
    }
    const matches = rows.filter(row => row.same);
    matchRate = Math.round(matches.length / rows.length * 100);
    const difference = rows.filter(row => !row.same).sort((a, b) => {
      const popularity = row => Math.min(row.firstVote?.exact ?? Infinity, row.secondVote?.exact ?? Infinity);
      return popularity(a) - popularity(b);
    })[0];
    const rare = matches.filter(row => row.firstVote && row.firstVote.exact <= 10)
      .sort((a, b) => a.firstVote.exact - b.firstVote.exact)[0];
    const detailsOpen = keepDetails && comparison.querySelector('details')?.open;
    comparison.innerHTML = `
      <div class="compare-score" role="status">
        <span>${strings.agreement}</span><strong>${matchRate}<small>%</small></strong>
        <p>${strings.matched(matches.length, rows.length)}</p>
      </div>
      <section class="compare-section">
        <h3>${strings.palette}</h3>
        ${matches.length ? `<ul class="compare-palette">${matches.map(({ item, first }) =>
          `<li aria-label="${itemLabel(item)}: ${getColorName(first)}">${orb(item, first)}<span>${getColorName(first)}</span></li>`).join('')}</ul>`
          : `<p>${strings.none}</p>`}
        ${rare ? `<p class="compare-rare"><strong>${strings.rare}</strong>${strings.rareNote(itemLabel(rare.item), getColorName(rare.first), rarePercent(rare.firstVote.exact))}</p>` : ''}
      </section>
      ${difference ? `<section class="compare-section">
        <h3>${strings.difference} <span>· ${itemLabel(difference.item)}</span></h3>
        <div class="compare-difference">
          ${[[firstLabel, difference.first], [secondLabel, difference.second]].map(([label, color]) =>
            `<div>${orb(difference.item, color)}<span>${label} · ${getColorName(color)}</span></div>`).join('')}
        </div>
      </section>` : ''}
      <details class="compare-breakdown"${detailsOpen ? ' open' : ''}>
        <summary>${strings.details}</summary>
        <table>
          <thead><tr><th></th><th scope="col">${firstLabel}</th><th scope="col">${secondLabel}</th><th></th></tr></thead>
          <tbody>${rows.map(({ item, first, second, same }) => `<tr>
            <th scope="row">${itemLabel(item)}</th><td>${getColorName(first)}</td><td>${getColorName(second)}</td>
            <td>${same ? strings.same : strings.different}</td>
          </tr>`).join('')}</tbody>
        </table>
      </details>`;
    shareButton.hidden = false;
  }

  function compareWith(other) {
    friend = other;
    shareStatus.textContent = '';
    manualCopy.hidden = true;
    renderComparison();
    reveal.inert = false;
    reveal.classList.add('is-expanded');
    card.querySelector('button[type="submit"]').setAttribute('aria-expanded', 'true');
  }

  function formMarkup(id) {
    return `<form novalidate>
      <label for="${id}">${strings.link}</label>
      <div class="compare-fields">
        <input id="${id}" type="url" inputmode="url" placeholder="https://…" aria-describedby="${id}-error" spellcheck="false">
        <button type="submit" class="btn-x-share compare-submit">${strings.compare}</button>
      </div>
      <p id="${id}-error" class="compare-error" role="alert" hidden></p>
    </form>`;
  }

  function bindForm(form) {
    const field = form.querySelector('input');
    const error = form.querySelector('.compare-error');
    const clearError = () => {
      error.hidden = true;
      field.removeAttribute('aria-invalid');
    };
    field.addEventListener('input', clearError);
    form.addEventListener('submit', event => {
      event.preventDefault();
      const other = readLink(field.value);
      if (!other || theme(other.mode) !== theme(mode)) {
        error.textContent = other ? strings.wrongTheme : strings.invalid;
        error.hidden = false;
        field.setAttribute('aria-invalid', 'true');
        field.focus();
        return;
      }
      clearError();
      compareWith(other);
    });
  }

  function mountCard() {
    const wrap = document.querySelector('#shareOuter > .content-wrap');
    if (!wrap) return;
    const firstMount = !card;
    if (firstMount) createCard();
    if (card.parentElement !== wrap) wrap.append(card);
    if (firstMount && shared) {
      requestAnimationFrame(() => card.scrollIntoView({ block: 'start' }));
    }
  }

  function createCard() {
    card = document.createElement('section');
    card.className = 'card';
    card.id = 'result-compare-card';
    card.setAttribute('aria-labelledby', 'compare-card-title');
    card.innerHTML = `
      ${cardHeading('compare', strings.title, `<p class="result-card-heading-note">${strings.previewDescription}</p>`, 'compare-card-title')}
      <figure class="compare-preview"></figure>
      ${formMarkup('compare-card-url')}
      <div class="compare-reveal" id="compare-results" inert>
        <div class="compare-reveal-inner">
          <div class="compare-content"></div>
          <button type="button" class="compare-primary compare-send" hidden>${strings.send}</button>
          <p class="compare-share-status" role="status"></p>
          <input class="compare-manual-copy" readonly aria-label="${strings.copyLabel}" hidden>
        </div>
      </div>`;
    preview = card.querySelector('.compare-preview');
    renderPreview();
    reveal = card.querySelector('#compare-results');
    comparison = card.querySelector('.compare-content');
    shareStatus = card.querySelector('.compare-share-status');
    manualCopy = card.querySelector('.compare-manual-copy');
    shareButton = card.querySelector('.compare-send');
    const form = card.querySelector('form');
    const compareButton = form.querySelector('button');
    compareButton.setAttribute('aria-controls', reveal.id);
    compareButton.setAttribute('aria-expanded', 'false');
    bindForm(form);
    shareButton.addEventListener('click', async () => {
      const url = resultLink(mode, ownAnswer);
      url.searchParams.set('compare', friend.mode + ':' + friend.answer);
      const message = strings.message(matchRate);
      try {
        if (navigator.share) {
          await navigator.share({ title: 'SynestheShare', text: message, url: url.href });
        } else {
          await navigator.clipboard.writeText(message + '\n' + url.href);
          shareStatus.textContent = strings.copied;
        }
      } catch (error) {
        if (error.name === 'AbortError') return;
        manualCopy.value = url.href;
        manualCopy.hidden = false;
        manualCopy.select();
      }
    });
    if (shared) {
      form.querySelector('input').value = resultLink(linkedResult.mode, linkedResult.answer).href;
      compareWith(linkedResult);
    }
  }

  if (shared) document.documentElement.classList.add('result-compare-shared');
  window.mountResultCompareCard = mountCard;
  mountCard();
  window.addEventListener('result-votes-ready', () => { if (reveal && !reveal.inert) renderComparison(true); });
})();
