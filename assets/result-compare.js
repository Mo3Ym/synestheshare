(() => {
  // Set to false to restore the result pages without the comparison entry point.
  const enabled = true;
  if (!enabled) return;

  const english = document.documentElement.lang === 'en';
  const itemUnit = isSubjectMode ? '教科' : isNumberMode ? '数字' : '文字';
  const strings = english ? {
    title: 'Compare colors with a friend', link: 'Friend’s result link',
    previewDescription: 'The same symbol can bring different colors to mind.',
    compare: 'Compare', invalid: 'Could not verify the result link. Check the URL.', wrongTheme: 'Choose a result from the same theme.',
    tendencies: 'Color tendencies and comparison',
    compareAgain: 'Compare with another friend',
    allItems: 'Compare all items', unanswered: 'No answer', closeItems: 'Collapse comparison',
    nickname: 'Nickname', optional: 'Optional',
    waiting: '?',
    agreement: 'Color match', empty: 'There are no items you both answered.',
    rarity: 'Rarity', top: 'Top', unavailable: 'Awaiting votes',
    matched: (same, total) => `${same} of ${total} answers you both gave matched.`,
    difference: 'A color difference', rare: 'A rare match',
    sharedColor: (item, color) => `You both saw ${color} in “${item}”.`,
    rareVoteShare: pct => `${pct} of voters chose this color.`,
    commonVoteShare: (color, pct) => `${pct} of voters chose ${color}.`,
    rareReflection: 'You share an uncommon color association.',
    differentColors: (item, first, second) => `You saw ${first} in “${item}”, and your friend saw ${second}.`,
    differenceVoteShares: (first, firstPct, second, secondPct) => `${firstPct} of voters chose ${first} and ${secondPct} chose ${second}.`,
    differenceWithoutVotes: 'You chose different colors for the same symbol.',
    yours: 'You', friend: 'Friend', same: 'Same', different: 'Different',
  } : {
    title: '友達と<wbr>色を比べる', link: '友達の結果リンク',
    previewDescription: `同じ${itemUnit}でも、感じる色は違うかもしれません。`,
    compare: '比較', invalid: '結果リンクを確認できませんでした。URLをご確認ください。', wrongTheme: '同じテーマの結果リンクを入力してください。',
    tendencies: '選んだ色の傾向と<wbr>比較',
    compareAgain: '他の友達とも<wbr>比べる',
    allItems: 'すべての項目の比較', unanswered: '未回答', closeItems: '閉じる',
    nickname: 'ニックネーム', optional: '任意',
    waiting: '？',
    agreement: 'ふたりの一致率', empty: '2人とも答えた項目がありません。',
    rarity: '珍しさ', top: '上位', unavailable: '未集計',
    matched: (same, total) => isNumberMode
      ? `${total}個の数字のうち、<wbr>${same}個が同じ色でした`
      : `${total}${itemUnit}中<wbr>${same}${itemUnit}が<wbr>同じ色でした`,
    difference: '印象的な違い', rare: '珍しい一致',
    sharedColor: (item, color) => `${item}に<wbr>${color}を<wbr>感じました`,
    rareVoteShare: pct => `この色を選んだ人は全体の ${pct}。`,
    commonVoteShare: (color, pct) => `${color}を選んだ人は<wbr>${pct}でした。`,
    rareReflection: 'とても珍しい感覚を<wbr>共有しています。',
    differentColors: (item, first, second) => `${item}に<wbr>${first}と${second}を<wbr>感じました`,
    differenceVoteShares: (first, firstPct, second, secondPct) =>
      `<span>${first}を選んだ人は${firstPct}、</span><wbr><span>${second}は${secondPct}でした。</span>`,
    differenceWithoutVotes: `同じ${itemUnit}に、<wbr>異なる色を<wbr>選んでいました。`,
    yours: 'あなた', friend: '友達', same: '一致', different: '相違',
  };
  const publicOrigin = 'https://synestheshare.pages.dev';
  const mode = isSubjectMode ? 'subject' : isNumberMode ? 'number' : isFullMode ? '26' : '10';
  const keysForMode = { '10': LETTERS_10, '26': LETTERS_26, number: [...'1234567890'], subject: Object.keys(SUBJECT_LABELS) };
  const ownAnswer = letters.map(item => COLOR_IDS[PRESET_COLORS.indexOf(colorMap[item])] ?? '-').join('');
  if (!/[0-9A-C]/.test(ownAnswer)) return;

  const { answer, theme, compare, pickDifference, fromToken } = SynestheComparison;
  const own = answer(mode, ownAnswer);

  function readLink(value) {
    if (value.length > 2048) return null;
    let url;
    try { url = new URL(value.trim()); } catch { return null; }
    if (url.username || url.password || ![publicOrigin, shareOrigin].includes(url.origin) ||
        !/^\/result(?:-en)?(?:\.html)?\/?$/.test(url.pathname)) return null;
    const linkMode = url.searchParams.get('mode') || '10';
    let encoded = url.searchParams.get('r');
    if (encoded === null && Object.hasOwn(keysForMode, linkMode)) {
      encoded = keysForMode[linkMode].map(item => {
        const hex = url.searchParams.get(item);
        return /^#[\da-f]{6}$/i.test(hex) ? COLOR_IDS[PRESET_COLORS.indexOf(snapToPreset(hex.toLowerCase()))] ?? '-' : '-';
      }).join('');
    }
    return answer(linkMode, encoded);
  }

  function orb(item, color) {
    const label = item ? itemLabel(item, true) : '';
    if (!color) return `<span class="type-palette-dot compare-orb is-empty" aria-hidden="true">${label}</span>`;
    return `<span class="type-palette-dot compare-orb"${isBright(color) ? ' data-bright="1"' : ''} style="background-color:${color};color:${textColorFor(color)}" aria-hidden="true">${label}</span>`;
  }

  function voteShares(item, minimum = 1) {
    const votes = DUMMY_VOTES[item] || [];
    if (votes.reduce((total, vote) => total + (vote.count ?? 0), 0) < minimum) return null;
    if (votes.some(vote => !Number.isFinite(vote.exact))) return null;
    return new Map(votes.map(vote => [vote.color, vote.exact]));
  }

  function highlightOrb(item, colors) {
    if (colors.length === 1) return orb(item, colors[0]);
    const stops = colors.map((color, i) => `${color} ${i / colors.length}turn ${(i + 1) / colors.length}turn`);
    return `<span class="type-palette-dot compare-orb compare-orb-multicolor" style="background:conic-gradient(${stops.join(',')})" aria-hidden="true">${itemLabel(item, true)}</span>`;
  }

  function highlightPercent(share) {
    const pct = votePercent(share);
    return `<b class="compare-highlight-percent" aria-label="${strings.rareVoteShare(pct)}">${pct}</b>`;
  }

  function differencePanel(difference) {
    const { item, a, b, shares } = difference;
    const separator = english ? ' / ' : '・';
    const first = a.map(getColorName).join(separator);
    const second = b.map(getColorName).join(separator);
    const showShares = shares && a.length === 1 && b.length === 1;
    return `<section class="compare-result-panel compare-highlight">
      <h3 class="compare-panel-title">${headingIcon('<path d="M2 14c4-8 6 4 10 0s5-4 10-4"/>')}${strings.difference}</h3>
      <div class="compare-highlight-colors">
        ${[a, b].map((colors, index) => `<div class="compare-highlight-swatch">
          <span class="compare-highlight-person" data-compare-name="${index}"></span>
          ${highlightOrb(item, colors)}${showShares ? highlightPercent(shares.get(colors[0]) ?? 0) : ''}
        </div>`).join('')}
      </div>
      <div class="compare-highlight-copy">
        <strong>${strings.differentColors(itemLabel(item), first, second)}</strong>
        ${showShares
          ? `<p class="compare-difference-votes">${strings.differenceVoteShares(first, `<b>${votePercent(shares.get(a[0]) ?? 0)}</b>`, second, `<b>${votePercent(shares.get(b[0]) ?? 0)}</b>`)}</p>`
          : `<p class="compare-highlight-note">${strings.differenceWithoutVotes}</p>`}
      </div>
    </section>`;
  }

  const percentages = new Intl.NumberFormat(document.documentElement.lang, { style: 'percent', maximumFractionDigits: 1 });
  function votePercent(exact) {
    if (exact > 0 && exact < 0.1) return english ? 'less than 0.1%' : '0.1%未満';
    return percentages.format(exact / 100);
  }

  const linkedPair = compare(own, fromToken(params.get('compare')));
  const shared = Boolean(linkedPair?.rows.length);
  let card, reveal, comparison, currentPair, scoreAnimation, originalMetadata;
  const defaultNames = [strings.yours, strings.friend];
  const nicknames = ['', ''];

  function updateNicknames() {
    const names = nicknames.map((name, index) => name.trim() || defaultNames[index]);
    for (const label of comparison.querySelectorAll('[data-compare-name]')) {
      label.textContent = names[label.dataset.compareName];
      label.title = label.textContent;
    }
    for (const swatch of comparison.querySelectorAll('[data-swatch-person]')) {
      swatch.setAttribute('aria-label', `${names[swatch.dataset.swatchPerson]} · ${swatch.dataset.colorName}`);
    }
  }

  const [red, orange, yellow, lime, green, blue, sky, purple, pink, brown, black, gray, white] = PRESET_COLORS;
  const spectrumOrder = [red, pink, orange, yellow, lime, green, sky, blue, purple, brown, black, gray, white];

  function proportions(data) {
    const counts = new Map();
    for (const color of Object.values(data.colors)) counts.set(color, (counts.get(color) || 0) + 1);
    return spectrumOrder.filter(color => counts.has(color)).map(color => [color, counts.get(color)]);
  }

  function typeTile(data, index) {
    const colors = data ? Object.values(data.colors) : [];
    const typeId = data ? classifyColorType(colors) : 'pending';
    const type = COLOR_TYPES.find(type => type.id === typeId);
    const diag = data === own ? calcDiagnosis() : data && calcDiagnosisForColors(data.colors);
    const statsReady = diag?.total === colors.length;
    const rank = statsReady ? calcRareStat(diag) : null;
    const unavailable = `<span aria-label="${strings.unavailable}">—</span>`;
    const rankNumber = rank && data !== own
      ? `<span class="compare-friend-rank" role="img" aria-label="${rank.value}" data-value="${rank.value}">${rank.value}</span>`
      : rank?.value;
    return `<div class="compare-type result-type-art" data-type="${typeId}">
      <span class="compare-type-person" data-compare-name="${index}"></span>
      <dl class="compare-type-metrics">
        <dt>${RANK_ICON}<span>${rank?.label ?? strings.rarity}</span></dt>
        <dd>${rank ? `<span class="compare-type-prefix">${strings.top}</span>${rankNumber}<small>%</small>` : data ? unavailable : '?<small>%</small>'}</dd>
      </dl>
      <p class="compare-type-name">${type?.name ?? '—'}</p>
    </div>`;
  }

  function tendency(data, index) {
    if (!data) return `<div class="compare-tendency"><span data-compare-name="${index}"></span><div class="compare-spectrum is-pending">${strings.waiting}</div></div>`;
    const shares = proportions(data);
    return `<div class="compare-tendency"><span data-compare-name="${index}"></span><div class="compare-spectrum" aria-label="${shares.map(([color,count]) => `${getColorName(color)} ${count}`).join(' · ')}">
      <div class="compare-spectrum-fill${data === own ? '' : ' compare-friend-spectrum'}">
        ${shares.map(([color,count]) => `<span${isBright(color) ? ' class="compare-spectrum-light"' : ''} style="--color:${color};--count:${count}"></span>`).join('')}
      </div>
    </div></div>`;
  }

  const comparisonLabels = '<div class="compare-all-labels" aria-hidden="true"><span data-compare-name="0"></span><span data-compare-name="1"></span></div>';

  function comparisonDetails(first, second, open) {
    const fullMode = first.mode === '26' || second.mode === '26';
    const items = keysForMode[fullMode ? '26' : first.mode].filter(item => first.colors[item] || second.colors[item]);
    return `<div class="compare-all-disclosure">
      ${comparisonLabels}
      <details class="compare-all-details"${open ? ' open' : ''}>
      <summary class="vote-more-btn" aria-label="${strings.allItems}"><span aria-hidden="true">︙</span></summary>
      <ul class="compare-all-list" tabindex="-1" aria-label="${strings.allItems}">
        ${items.map(item => comparisonRow(item, first, second)).join('')}
      </ul>
      <button type="button" class="compare-all-close">
        ${headingIcon('<path d="m6 15 6-6 6 6"/>')}${strings.closeItems}
      </button>
      </details>
      <ul class="compare-all-peek" aria-hidden="true">${comparisonRow(items[0], first, second)}</ul>
    </div>`;
  }

  function comparisonRow(item, first, second) {
    const shares = voteShares(item);
    const a = first.colors[item], b = second?.colors[item];
    const status = a && b ? (a === b ? 'match' : 'different') : 'pending';
    const label = status === 'pending' ? strings.unanswered : status === 'match' ? strings.same : strings.different;
    return `<li class="compare-all-row" aria-label="${itemLabel(item)} · ${label}">
      ${comparisonSwatch(item, a, 0, shares)}
      <span class="compare-all-line is-${status}" aria-hidden="true">
        ${status === 'match' ? `<span class="compare-match-badge">${headingIcon(
          '<circle cx="5" cy="10" r="2.4"/><circle cx="19" cy="10" r="2.4"/>' +
          '<path d="M1 19v-1a4 4 0 0 1 8 0v1m6 0v-1a4 4 0 0 1 8 0v1"/>' +
          '<path d="M12 11 9 8a2 2 0 0 1 3-2.6A2 2 0 0 1 15 8Z" fill="currentColor" stroke="none"/>',
        )}${strings.same}${english ? '!' : '！'}</span>` : ''}
      </span>
      ${comparisonSwatch(item, b, 1, shares, !second)}
    </li>`;
  }

  function comparisonSwatch(item, color, person, shares, awaitingFriend = false) {
    const name = color ? getColorName(color) : strings.unanswered;
    return `<div class="compare-all-swatch" role="group" data-swatch-person="${person}" data-color-name="${name}">
      ${orb(item, color)}
      ${awaitingFriend ? '<b class="compare-highlight-percent">?%</b>' : color && shares ? highlightPercent(shares.get(color) ?? 0) : ''}
    </div>`;
  }

  function renderComparison() {
    const { first = own, second, rows = [], matches = [], rate } = currentPair ?? {};
    reveal.classList.toggle('is-preview-locked', !currentPair);
    comparison.inert = !currentPair;
    const details = comparison.querySelector('.compare-all-details');
    const detailsOpen = details?.open && !details.querySelector('.compare-all-close').disabled;
    const disclosureFocus = details?.contains(document.activeElement) ? document.activeElement.localName : null;
    const common = matches.map(row => ({ row, share: voteShares(row.item, 30)?.get(row.a) }))
      .filter(({ share }) => share <= 10).sort((a,b) => a.share - b.share)[0];
    const sharedRow = common?.row || matches[0];
    const sharedVotes = sharedRow && voteShares(sharedRow.item);
    const sharedShare = sharedVotes ? (sharedVotes.get(sharedRow.a) ?? 0) : null;
    const difference = pickDifference(first, second, item => voteShares(item, 30));
    comparison.innerHTML = `
      <div class="compare-types">${typeTile(first, 0)}${typeTile(second, 1)}</div>
      <section class="compare-score" role="status">
        <span>${strings.agreement}</span><strong role="img" aria-label="${rate ?? '?'}%"><span class="compare-score-number">${rate ?? '?'}</span><small>%</small></strong>
        <p${currentPair ? '' : ' class="compare-placeholder"'}>${currentPair ? strings.matched(matches.length, rows.length) : strings.waiting}</p>
        <div class="compare-meter" aria-hidden="true" style="--match:${rate ?? 0}%"></div>
      </section>
      <div class="compare-highlights">${sharedRow ? `<section class="compare-result-panel compare-highlight">
        <h3 class="compare-panel-title">${RESULT_HEADING_ICONS.unique}${common ? strings.rare : (english ? 'A color in common' : 'ふたりの共通点')}</h3>
        <div class="compare-highlight-colors"><div class="compare-highlight-swatch">
          <div class="compare-shared-orbs">${orb(sharedRow.item,sharedRow.a)}${orb(sharedRow.item,sharedRow.a)}</div>
          ${sharedShare === null ? '' : highlightPercent(sharedShare)}
        </div></div>
        <div class="compare-highlight-copy">
          <strong>${strings.sharedColor(itemLabel(sharedRow.item),getColorName(sharedRow.a))}</strong>
          ${common ? `<p>${strings.rareVoteShare(`<b>${votePercent(common.share)}</b>`)}</p>
          <p class="compare-highlight-note">${strings.rareReflection}</p>` : sharedShare === null ? '' :
            `<p>${strings.commonVoteShare(getColorName(sharedRow.a), `<b>${votePercent(sharedShare)}</b>`)}</p>`}
        </div>
      </section>` : ''}
      ${difference ? differencePanel(difference) : ''}
      ${currentPair ? '' : `
        <section class="compare-result-panel compare-highlight compare-highlight-placeholder">
          <h3 class="compare-panel-title">${RESULT_HEADING_ICONS.unique}${strings.rare}</h3>
          <p class="compare-placeholder">${strings.waiting}</p>
        </section>
        <section class="compare-result-panel compare-highlight compare-highlight-placeholder">
          <h3 class="compare-panel-title">${headingIcon('<path d="M2 14c4-8 6 4 10 0s5-4 10-4"/>')}${strings.difference}</h3>
          <p class="compare-placeholder">${strings.waiting}</p>
        </section>`}</div>
      <section class="compare-result-panel compare-tendencies">
        <h3 class="compare-panel-title">${headingIcon('<path d="M5 20v-6m7 6V9m7 11V4"/>')}<span>${strings.tendencies}</span></h3>
        ${tendency(first, 0)}${tendency(second, 1)}
        ${second ? comparisonDetails(first, second, detailsOpen) :
          `${comparisonLabels}<ul class="compare-all-list compare-all-preview" aria-hidden="true">${comparisonRow(Object.keys(first.colors)[0], first)}</ul>`}
      </section>`;
    updateNicknames();
    paintComparisonAnimation();
    const nextDetails = comparison.querySelector('.compare-all-details');
    if (!nextDetails) return;
    const summary = nextDetails.querySelector('summary');
    const list = nextDetails.querySelector('.compare-all-list');
    const close = nextDetails.querySelector('.compare-all-close');
    let resize;
    summary.addEventListener('click', event => {
      event.preventDefault();
      setOpen(true);
    });
    close.addEventListener('click', () => setOpen(false));

    function setOpen(open) {
      if (close.disabled) return;
      const disclosure = nextDetails.parentElement;
      const start = disclosure.getBoundingClientRect().height;
      resize?.cancel();
      nextDetails.open = open;
      const end = disclosure.getBoundingClientRect().height;
      const finish = () => {
        nextDetails.open = open;
        close.disabled = false;
        disclosure.style.removeProperty('overflow');
        if (!open) summary.focus();
      };
      if (end !== start && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        if (!open) {
          nextDetails.open = true;
          close.disabled = true;
        }
        disclosure.style.overflow = 'clip';
        resize = disclosure.animate([{ height: `${start}px` }, { height: `${end}px` }], {
          duration: 360,
          easing: 'cubic-bezier(.2, .7, .25, 1)',
        });
        resize.finished.then(finish, () => {});
      } else finish();
      if (open) list.focus({ preventScroll: true });
    }
    if (disclosureFocus) {
      (nextDetails.open ? list : summary).focus({ preventScroll: true });
    }
  }

  function compareWith(pair, updateUrl = false) {
    currentPair = pair;
    scoreAnimation = updateUrl && !matchMedia('(prefers-reduced-motion: reduce)').matches
      ? { start: performance.now(), count: 0, fade: 0, grow: 0 }
      : null;
    renderComparison();
    if (scoreAnimation) animateScore(scoreAnimation);
    card.classList.add('has-comparison');
    if (updateUrl) {
      const url = new URL(location.href);
      url.searchParams.set('mode', pair.first.mode);
      url.searchParams.set('r', pair.first.r);
      url.searchParams.set('compare', `${pair.second.mode}:${pair.second.r}`);
      url.hash = '';
      history.replaceState(history.state, '', url);
      reveal.focus({ preventScroll: true });
    }
    updateMetadata();
  }

  function paintComparisonAnimation() {
    const { count = 1, fade = 1, grow = 1 } = scoreAnimation ?? {};
    if (currentPair) {
      const number = comparison.querySelector('.compare-score-number');
      number.textContent = Math.floor(currentPair.rate * count);
      number.parentElement.style.opacity = .5 + .5 * count;
      comparison.querySelector('.compare-meter').style.setProperty('--match', `${currentPair.rate * count}%`);
    }
    const rank = comparison.querySelector('.compare-friend-rank');
    if (rank) rank.textContent = Math.floor(Number(rank.dataset.value) * count);
    comparison.style.setProperty('--compare-highlight-fade', fade);
    comparison.style.setProperty('--compare-friend-growth', grow);
  }

  function animateScore(animation) {
    const countDuration = 700;
    const fadeDuration = 270;
    const growDuration = 480;
    const phase = (elapsed, duration) => Math.max(0, Math.min(1, elapsed / duration));
    function update(now) {
      if (scoreAnimation !== animation) return;
      const elapsed = now - animation.start;
      animation.count = 1 - (1 - phase(elapsed, countDuration)) ** 3;
      animation.fade = phase(elapsed - countDuration, fadeDuration);
      animation.grow = 1 - (1 - phase(elapsed - countDuration - fadeDuration, growDuration)) ** 2;
      paintComparisonAnimation();
      if (animation.grow < 1) requestAnimationFrame(update);
      else scoreAnimation = null;
    }
    requestAnimationFrame(update);
  }

  function updateMetadata() {
    if (!currentPair) return;
    const { title, description, page, image } = SynestheComparison.metadata(shareOrigin, currentPair, english ? 'en' : 'ja');
    const tags = { ogTitle: title, twTitle: title, ogDesc: description, twDesc: description, ogUrl: page, ogImage: image, twImage: image };
    originalMetadata ??= Object.fromEntries(Object.keys(tags).map(id => [
      id, document.getElementById(id)?.getAttribute('content') ?? '',
    ]));
    setMetadata(tags);
    return true;
  }

  function setMetadata(tags) {
    for (const [id, content] of Object.entries(tags)) {
      document.getElementById(id)?.setAttribute('content', content);
    }
  }

  function resetComparison(form) {
    currentPair = null;
    scoreAnimation = null;
    card.classList.remove('has-comparison');
    const link = form.querySelector('input[type="url"]');
    link.value = '';
    link.dispatchEvent(new Event('input'));
    form.querySelector('[data-nickname="1"]').value = '';
    nicknames[1] = '';
    const url = new URL(location.href);
    url.searchParams.delete('compare');
    if (url.hash === '#submit') url.hash = '';
    history.replaceState(history.state, '', url);
    const image = document.querySelector('.share-card-preview img')?.src;
    const reopened = shared && originalMetadata?.ogTitle === SynestheComparison.metadata(shareOrigin, linkedPair, english ? 'en' : 'ja').title;
    setMetadata({
      ...originalMetadata, ogUrl: url.href,
      ...(image ? { ogImage: image, twImage: image } : {}),
      ...(reopened ? { ogTitle: document.title, twTitle: document.title, ogDesc: strings.previewDescription, twDesc: strings.previewDescription } : {}),
    });
    originalMetadata = null;
    renderComparison();
    link.focus();
  }

  function formMarkup(id) {
    return `<form novalidate>
      <label class="compare-field-heading" for="${id}">${headingIcon(
        '<path d="m10 13 4-4m-5 6-2 2a3 3 0 0 1-4-4l4-4a3 3 0 0 1 4 0m2 0 2-2a3 3 0 0 1 4 4l-4 4a3 3 0 0 1-4 0" transform="translate(1 1)"/>',
      )}${strings.link}</label>
      <div class="compare-fields">
        <input id="${id}" type="url" inputmode="url" placeholder="https://…" aria-describedby="${id}-error" spellcheck="false">
        <button type="submit" class="btn-x-share compare-submit">${strings.compare}</button>
      </div>
      <p id="${id}-error" class="compare-error" role="alert" hidden></p>
      <fieldset class="compare-nicknames">
        <legend class="compare-field-heading">${headingIcon(
          '<rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="8.5" cy="10" r="1.7"/>' +
          '<path d="M5.8 15.5a2.7 2.7 0 0 1 5.4 0M14 10h4m-4 4h4"/>',
        )}${strings.nickname}<span>${strings.optional}</span></legend>
        <div class="compare-nickname-fields">
          ${defaultNames.map((name, index) => `<input type="text" data-nickname="${index}" maxlength="12"
            autocomplete="off" placeholder="${name}" aria-label="${english ? `${strings.nickname} (${name})` : `${name}の${strings.nickname}`}">`).join('')}
        </div>
      </fieldset>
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
    for (const input of form.querySelectorAll('[data-nickname]')) {
      input.addEventListener('input', () => {
        nicknames[input.dataset.nickname] = input.value;
        updateNicknames();
      });
    }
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
      const pair = compare(own, other);
      if (!pair.rows.length) {
        error.textContent = strings.empty;
        error.hidden = false;
        field.setAttribute('aria-invalid', 'true');
        field.focus();
        return;
      }
      clearError();
      compareWith(pair, true);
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
      ${cardHeading('compare', strings.title, `<p class="result-card-heading-note">${strings.previewDescription.replace('でも、', 'でも、<wbr>').replace('感じる色は', '感じる色は<wbr>')}</p>`, 'compare-card-title')}
      ${formMarkup('compare-card-url')}
      <div class="compare-reveal" id="compare-results" tabindex="-1">
        <div class="compare-reveal-inner">
          <div class="compare-content"></div>
          <span class="compare-preview-lock" aria-hidden="true"><svg viewBox="0 0 24 24" fill="currentColor" focusable="false"><path fill-rule="evenodd" d="M6.5 9V7a5.5 5.5 0 0 1 11 0v2h.5a3 3 0 0 1 3 3v6.5a3 3 0 0 1-3 3H6a3 3 0 0 1-3-3V12a3 3 0 0 1 3-3h.5Zm2.5 0h6V7a3 3 0 1 0-6 0v2Zm4.25 6.65a1.75 1.75 0 1 0-2.5 0V18h2.5v-2.35Z"/></svg></span>
        </div>
      </div>
      <button type="button" class="btn-send-friend compare-again"><span>${strings.compareAgain}</span></button>`;
    reveal = card.querySelector('#compare-results');
    comparison = card.querySelector('.compare-content');
    const form = card.querySelector('form');
    const compareButton = form.querySelector('button');
    compareButton.setAttribute('aria-controls', reveal.id);
    bindForm(form);
    card.querySelector('.compare-again').addEventListener('click', () => resetComparison(form));
    if (shared) compareWith(linkedPair);
    else renderComparison();
  }

  if (shared) document.documentElement.classList.add('result-compare-shared');
  window.mountResultCompareCard = mountCard;
  window.updateResultComparisonMeta = updateMetadata;
  mountCard();
  window.addEventListener('result-votes-ready', () => { if (card) renderComparison(); });
})();
