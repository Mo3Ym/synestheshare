(() => {
  // Set to false to restore the result pages without the comparison entry point.
  const enabled = false;
  if (!enabled) return;

  const english = document.documentElement.lang === 'en';
  const strings = english ? {
    title: 'Compare colors with a friend', back: 'Back to results', link: 'Friend’s result link',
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
    title: '友達と色を比べる', back: '結果に戻る', link: '友達の結果リンク',
    compare: '比べる', invalid: 'SynestheShareの結果リンクを入力してください。', wrongTheme: '同じテーマの結果リンクを入力してください。',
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
  if (!/[0-9A-C]/.test(ownAnswer) || typeof window.HTMLDialogElement?.prototype.showModal !== 'function') return;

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
    return `<span class="type-palette-dot compare-orb"${isBright(color) ? ' data-bright="1"' : ''} style="background-color:${color};color:${textColorFor(color)}" aria-hidden="true">${itemLabel(item, true)}</span>`;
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
  let card, dialog, input, comparison, shareStatus, manualCopy, shareButton, trigger, friend, matchRate;

  function renderComparison(keepDetails = false) {
    const rows = letters.filter(item => colorMap[item] && friend.colors[item]).map(item => {
      const first = colorMap[item], second = friend.colors[item];
      return { item, first, second, same: first === second, firstVote: voteShare(item, first), secondVote: voteShare(item, second) };
    });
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
    comparison.hidden = false;
    shareStatus.textContent = '';
    manualCopy.hidden = true;
    renderComparison();
  }

  function formMarkup(id) {
    return `<form novalidate>
      <label for="${id}">${strings.link}</label>
      <div class="compare-fields">
        <input id="${id}" type="url" inputmode="url" placeholder="https://…" aria-describedby="${id}-error" spellcheck="false">
        <button type="submit" class="compare-primary">${strings.compare}</button>
      </div>
      <p id="${id}-error" class="compare-error" role="alert" hidden></p>
    </form>`;
  }

  function bindForm(form, onCompare) {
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
      onCompare(other, field.value, event.submitter || form.querySelector('button'));
    });
  }

  function mountCard() {
    const wrap = document.querySelector('#shareOuter > .content-wrap');
    if (!wrap) return;
    if (!card) {
      card = document.createElement('section');
      card.className = 'card';
      card.id = 'result-compare-card';
      card.setAttribute('aria-labelledby', 'compare-card-title');
      card.innerHTML = `<h2 class="section-title has-heading-icon" id="compare-card-title">${cardHeading('compare', strings.title)}</h2>${formMarkup('compare-card-url')}`;
      card.querySelector('button').setAttribute('aria-haspopup', 'dialog');
      bindForm(card.querySelector('form'), (other, value, button) => {
        if (!dialog) createDialog();
        input.value = value;
        input.dispatchEvent(new Event('input'));
        compareWith(other);
        open(button);
      });
    }
    if (card.parentElement !== wrap) wrap.append(card);
  }

  function createDialog() {
    dialog = document.createElement('dialog');
    dialog.id = 'result-compare';
    dialog.setAttribute('aria-labelledby', 'compare-title');
    dialog.innerHTML = `
      <div class="compare-dialog-layout">
        <header><h2 id="compare-title">${strings.title}</h2><button type="button" class="compare-back">${strings.back}</button></header>
        <div class="compare-scroll">
          ${formMarkup('compare-friend-url')}
          <div class="compare-content" hidden></div>
          <button type="button" class="compare-primary compare-send" hidden>${strings.send}</button>
          <p class="compare-share-status" role="status"></p>
          <input class="compare-manual-copy" readonly aria-label="${strings.copyLabel}" hidden>
        </div>
      </div>`;
    document.body.append(dialog);
    input = dialog.querySelector('#compare-friend-url');
    comparison = dialog.querySelector('.compare-content');
    shareStatus = dialog.querySelector('.compare-share-status');
    manualCopy = dialog.querySelector('.compare-manual-copy');
    shareButton = dialog.querySelector('.compare-send');
    dialog.querySelector('.compare-back').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => {
      document.documentElement.classList.remove('result-compare-open');
      (trigger?.isConnected ? trigger : card?.querySelector('button'))?.focus({ preventScroll: true });
    });
    bindForm(dialog.querySelector('form'), compareWith);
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
  }

  function open(button) {
    if (!dialog) createDialog();
    if (dialog.open) return;
    trigger = button;
    dialog.showModal();
    document.documentElement.classList.add('result-compare-open');
    dialog.querySelector('.compare-back').focus({ preventScroll: true });
  }

  window.mountResultCompareCard = mountCard;
  mountCard();
  window.addEventListener('result-votes-ready', () => { if (dialog?.open && friend) renderComparison(true); });
  if (shared) {
    createDialog();
    input.value = resultLink(linkedResult.mode, linkedResult.answer).href;
    compareWith(linkedResult);
    open();
  }
})();
