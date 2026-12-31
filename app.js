/* GSU Connect design review. Plain JS, no framework, no build step. */
(function () {
  'use strict';

  const state = {
    screens: [],
    byP: new Map(),
    statuses: {},
    statusRows: {},
    statusNames: {},
    chapters: [],
    chapterByNum: new Map(),
    motion: null,
    downloads: [],
    links: null,
    theme: 'dark',
    stageWidth: '375',
    lastP: 0,
    chapterFilter: 'all',
  };

  const $ = (sel, root) => (root || document).querySelector(sel);
  const el = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (n) => Number(n).toLocaleString('en-US');
  const fmtSize = (n) => {
    if (!n) return '—';
    if (n >= 1048576) return (n / 1048576).toFixed(n >= 10485760 ? 0 : 1) + ' MB';
    if (n >= 1024) return Math.round(n / 1024) + ' KB';
    return n + ' B';
  };

  const STATUS_LABEL = { approved: 'Done and approved', waiting: 'Done, waiting for approval', not_done: 'Not done yet' };
  const STATUS_SHORT = { approved: 'Approved', waiting: 'Waiting', not_done: 'Not done' };
  const TIER_LABEL = { expressive: 'Expressive', standard: 'Standard', soft: 'Soft (Anonymous)', quiet: 'Quiet', still: 'Still (safety)' };

  function statusOf(p) { return state.statusRows[String(p)] || { status: 'not_done', note: 'No status row found.' }; }

  function counts(list) {
    const c = { approved: 0, waiting: 0, not_done: 0, total: list.length };
    list.forEach((s) => { c[statusOf(s.p).status] = (c[statusOf(s.p).status] || 0) + 1; });
    return c;
  }

  function chapterScreens(chNum) { return state.screens.filter((s) => s.chapter === chNum).sort((a, b) => a.p - b.p); }

  function designThumb(p, variant) {
    const s = state.byP.get(p);
    const path = s && s.assets.design[variant];
    if (!path) return '';
    return `<img src="${esc(path)}" alt="" loading="lazy" width="44" height="84">`;
  }

  function themeDesignFor(p) {
    const s = state.byP.get(p);
    const variant = state.theme === 'dark' ? '320-dark' : '320';
    return s && s.assets.design[variant] ? s.assets.design[variant] : (s && s.assets.design['320']);
  }

  function badge(status) {
    return `<span class="badge ${esc(status)}">${esc(STATUS_SHORT[status] || status)}</span>`;
  }

  function statusChips(active, countsObj, base) {
    const items = [
      ['approved', 'Done and approved'],
      ['waiting', 'Done, waiting for approval'],
      ['not_done', 'Not done yet'],
    ];
    return `<div class="chips" role="group" aria-label="Status filter">
      <a class="chip ${active === 'all' ? 'active' : ''}" href="${base}">All <b>${num(countsObj.total)}</b></a>
      ${items.map(([id, label]) => `<a class="chip ${active === id ? 'active' : ''}" href="${base}${base.includes('?') ? '&' : '?'}${id === 'approved' ? '' : ''}">${esc(label)} <b>${num(countsObj[id] || 0)}</b></a>`).join('')}
    </div>`;
  }

  function screenCard(s) {
    const st = statusOf(s.p).status;
    return `<a class="card screen-card" href="#/screen/${s.p}">
      ${designThumb(s.p, state.theme === 'dark' ? '320-dark' : '320')}
      <span class="t">
        <strong>${esc(s.name)}</strong>
        <small>#${esc(s.p)} · ${esc(s.id)}</small>
        ${badge(st)}
      </span>
    </a>`;
  }

  function screenRow(s, showNote) {
    const row = statusOf(s.p);
    return `<a class="card screen-row" href="#/screen/${s.p}">
      <span class="p">${esc(s.p)}</span>
      ${designThumb(s.p, state.theme === 'dark' ? '320-dark' : '320')}
      <span class="t">
        <strong>${esc(s.name)}</strong>
        <small>${esc(s.id)} · Chapter ${esc(s.chapter)}</small>
        ${showNote && row.note ? `<span class="note">${esc(row.note)}</span>` : ''}
      </span>
      ${badge(row.status)}
    </a>`;
  }

  /* ---------- Views ---------- */

  function viewOverview() {
    const c = counts(state.screens);
    const chapterCards = state.chapters.map((ch) => {
      const list = chapterScreens(ch.num);
      const cc = counts(list);
      return `<a class="card chapter-card" href="#/chapter/${ch.num}">
        <span class="num">CHAPTER ${esc(ch.num)}</span>
        <h3>${esc(ch.title)}</h3>
        <span class="meta">${num(cc.total)} screens</span>
        <div class="bar" aria-hidden="true">
          <i class="approved" style="width:${cc.total ? (cc.approved / cc.total) * 100 : 0}%"></i>
          <i class="waiting" style="width:${cc.total ? (cc.waiting / cc.total) * 100 : 0}%"></i>
          <i class="not_done" style="width:${cc.total ? (cc.not_done / cc.total) * 100 : 0}%"></i>
        </div>
        <div class="mini-counts">
          <span>Approved <b>${num(cc.approved)}</b></span>
          <span>Waiting <b>${num(cc.waiting)}</b></span>
          <span>Not done <b>${num(cc.not_done)}</b></span>
        </div>
      </a>`;
    }).join('');

    return `<div class="page-head">
      <span class="eyebrow">GSU Connect · Design review</span>
      <h1>The Door Book design beside the real GSU Connect app</h1>
      <p class="lede">Every screen in The Door Book, with the GSU Connect app capture at 375 and 320, light and dark, and the six-panel sheet where it exists. Owner: Igwee.</p>
      <div class="row">
        <a class="btn primary" href="#/status/approved">Browse by status</a>
        <a class="btn" href="#/downloads">Downloads</a>
        <a class="btn" href="#/links">Links</a>
      </div>
    </div>
    <section class="stats" aria-label="Status counts">
      <div class="card stat"><b>${num(c.total)}</b><span>Screens in ${num(state.chapters.length)} chapters</span></div>
      <div class="card stat approved"><b>${num(c.approved)}</b><span>Done and approved</span></div>
      <div class="card stat waiting"><b>${num(c.waiting)}</b><span>Done, waiting for approval</span></div>
      <div class="card stat notdone"><b>${num(c.not_done)}</b><span>Not done yet</span></div>
      <div class="card stat"><b>${num(state.chapters.length)}</b><span>Chapters</span></div>
    </section>
    <section aria-label="Status groups">
      <div class="section-head"><h2>By status</h2><p>Counts come from data/status.json.</p></div>
      <div class="chips">
        <a class="chip" href="#/status/approved">Done and approved <b>${num(c.approved)}</b></a>
        <a class="chip" href="#/status/waiting">Done, waiting for approval <b>${num(c.waiting)}</b></a>
        <a class="chip" href="#/status/not_done">Not done yet <b>${num(c.not_done)}</b></a>
      </div>
    </section>
    <section aria-label="Chapters">
      <div class="section-head"><h2>Chapters</h2><p>${num(state.chapters.length)} chapters, ${num(c.total)} screens in order.</p></div>
      <div class="chapter-grid">${chapterCards}</div>
    </section>`;
  }

  function chapterQueryFilter(filter, paramName) {
    return filter && filter !== 'all' ? `?${paramName}=${filter}` : '';
  }

  function viewStatus(status) {
    if (!STATUS_LABEL[status]) status = 'approved';
    const c = counts(state.screens);
    const list = state.screens.filter((s) => statusOf(s.p).status === status);
    return `<div class="page-head">
      <div class="crumbs"><a href="#/">Overview</a> / <span>Status</span></div>
      <h1>${esc(STATUS_LABEL[status])}</h1>
      <p class="lede">${num(list.length)} screens in this group. Every count is computed from data/status.json.</p>
      <div class="chips" role="group" aria-label="Status groups">
        <a class="chip ${status === 'approved' ? 'active' : ''}" href="#/status/approved">Done and approved <b>${num(c.approved)}</b></a>
        <a class="chip ${status === 'waiting' ? 'active' : ''}" href="#/status/waiting">Done, waiting for approval <b>${num(c.waiting)}</b></a>
        <a class="chip ${status === 'not_done' ? 'active' : ''}" href="#/status/not_done">Not done yet <b>${num(c.not_done)}</b></a>
      </div>
    </div>
    <div class="row between" style="margin-bottom:12px">
      <p class="muted" style="color:var(--muted);font-size:13px">Showing ${num(list.length)} of ${num(c.total)} screens.</p>
      <label class="sr" for="statusChapter">Filter by chapter</label>
      <select id="statusChapter" aria-label="Filter by chapter">
        <option value="all">All chapters</option>
        ${state.chapters.map((ch) => `<option value="${esc(ch.num)}">${esc(ch.num)} · ${esc(ch.title)}</option>`).join('')}
      </select>
    </div>
    <div class="screen-grid" id="statusGrid">${list.map(screenCard).join('')}</div>`;
  }

  function viewChapter(chNum, filter) {
    const ch = state.chapterByNum.get(chNum);
    if (!ch) return `<div class="empty">Chapter not found. <a href="#/">Go to overview</a></div>`;
    if (!['approved', 'waiting', 'not_done', 'all'].includes(filter)) filter = 'all';
    const all = chapterScreens(chNum);
    const c = counts(all);
    const list = filter === 'all' ? all : all.filter((s) => statusOf(s.p).status === filter);
    const mc = state.motion && state.motion.chapters ? null : null;
    const chip = (id, label, count) => `<a class="chip ${filter === id ? 'active' : ''}" href="#/chapter/${chNum}${id === 'all' ? '' : '?status=' + id}">${esc(label)} <b>${num(count)}</b></a>`;
    return `<div class="page-head">
      <div class="crumbs"><a href="#/">Overview</a> / <span>Chapter ${esc(ch.num)}</span></div>
      <span class="eyebrow">Chapter ${esc(ch.num)} · ${esc(TIER_LABEL[ch.tier] || ch.tier)} tier</span>
      <h1>${esc(ch.title)}</h1>
      ${ch.blurb ? `<p class="lede">${esc(ch.blurb)}</p>` : ''}
      ${ch.signature ? `<p class="desc"><strong>Motion signature:</strong> ${esc(ch.signature)}</p>` : ''}
    </div>
    <section class="card pad" style="margin-bottom:16px">
      <div class="row between" style="margin-bottom:10px">
        <strong>${num(c.total)} screens</strong>
        <span class="meta-line">${esc(ch.id)}</span>
      </div>
      <div class="bar" aria-hidden="true" style="margin-bottom:12px">
        <i class="approved" style="width:${c.total ? (c.approved / c.total) * 100 : 0}%"></i>
        <i class="waiting" style="width:${c.total ? (c.waiting / c.total) * 100 : 0}%"></i>
        <i class="not_done" style="width:${c.total ? (c.not_done / c.total) * 100 : 0}%"></i>
      </div>
      <div class="chips">
        ${chip('all', 'All', c.total)}
        ${chip('approved', 'Done and approved', c.approved)}
        ${chip('waiting', 'Done, waiting for approval', c.waiting)}
        ${chip('not_done', 'Not done yet', c.not_done)}
      </div>
    </section>
    <div class="list" id="chapterList">
      ${list.length ? list.map((s) => screenRow(s, true)).join('') : `<div class="card empty">No screens match this filter.</div>`}
    </div>`;
  }

  function phoneBox(path, label, variant) {
    if (!path) return `<div class="phone missing" role="img" aria-label="No app capture for ${esc(label)}">No app capture for ${esc(label)}</div>`;
    return `<div class="phone"><img src="${esc(path)}" alt="${esc(label)}" ${variant === 'stage' ? '' : 'loading="lazy"'}></div>`;
  }

  function pairHtml(designPath, appPath, designLabel, appLabel, variant) {
    return `<div class="pair">
      <figure>
        <figcaption><span>The Door Book design</span><span>${esc(designLabel)}</span></figcaption>
        ${designPath ? phoneBox(designPath, 'Door Book design ' + designLabel, variant) : `<div class="phone missing">No design image</div>`}
      </figure>
      <figure>
        <figcaption><span>GSU Connect app</span><span>${esc(appLabel)}</span></figcaption>
        ${phoneBox(appPath, 'GSU Connect app ' + appLabel, variant)}
      </figure>
    </div>`;
  }

  function viewScreen(p) {
    const s = state.byP.get(Number(p));
    if (!s) return `<div class="empty">Screen not found. <a href="#/">Go to overview</a></div>`;
    const row = statusOf(s.p);
    const ch = state.chapterByNum.get(s.chapter) || { title: s.chapterTitle, num: s.chapter, tier: '', signature: '', rules: [] };
    const m = s.motion || {};
    const themeVariant = state.theme === 'dark' ? 'dark' : 'light';
    const appVariant = `${state.stageWidth}${state.theme === 'dark' ? '-dark' : ''}`;
    const designPath = s.assets.design[appVariant];
    const appPath = s.assets.app[appVariant];
    const allVariants = [
      ['375', 'light', '375 · light'],
      ['375', 'dark', '375 · dark'],
      ['320', 'light', '320 · light'],
      ['320', 'dark', '320 · dark'],
    ];
    const prev = s.p > 1 ? s.p - 1 : null;
    const next = s.p < state.lastP ? s.p + 1 : null;

    // Patterns
    const patterns = (m.patterns || []);
    const patternHtml = patterns.map((pid) => {
      const pat = state.motion.patterns[pid];
      const tr = (state.motion.transitions || []).find((t) => t.id === pid);
      if (!pat && !tr) return '';
      if (pat) {
        return `<details class="pattern">
          <summary>${esc(pat.name)} <span>${esc(pat.id)}${pat.values ? ' · ' + esc(pat.values) : ''}</span></summary>
          <div class="pbody">
            ${pat.where ? `<div><strong>Where:</strong> ${esc(pat.where)}</div>` : ''}
            ${pat.makes ? `<div><strong>What makes it ours:</strong> ${esc(pat.makes)}</div>` : ''}
            ${pat.timeline && pat.timeline.length ? `<ul>${pat.timeline.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : ''}
            ${pat.values ? `<div class="kv"><strong>Key values:</strong> ${esc(pat.values)}</div>` : ''}
            ${pat.reduced ? `<div class="red"><strong>Reduced-motion twin:</strong> ${esc(pat.reduced)}</div>` : ''}
          </div>
        </details>`;
      }
      return `<details class="pattern">
        <summary>${esc(tr.id)} <span>page transition</span></summary>
        <div class="pbody">
          <div><strong>Enter:</strong> ${esc(tr.enter)}</div>
          <div><strong>Exit:</strong> ${esc(tr.exit)}</div>
          ${tr.use ? `<div><strong>Used for:</strong> ${esc(tr.use)}</div>` : ''}
        </div>
      </details>`;
    }).join('');

    const enterTr = (state.motion.transitions || []).find((t) => t.id === m.enter);
    const exitTr = (state.motion.transitions || []).find((t) => t.id === m.exit);

    const chapterRules = (ch.rules || []).map((r) => `<li>${esc(r)}</li>`).join('');
    const notes = (s.notes || []).map((n) => `<li>${esc(n)}</li>`).join('');
    const motionNotes = (m.notes || []).map((n) => `<li>${esc(n)}</li>`).join('');

    return `<div class="page-head">
      <div class="crumbs"><a href="#/">Overview</a> / <a href="#/chapter/${esc(s.chapter)}">Chapter ${esc(s.chapter)} · ${esc(s.chapterTitle)}</a> / <span>Row ${esc(s.p)}</span></div>
      <div class="row between">
        <div class="row">
          <h1>${esc(s.name)}</h1>
          ${badge(row.status)}
        </div>
        <span class="meta-line">Row ${esc(s.p)} · ${esc(s.id)}</span>
      </div>
      ${s.state ? `<p class="desc"><strong>State:</strong> ${esc(s.state)}</p>` : ''}
      <p class="desc">${esc(s.desc || '')}</p>
      <p class="motion-line"><strong>Status note:</strong> ${esc(row.note || '')}</p>
    </div>
    <div class="screen-layout">
      <div class="screen-main">
        <section class="card stage tap-target" id="stage" aria-label="Design beside the app">
          <div class="stage-top">
            <div class="row" role="group" aria-label="Capture width">
              <button class="btn small" type="button" data-width="375" aria-pressed="${state.stageWidth === '375'}">375</button>
              <button class="btn small" type="button" data-width="320" aria-pressed="${state.stageWidth === '320'}">320</button>
            </div>
            <div class="row">
              <button class="btn small" type="button" id="prevScreen" ${prev ? '' : 'disabled'}>← Prev</button>
              <button class="btn small" type="button" id="nextScreen" ${next ? '' : 'disabled'}>Next →</button>
            </div>
          </div>
          ${pairHtml(designPath, appPath, `${state.stageWidth} · ${themeVariant}`, `${state.stageWidth} · ${themeVariant}`, 'stage')}
          <div class="stage-foot">
            <span class="swipe-hint">Swipe left or right, or use the arrow keys, to move between screens.</span>
            <span class="swipe-hint">Captures follow the site theme.</span>
          </div>
        </section>

        <section>
          <div class="section-head"><h2>All widths and themes</h2><p>Design beside app at 375 and 320, light and dark.</p></div>
          <div class="allpairs">
            ${allVariants.map(([w, t, label]) => {
              const key = `${w}${t === 'dark' ? '-dark' : ''}`;
              const active = state.stageWidth === w && state.theme === t;
              return `<button type="button" class="card allpair" data-w="${w}" data-t="${t}" aria-pressed="${active}">
                <span class="lab"><span>${esc(label)}</span><span>${active ? 'Showing' : 'Show'}</span></span>
                ${pairHtml(s.assets.design[key], s.assets.app[key], label, label, 'mini')}
              </button>`;
            }).join('')}
          </div>
        </section>

        <section class="card sheet-box">
          <div class="section-head" style="margin-top:0"><h2>Six-panel sheet</h2><p>${s.assets.sheet ? 'Design and four app captures in one strip.' : 'No six-panel sheet for this row.'}</p></div>
          ${s.assets.sheet ? `<a href="${esc(s.assets.sheet)}" target="_blank" rel="noopener"><img src="${esc(s.assets.sheet)}" alt="Six-panel sheet for ${esc(s.name)}, row ${esc(s.p)}" loading="lazy"></a>` : `<div class="empty">${s.capture.fresh ? 'This row has no sheet.' : 'no app capture yet'}</div>`}
        </section>
      </div>

      <aside class="screen-side">
        <section class="card motion-block" aria-label="Motion">
          <div class="row between">
            <h2>Motion</h2>
            <span class="chip">${esc(TIER_LABEL[m.tier] || m.tier || '—')} tier</span>
          </div>
          <div class="${m.wired ? 'wired' : 'notwired'}">
            <strong>${m.wired ? 'Wired in the app.' : 'Not wired yet.'}</strong> ${esc(m.wiredNote || '')}
          </div>
          ${ch.signature ? `<p class="motion-line"><strong>Chapter signature:</strong> ${esc(ch.signature)}</p>` : ''}
          ${chapterRules ? `<details class="pattern"><summary>Chapter motion rules <span>${esc(ch.rules.length)} rules</span></summary><div class="pbody"><ul>${chapterRules}</ul></div></details>` : ''}
          <div>
            <h3 style="margin-bottom:6px">What moves</h3>
            ${motionNotes ? `<ul class="motion-notes">${motionNotes}</ul>` : `<p class="motion-line">No motion notes in the motion pack for this screen.</p>`}
          </div>
          <div class="trans-grid">
            ${m.enter ? `<div class="trans"><b>Enter · ${esc(m.enter)}</b>${enterTr ? ` — ${esc(enterTr.enter)}` : ''}</div>` : ''}
            ${m.exit && m.exit !== '—' ? `<div class="trans"><b>Exit · ${esc(m.exit)}</b>${exitTr ? ` — ${esc(exitTr.exit)}` : ''}</div>` : ''}
          </div>
          <div>
            <h3 style="margin-bottom:6px">Patterns on this screen</h3>
            <div class="stack" style="gap:6px">
              ${patternHtml || `<p class="motion-line">No patterns listed in the motion pack.</p>`}
            </div>
          </div>
          <p class="motion-line"><strong>Source:</strong> docs/motion/${esc(ch.motionDoc ? ch.motionDoc.replace('docs/motion/', '') : '')} and screen-motion.json. Text is copied from the motion pack.</p>
        </section>

        ${notes ? `<section class="card pad"><h2 style="font-size:16px;margin-bottom:8px">Door Book notes</h2><ul class="notes">${notes}</ul></section>` : ''}

        <section class="card pad">
          <div class="row between">
            <a class="btn small" href="#/screen/${prev || s.p}" ${prev ? '' : 'aria-disabled="true"'}>← Row ${prev || s.p}</a>
            <a class="btn small" href="#/chapter/${esc(s.chapter)}">Chapter ${esc(s.chapter)}</a>
            <a class="btn small" href="#/screen/${next || s.p}" ${next ? '' : 'aria-disabled="true"'}>Row ${next || s.p} →</a>
          </div>
        </section>
      </aside>
    </div>`;
  }

  function normalizeWords(q) {
    return String(q || '').toLowerCase().trim().split(/\s+/).filter(Boolean);
  }

  function searchScreens(q) {
    const words = normalizeWords(q);
    if (!words.length) return [];
    return state.screens.filter((s) => {
      const text = [s.name, s.id, s.chapterTitle, s.chapter, s.desc, s.state].join(' ').toLowerCase();
      return words.every((w) => text.includes(w));
    });
  }

  function viewSearch(q) {
    const words = normalizeWords(q);
    const list = searchScreens(q);
    return `<div class="page-head">
      <div class="crumbs"><a href="#/">Overview</a> / <span>Search</span></div>
      <h1>Search</h1>
      <p class="lede">Search over screen names, ids, chapter titles and description words.</p>
      <p class="motion-line"><strong>${esc(q || '')}</strong> — ${num(list.length)} screen${list.length === 1 ? '' : 's'} found.</p>
    </div>
    ${words.length ? (list.length ? `<div class="screen-grid">${list.map(screenCard).join('')}</div>` : `<div class="card empty">No screens match “${esc(q)}”. Try a name, an id or a chapter title.</div>`) : `<div class="card empty">Type in the search box to find a screen.</div>`}`;
  }

  function viewDownloads() {
    const items = state.downloads.map((d) => {
      const size = fmtSize(d.size);
      const link = d.in_git
        ? `<a class="btn primary" href="${esc(d.file)}" download>Download <span aria-hidden="true">↓</span></a>`
        : `<span class="chip" title="Not stored in git">Not in git</span>`;
      return `<div class="card dl">
        <div class="t">
          <h3>${esc(d.name)}</h3>
          <p>${esc(d.note)}</p>
          <span class="sz">${esc(size)}${d.too_big ? ' · <span class="too-big">Too big for GitHub (over 100 MB file limit), so it is kept out of git. Build it with tools/build.py --zips.</span>' : ''}</span>
        </div>
        ${link}
      </div>`;
    }).join('');
    return `<div class="page-head">
      <div class="crumbs"><a href="#/">Overview</a> / <span>Downloads</span></div>
      <h1>Downloads</h1>
      <p class="lede">The motion pack, The Door Book materials, the Design against the app PDF, and one zip with everything this site shows. Sizes are read from data/downloads.json.</p>
    </div>
    <div class="dl-list">${items}</div>
    <div class="callout" style="margin-top:16px"><strong>Everything zip:</strong> it holds the Door Book designs, the GSU Connect app captures, the six-panel sheets and the Design against the app PDF. If it is over GitHub's 100 MB file limit it is not stored in git; the size above is the real zip size.</div>`;
  }

  function viewLinks() {
    const links = state.links && state.links.links ? state.links.links : [];
    const groups = [];
    links.forEach((l) => {
      let g = groups.find((x) => x.name === l.group);
      if (!g) { g = { name: l.group, items: [] }; groups.push(g); }
      g.items.push(l);
    });
    const html = groups.map((g) => `<section class="link-group">
      <div class="section-head" style="margin-top:8px"><h2>${esc(g.name)}</h2></div>
      <div class="link-list">
        ${g.items.map((l) => `<a class="card link-card" href="${esc(l.url)}" target="_blank" rel="noopener">
          <strong>${esc(l.label)}</strong>
          <span>${esc(l.url)}</span>
          ${l.note ? `<small>${esc(l.note)}</small>` : ''}
          <small>HTTP ${esc(l.status || '—')}</small>
        </a>`).join('')}
      </div>
    </section>`).join('');
    return `<div class="page-head">
      <div class="crumbs"><a href="#/">Overview</a> / <span>Links</span></div>
      <h1>Links</h1>
      <p class="lede">Every link that matters, checked for HTTP 200. Links that failed are not listed.</p>
    </div>
    ${html}
    ${state.links && state.links.missingDriveNote ? `<div class="callout"><strong>Missing link:</strong> ${esc(state.links.missingDriveNote)}</div>` : ''}`;
  }

  /* ---------- Router ---------- */

  function parseHash() {
    let h = location.hash.replace(/^#/, '');
    if (!h || h === '/') h = '/';
    const qi = h.indexOf('?');
    const path = qi >= 0 ? h.slice(0, qi) : h;
    const params = new URLSearchParams(qi >= 0 ? h.slice(qi + 1) : '');
    return { path, params };
  }

  function render() {
    const main = el('main');
    const { path, params } = parseHash();
    const parts = path.split('/').filter(Boolean);
    let html = '';
    if (parts.length === 0) {
      html = viewOverview();
    } else if (parts[0] === 'status') {
      html = viewStatus(parts[1] || 'approved');
    } else if (parts[0] === 'chapter') {
      html = viewChapter(parts[1], params.get('status') || 'all');
    } else if (parts[0] === 'screen') {
      html = viewScreen(parts[1]);
    } else if (parts[0] === 'search') {
      const q = params.get('q') || '';
      html = viewSearch(q);
    } else if (parts[0] === 'downloads') {
      html = viewDownloads();
    } else if (parts[0] === 'links') {
      html = viewLinks();
    } else {
      html = `<div class="card empty">Page not found. <a href="#/">Go to overview</a></div>`;
    }
    main.innerHTML = html;
    bindView(parts, params);
    window.scrollTo(0, 0);
  }

  function bindView(parts, params) {
    // Chapter / status filters
    const statusChapter = el('statusChapter');
    if (statusChapter) {
      statusChapter.addEventListener('change', () => {
        if (statusChapter.value === 'all') { render(); return; }
        location.hash = `#/chapter/${statusChapter.value}?status=${parts[1] || 'all'}`;
      });
      if (params.get('chapter')) statusChapter.value = params.get('chapter');
    }
    const chapterList = el('chapterList');
    if (chapterList && parts[0] === 'chapter') {
      // chapter filter is in the chips as links
    }
    // Screen stage controls
    const stage = el('stage');
    if (stage && parts[0] === 'screen') {
      const p = Number(parts[1]);
      stage.querySelectorAll('[data-width]').forEach((b) => {
        b.addEventListener('click', () => { state.stageWidth = b.dataset.width; render(); });
      });
      document.querySelectorAll('.allpair').forEach((b) => {
        b.addEventListener('click', () => {
          state.stageWidth = b.dataset.w;
          setTheme(b.dataset.t);
          render();
        });
      });
      const prev = el('prevScreen'), next = el('nextScreen');
      if (prev) prev.addEventListener('click', () => { if (p > 1) location.hash = `#/screen/${p - 1}`; });
      if (next) next.addEventListener('click', () => { if (p < state.lastP) location.hash = `#/screen/${p + 1}`; });
      // Swipe
      let sx = 0, sy = 0, tracking = false;
      stage.addEventListener('touchstart', (e) => {
        if (e.touches.length !== 1) return;
        sx = e.touches[0].clientX; sy = e.touches[0].clientY; tracking = true;
      }, { passive: true });
      stage.addEventListener('touchend', (e) => {
        if (!tracking) return;
        tracking = false;
        const t = e.changedTouches[0];
        const dx = t.clientX - sx, dy = t.clientY - sy;
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          if (dx < 0 && p < state.lastP) location.hash = `#/screen/${p + 1}`;
          if (dx > 0 && p > 1) location.hash = `#/screen/${p - 1}`;
        }
      }, { passive: true });
    }
    // Search input sync
    const qInput = el('q');
    if (qInput) {
      qInput.value = parts[0] === 'search' ? (params.get('q') || '') : '';
    }
  }

  /* ---------- Theme ---------- */

  function setTheme(theme) {
    state.theme = theme === 'light' ? 'light' : 'dark';
    document.documentElement.dataset.theme = state.theme;
    try { localStorage.setItem('gsu-design-theme', state.theme); } catch (e) {}
    const btn = el('theme');
    if (btn) {
      btn.textContent = state.theme === 'dark' ? 'Light' : 'Dark';
      btn.setAttribute('aria-label', state.theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    }
  }

  function initTheme() {
    let saved = null;
    try { saved = localStorage.getItem('gsu-design-theme'); } catch (e) {}
    // Dark first. Only an explicit saved choice switches it.
    setTheme(saved === 'light' ? 'light' : 'dark');
  }

  /* ---------- Data load ---------- */

  async function getJson(path) {
    const res = await fetch(path, { cache: 'no-cache' });
    if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
    return res.json();
  }

  async function boot() {
    initTheme();
    try {
      const [screens, status, chapters, motion, downloads, links] = await Promise.all([
        getJson('data/screens.json'),
        getJson('data/status.json'),
        getJson('data/chapters.json'),
        getJson('data/motion.json'),
        getJson('data/downloads.json'),
        getJson('data/links.json'),
      ]);
      state.screens = screens;
      state.lastP = screens.reduce((m, s) => Math.max(m, s.p), 0);
      screens.forEach((s) => state.byP.set(s.p, s));
      state.statusRows = status.rows || {};
      (status.statuses || []).forEach((s) => { state.statusNames[s.id] = s.name; });
      state.chapters = (chapters.chapters || []).slice().sort((a, b) => a.num.localeCompare(b.num));
      state.chapters.forEach((c) => state.chapterByNum.set(c.num, c));
      state.motion = motion;
      state.downloads = downloads.downloads || [];
      state.links = links;
    } catch (err) {
      el('main').innerHTML = `<div class="card empty">Could not load the data files. Run the site through a local HTTP server. <br><small>${esc(err.message)}</small></div>`;
      return;
    }

    const qInput = el('q');
    el('searchForm').addEventListener('submit', (e) => {
      e.preventDefault();
      const q = qInput.value.trim();
      location.hash = `#/search?q=${encodeURIComponent(q)}`;
    });
    let searchTimer;
    qInput.addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => {
        const q = qInput.value.trim();
        if (q) {
          history.replaceState(null, '', `#/search?q=${encodeURIComponent(q)}`);
          render();
        } else if (parseHash().path.startsWith('/search')) {
          history.replaceState(null, '', '#/');
          render();
        }
      }, 160);
    });
    el('theme').addEventListener('click', () => {
      setTheme(state.theme === 'dark' ? 'light' : 'dark');
      render();
    });
    window.addEventListener('hashchange', render);
    window.addEventListener('keydown', (e) => {
      if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;
      const { path } = parseHash();
      const m = path.match(/^\/screen\/(\d+)$/);
      if (!m) return;
      const p = Number(m[1]);
      if (e.key === 'ArrowLeft' && p > 1) location.hash = `#/screen/${p - 1}`;
      if (e.key === 'ArrowRight' && p < state.lastP) location.hash = `#/screen/${p + 1}`;
    });
    render();
  }

  document.addEventListener('DOMContentLoaded', boot);
})();
