// 99 есім — static PWA. Деректер: data/names.json, сақтау: localStorage (тек осы құрылғыда).

const $ = (s, el = document) => el.querySelector(s);
const app = $('#app');
const STORE_KEY = 'asma.v1';

let DATA = null;
const byId = new Map();

// ---------- storage ----------
const store = (() => {
  let s;
  try { s = JSON.parse(localStorage.getItem(STORE_KEY)) || {}; } catch { s = {}; }
  s.fav ??= []; s.log ??= {}; s.total ??= {};
  const save = () => localStorage.setItem(STORE_KEY, JSON.stringify(s));
  return {
    get: () => s,
    isFav: id => s.fav.includes(id),
    toggleFav(id) {
      s.fav = s.fav.includes(id) ? s.fav.filter(x => x !== id) : [...s.fav, id];
      save(); return s.fav.includes(id);
    },
    count(day, key) { return s.log[day]?.[key] || 0; },
    setCount(day, key, v) {
      (s.log[day] ??= {})[key] = v;
      save();
    },
    addTotal(key, d) { s.total[key] = (s.total[key] || 0) + d; save(); },
    flag(k, v) { if (v === undefined) return s[k]; s[k] = v; save(); },
  };
})();

const pad = n => String(n).padStart(2, '0');
const dayKey = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
// кітаптағы санағыштың кілті `${id}:${i}`, өз санағышыңыздікі `${id}:u${мақсат}`
const ckey = (id, i) => byId.get(id)?.counters?.[i]?.key ?? `${id}:${i}`;

function nameDoneOn(n, day) {
  return n.counters.some((c, i) => store.count(day, ckey(n.id, i)) >= c.target);
}
function streak(n) {
  const d = new Date();
  if (!nameDoneOn(n, dayKey(d))) d.setDate(d.getDate() - 1); // бүгін әлі орындалмаса — кешеден санаймыз
  let k = 0;
  while (nameDoneOn(n, dayKey(d))) { k++; d.setDate(d.getDate() - 1); }
  return k;
}

// ---------- search ----------
const FOLD = { 'ә':'а','ғ':'г','қ':'к','ң':'н','ө':'о','ұ':'у','ү':'у','һ':'х','і':'и','ы':'и','й':'и','ё':'е','э':'е' };
const fold = s => (s || '').toLowerCase()
  .replace(/[ً-ٰٟۖ-ۭـ]/g, '') // араб харакаттары
  .replace(/[ғқңөұүһіәёыйэ]/g, ch => FOLD[ch])
  .replace(/[«»"'’.,;:!?()\-–—]/g, ' ')
  .replace(/\s+/g, ' ').trim();

function indexName(n) {
  n._name = fold([n.tr, n.ar, (n.rom || '').normalize('NFD').replace(/[\u0300-\u036f\u02bf\u02be\u02bc\u2018\u2019]/g, ''), n.tr.replace(/^(әл|ар|ас|аз|ад|ан|ат|аш|әр|әс|әз|әд|ән|әт|әш|зул|мәликул|малик)-/i, '')].join(' '));
  n._meaning = fold(n.meaning);
  n._virt = n.virtues.map(v => fold(v.text));
  n._cats = fold(n.cats.map(c => DATA.catById.get(c)?.title || '').join(' '));
}

function search(q) {
  const terms = fold(q).split(' ').filter(Boolean);
  if (!terms.length) return DATA.names.map(n => ({ n, score: 0 }));
  const out = [];
  for (const n of DATA.names) {
    let score = 0, ok = true, hit = null;
    for (const t of terms) {
      let s = 0;
      if (n._name.includes(t)) s += 10;
      if (n._meaning.includes(t)) s += 5;
      if (n._cats.includes(t)) s += 4;
      const vi = n._virt.findIndex(v => v.includes(t));
      if (vi >= 0) { s += 2; hit ??= vi; }
      if (!s) { ok = false; break; }
      score += s;
    }
    if (ok) out.push({ n, score, hit });
  }
  return out.sort((a, b) => b.score - a.score || a.n.order - b.n.order);
}

const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;' }[c]));

function highlight(text, q) {
  const terms = fold(q).split(' ').filter(t => t.length > 1);
  if (!terms.length) return esc(text);
  // Сәйкестікті бүктелген мәтін бойынша іздеп, түпнұсқадағы орнын белгілейміз (fold әріп санын өзгертпейді, тек тыныс белгілерін бос орынға айналдырады)
  const low = text.toLowerCase().replace(/[ғқңөұүһіәёыйэ]/g, ch => FOLD[ch]);
  const marks = [];
  for (const t of terms) {
    let i = 0;
    while ((i = low.indexOf(t, i)) >= 0) { marks.push([i, i + t.length]); i += t.length; }
  }
  if (!marks.length) return esc(text);
  marks.sort((a, b) => a[0] - b[0]);
  let res = '', pos = 0;
  for (const [a, b] of marks) {
    if (a < pos) continue;
    res += esc(text.slice(pos, a)) + '<mark>' + esc(text.slice(a, b)) + '</mark>';
    pos = b;
  }
  return res + esc(text.slice(pos));
}

function snippet(text, q, len = 110) {
  const t = fold(q).split(' ')[0] || '';
  const low = text.toLowerCase().replace(/[ғқңөұүһіәёыйэ]/g, ch => FOLD[ch]);
  const i = Math.max(0, low.indexOf(t) - 40);
  const s = (i > 0 ? '…' : '') + text.slice(i, i + len) + (i + len < text.length ? '…' : '');
  return highlight(s, q);
}

// ---------- feedback (діріл / дыбыс) ----------
const hapticEl = $('#haptic');
function haptic(strong = false) {
  if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
  if (navigator.vibrate) { navigator.vibrate(strong ? [120, 80, 120, 80, 260] : 12); return; }
  // iOS Safari: switch-ті басу жеңіл haptic береді
  const n = strong ? 3 : 1;
  for (let i = 0; i < n; i++) setTimeout(() => hapticEl?.click(), i * 140);
}
let actx;
function chime() {
  try {
    actx ??= new (window.AudioContext || window.webkitAudioContext)();
    const t = actx.currentTime;
    [660, 880, 1320].forEach((f, i) => {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0, t + i * .12);
      g.gain.linearRampToValueAtTime(.18, t + i * .12 + .02);
      g.gain.exponentialRampToValueAtTime(.001, t + i * .12 + .6);
      o.connect(g).connect(actx.destination); o.start(t + i * .12); o.stop(t + i * .12 + .65);
    });
  } catch {}
}
function toast(msg) {
  let el = $('.toast');
  if (!el) { el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); document.body.append(el); }
  el.textContent = msg; el.classList.add('show');
  clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.remove('show'), 2200);
}

// ---------- views ----------
const ICON = {
  star: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/></svg>',
  search: '<svg class="s-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
  back: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg>',
  minus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg>',
  reset: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12a8 8 0 1 0 2.4-5.7M4 4v4h4"/></svg>',
  share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M8 7l4-4 4 4"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/></svg>',
  phone: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="6" y="2.5" width="12" height="19" rx="3"/><path d="M12 8v6M9.5 11.5L12 14l2.5-2.5"/></svg>',
  s8: '<svg viewBox="0 0 40 40" aria-hidden="true"><use href="#star8"/></svg>',
};

function starBtn(n) {
  const on = store.isFav(n.id);
  return `<button class="star" data-star="${n.id}" aria-pressed="${on}" aria-label="${on ? 'Таңдаулылардан алу' : 'Таңдаулыға қосу'}">${ICON.star}</button>`;
}

// ---------- Навигация жолағы (iOS) ----------
const nav = $('#navbar');
let navObserver = null;
const THEME_BTN = `<button class="round-btn theme-btn" data-theme-toggle type="button" aria-label="Тақырып">
  <svg class="i-sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6l1.4 1.4M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4L6 18M18 6l1.4-1.4"/></svg>
  <svg class="i-moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>
  <svg class="i-auto" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17a8.5 8.5 0 0 0 0-17z" fill="currentColor" stroke="none"/></svg>
</button>`;
function setNav({ title = '', back = false, right = '', watch = null } = {}) {
  nav.innerHTML = `<div class="nav-l">${back ? `<button class="nav-back" data-back aria-label="Артқа">${ICON.back}<span>Артқа</span></button>` : ''}</div>
    <div class="nav-t">${esc(title)}</div><div class="nav-r">${right}</div>`;
  nav.classList.remove('show-title');
  navObserver?.disconnect();
  const el = watch && $(watch, app);
  if (el && 'IntersectionObserver' in window) {
    navObserver = new IntersectionObserver(([e]) => nav.classList.toggle('show-title', !e.isIntersecting && e.boundingClientRect.top < 80),
      { rootMargin: '-56px 0px 0px 0px' });
    navObserver.observe(el);
  } else if (title) nav.classList.add('show-title');
}
function largeTitle(text, actions = '') {
  return `<div class="lt-row"><h1 class="large-title">${esc(text)}</h1>${actions ? `<div class="lt-actions">${actions}</div>` : ''}</div>`;
}

// ---------- Есім жолы (тығыз тізім) ----------
const arSize = ar => ar.length > 16 ? 11 : ar.length > 11 ? 14 : ar.length > 8 ? 17 : 20;
function row(n, q, hit, tcat) {
  const today = dayKey();
  const th = tcat ? n.times.find(t => t.cat === tcat) : null;
  const done = nameDoneOn(n, today);
  const st = streak(n);
  const snip = q && hit != null ? `<span class="nrow-snip">${snippet(n.virtues[hit].text, q)}</span>`
    : th ? `<span class="nrow-snip"><span class="tpill">${DATA.catById.get(th.cat).icon} ${th.item}-қасиет</span> ${snippet(n.virtues[th.item - 1].text, th.phrase, 120)}</span>` : '';
  return `<a class="nrow" href="#/name/${n.id}">
    <span class="nrow-tile"><span lang="ar" style="font-size:${arSize(n.ar)}px">${esc(n.ar)}</span></span>
    <span class="nrow-mid">
      <span class="nrow-top"><b>${highlight(n.tr, q)}</b>${done ? '<i class="ok">✓</i>' : ''}${st > 1 ? `<i class="fire">${st} күн</i>` : ''}</span>
      <span class="nrow-sub"><span class="rom-i">${esc(n.rom)}</span> · ${highlight(n.meaning, q)}</span>
      ${snip}
    </span>
    <span class="nrow-end"><small>${n.order}</small>${starBtn(n)}</span>
  </a>`;
}
function listGroup(rows) { return `<div class="lgroup">${rows}</div>`; }

// ---------- Stories (таңдаулылар) ----------
function storyProgress(n) {
  const i = selCounter(n.id), c = n.counters[i];
  return Math.min(1, store.count(dayKey(), c.key) / c.target);
}
function storiesHTML() {
  const favs = store.get().fav.map(id => byId.get(id)).filter(Boolean);
  const short = n => n.say.replace(/^Я, /, '');
  const items = favs.map(n => {
    const p = storyProgress(n), done = p >= 1 || nameDoneOn(n, dayKey());
    return `<a class="story ${done ? 'done' : ''}" href="#/name/${n.id}" style="--p:${Math.round((done ? 1 : p) * 360)}deg">
      <span class="story-ring"><span class="story-in" lang="ar" style="font-size:${Math.min(arSize(n.ar), 17)}px">${esc(n.ar)}</span></span>
      <span class="story-tr">${esc(short(n))}</span></a>`;
  }).join('');
  return `<div class="stories">
    <a class="story add" href="#/fav"><span class="story-ring"><span class="story-in">${favs.length ? '▶' : '＋'}</span></span><span class="story-tr">${favs.length ? 'Жоспар' : 'Қосу'}</span></a>
    ${items || '<p class="stories-hint">Есімнің жанындағы ☆ белгісін басып, күнделікті зікіріңізді осында жинаңыз.</p>'}
  </div>`;
}

function card(n, q, hit, i, tcat) {
  const today = dayKey();
  const th = tcat ? n.times.find(t => t.cat === tcat) : null;
  const done = nameDoneOn(n, today);
  const st = streak(n);
  const snip = q && hit != null ? `<div class="snip">${snippet(n.virtues[hit].text, q)}</div>`
    : th ? `<div class="snip"><span class="tpill">${DATA.catById.get(th.cat).icon} ${th.item}-қасиет</span> ${snippet(n.virtues[th.item - 1].text, th.phrase, 130)}</div>` : '';
  const meta = (done || st > 1) ? `<div class="meta">${done ? '<span class="pill done">✓ бүгін</span>' : ''}${st > 1 ? `<span class="pill streak">${st} күн</span>` : ''}</div>` : '';
  return `<a class="ncard" href="#/name/${n.id}" style="--i:${i}">
    <div class="top">
      <span class="badge">${ICON.s8}<span>${n.order}</span></span>
      ${starBtn(n)}
    </div>
    <div class="ar" lang="ar" style="view-transition-name:ar-${n.id}">${esc(n.ar)}</div>
    <div class="tr">${highlight(n.tr, q)}</div>
    <div class="meaning">${highlight(n.meaning, q)}</div>
    ${snip}${meta}
  </a>`;
}

function installBanner() {
  if (isStandalone() || store.flag('installDismissed')) return '';
  return `<div class="install" id="installBanner"><span class="ico">${ICON.phone}</span><span>Басты экранға қосып, қосымша ретінде қолданыңыз. <a href="#/about/install">Қалай?</a></span><button class="x" data-dismiss-install aria-label="Жабу">✕</button></div>`;
}

function todayTotals() {
  const log = store.get().log[dayKey()] || {};
  return Object.values(log).reduce((a, b) => a + b, 0);
}

function emptyState(title, text) {
  return `<div class="empty"><svg class="big" viewBox="0 0 40 40" aria-hidden="true"><use href="#star8"/></svg><p class="t">${title}</p><p>${text}</p></div>`;
}

function viewList(params) {
  const q = params.get('q') || '';
  const cat = params.get('c') || '';
  let res = search(q);
  if (cat) res = res.filter(r => r.n.cats.includes(cat));
  const counts = new Map();
  for (const r of search(q)) for (const c of r.n.cats) counts.set(c, (counts.get(c) || 0) + 1);
  const total = todayTotals();
  const favN = store.get().fav.length;
  const searching = !!(q || cat);
  const isTime = DATA.catById.get(cat)?.group === 'time';

  app.innerHTML = `<div class="view">
    ${largeTitle('99 есім', `${THEME_BTN}<a href="#/about" class="round-btn" aria-label="Кітап туралы"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5M12 8h.01"/></svg></a>`)}
    <div class="lt-sub"><span>${hijriText()}</span><span>· Бүгін <b>${total}</b> зікір</span></div>
    ${searching ? '' : storiesHTML()}
    <div class="search-wrap">
      <div class="search">
        ${ICON.search}
        <input id="q" type="search" inputmode="search" autocomplete="off" enterkeyhint="search" placeholder="Іздеу: ризық, кешірім, шипа…" value="${esc(q)}" aria-label="Іздеу">
        ${q ? '<button class="s-clear" data-clear aria-label="Тазалау">✕</button>' : ''}
      </div>
      <div class="chips" role="toolbar" aria-label="Категориялар">
        <button class="chip" data-cat="" aria-pressed="${!cat}">Барлығы</button>
        ${DATA.categories.filter(c => !c.group && counts.get(c.id)).map(c =>
          `<button class="chip" data-cat="${c.id}" aria-pressed="${cat === c.id}">${c.icon} ${esc(c.title)}<span class="n">${counts.get(c.id)}</span></button>`).join('')}
      </div>
      <div class="chips chips-time" role="toolbar" aria-label="Оқылу уақыты">
        <span class="chips-label">Қашан</span>
        ${DATA.categories.filter(c => c.group === 'time' && counts.get(c.id)).map(c =>
          `<button class="chip chip-time" data-cat="${c.id}" aria-pressed="${cat === c.id}">${c.icon} ${esc(c.title)}<span class="n">${counts.get(c.id)}</span></button>`).join('')}
      </div>
    </div>
    ${searching ? '' : `${dayNameHTML()}${installBanner()}${suggestHTML()}`}
    <div class="list-head">${searching ? `${res.length} есім табылды` : '99 есім'}</div>
    ${res.length ? listGroup(res.map(r => row(r.n, q, r.hit, isTime ? cat : null)).join('')) : emptyState('Ештеңе табылмады', 'Басқа сөзбен іздеп көріңіз.')}
    ${searching ? '' : introFolds()}
  </div>`;
  setNav({ title: '99 есім', watch: '.large-title' });
  const input = $('#q');
  input.addEventListener('input', () => {
    const p = new URLSearchParams(); if (input.value) p.set('q', input.value); if (cat) p.set('c', cat);
    history.replaceState(null, '', '#/' + (p.toString() ? '?' + p : ''));
    clearTimeout(viewList.t);
    viewList.t = setTimeout(() => {
      const pos = input.selectionStart;
      document.body.classList.add('no-anim');
      render();
      requestAnimationFrame(() => document.body.classList.remove('no-anim'));
      const i = $('#q'); i.focus({ preventScroll: true }); i.setSelectionRange(pos, pos);
    }, 140);
  });
  input.addEventListener('keydown', e => { if (e.key === 'Enter') input.blur(); });
}

function introFolds() {
  return `<div class="section-title">Кітаптан</div>
    ${DATA.intro.map(s => `<details class="fold"><summary>${esc(s.title)}</summary><div class="body">${s.html}</div></details>`).join('')}
    <details class="fold"><summary>Дереккөз</summary><div class="body">${bookCite()}</div></details>`;
}

function bookCite() {
  const b = DATA.book;
  return `<p class="book-cite">Барлық мәтін мына кітаптан алынды:<br><b>«${esc(b.title)}»</b>. Құрастырушы: ${esc(b.compiler)}. — ${esc(b.city)}, ${esc(b.year)}. — ${esc(b.pages)}. ${b.isbn ? 'ISBN ' + esc(b.isbn) + '.' : ''}</p>
  ${b.note ? `<p class="book-cite">${esc(b.note)}</p>` : ''}`;
}

function viewFav() {
  const favs = store.get().fav.map(id => byId.get(id)).filter(Boolean);
  const today = dayKey();
  const doneCount = favs.filter(n => nameDoneOn(n, today)).length;
  const best = favs.reduce((m, n) => Math.max(m, streak(n)), 0);
  const pct = favs.length ? Math.round(doneCount / favs.length * 100) : 0;
  app.innerHTML = `<div class="view">
    ${largeTitle('Зікірім', `<a class="round-btn" href="#/stats" aria-label="Статистика"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20V11M12 20V4M19 20v-7"/></svg></a>`)}
    <p class="lt-note">${favs.length ? (doneCount === favs.length ? 'Бүгінгі зікір толық орындалды. Мәшә Аллаһ!' : 'Бүгінгі мақсаттарыңыз') : 'Таңдаулы есімдер осында жиналады'}</p>
    ${favs.length ? storiesHTML() : ''}
    <div class="stats3">
      <div><b>${todayTotals()}</b><span>бүгінгі зікір</span></div>
      <div><b>${doneCount}/${favs.length}</b><span>орындалды</span></div>
      <div><b>${best}</b><span>күн қатарынан</span></div>
    </div>
    ${favs.length ? `<div class="progress-line"><i style="width:${pct}%"></i></div>` : ''}
    ${planHTML()}
    ${setsSectionHTML()}
    <div class="section-title">Күнтізбе</div>
    <section class="block cal-block">${calendarHTML()}</section>
    <div class="list-head">Таңдаулы есімдер</div>
    ${favs.length ? listGroup(favs.map(n => row(n, '')).join('')) :
      emptyState('Әзірге таңдаулы есім жоқ', 'Есімнің жанындағы ☆ белгісін басып, күнделікті зікіріңізге қосыңыз.')}
  </div>`;
  setNav({ title: 'Зікірім', watch: '.large-title' });
}


// ---------- Күнтізбе (GitHub сияқты жылу картасы) ----------
const MONTHS = ['Қаңтар', 'Ақпан', 'Наурыз', 'Сәуір', 'Мамыр', 'Маусым', 'Шілде', 'Тамыз', 'Қыркүйек', 'Қазан', 'Қараша', 'Желтоқсан'];
const WDAYS = ['Дс', 'Сс', 'Ср', 'Бс', 'Жм', 'Сб', 'Жс'];
const calState = { off: 0 }; // 0 = осы ай, -1 = өткен ай …

const dayTotal = (day, id) => {
  const log = store.get().log[day] || {};
  let t = 0;
  for (const [k, v] of Object.entries(log)) if (id == null || k.startsWith(id + ':')) t += v;
  return t;
};
const anyDoneOn = day => DATA.names.some(n => nameDoneOn(n, day));
const doneNamesOn = day => DATA.names.filter(n => nameDoneOn(n, day));

// жалпы қатар: кез келген есімнің мақсаты орындалған күндер
function streaks(isDone) {
  const days = Object.keys(store.get().log).filter(isDone).sort();
  let best = 0, run = 0, prev = null;
  for (const d of days) {
    const t = new Date(d + 'T00:00');
    run = prev && (t - prev) / 864e5 === 1 ? run + 1 : 1;
    best = Math.max(best, run); prev = t;
  }
  const d = new Date();
  if (!isDone(dayKey(d))) d.setDate(d.getDate() - 1);
  let cur = 0;
  while (isDone(dayKey(d))) { cur++; d.setDate(d.getDate() - 1); }
  return { cur, best: Math.max(best, cur) };
}

/* opts: { id?: есім id (тек сол есім) } */
function calendarHTML(opts = {}) {
  const now = new Date();
  const base = new Date(now.getFullYear(), now.getMonth() + calState.off, 1);
  const y = base.getFullYear(), m = base.getMonth();
  const daysIn = new Date(y, m + 1, 0).getDate();
  const lead = (base.getDay() + 6) % 7; // дүйсенбіден бастаймыз
  const today = dayKey();
  const n = opts.id != null ? byId.get(opts.id) : null;

  const cells = [];
  let monthTotal = 0, monthDone = 0, max = 0;
  const vals = [];
  for (let d = 1; d <= daysIn; d++) {
    const key = `${y}-${pad(m + 1)}-${pad(d)}`;
    const v = dayTotal(key, opts.id);
    const done = n ? nameDoneOn(n, key) : anyDoneOn(key);
    vals.push({ d, key, v, done });
    monthTotal += v; if (done) monthDone++; max = Math.max(max, v);
  }
  for (let i = 0; i < lead; i++) cells.push('<span class="cal-cell pad" aria-hidden="true"></span>');
  for (const { d, key, v, done } of vals) {
    let lvl = 0;
    if (v > 0) {
      if (n) { // бір есім: мақсатқа қатысты
        const tgt = Math.min(...n.counters.map(c => c.target));
        lvl = done ? 4 : Math.max(1, Math.min(3, Math.ceil(v / tgt * 3)));
      } else lvl = Math.max(1, Math.ceil(v / Math.max(max, 1) * 4));
    }
    const future = key > today;
    const title = `${d} ${MONTHS[m].toLowerCase()}: ${v} зікір${done ? ' · ✓ мақсат орындалды' : ''}`;
    cells.push(`<button class="cal-cell l${lvl}${done ? ' done' : ''}${key === today ? ' today' : ''}${future ? ' future' : ''}" data-day="${key}" ${opts.id != null ? `data-cal-id="${opts.id}"` : ''} title="${title}" aria-label="${title}" style="--i:${d}"><span>${d}</span></button>`);
  }
  const st = n ? streaks(day => nameDoneOn(n, day)) : streaks(anyDoneOn);
  return `<div class="cal" data-cal-root ${opts.id != null ? `data-cal-id="${opts.id}"` : ''}>
    <div class="cal-head">
      <button class="cal-nav" data-cal="-1" aria-label="Алдыңғы ай">‹</button>
      <div class="cal-title"><b>${MONTHS[m]}</b> ${y}</div>
      <button class="cal-nav" data-cal="1" aria-label="Келесі ай" ${calState.off >= 0 ? 'disabled' : ''}>›</button>
    </div>
    <div class="cal-grid" role="grid">
      ${WDAYS.map(w => `<span class="cal-wd">${w}</span>`).join('')}
      ${cells.join('')}
    </div>
    <div class="cal-foot">
      <div class="cal-legend"><span>Аз</span><i class="cal-cell l0"></i><i class="cal-cell l1"></i><i class="cal-cell l2"></i><i class="cal-cell l3"></i><i class="cal-cell l4"></i><span>Көп</span><i class="cal-cell l4 done sw"></i><span>мақсат</span></div>
    </div>
    <div class="cal-stats">
      <div><b>${st.cur}</b><span>қазіргі қатар</span></div>
      <div><b>${st.best}</b><span>ең ұзақ қатар</span></div>
      <div><b>${monthDone}</b><span>күн орындалды</span></div>
      <div><b>${monthTotal}</b><span>айдағы зікір</span></div>
    </div>
    <p class="cal-detail" aria-live="polite"></p>
  </div>`;
}

function calDetail(root, key, id) {
  const [yy, mm, dd] = key.split('-').map(Number);
  const label = `${dd} ${MONTHS[mm - 1].toLowerCase()}`;
  const el = $('.cal-detail', root);
  root.querySelectorAll('.cal-cell.sel').forEach(c => c.classList.remove('sel'));
  $(`[data-day="${key}"]`, root)?.classList.add('sel');
  if (id != null) {
    const n = byId.get(id);
    const parts = n.counters.map((c, i) => `${store.count(key, ckey(id, i))}/${c.target}`);
    el.innerHTML = `<b>${label}:</b> ${parts.join(' · ')}${nameDoneOn(n, key) ? ' ✓' : ''}`;
  } else {
    const names = doneNamesOn(key);
    const tot = dayTotal(key);
    el.innerHTML = tot ? `<b>${label}:</b> ${tot} зікір${names.length ? ` · ✓ ${names.map(n => `<a href="#/name/${n.id}">${esc(n.tr)}</a>`).join(', ')}` : ''}` : `<b>${label}:</b> зікір жоқ`;
  }
}


// ---------- Оқылу уақыты ----------
function timeSummary(n) {
  const ids = [...new Set(n.times.map(t => t.cat))];
  if (!ids.length) return '';
  return `<div class="when-hero"><span class="when-label">Оқылу уақыты</span>${ids.map(id => {
    const k = DATA.catById.get(id);
    return `<a class="tpill big" href="#/?c=${id}">${k.icon} ${esc(k.title)}</a>`;
  }).join('')}</div>`;
}
function timeTags(n, item) {
  const ids = [...new Set(n.times.filter(t => t.item === item).map(t => t.cat))];
  return ids.length ? `<span class="when">${ids.map(id => { const k = DATA.catById.get(id); return `<span class="tpill">${k.icon} ${esc(k.title)}</span>`; }).join('')}</span>` : '';
}
function markTimes(n, item, text) {
  const ph = [...new Set(n.times.filter(t => t.item === item).map(t => t.phrase))].sort((a, b) => b.length - a.length);
  let out = esc(text);
  for (const p of ph) out = out.split(esc(p)).join(`<span class="hl-time">${esc(p)}</span>`);
  return out;
}

// таңдалған санағыш (есім бойынша)
const selCounter = id => Math.min(store.flag('sel')?.[id] ?? 0, byId.get(id).counters.length - 1);
function setSel(id, i) { const s = { ...(store.flag('sel') || {}) }; s[id] = i; store.flag('sel', s); }

function viewName(id) {
  const n = byId.get(+id);
  if (!n) return viewList(new URLSearchParams());
  const usedNotes = [];
  const noteRef = txt => { let i = usedNotes.indexOf(txt); if (i < 0) { usedNotes.push(txt); i = usedNotes.length - 1; } return i + 1; };
  const virt = n.virtues.map((v, i) =>
    `<li id="v-${i + 1}">${timeTags(n, i + 1)}${markTimes(n, i + 1, v.text)}${(v.notes || []).map(t => { const k = noteRef(t); return `<sup><a href="#note-${k}" data-note>${k}</a></sup>`; }).join('')}</li>`).join('');
  const sel = selCounter(n.id);

  app.innerHTML = `<div class="view">
    <section class="d-hero">
      <svg class="orn" viewBox="0 0 40 40" aria-hidden="true"><use href="#star8"/></svg>
      <span class="num">№ ${n.order}</span>
      <div class="ar" lang="ar">${esc(n.ar)}</div>
      <div class="rom">${esc(n.rom)}</div>
      <div class="tr">${esc(n.tr)}</div>
      <p class="meaning">${esc(n.meaning)}</p>
      ${n.arNote ? `<p class="ar-note">※ ${esc(n.arNote)}</p>` : ''}
      ${timeSummary(n)}
      <div class="cats">${n.cats.filter(c => !DATA.catById.get(c)?.group).map(c => { const k = DATA.catById.get(c); return k ? `<a class="pill" href="#/?c=${c}">${k.icon} ${esc(k.title)}</a>` : ''; }).join('')}</div>
    </section>

    <section class="zikr" id="zikr" aria-label="Зікір санағышы">${zikrInner(n, sel)}</section>

    <section class="block note-block">
      <h2>${ICON.s8.replace('<svg', '<svg width="18" height="18"')} Жазбам <span class="note-saved"></span></h2>
      <textarea data-note-id="${n.id}" rows="3" placeholder="Осы есімге қатысты өз ойыңыз, дұғаңыз, ниетіңіз… (тек осы телефонда сақталады)">${esc(noteOf(n.id))}</textarea>
    </section>

    <section class="block cal-block" id="nameCal">${calendarHTML({ id: n.id })}</section>

    ${n.virtues.length ? `<section class="block">
      <h2>${ICON.s8.replace('<svg', '<svg width="18" height="18"')} Қасиеті</h2>
      <ol class="virtues">${virt}</ol>
      ${usedNotes.length ? `<ol class="notes">${usedNotes.map((t, i) => `<li id="note-${i + 1}">${esc(t)}</li>`).join('')}</ol>` : ''}
    </section>` : ''}
    <p class="src">Дереккөз: «${esc(DATA.book.title)}», ${esc(DATA.book.city)}, ${esc(DATA.book.year)}${n.pages ? ', ' + esc(n.pages) + '-бет' : ''}. <a href="#/about">Толығырақ</a></p>
  </div>`;
  setNav({ title: n.tr, back: true, watch: '.d-hero .tr',
    right: `<button class="nav-btn" data-share aria-label="Сурет ретінде бөлісу">${ICON.share}</button>${starBtn(n)}` });
}

const R = 46, C = 2 * Math.PI * R;
function counterLabel(n, c) {
  if (c.free || !c.items) return esc(c.label);
  const first = n.virtues[c.items[0] - 1]?.text || '';
  const short = first.length > 120 ? first.slice(0, 120).replace(/\s+\S*$/, '') + '…' : first;
  const tt = [...new Set(c.items.flatMap(i => n.times.filter(t => t.item === i).map(t => t.cat)))];
  const when = tt.length ? `<span class="when">${tt.map(id => { const k = DATA.catById.get(id); return `<span class="tpill">${k.icon} ${esc(k.title)}</span>`; }).join('')}</span>` : '';
  return `${when}<b>${c.items.map(i => `<a href="#v-${i}" data-jump="${i}" style="color:inherit">${i}-қасиет</a>`).join(', ')}:</b> ${esc(short)}`;
}

function zikrInner(n, i) {
  const day = dayKey();
  const c = n.counters[i];
  const v = store.count(day, ckey(n.id, i));
  const done = v >= c.target;
  const p = Math.min(1, v / c.target);
  const seg = n.counters.length > 1 ? `<div class="seg" role="tablist" aria-label="Зікір саны">${n.counters.map((cc, j) =>
    `<button role="tab" data-sel="${j}" aria-pressed="${j === i}" class="${store.count(day, ckey(n.id, j)) >= cc.target ? 'done' : ''}">${cc.target}</button>`).join('')}</div>` : '';
  return `
    <div class="zikr-head"><h2>Зікір</h2><span class="streak">${streak(n) ? `${streak(n)} күн қатарынан` : `${c.target} рет`}</span></div>
    ${seg}
    <p class="zikr-label">${counterLabel(n, c)}</p>
    <button class="tap" data-tap="${i}" aria-label="${esc(n.tr)}: зікірді санау, ${v} / ${c.target}">
      <svg class="ring" viewBox="0 0 100 100" aria-hidden="true">
        <circle class="track" cx="50" cy="50" r="${R}" fill="none" stroke-width="3.2"/>
        <circle class="prog" cx="50" cy="50" r="${R}" fill="none" stroke-width="3.2" stroke-linecap="round"
          stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - p)}"/>
      </svg>
      <span class="face">
        <svg class="orn8" viewBox="0 0 40 40" aria-hidden="true"><use href="#star8"/></svg>
        <span class="say">${esc(n.say)}<small>${esc(n.romSay)}</small></span>
        <span class="count">${v}</span>
        <span class="of">${done ? '✓ Мақсат орындалды' : `/ ${c.target}`}</span>
      </span>
    </button>
    <div class="zikr-actions">
      <button class="ibtn" data-minus="${i}" aria-label="Бір кем">${ICON.minus} 1</button>
      <button class="ibtn" data-reset="${i}">${ICON.reset} Қайта бастау</button>
      <button class="ibtn accent" data-open-tasbih aria-label="Толық экранды тәспих режимі">⛶ Тәспих</button>
    </div>
    <div class="zikr-actions small">
      <button class="linkbtn" data-addc>＋ Өз мақсатымды қосу</button>
      ${c.custom ? `<button class="linkbtn danger" data-delc="${c.target}">Осы санағышты өшіру</button>` : ''}
    </div>
    <div class="zikr-stats"><span>Барлығы: <b>${store.get().total[ckey(n.id, i)] || 0}</b></span><span>Бүгін: <b>${v}</b></span></div>`;
}

function refreshZikr(n, i) {
  const el = $('#zikr');
  const done = store.count(dayKey(), ckey(n.id, i)) >= n.counters[i].target;
  el.classList.toggle('done', done);
  el.innerHTML = zikrInner(n, i);
}

function refreshNameCal(n) { const el = $('#nameCal'); if (el) el.innerHTML = calendarHTML({ id: n.id }); }
function updateCounter(n, i) {
  const el = $('#zikr');
  const c = n.counters[i];
  const v = store.count(dayKey(), ckey(n.id, i));
  const done = v >= c.target;
  el.classList.toggle('done', done);
  $('.prog', el).setAttribute('stroke-dashoffset', C * (1 - Math.min(1, v / c.target)));
  const cnt = $('.count', el);
  cnt.textContent = v; cnt.classList.remove('bump'); void cnt.offsetWidth; cnt.classList.add('bump');
  $('.of', el).textContent = done ? '✓ Мақсат орындалды' : `/ ${c.target}`;
  $('.tap', el).setAttribute('aria-label', `${n.tr}: зікірді санау, ${v} / ${c.target}`);
  $('.zikr-stats', el).innerHTML = `<span>Барлығы: <b>${store.get().total[ckey(n.id, i)] || 0}</b></span><span>Бүгін: <b>${v}</b></span>`;
  $(`.seg [data-sel="${i}"]`, el)?.classList.toggle('done', done);
  clearTimeout(refreshNameCal.t); refreshNameCal.t = setTimeout(() => refreshNameCal(n), 250);
}

function ripple(btn, e) {
  const r = btn.getBoundingClientRect();
  const s = Math.max(r.width, r.height);
  const x = (e.clientX || r.left + r.width / 2) - r.left - s / 2;
  const y = (e.clientY || r.top + r.height / 2) - r.top - s / 2;
  const d = document.createElement('span');
  d.className = 'ripple';
  d.style.cssText = `width:${s}px;height:${s}px;left:${x}px;top:${y}px`;
  btn.append(d); setTimeout(() => d.remove(), 650);
}

function celebrate(el) {
  el.classList.remove('celebrate'); void el.offsetWidth; el.classList.add('celebrate');
  clearTimeout(celebrate.t); celebrate.t = setTimeout(() => el.classList.remove('celebrate'), 1100);
  const tap = $('.tap', el) || $('.ts-ring', el) || el;
  const colors = ['var(--gold)', 'var(--gold-2)', 'var(--emerald)', 'var(--emerald-2)'];
  for (let k = 0; k < 18; k++) {
    const s = document.createElement('span');
    s.className = 'spark';
    s.style.cssText = `--r:${k * 20 + Math.random() * 10}deg;--d:${120 + Math.random() * 50}px;background:${colors[k % 4]};animation-delay:${Math.random() * 80}ms`;
    tap.append(s); setTimeout(() => s.remove(), 1100);
  }
}

function viewAbout(sub) {
  app.innerHTML = `<div class="view">
    ${largeTitle('Кітап', THEME_BTN)}
    <div class="section-title">Басты экранға қосу</div>
    <details class="fold" id="install" ${sub === 'install' ? 'open' : ''}>
      <summary>Қосымша ретінде орнату</summary>
      <div class="body">
        ${isStandalone() ? '<p>✓ Қосымша басты экранға орнатылған.</p>' : ''}
        <p>Бұл сайтты телефонның басты экранына қосып, қосымша сияқты ашуға болады. Интернетсіз де жұмыс істейді, ал белгілеген жұлдызшаларыңыз бен зікір санағыштары осы телефонда сақталады.</p>
        ${deferredPrompt ? '<p><button class="btn primary" data-install>Орнату</button></p>' : ''}
        <p><b>iPhone (Safari):</b></p>
        <ol class="steps"><li>Төмендегі «Бөлісу» <span aria-hidden="true">⬆︎</span> батырмасын басыңыз.</li><li>«Басты экранға қосу» (Add to Home Screen) таңдаңыз.</li><li>«Қосу» батырмасын басыңыз.</li></ol>
        <p><b>Android (Chrome):</b></p>
        <ol class="steps"><li>Жоғарыдағы ⋮ мәзірін ашыңыз.</li><li>«Қосымшаны орнату» немесе «Басты экранға қосу» таңдаңыз.</li></ol>
      </div>
    </details>
    <div class="section-title">Кітаптан</div>
    ${DATA.intro.map(s => `<details class="fold"><summary>${esc(s.title)}</summary><div class="body">${s.html}</div></details>`).join('')}
    <div class="section-title">Дереккөз</div>
    <div class="block">${bookCite()}</div>
    <div class="section-title">Деректер</div>
    <div class="block" style="font-size:14px">
      <p style="margin-top:0;color:var(--ink-2)">Таңдаулылар мен зікір есебі тек осы құрылғыда сақталады. Ешқайда жіберілмейді.</p>
      <div class="data-btns">
        <button class="btn primary" data-export>⬇︎ Сақтық көшірме жасау</button>
        <button class="btn" data-import>⬆︎ Көшірмеден қалпына келтіру</button>
        <input type="file" id="importFile" accept="application/json,.json" hidden>
      </div>
      <p class="hint">Телефонды ауыстырғанда немесе браузер тазаланғанда деректер жоғалмауы үшін анда-санда көшірме жасап, файлды сақтап қойыңыз (мысалы, iCloud Drive-қа).</p>
      <button class="btn" data-wipe>Барлық есепті тазалау</button>
    </div>
  </div>`;
  setNav({ title: 'Кітап', watch: '.large-title' });
}

const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

// ---------- router ----------
function render() {
  const h = location.hash.slice(1) || '/';
  const [path, qs] = h.split('?');
  const params = new URLSearchParams(qs || '');
  const parts = path.split('/').filter(Boolean);
  let tab = 'all';
  if (parts[0] !== 'tasbih' && document.body.classList.contains('in-tasbih')) exitTasbih();
  if (parts[0] === 'tasbih') { viewTasbih(parts[1], params); tab = ''; }
  else if (parts[0] === 'learn') { viewLearn(); tab = 'learn'; }
  else if (parts[0] === 'set') { viewSet(parts[1]); tab = 'fav'; }
  else if (parts[0] === 'stats') { viewStats(); tab = 'fav'; }
  else if (parts[0] === 'name') { viewName(parts[1]); tab = ''; }
  else if (parts[0] === 'fav') { viewFav(); tab = 'fav'; }
  else if (parts[0] === 'about') { viewAbout(parts[1]); tab = 'about'; }
  else viewList(params);
  document.querySelectorAll('.tabbar a').forEach(a => a.classList.toggle('active', a.dataset.tab === tab));
}

let lastPath = '', lastHash = location.hash;
const scrollMem = new Map();
let skipVT = false;
const depthOf = path => path.startsWith('/tasbih') ? 2 : /^\/(name|set|stats)/.test(path) ? 1 : 0;
function navigate() {
  const hash = location.hash;
  const path = (hash.slice(1) || '/').split('?')[0];
  const samePage = path === lastPath;
  scrollMem.set(lastHash, scrollY);
  const dir = depthOf(path) > depthOf(lastPath) ? 'push' : depthOf(path) < depthOf(lastPath) ? 'pop' : 'tab';
  lastPath = path; lastHash = hash;
  if (!samePage) calState.off = 0;
  const target = dir === 'push' ? 0 : (scrollMem.get(hash) ?? 0);
  const go = () => { render(); if (!samePage) window.scrollTo({ top: target, behavior: 'instant' }); };
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (document.startViewTransition && !samePage && !reduce && !document.hidden && !skipVT) {
    root.classList.add('vt-' + dir);
    const t = document.startViewTransition(go);
    t.ready.catch(() => {});
    t.finished.finally(() => root.classList.remove('vt-push', 'vt-pop', 'vt-tab'));
  } else go();
  skipVT = false;
  if (dir === 'tab' && !samePage) haptic();
}
window.addEventListener('hashchange', navigate);
// белсенді бөлімді қайта басу — басына жылжиды (Instagram сияқты)
$('.tabbar').addEventListener('click', e => {
  const a = e.target.closest('a'); if (!a) return;
  const cur = (location.hash || '#/').split('?')[0];
  if (a.getAttribute('href') === cur || (a.getAttribute('href') === '#/' && cur === '#')) { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); }
});
window.addEventListener('scroll', () => nav.classList.toggle('scrolled', scrollY > 4), { passive: true });

// ---------- Санағышты басу: саусақ тиген сәтте (iOS-та click кешігеді/жұтылады) ----------
let lastTapDown = 0;
function countTap(n, t, e) {
  const day = dayKey();
  const i = +t.dataset.tap, c = n.counters[i], k = ckey(n.id, i);
  const v = store.count(day, k) + 1;
  store.setCount(day, k, v); store.addTotal(k, 1); recordPace();
  ripple(t, e);
  updateCounter(n, i);
  if (v === c.target) {
    haptic(true); chime(); celebrate($('#zikr'));
    $('.zikr-head .streak').textContent = `${streak(n)} күн қатарынан`;
    toast(`Мақсат орындалды: ${c.target} рет`); checkAchievements();
  } else haptic();
}
document.addEventListener('pointerdown', e => {
  if (!e.isPrimary || e.button > 0) return;
  const t = e.target.closest('[data-tap]');
  if (!t) return;
  const n = byId.get(+(location.hash.match(/name\/(\d+)/)?.[1]));
  if (!n) return;
  lastTapDown = Date.now();
  countTap(n, t, e);
});

// ---------- events ----------
document.addEventListener('click', e => {
  const t = e.target.closest('button, a[data-note], a[data-jump]');
  if (!t) return;
  if (t.dataset.star) {
    e.preventDefault(); e.stopPropagation();
    const id = +t.dataset.star;
    const on = store.toggleFav(id);
    t.setAttribute('aria-pressed', on);
    t.setAttribute('aria-label', on ? 'Таңдаулылардан алу' : 'Таңдаулыға қосу');
    t.classList.remove('pop'); void t.offsetWidth; if (on) t.classList.add('pop');
    haptic();
    toast(on ? 'Таңдаулыларға қосылды' : 'Таңдаулылардан алынды');
    if (location.hash.startsWith('#/fav')) setTimeout(render, 250);
    return;
  }
  if (t.dataset.jump) {
    e.preventDefault();
    const li = $('#v-' + t.dataset.jump);
    li?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    li?.classList.remove('flash'); void li?.offsetWidth; li?.classList.add('flash');
    return;
  }
  if (t.dataset.note !== undefined) {
    e.preventDefault();
    $(t.getAttribute('href'))?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  if (t.hasAttribute('data-back')) {
    if (history.length > 1) history.back(); else location.hash = '#/';
    return;
  }
  if (t.dataset.cat !== undefined) {
    const q = $('#q')?.value || '';
    const p = new URLSearchParams(); if (q) p.set('q', q); if (t.dataset.cat) p.set('c', t.dataset.cat);
    history.replaceState(null, '', '#/' + (p.toString() ? '?' + p : ''));
    const y = scrollY;
    document.body.classList.add('no-anim'); render();
    requestAnimationFrame(() => { document.body.classList.remove('no-anim'); window.scrollTo({ top: y, behavior: 'instant' }); });
    return;
  }
  if (t.hasAttribute('data-clear')) { history.replaceState(null, '', '#/'); render(); $('#q')?.focus(); return; }
  if (t.hasAttribute('data-dismiss-install')) {
    store.flag('installDismissed', true);
    const b = $('#installBanner'); b.style.transition = 'opacity .3s, transform .3s'; b.style.opacity = 0; b.style.transform = 'scale(.97)';
    setTimeout(() => b.remove(), 300); return;
  }
  if (t.hasAttribute('data-install')) { deferredPrompt?.prompt(); return; }
  if (t.hasAttribute('data-wipe')) {
    if (confirm('Барлық таңдаулылар мен зікір есебі өшіріледі. Жалғастырасыз ба?')) { localStorage.removeItem(STORE_KEY); location.reload(); }
    return;
  }
  if (t.dataset.cal !== undefined || t.dataset.day !== undefined) {
    const root = t.closest('[data-cal-root]');
    const id = root.dataset.calId != null ? +root.dataset.calId : undefined;
    if (t.dataset.day) { calDetail(root, t.dataset.day, id); haptic(); return; }
    calState.off = Math.min(0, calState.off + +t.dataset.cal);
    root.outerHTML = calendarHTML(id != null ? { id } : {});
    haptic(); return;
  }
  const n = byId.get(+(location.hash.match(/name\/(\d+)/)?.[1]));
  if (!n) return;
  const day = dayKey();
  if (t.dataset.sel !== undefined) {
    const i = +t.dataset.sel; setSel(n.id, i); haptic(); refreshZikr(n, i);
  } else if (t.dataset.tap !== undefined) {
    // саусақпен басқанда pointerdown санап қойған — click-ті қайталамаймыз (тек пернетақта үшін)
    if (Date.now() - lastTapDown < 700) return;
    countTap(n, t, e);
  } else if (t.dataset.minus !== undefined) {
    const i = +t.dataset.minus, k = ckey(n.id, i), v = store.count(day, k);
    if (v > 0) { store.setCount(day, k, v - 1); store.addTotal(k, -1); updateCounter(n, i); }
  } else if (t.dataset.reset !== undefined) {
    const i = +t.dataset.reset, k = ckey(n.id, i);
    store.setCount(day, k, 0); updateCounter(n, i);
  }
});

// ---------- Тақырып (жарық / түнгі / авто) ----------
const THEMES = ['auto', 'light', 'dark'];
const THEME_LABEL = { auto: 'Тақырып: жүйе бойынша', light: 'Жарық тақырып', dark: 'Түнгі тақырып' };
const darkMQ = matchMedia('(prefers-color-scheme: dark)');
const root = document.documentElement;

function applyTheme(pref) {
  root.dataset.themePref = pref;
  if (pref === 'auto') delete root.dataset.theme; else root.dataset.theme = pref;
  const dark = pref === 'dark' || (pref === 'auto' && darkMQ.matches);
  $('#themeColor')?.setAttribute('content', dark ? '#05070c' : '#eef2f5');
  document.querySelectorAll('[data-theme-toggle]').forEach(b => b.setAttribute('aria-label', THEME_LABEL[pref] + ' (ауыстыру)'));
}
applyTheme(root.dataset.themePref || 'auto');
darkMQ.addEventListener?.('change', () => applyTheme(root.dataset.themePref || 'auto'));

document.addEventListener('click', e => {
  const tb = e.target.closest('[data-theme-toggle]'); if (!tb) return;
  const cur = root.dataset.themePref || 'auto';
  const next = THEMES[(THEMES.indexOf(cur) + 1) % THEMES.length];
  try { localStorage.setItem('asma.theme', next); } catch {}
  haptic();
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (document.startViewTransition && !reduce && !document.hidden) {
    // батырмадан шеңбер болып жайылатын ауысу
    const r = tb.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const end = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    root.classList.add('theme-vt');
    const t = document.startViewTransition(() => applyTheme(next));
    t.ready.catch(() => {});
    t.ready.then(() => root.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${end}px at ${x}px ${y}px)`] },
      { duration: 650, easing: 'cubic-bezier(.22,1,.36,1)', pseudoElement: '::view-transition-new(root)' }));
    t.finished.finally(() => root.classList.remove('theme-vt'));
  } else {
    root.classList.add('theme-anim');
    applyTheme(next);
    setTimeout(() => root.classList.remove('theme-anim'), 500);
  }
  toast(THEME_LABEL[next]);
});


// =====================================================================
//  Қосымша мүмкіндіктер: өз санағышы, жазба, жоспар, еске салғыш,
//  тәспих режимі, жаттау, күннің есімі, сақтық көшірме, суретпен бөлісу
// =====================================================================

// ---------- Өз санағышы ----------
function syncCounters(n) {
  const custom = (store.flag('custom') || {})[n.id] || [];
  n.counters = [
    ...n.bookCounters,
    ...custom.map(t => ({ target: t, custom: true, label: 'Өз мақсатым (кітаптан тыс)', key: `${n.id}:u${t}` })),
  ];
}
function addCustomCounter(n, t) {
  const all = { ...(store.flag('custom') || {}) };
  const list = new Set(all[n.id] || []);
  list.add(t); all[n.id] = [...list].sort((a, b) => a - b);
  store.flag('custom', all); syncCounters(n);
  return n.counters.findIndex(c => c.custom && c.target === t);
}
function removeCustomCounter(n, t) {
  const all = { ...(store.flag('custom') || {}) };
  all[n.id] = (all[n.id] || []).filter(x => x !== t);
  if (!all[n.id].length) delete all[n.id];
  store.flag('custom', all); syncCounters(n);
}

// ---------- Жазба ----------
const noteOf = id => (store.flag('notes') || {})[id] || '';
function saveNote(id, text) {
  const all = { ...(store.flag('notes') || {}) };
  if (text.trim()) all[id] = text; else delete all[id];
  store.flag('notes', all);
}

// ---------- Бүгінгі жоспар ----------
const PLAN_ORDER = ['t_fajr', 't_salah', 't_juma', 't_night', 't_fast', 't_wudu', 't_start', 'any'];
const DEFAULT_TIMES = { t_fajr: '06:30', t_salah: '13:30', t_juma: '12:30', t_night: '22:00', t_fast: '19:00', t_wudu: '08:00', t_start: '09:00', any: '09:00' };
function counterTimes(n, c) {
  if (!c.items) return [];
  return [...new Set(c.items.flatMap(i => n.times.filter(t => t.item === i).map(t => t.cat)))];
}
function planGroups() {
  const favs = store.get().fav.map(id => byId.get(id)).filter(Boolean);
  const groups = new Map(PLAN_ORDER.map(k => [k, []]));
  for (const n of favs) {
    const i = selCounter(n.id), c = n.counters[i];
    const ts = counterTimes(n, c);
    const g = PLAN_ORDER.find(k => ts.includes(k)) || 'any';
    groups.get(g).push({ n, i, c });
  }
  return [...groups].filter(([, rows]) => rows.length);
}
const groupInfo = g => g === 'any' ? { icon: '', title: 'Кез келген уақытта' } : DATA.catById.get(g);

function planHTML() {
  const groups = planGroups();
  if (!groups.length) return '';
  const day = dayKey();
  const friday = new Date().getDay() === 5;
  return `<div class="section-title">Бүгінгі жоспар</div>
  <section class="plan">${groups.map(([g, rows]) => {
    const gi = groupInfo(g);
    const doneN = rows.filter(r => store.count(day, r.c.key) >= r.c.target).length;
    return `<div class="plan-group ${g === 't_juma' && !friday ? 'dim' : ''}">
      <div class="plan-head"><span>${gi.icon} ${esc(gi.title)}</span><span class="plan-count">${doneN}/${rows.length}${g === 't_juma' && !friday ? ' · жұма күні' : ''}</span></div>
      ${rows.map(({ n, i, c }) => {
        const v = store.count(day, c.key), done = v >= c.target;
        return `<div class="plan-row ${done ? 'done' : ''}">
          <a href="#/name/${n.id}" class="plan-main">
            <span class="plan-ar" lang="ar">${esc(n.ar)}</span>
            <span class="plan-txt"><b>${esc(n.tr)}</b><span class="plan-bar"><i style="width:${Math.min(100, v / c.target * 100)}%"></i></span></span>
            <span class="plan-num">${done ? '✓' : `${v}/${c.target}`}</span>
          </a>
          <button class="plan-go" data-tasbih="${n.id}" data-ci="${i}" aria-label="${esc(n.tr)}: тәспих режимі">▶</button>
        </div>`;
      }).join('')}
    </div>`;
  }).join('')}</section>
  ${reminderHTML(groups.map(([g]) => g))}`;
}

// ---------- Еске салғыш (.ics) ----------
function reminderHTML(groupIds) {
  const saved = store.flag('remind') || {};
  return `<details class="fold remind">
    <summary>Еске салғышты күнтізбеге қосу</summary>
    <div class="body">
      <p>Сайт өзі хабарлама жібере алмайды, бірақ жоспарыңызды телефонның күнтізбесіне қосуға болады — сонда телефон күн сайын еске салады. Уақытты өзіңізге ыңғайлы етіп қойыңыз (намаз уақыты қалаңызға байланысты).</p>
      <div class="remind-grid">${groupIds.map(g => {
        const gi = groupInfo(g);
        return `<label class="remind-row"><span>${gi.icon} ${esc(gi.title)}${g === 't_juma' ? ' <small>(жұма сайын)</small>' : ''}</span><input type="time" data-remind="${g}" value="${saved[g] || DEFAULT_TIMES[g]}"></label>`;
      }).join('')}</div>
      <button class="btn primary" data-ics>Күнтізбе файлын жүктеу</button>
      <p class="hint">iPhone-да файлды ашқанда «Барлығын қосу» (Add All) батырмасын басыңыз. Жоспар өзгерсе, файлды қайта жүктеңіз.</p>
    </div>
  </details>`;
}
function buildICS() {
  const groups = planGroups();
  const times = store.flag('remind') || {};
  const now = new Date();
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const esc_ = s => s.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
  const fold = line => { const out = []; let s = line; while (s.length > 70) { out.push(s.slice(0, 70)); s = ' ' + s.slice(70); } out.push(s); return out.join('\r\n'); };
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Asma Husna//KK', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:99 есім — зікір'];
  for (const [g, rows] of groups) {
    const gi = groupInfo(g);
    const [hh, mm] = (times[g] || DEFAULT_TIMES[g]).split(':');
    const start = new Date(now);
    if (g === 't_juma') { while (start.getDay() !== 5) start.setDate(start.getDate() + 1); }
    const ds = `${start.getFullYear()}${pad(start.getMonth() + 1)}${pad(start.getDate())}T${hh}${mm}00`;
    const desc = rows.map(({ n, c }) => `${n.say} — ${c.target} рет`).join('\n');
    lines.push('BEGIN:VEVENT', `UID:asma-${g}@asma-husna`, `DTSTAMP:${stamp}`, `DTSTART:${ds}`, 'DURATION:PT15M',
      g === 't_juma' ? 'RRULE:FREQ=WEEKLY;BYDAY=FR' : 'RRULE:FREQ=DAILY',
      fold(`SUMMARY:${esc_(`${gi.icon} Зікір: ${gi.title}`)}`), fold(`DESCRIPTION:${esc_(desc)}`),
      'BEGIN:VALARM', 'ACTION:DISPLAY', fold(`DESCRIPTION:${esc_(`Зікір уақыты: ${gi.title}`)}`), 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT');
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}
function downloadFile(name, content, type) {
  const blob = content instanceof Blob ? content : new Blob([content], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

// ---------- Тәспих режимі (толық экран) ----------
let wakeLock = null;
async function keepAwake(on) {
  try {
    if (on && 'wakeLock' in navigator) wakeLock = await navigator.wakeLock.request('screen');
    else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch { /* қолдамаса — ештеңе етпейміз */ }
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && document.body.classList.contains('in-tasbih')) keepAwake(true);
});

function nextInPlan(curId) {
  const day = dayKey();
  const rows = planGroups().flatMap(([, r]) => r);
  return rows.find(r => r.n.id !== curId && store.count(day, r.c.key) < r.c.target);
}

function viewTasbih(id, params) {
  const n = byId.get(+id);
  if (!n) { location.hash = '#/'; return; }
  let i = params.has('c') ? Math.min(+params.get('c'), n.counters.length - 1) : selCounter(n.id);
  const set = params.get('set') ? getSets().find(s => s.id === params.get('set')) : null;
  const step = +(params.get('step') || 0);
  if (set && set.items[step]) i = counterIndexFor(n, set.items[step].target);
  const goNextInSet = () => {
    if (!set) return;
    if (step < set.items.length - 1) { const it = set.items[step + 1]; exitTasbih(false); location.replace(`#/tasbih/${it.id}?set=${set.id}&step=${step + 1}`); }
  };
  document.body.classList.add('in-tasbih');
  keepAwake(true);
  // ---- таймер: бірінші басқанда басталады, мақсатқа жеткенде тоқтайды ----
  const timer = { start: 0, acc: 0, running: false, taps: 0 };
  const timerMs = () => timer.acc + (timer.running ? Date.now() - timer.start : 0);
  const fmtTime = ms => { const t = Math.floor(ms / 1000), h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s2 = t % 60; return (h ? h + ':' + pad(m) : m) + ':' + pad(s2); };
  const paceText = () => timer.taps > 1 ? `${(timerMs() / 1000 / timer.taps).toFixed(1)} с / рет` : 'Басқанда басталады';
  const lastTime = c => (store.flag('tstime') || {})[c.key];
  const tStart = () => { if (!timer.running) { timer.start = Date.now(); timer.running = true; } };
  const tStop = () => { if (timer.running) { timer.acc += Date.now() - timer.start; timer.running = false; } };
  const tReset = () => { timer.start = 0; timer.acc = 0; timer.running = false; timer.taps = 0; };
  const tick = setInterval(() => {
    const el = $('#tasbih .ts-time'); if (!el) return;
    el.textContent = fmtTime(timerMs());
    const pe = $('#tasbih .ts-pace'); if (pe) pe.textContent = paceText();
    const tb = $('#tasbih [data-ts-timer]'); if (tb) tb.textContent = timer.running ? '❚❚' : '▶';
  }, 250);
  const draw = () => {
    const c = n.counters[i], v = store.count(dayKey(), c.key), done = v >= c.target;
    const nx = done && !set ? nextInPlan(n.id) : null;
    app.innerHTML = `<div class="tasbih ${done ? 'done' : ''}" id="tasbih">
      <div class="ts-top">
        <button class="ts-btn" data-ts-close aria-label="Жабу">✕</button>
        ${set ? `<div class="ts-setinfo"><b>${esc(set.title)}</b><span class="ts-dots">${set.items.map((_, k) => `<i class="${k < step ? 'd' : k === step ? 'c' : ''}"></i>`).join('')}</span></div>` : n.counters.length > 1 ? `<div class="ts-seg">${n.counters.map((cc, j) => `<button data-ts-sel="${j}" aria-pressed="${j === i}">${cc.target}</button>`).join('')}</div>` : '<span></span>'}
        <button class="ts-btn" data-ts-minus aria-label="Бір кем">−1</button>
      </div>
      <div class="ts-center">
        <div class="ts-ar" lang="ar">${esc(n.ar)}</div>
        <div class="ts-say">${esc(n.say)}</div>
        <div class="ts-rom">${esc(n.romSay)}</div>
        <div class="ts-ring">
          <svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="47" class="ts-track"/><circle cx="50" cy="50" r="47" class="ts-prog" stroke-dasharray="${2 * Math.PI * 47}" stroke-dashoffset="${2 * Math.PI * 47 * (1 - Math.min(1, v / c.target))}"/></svg>
          <div class="ts-count">${v}</div>
          <div class="ts-of">${done ? '✓ Мақсат орындалды' : `/ ${c.target}`}</div>
        </div>
        <div class="ts-timer">
          <button class="ts-tbtn" data-ts-timer aria-label="Таймерді тоқтату немесе жалғастыру">${timer.running ? '❚❚' : '▶'}</button>
          <span class="ts-time">${fmtTime(timerMs())}</span>
          <span class="ts-pace">${paceText()}</span>
          <button class="ts-tbtn" data-ts-treset aria-label="Таймерді нөлдеу">↺</button>
        </div>
        ${lastTime(c) ? `<div class="ts-last">Соңғы толық зікір: ${fmtTime(lastTime(c))}</div>` : ''}
      </div>
      <div class="ts-bottom">
        ${set ? (done ? (step < set.items.length - 1 ? `<p class="ts-hint">Келесі: ${esc(byId.get(set.items[step + 1].id).tr)} — ${set.items[step + 1].target} рет…</p>` : `<p class="ts-hint">Жинақ толық орындалды. Мәшә Аллаһ!</p>`) : `<p class="ts-hint">${step + 1} / ${set.items.length} · Экранның кез келген жерін басыңыз</p>`)
          : nx ? `<button class="btn primary" data-ts-next="${nx.n.id}" data-ci="${nx.i}">Келесі: ${esc(nx.n.tr)} →</button>`
          : `<p class="ts-hint">${done ? 'Мәшә Аллаһ! Қаласаңыз, жалғастыра беріңіз.' : 'Экранның кез келген жерін басыңыз'}</p>`}
      </div>
    </div>`;
  };
  draw();
  const surf = $('#app');
  const onDown = e => {
    if (!document.body.classList.contains('in-tasbih')) return;
    if (e.target.closest('button')) return; // батырмалар click арқылы өңделеді
    if (e.button > 0) return;
    e.preventDefault();
    const c = n.counters[i];
    tStart(); timer.taps++; recordPace();
    const v = store.count(dayKey(), c.key) + 1;
    store.setCount(dayKey(), c.key, v); store.addTotal(c.key, 1);
    const el = $('#tasbih');
    $('.ts-count', el).textContent = v;
    const cnt = $('.ts-count', el); cnt.classList.remove('bump'); void cnt.offsetWidth; cnt.classList.add('bump');
    $('.ts-prog', el).setAttribute('stroke-dashoffset', 2 * Math.PI * 47 * (1 - Math.min(1, v / c.target)));
    const r = document.createElement('span'); r.className = 'ts-ripple';
    r.style.left = e.clientX + 'px'; r.style.top = e.clientY + 'px'; el.append(r); setTimeout(() => r.remove(), 700);
    if (v === c.target) {
      tStop();
      const all = { ...(store.flag('tstime') || {}) }; all[c.key] = timerMs(); store.flag('tstime', all);
      haptic(true); chime(); draw(); celebrate($('#tasbih')); toast(`Мақсат орындалды: ${c.target} рет · ${fmtTime(timerMs())}`);
      if (set) { if (step < set.items.length - 1) setTimeout(goNextInSet, 1400); else { markSetDone(set.id); } }
      checkAchievements();
    }
    else haptic();
  };
  const onClick = e => {
    const b = e.target.closest('button');
    if (!b || !document.body.classList.contains('in-tasbih')) return;
    if (b.hasAttribute('data-ts-close')) { exitTasbih(); location.hash = set ? '#/fav' : `#/name/${n.id}`; }
    else if (b.dataset.tsSel !== undefined) { i = +b.dataset.tsSel; setSel(n.id, i); tReset(); haptic(); draw(); }
    else if (b.hasAttribute('data-ts-timer')) { timer.running ? tStop() : tStart(); haptic(); draw(); }
    else if (b.hasAttribute('data-ts-treset')) { tReset(); haptic(); draw(); }
    else if (b.hasAttribute('data-ts-minus')) { const c = n.counters[i], v = store.count(dayKey(), c.key); if (v > 0) { store.setCount(dayKey(), c.key, v - 1); store.addTotal(c.key, -1); draw(); } }
    else if (b.dataset.tsNext) { exitTasbih(false); location.hash = `#/tasbih/${b.dataset.tsNext}?c=${b.dataset.ci}`; }
  };
  exitTasbih.cleanup?.();
  surf.addEventListener('pointerdown', onDown);
  surf.addEventListener('click', onClick);
  exitTasbih.cleanup = () => { clearInterval(tick); surf.removeEventListener('pointerdown', onDown); surf.removeEventListener('click', onClick); };
}
function exitTasbih(release = true) {
  document.body.classList.remove('in-tasbih');
  exitTasbih.cleanup?.(); exitTasbih.cleanup = null;
  if (release) keepAwake(false);
}

// ---------- Жаттау ----------
const learnState = { mode: 'cards', order: null, idx: 0, flipped: false, quiz: null, score: 0, streakQ: 0, onlyNew: true };
const learned = () => store.flag('learn') || {};
function setLearned(id, v) { const all = { ...learned() }; if (v) all[id] = 1; else delete all[id]; store.flag('learn', all); }
function shuffle(a) { a = [...a]; for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
function deck() {
  const L = learned();
  const pool = learnState.onlyNew ? DATA.names.filter(n => !L[n.id]) : DATA.names;
  return pool.length ? pool : DATA.names;
}
function newQuiz() {
  const pool = deck();
  const ans = pool[Math.floor(Math.random() * pool.length)];
  const dir = Math.random() < .5 ? 'ar' : 'meaning';
  const others = shuffle(DATA.names.filter(n => n.id !== ans.id && n.tr !== ans.tr)).slice(0, 3);
  learnState.quiz = { ans, dir, opts: shuffle([ans, ...others]), picked: null };
}

function viewLearn() {
  const L = learned(), total = DATA.names.length, done = Object.keys(L).length;
  if (!learnState.order) { learnState.order = shuffle(deck()).map(n => n.id); learnState.idx = 0; }
  if (learnState.mode === 'quiz' && !learnState.quiz) newQuiz();
  let body = '';
  if (learnState.mode === 'cards') {
    const n = byId.get(learnState.order[learnState.idx % learnState.order.length]);
    body = `<div class="flip ${learnState.flipped ? 'on' : ''}" data-flip>
        <div class="flip-in">
          <div class="face-f"><span class="badge">${ICON.s8}<span>${n.order}</span></span><div class="fl-ar" lang="ar" style="font-size:${n.ar.length > 16 ? 36 : n.ar.length > 11 ? 50 : 72}px">${esc(n.ar)}</div><div class="rom fl-rom">${esc(n.rom)}</div><p class="fl-hint">Есімі мен мағынасын еске түсіріңіз, сосын басыңыз</p></div>
          <div class="face-b"><div class="fl-ar sm" lang="ar">${esc(n.ar)}</div><div class="fl-tr">${esc(n.tr)}</div><div class="rom">${esc(n.rom)}</div><p class="fl-mean">${esc(n.meaning)}</p>${L[n.id] ? '<span class="pill done">✓ жатталған</span>' : ''}</div>
        </div>
      </div>
      <div class="learn-actions">
        <button class="btn" data-learn="again">↺ Әлі жаттамадым</button>
        <button class="btn primary" data-learn="know">✓ Жаттадым</button>
      </div>
      <p class="learn-pos">${learnState.idx % learnState.order.length + 1} / ${learnState.order.length}</p>`;
  } else {
    const q = learnState.quiz;
    const prompt = q.dir === 'ar'
      ? `<div class="q-ar" lang="ar" style="font-size:${q.ans.ar.length > 16 ? 36 : q.ans.ar.length > 11 ? 50 : 72}px">${esc(q.ans.ar)}</div><p class="q-ask">Бұл қай есім?</p>`
      : `<p class="q-mean">«${esc(q.ans.meaning)}»</p><p class="q-ask">Бұл мағына қай есімге тән?</p>`;
    body = `<div class="quiz">${prompt}
      <div class="q-opts">${q.opts.map(o => {
        let cls = '';
        if (q.picked != null) { if (o.id === q.ans.id) cls = 'right'; else if (o.id === q.picked) cls = 'wrong'; }
        return `<button class="q-opt ${cls}" data-pick="${o.id}" ${q.picked != null ? 'disabled' : ''}><b>${esc(o.tr)}</b>${q.picked != null ? `<span>${esc(o.meaning)}</span>` : ''}</button>`;
      }).join('')}</div>
      ${q.picked != null ? `<button class="btn primary q-next" data-learn="nextq">Келесі сұрақ →</button>` : ''}
      <p class="learn-pos">Ұпай: <b>${learnState.score}</b> · Қатарынан дұрыс: <b>${learnState.streakQ}</b></p>
    </div>`;
  }
  app.innerHTML = `<div class="view">
    ${largeTitle('Жаттау')}
    <p class="lt-note">«Кімде-кім соларды жаттаса, жаннатқа кіреді» (Бұхари, Мүслим)</p>
    <div class="learn-prog"><div class="progress-line"><i style="width:${done / total * 100}%"></i></div><span><b>${done}</b> / ${total} жатталды</span></div>
    <div class="seg learn-seg">
      <button data-lmode="cards" aria-pressed="${learnState.mode === 'cards'}">Карточка</button>
      <button data-lmode="quiz" aria-pressed="${learnState.mode === 'quiz'}">Тест</button>
      <label class="only-new"><input type="checkbox" data-onlynew ${learnState.onlyNew ? 'checked' : ''}> Тек жатталмағандар</label>
    </div>
    ${body}
    ${done ? `<details class="fold"><summary>✓ Жатталған есімдер (${done})</summary><div class="body learned-list">${DATA.names.filter(n => L[n.id]).map(n => `<span class="learned-item"><a href="#/name/${n.id}">${esc(n.tr)}</a><button data-unlearn="${n.id}" aria-label="Тізімнен алу">✕</button></span>`).join('')}</div></details>` : ''}
  </div>`;
}

// ---------- Күннің есімі ----------
function nameOfDay() {
  const d = new Date();
  const days = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5);
  return DATA.names[days % DATA.names.length];
}
function dayNameHTML() {
  const n = nameOfDay();
  return `<a class="dayname" href="#/name/${n.id}">
    <span class="dn-label">Күннің есімі</span>
    <span class="dn-ar" lang="ar">${esc(n.ar)}</span>
    <span class="dn-tr">${esc(n.tr)} <span class="rom-i">${esc(n.rom)}</span></span>
    <span class="dn-mean">${esc(n.meaning)}</span>
  </a>`;
}

// ---------- Сақтық көшірме ----------
function exportData() {
  const payload = { app: 'asma-husna', version: 1, exported: new Date().toISOString(), theme: localStorage.getItem('asma.theme') || 'auto', data: store.get() };
  downloadFile(`asma-husna-${dayKey()}.json`, JSON.stringify(payload, null, 1), 'application/json');
  toast('Сақтық көшірме жүктелді');
}
async function importData(file) {
  try {
    const p = JSON.parse(await file.text());
    if (p.app !== 'asma-husna' || typeof p.data !== 'object' || !p.data) throw new Error('format');
    const d = p.data;
    const days = Object.keys(d.log || {}).length, favs = (d.fav || []).length;
    if (!confirm(`Көшірмеде: ${favs} таңдаулы есім, ${days} күндік зікір тарихы.\nҚазіргі деректер осымен ауыстырылады. Жалғастырасыз ба?`)) return;
    localStorage.setItem(STORE_KEY, JSON.stringify(d));
    if (p.theme) localStorage.setItem('asma.theme', p.theme);
    location.reload();
  } catch { toast('Бұл файл сақтық көшірме емес'); }
}

// ---------- Суретпен бөлісу ----------
async function shareImage(n) {
  toast('Сурет дайындалып жатыр…');
  try { await Promise.all(['200px Amiri', '800 80px "Montserrat Alternates"', '500 40px "Montserrat Alternates"', '600 28px "Montserrat Alternates"'].map(f => document.fonts.load(f, 'Әә'))); } catch {}
  const W = 1080, H = 1350, cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d');
  const bg = g.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#0f4a43'); bg.addColorStop(1, '#0a1418');
  g.fillStyle = bg; g.fillRect(0, 0, W, H);
  // өрнек
  g.strokeStyle = 'rgba(224,184,102,.08)'; g.lineWidth = 1.5;
  for (let y = 0; y < H + 90; y += 90) for (let x = 0; x < W + 90; x += 90) {
    g.save(); g.translate(x, y); g.strokeRect(-22, -22, 44, 44); g.rotate(Math.PI / 4); g.strokeRect(-22, -22, 44, 44); g.restore();
  }
  // үлкен жұлдыз
  g.save(); g.translate(W / 2, 470); g.strokeStyle = 'rgba(224,184,102,.45)'; g.lineWidth = 3;
  g.strokeRect(-230, -230, 460, 460); g.rotate(Math.PI / 4); g.strokeRect(-230, -230, 460, 460); g.restore();
  g.textAlign = 'center';
  g.fillStyle = '#e0b866'; g.font = '600 30px "Montserrat Alternates", sans-serif';
  g.fillText(`№ ${n.order}`, W / 2, 150);
  g.direction = 'rtl'; g.fillStyle = '#f0d08f';
  let fs = 210; g.font = `${fs}px Amiri, "Geeza Pro", serif`;
  while (g.measureText(n.ar).width > 860 && fs > 80) { fs -= 10; g.font = `${fs}px Amiri, "Geeza Pro", serif`; }
  g.fillText(n.ar, W / 2, 560);
  g.direction = 'ltr';
  g.fillStyle = '#ffffff'; g.font = '700 84px "Montserrat Alternates", sans-serif';
  g.fillText(n.tr, W / 2, 850);
  g.fillStyle = 'rgba(224,184,102,.9)'; g.font = 'italic 500 38px "Montserrat Alternates", sans-serif'; g.fillText(n.rom, W / 2, 905);
  g.fillStyle = '#ffffff';
  g.fillStyle = 'rgba(238,240,234,.82)'; g.font = 'italic 500 42px "Montserrat Alternates", sans-serif';
  const words = n.meaning.split(' '); let line = '', y = 985;
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (g.measureText(t).width > 860) { g.fillText(line, W / 2, y); y += 58; line = w; } else line = t;
  }
  if (line) g.fillText(line, W / 2, y);
  g.fillStyle = 'rgba(224,184,102,.9)'; g.font = '600 28px "Montserrat Alternates", sans-serif';
  g.fillText(`«${DATA.book.title}» кітабынан`, W / 2, H - 110);
  g.fillStyle = 'rgba(238,240,234,.5)'; g.font = '500 26px "Montserrat Alternates", sans-serif';
  g.fillText('99 есім — Алланың көркем есімдері', W / 2, H - 66);
  const blob = await new Promise(r => cv.toBlob(r, 'image/png'));
  const file = new File([blob], `asma-${n.id}.png`, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: n.tr, text: `${n.tr} — ${n.meaning}` }); return; } catch (e) { if (e.name === 'AbortError') return; }
  }
  downloadFile(file.name, blob);
}

// ---------- Қосымша оқиғалар ----------
document.addEventListener('click', e => {
  const t = e.target.closest('button, [data-flip]');
  if (!t || document.body.classList.contains('in-tasbih')) return;
  const nameId = +(location.hash.match(/name\/(\d+)/)?.[1]);
  const n = byId.get(nameId);
  if (t.dataset.tasbih) { e.preventDefault(); setSel(+t.dataset.tasbih, +t.dataset.ci || 0); location.hash = `#/tasbih/${t.dataset.tasbih}`; }
  else if (t.hasAttribute('data-open-tasbih') && n) location.hash = `#/tasbih/${n.id}`;
  else if (t.hasAttribute('data-share') && n) shareImage(n);
  else if (t.hasAttribute('data-addc') && n) {
    const raw = prompt('Өз мақсатыңыз: неше рет айтасыз?', '33');
    const v = parseInt(raw, 10);
    if (!v || v < 1 || v > 100000) return;
    const i = addCustomCounter(n, v); setSel(n.id, i); refreshZikr(n, i); toast(`Санағыш қосылды: ${v} рет`);
  } else if (t.dataset.delc && n) {
    const tg = +t.dataset.delc;
    if (!confirm(`«${tg} рет» өз санағышыңызды өшіресіз бе? (Тарихы күнтізбеде қалады)`)) return;
    removeCustomCounter(n, tg); setSel(n.id, 0); refreshZikr(n, 0);
  } else if (t.hasAttribute('data-ics')) {
    downloadFile('asma-husna-zikr.ics', buildICS(), 'text/calendar;charset=utf-8'); toast('Күнтізбе файлы жүктелді');
  } else if (t.hasAttribute('data-export')) exportData();
  else if (t.hasAttribute('data-import')) $('#importFile')?.click();
  else if (t.dataset.lmode) { learnState.mode = t.dataset.lmode; learnState.quiz = null; viewLearn(); }
  else if (t.hasAttribute('data-flip')) { learnState.flipped = !learnState.flipped; t.classList.toggle('on', learnState.flipped); haptic(); }
  else if (t.dataset.learn) {
    const a = t.dataset.learn;
    if (a === 'nextq') { newQuiz(); viewLearn(); return; }
    const id = learnState.order[learnState.idx % learnState.order.length];
    if (a === 'know') { setLearned(id, true); toast('Жатталды ✓'); checkAchievements(); }
    learnState.idx++; learnState.flipped = false;
    if (learnState.idx >= learnState.order.length) { learnState.order = null; toast('Карточкалар қайта араластырылды'); }
    haptic(); viewLearn();
  } else if (t.dataset.pick) {
    const q = learnState.quiz; if (q.picked != null) return;
    q.picked = +t.dataset.pick;
    const ok = q.picked === q.ans.id;
    if (ok) { learnState.score++; learnState.streakQ++; setLearned(q.ans.id, true); haptic(); }
    else { learnState.streakQ = 0; setLearned(q.ans.id, false); haptic(true); }
    viewLearn();
  } else if (t.dataset.unlearn) { setLearned(+t.dataset.unlearn, false); viewLearn(); }
});
app.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.remind) { const r = { ...(store.flag('remind') || {}) }; r[t.dataset.remind] = t.value; store.flag('remind', r); }
  else if (t.hasAttribute('data-onlynew')) { learnState.onlyNew = t.checked; learnState.order = null; learnState.quiz = null; viewLearn(); }
  else if (t.id === 'importFile' && t.files[0]) importData(t.files[0]);
});
app.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset.noteId) {
    clearTimeout(saveNote.t);
    saveNote.t = setTimeout(() => { saveNote(+t.dataset.noteId, t.value); const s = $('.note-saved'); if (s) { s.textContent = 'Сақталды ✓'; } }, 400);
  }
});


// =====================================================================
//  Зікір жинақтары · Хижра күнтізбесі · Статистика · Жетістіктер
// =====================================================================

// ---------- Зікір жинақтары ----------
const getSets = () => store.flag('sets') || [];
const saveSets = sets => store.flag('sets', sets);
const uid = () => Math.random().toString(36).slice(2, 9);
const setDoneToday = id => ((store.flag('setdone') || {})[dayKey()] || []).includes(id);
function markSetDone(id) {
  const all = { ...(store.flag('setdone') || {}) };
  const d = dayKey(); all[d] = [...new Set([...(all[d] || []), id])];
  store.flag('setdone', all);
}
// жинақтағы есімнің санағыш индексі (кітапта жоқ сан болса — өз санағышы ретінде қосылады)
function counterIndexFor(n, target) {
  let i = n.counters.findIndex(c => c.target === target);
  if (i < 0) i = addCustomCounter(n, target);
  return i;
}
function setProgress(set) {
  const day = dayKey();
  let done = 0;
  for (const it of set.items) {
    const n = byId.get(it.id); if (!n) continue;
    const c = n.counters.find(c => c.target === it.target);
    if (c && store.count(day, c.key) >= it.target) done++;
  }
  return done;
}
// уақыт категориясынан дайын жинақ (кітаптағы нақты сандармен)
function templateFromTime(cat) {
  const gi = groupInfo(cat);
  const items = [];
  for (const n of DATA.names) {
    const hit = n.times.find(t => t.cat === cat);
    if (!hit) continue;
    const c = n.bookCounters.find(c => c.items?.includes(hit.item)) || n.bookCounters[0];
    items.push({ id: n.id, target: c.target });
  }
  return { id: uid(), title: gi.title, items };
}

function setsSectionHTML() {
  const sets = getSets();
  return `<div class="section-title">Зікір жинақтары</div>
    <section class="sets">
      ${sets.map(s => {
        const p = setProgress(s), total = s.items.length, done = p >= total && total > 0;
        return `<div class="set-card ${done ? 'done' : ''}">
          <a class="set-main" href="#/set/${s.id}">
            <b>${esc(s.title || 'Атаусыз жинақ')}</b>
            <span>${total} есім · ${s.items.reduce((a, b) => a + b.target, 0)} рет${done ? ' · бүгін орындалды' : p ? ` · ${p}/${total}` : ''}</span>
          </a>
          <button class="plan-go" data-set-play="${s.id}" ${total ? '' : 'disabled'} aria-label="Жинақты бастау">▶</button>
        </div>`;
      }).join('')}
      <a class="set-new" href="#/set/new">＋ Жаңа жинақ</a>
    </section>`;
}

let setDraft = null;
function viewSet(id) {
  if (!setDraft || setDraft._for !== id) {
    const found = getSets().find(s => s.id === id);
    setDraft = found ? JSON.parse(JSON.stringify(found)) : { id: uid(), title: '', items: [] };
    setDraft._for = id;
    setDraft._new = !found;
  }
  const d = setDraft;
  const opts = DATA.names.map(n => `<option value="${n.id}">${n.order}. ${esc(n.tr)}</option>`).join('');
  const times = DATA.categories.filter(c => c.group === 'time');
  app.innerHTML = `<div class="view">
    ${largeTitle(d._new ? 'Жаңа жинақ' : 'Жинақ')}
    <div class="block set-edit">
      <label class="field"><span>Атауы</span><input id="setTitle" value="${esc(d.title)}" placeholder="Мысалы: Таңғы зікір" maxlength="60"></label>
      <div class="set-items">${d.items.map((it, k) => {
        const n = byId.get(it.id);
        return `<div class="set-item">
          <span class="si-num">${k + 1}</span>
          <span class="si-main"><b>${esc(n.tr)}</b><span class="rom-i">${esc(n.romSay)}</span></span>
          <input class="si-target" type="number" inputmode="numeric" min="1" max="100000" value="${it.target}" data-si-target="${k}" aria-label="Неше рет">
          <span class="si-btns">
            <button class="si-btn" data-si-up="${k}" ${k ? '' : 'disabled'} aria-label="Жоғары">↑</button>
            <button class="si-btn" data-si-down="${k}" ${k < d.items.length - 1 ? '' : 'disabled'} aria-label="Төмен">↓</button>
            <button class="si-btn del" data-si-del="${k}" aria-label="Алып тастау">✕</button>
          </span>
        </div>`;
      }).join('') || '<p class="hint">Әзірге есім жоқ. Төменнен қосыңыз немесе дайын үлгіні таңдаңыз.</p>'}</div>
      <div class="set-add">
        <select id="setPick" aria-label="Есім таңдау"><option value="">Есім қосу…</option>${opts}</select>
      </div>
      ${d.items.length ? '' : `<div class="set-tpl"><span>Кітаптағы уақыт бойынша дайын үлгі:</span>
        ${times.map(c => `<button class="chip" data-set-tpl="${c.id}">${esc(c.title)}</button>`).join('')}</div>`}
    </div>
    <div class="set-actions">
      <button class="btn primary" data-set-save>Сақтау</button>
      ${d._new ? '' : '<button class="btn" data-set-delete>Жинақты өшіру</button>'}
    </div>
  </div>`;
  setNav({ title: d._new ? 'Жаңа жинақ' : (d.title || 'Жинақ'), back: true, watch: '.large-title' });
}
function startSet(id) {
  const s = getSets().find(x => x.id === id);
  if (!s || !s.items.length) return;
  // бірінші орындалмаған есімнен бастаймыз
  const day = dayKey();
  let step = s.items.findIndex(it => { const n = byId.get(it.id); const c = n.counters.find(c => c.target === it.target); return !c || store.count(day, c.key) < it.target; });
  if (step < 0) step = 0;
  location.hash = `#/tasbih/${s.items[step].id}?set=${s.id}&step=${step}`;
}

// ---------- Хижра күнтізбесі ----------
const HIJRI_MONTHS = ['Мұхаррам', 'Сафар', 'Рабиғ әл-әууәл', 'Рабиғ әс-сәни', 'Жұмада әл-ула', 'Жұмада әс-сәни', 'Ражаб', 'Шағбан', 'Рамазан', 'Шәууәл', 'Зулқағда', 'Зулхижжа'];
function hijri(date = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', { day: 'numeric', month: 'numeric', year: 'numeric' }).formatToParts(date);
    const get = t => +parts.find(p => p.type === t)?.value;
    const d = get('day'), m = get('month'), y = get('year');
    if (!d || !m) return null;
    return { d, m, y, month: HIJRI_MONTHS[m - 1] };
  } catch { return null; }
}
const hijriText = (h = hijri()) => h ? `${h.d} ${h.month} ${h.y}` : '';
// бүгінге сай есімдер (кітап бойынша)
function todaySuggest() {
  const h = hijri(), wd = new Date().getDay();
  const out = [];
  if (h && h.d >= 13 && h.d <= 15) out.push({ title: `Айдың ${h.d}-күні («ақ күндер»)`, note: 'Кітапта айдың 13, 14, 15 күндері ораза ұстап оқу ұсынылған есімдер', names: DATA.names.filter(n => n.times.some(t => t.cat === 't_fast' && /айдың/.test(t.phrase))) });
  if (wd === 5) out.push({ title: 'Жұма күні', note: 'Кітапта жұма күні оқу ұсынылған есімдер', names: DATA.names.filter(n => n.times.some(t => t.cat === 't_juma')) });
  if (wd === 4) out.push({ title: 'Жұма түні (бейсенбі кеші)', note: 'Кітапта жұмаға қараған түні оқу ұсынылған есімдер', names: DATA.names.filter(n => n.virtues.some(v => /жұмаға қараған түні/i.test(v.text))) });
  if (h && h.m === 9) out.push({ title: 'Рамазан айы', note: 'Ораза мен ауызашарға қатысты есімдер', names: DATA.names.filter(n => n.times.some(t => t.cat === 't_fast')) });
  return out.filter(s => s.names.length);
}
function suggestHTML() {
  const sg = todaySuggest();
  if (!sg.length) return '';
  return sg.map(s => `<div class="list-head">${esc(s.title)}</div>
    <p class="sg-note">${esc(s.note)}</p>
    ${listGroup(s.names.map(n => row(n, '')).join(''))}`).join('');
}
function nextWhiteDays() {
  const d = new Date();
  for (let k = 0; k < 40; k++) { const h = hijri(d); if (h && h.d === 13) return { date: new Date(d), h }; d.setDate(d.getDate() + 1); }
  return null;
}

// ---------- Жылдамдық (тәспих таймері мен санағыштан) ----------
let lastPaceTap = 0;
function recordPace() {
  const now = Date.now();
  if (lastPaceTap && now - lastPaceTap < 15000) {
    const p = { ...(store.flag('pace') || { ms: 0, taps: 0 }) };
    p.ms += now - lastPaceTap; p.taps += 1; store.flag('pace', p);
  }
  lastPaceTap = now;
}

// ---------- Жетістіктер ----------
function bestOverallStreak() { return streaks(anyDoneOn).best; }
function allTimeTotal() { return Object.values(store.get().log).reduce((a, d) => a + Object.values(d).reduce((x, y) => x + y, 0), 0); }
const ACH = [
  { id: 'first', t: 'Алғашқы зікір', d: 'Бір есімнің мақсатын орындау', ok: () => Object.keys(store.get().log).some(anyDoneOn) },
  { id: 's7', t: '7 күн', d: 'Қатарынан 7 күн зікір', ok: () => bestOverallStreak() >= 7, p: () => Math.min(1, bestOverallStreak() / 7) },
  { id: 's30', t: '30 күн', d: 'Қатарынан 30 күн зікір', ok: () => bestOverallStreak() >= 30, p: () => Math.min(1, bestOverallStreak() / 30) },
  { id: 's99', t: '99 күн', d: 'Қатарынан 99 күн зікір', ok: () => bestOverallStreak() >= 99, p: () => Math.min(1, bestOverallStreak() / 99) },
  { id: 't1k', t: '1 000', d: 'Барлығы 1 000 зікір', ok: () => allTimeTotal() >= 1000, p: () => Math.min(1, allTimeTotal() / 1000) },
  { id: 't10k', t: '10 000', d: 'Барлығы 10 000 зікір', ok: () => allTimeTotal() >= 10000, p: () => Math.min(1, allTimeTotal() / 10000) },
  { id: 'l33', t: '33 есім', d: '33 есімді жаттау', ok: () => Object.keys(learned()).length >= 33, p: () => Math.min(1, Object.keys(learned()).length / 33) },
  { id: 'l99', t: '99 есім', d: '99 есімнің бәрін жаттау', ok: () => Object.keys(learned()).length >= 99, p: () => Math.min(1, Object.keys(learned()).length / 99) },
  { id: 'set', t: 'Жинақ', d: 'Бір жинақты толық орындау', ok: () => Object.values(store.flag('setdone') || {}).some(a => a.length) },
  { id: 'allnames', t: 'Барлық есім', d: '99 есімнің әрқайсысын кем дегенде бір рет айту', ok: () => namesTouched() >= 99, p: () => Math.min(1, namesTouched() / 99) },
];
function namesTouched() {
  const ids = new Set();
  for (const [k, v] of Object.entries(store.get().total)) if (v > 0) ids.add(k.split(':')[0]);
  return ids.size;
}
function checkAchievements() {
  const got = { ...(store.flag('ach') || {}) };
  const fresh = ACH.filter(a => !got[a.id] && a.ok());
  if (!fresh.length) return;
  for (const a of fresh) got[a.id] = dayKey();
  store.flag('ach', got);
  setTimeout(() => toast(`Жетістік: ${fresh[0].t} — ${fresh[0].d}`), 900);
}

// ---------- Статистика беті ----------
function lastNDays(n) {
  const out = []; const d = new Date();
  for (let k = n - 1; k >= 0; k--) { const x = new Date(d); x.setDate(d.getDate() - k); out.push(x); }
  return out;
}
function barsSVG(vals, labels, { h = 120, gap = 4, labelEvery = 1, hl = -1 } = {}) {
  const max = Math.max(1, ...vals), W = 320, bw = (W - gap * (vals.length - 1)) / vals.length;
  return `<svg class="bars" viewBox="0 0 ${W} ${h + 22}" role="img" aria-label="График">
    ${vals.map((v, k) => {
      const bh = v ? Math.max(3, v / max * h) : 2, x = k * (bw + gap);
      return `<rect x="${x.toFixed(1)}" y="${(h - bh).toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="${Math.min(4, bw / 2).toFixed(1)}" class="${v ? 'on' : 'off'} ${k === hl ? 'hl' : ''}"><title>${labels[k]}: ${v}</title></rect>
        ${k % labelEvery === 0 || k === vals.length - 1 ? `<text x="${(x + bw / 2).toFixed(1)}" y="${h + 16}" text-anchor="middle">${labels[k]}</text>` : ''}`;
    }).join('')}
  </svg>`;
}
function viewStats() {
  const days7 = lastNDays(7), days30 = lastNDays(30);
  const v7 = days7.map(d => dayTotal(dayKey(d))), v30 = days30.map(d => dayTotal(dayKey(d)));
  const wd = ['Жс', 'Дс', 'Сс', 'Ср', 'Бс', 'Жм', 'Сб'];
  // соңғы 6 ай
  const months = []; const now = new Date();
  for (let k = 5; k >= 0; k--) { const m = new Date(now.getFullYear(), now.getMonth() - k, 1); months.push(m); }
  const mv = months.map(m => Object.entries(store.get().log).filter(([d]) => d.startsWith(`${m.getFullYear()}-${pad(m.getMonth() + 1)}`)).reduce((a, [, o]) => a + Object.values(o).reduce((x, y) => x + y, 0), 0));
  const total = allTimeTotal();
  const activeDays = Object.values(store.get().log).filter(o => Object.values(o).some(v => v > 0)).length;
  const st = streaks(anyDoneOn);
  const pace = store.flag('pace');
  const paceTxt = pace && pace.taps > 5 ? `${(pace.ms / pace.taps / 1000).toFixed(1)} с` : '—';
  // ең көп айтылған есімдер
  const per = new Map();
  for (const [k, v] of Object.entries(store.get().total)) { const id = +k.split(':')[0]; per.set(id, (per.get(id) || 0) + Math.max(0, v)); }
  const top = [...per].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const topMax = top[0]?.[1] || 1;
  const got = store.flag('ach') || {};
  app.innerHTML = `<div class="view">
    ${largeTitle('Статистика')}
    <div class="stats-grid">
      <div><b>${total.toLocaleString('ru-RU')}</b><span>барлық зікір</span></div>
      <div><b>${activeDays}</b><span>белсенді күн</span></div>
      <div><b>${st.cur}</b><span>қазіргі қатар</span></div>
      <div><b>${st.best}</b><span>ең ұзақ қатар</span></div>
      <div><b>${namesTouched()}</b><span>айтылған есім</span></div>
      <div><b>${paceTxt}</b><span>орташа, 1 рет</span></div>
    </div>
    <div class="section-title">Соңғы 7 күн</div>
    <section class="block chart">${barsSVG(v7, days7.map(d => wd[d.getDay()]), { hl: 6 })}<p class="chart-cap">Барлығы: <b>${v7.reduce((a, b) => a + b, 0)}</b> · орташа күніне <b>${Math.round(v7.reduce((a, b) => a + b, 0) / 7)}</b></p></section>
    <div class="section-title">Соңғы 30 күн</div>
    <section class="block chart">${barsSVG(v30, days30.map(d => String(d.getDate())), { gap: 2, labelEvery: 5, hl: 29 })}<p class="chart-cap">Барлығы: <b>${v30.reduce((a, b) => a + b, 0)}</b></p></section>
    <div class="section-title">Айлар</div>
    <section class="block chart">${barsSVG(mv, months.map(m => MONTHS[m.getMonth()].slice(0, 3)), { gap: 10, hl: 5 })}</section>
    <div class="section-title">Ең көп айтылған есімдер</div>
    ${top.length ? listGroup(top.map(([id, v]) => { const n = byId.get(id); return `<a class="nrow top-row" href="#/name/${id}">
        <span class="nrow-tile"><span lang="ar" style="font-size:${arSize(n.ar)}px">${esc(n.ar)}</span></span>
        <span class="nrow-mid"><span class="nrow-top"><b>${esc(n.tr)}</b></span><span class="top-bar"><i style="width:${v / topMax * 100}%"></i></span></span>
        <span class="nrow-end"><small class="top-v">${v.toLocaleString('ru-RU')}</small></span></a>`; }).join('')) : '<p class="hint">Әзірге дерек жоқ — зікір бастаңыз.</p>'}
    <div class="section-title">Жетістіктер</div>
    <section class="ach-grid">${ACH.map(a => {
      const ok = !!got[a.id] || a.ok(), p = a.p ? a.p() : (ok ? 1 : 0);
      return `<div class="ach ${ok ? 'ok' : ''}" style="--p:${Math.round(p * 360)}deg">
        <span class="ach-ring"><span>${ok ? '✓' : Math.round(p * 100) + '%'}</span></span>
        <b>${esc(a.t)}</b><small>${esc(a.d)}</small></div>`;
    }).join('')}</section>
  </div>`;
  setNav({ title: 'Статистика', back: true, watch: '.large-title' });
}

// ---------- Оқиғалар ----------
document.addEventListener('click', e => {
  const t = e.target.closest('button');
  if (!t) return;
  if (t.dataset.setPlay) { e.preventDefault(); startSet(t.dataset.setPlay); return; }
  if (!location.hash.startsWith('#/set/') || !setDraft) return;
  const d = setDraft;
  const k = +(t.dataset.siUp ?? t.dataset.siDown ?? t.dataset.siDel ?? -1);
  if (t.dataset.siUp !== undefined && k > 0) { [d.items[k - 1], d.items[k]] = [d.items[k], d.items[k - 1]]; viewSet(d._for); }
  else if (t.dataset.siDown !== undefined && k < d.items.length - 1) { [d.items[k + 1], d.items[k]] = [d.items[k], d.items[k + 1]]; viewSet(d._for); }
  else if (t.dataset.siDel !== undefined) { d.items.splice(k, 1); viewSet(d._for); }
  else if (t.dataset.setTpl) { const tp = templateFromTime(t.dataset.setTpl); d.items = tp.items; if (!d.title) d.title = tp.title; viewSet(d._for); }
  else if (t.hasAttribute('data-set-save')) {
    d.title = ($('#setTitle')?.value || '').trim() || 'Атаусыз жинақ';
    if (!d.items.length) { toast('Кемінде бір есім қосыңыз'); return; }
    for (const it of d.items) { const n = byId.get(it.id); counterIndexFor(n, it.target); }
    const clean = { id: d.id, title: d.title, items: d.items.map(it => ({ id: it.id, target: it.target })) };
    const sets = getSets().filter(s => s.id !== d.id); sets.push(clean);
    saveSets(sets); setDraft = null; haptic(); toast('Жинақ сақталды');
    location.hash = '#/fav';
  } else if (t.hasAttribute('data-set-delete')) {
    if (!confirm('Бұл жинақты өшіресіз бе?')) return;
    saveSets(getSets().filter(s => s.id !== d.id)); setDraft = null; location.hash = '#/fav';
  }
});
document.addEventListener('change', e => {
  if (!setDraft) return;
  const t = e.target;
  if (t.id === 'setPick' && t.value) {
    const n = byId.get(+t.value);
    setDraft.title = $('#setTitle')?.value ?? setDraft.title;
    setDraft.items.push({ id: n.id, target: n.counters[selCounter(n.id)].target });
    viewSet(setDraft._for);
  } else if (t.dataset.siTarget !== undefined) {
    const v = Math.max(1, Math.min(100000, parseInt(t.value, 10) || 1));
    setDraft.items[+t.dataset.siTarget].target = v; t.value = v;
  }
});
document.addEventListener('input', e => { if (setDraft && e.target.id === 'setTitle') setDraft.title = e.target.value; });


// ---------- Хабарламалар (Web Push → GitHub Actions жібереді) ----------
const VAPID_PUBLIC = 'BG0QOx3P76rUTJaxjMNf_Znt5Rp2_q9qqi7kYlcrZBDZHo0j7mETsVR5Xo5-iBLPi6Xn6UcgwiLjxxbpHvlhJBE';
const b64u = s => { const p = '='.repeat((4 - s.length % 4) % 4); const b = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from(b, c => c.charCodeAt(0)); };
const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
function pushConfig(sub) {
  const times = store.flag('remind') || {};
  const reminders = planGroups().map(([g, rows]) => {
    const gi = groupInfo(g);
    return { id: g, time: times[g] || DEFAULT_TIMES[g], days: g === 't_juma' ? 'fri' : 'daily',
      title: `Зікір уақыты · ${gi.title}`,
      body: rows.map(({ n, c }) => `${n.say} — ${c.target}`).join(' · '), url: './#/fav' };
  });
  for (const s of getSets()) {
    const t = (store.flag('setTimes') || {})[s.id];
    if (t) reminders.push({ id: 'set-' + s.id, time: t, days: 'daily', title: `Зікір жинағы · ${s.title}`, body: s.items.map(it => byId.get(it.id).say + ' — ' + it.target).join(' · '), url: './#/fav' });
  }
  return { v: 1, tzOffsetMin: -new Date().getTimezoneOffset(), sub, reminders };
}
async function currentSub() {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}
function pushHTML() {
  if (!pushSupported()) return `<details class="fold"><summary>Хабарламалар</summary><div class="body">
    <p>Хабарлама алу үшін сайтты телефонның басты экранына қосып, сол иконкадан ашыңыз (iPhone-да iOS 16.4 немесе одан жаңасы керек). Сосын осы бөлім қайта пайда болады.</p></div></details>`;
  return `<details class="fold" id="pushBox"><summary>Хабарламалар</summary><div class="body">
    <p>Жоспардағы уақыттарда телефонға хабарлама келеді. Жіберуді GitHub жасайды, сондықтан хабарлама 5–15 минут кешігуі мүмкін.</p>
    <div class="push-state" id="pushState">Тексерілуде…</div>
    <div class="data-btns">
      <button class="btn primary" data-push-enable>Хабарламаны қосу</button>
      <button class="btn" data-push-test>Тексеру</button>
    </div>
    <div id="pushCfgWrap" hidden>
      <p class="hint">Төмендегі баптау жазбасын GitHub-тағы <b>PUSH_CONFIG</b> құпиясына сақтаңыз. Жоспардағы уақытты өзгертсеңіз, жазбаны қайта көшіріңіз.</p>
      <textarea id="pushCfg" readonly rows="4"></textarea>
      <button class="btn" data-push-copy>Жазбаны көшіру</button>
    </div>
  </div></details>`;
}
async function refreshPushUI() {
  const st = $('#pushState'); if (!st) return;
  const sub = await currentSub().catch(() => null);
  const perm = Notification.permission;
  st.textContent = sub ? 'Қосулы: осы телефон хабарлама алады.' : perm === 'denied' ? 'Рұқсат берілмеген. Телефон баптауларынан хабарламаға рұқсат беріңіз.' : 'Әзірге қосылмаған.';
  const wrap = $('#pushCfgWrap');
  if (sub && wrap) { wrap.hidden = false; $('#pushCfg').value = JSON.stringify(pushConfig(sub.toJSON())); }
}
document.addEventListener('toggle', e => { if (e.target.id === 'pushBox' && e.target.open) refreshPushUI(); }, true);
document.addEventListener('click', async e => {
  const t = e.target.closest('button'); if (!t) return;
  if (t.hasAttribute('data-push-enable')) {
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { toast('Хабарламаға рұқсат берілмеді'); refreshPushUI(); return; }
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(VAPID_PUBLIC) });
      toast('Хабарлама қосылды'); refreshPushUI();
    } catch (err) { toast('Қосу мүмкін болмады: ' + (err.message || err)); }
  } else if (t.hasAttribute('data-push-test')) {
    try {
      if (Notification.permission !== 'granted') { toast('Алдымен хабарламаны қосыңыз'); return; }
      const reg = await navigator.serviceWorker.ready;
      reg.showNotification('99 есім', { body: 'Хабарлама жұмыс істейді. Зікір уақыты келгенде осылай келеді.', icon: 'icons/icon-192.png', tag: 'test' });
    } catch (err) { toast('Тексеру мүмкін болмады'); }
  } else if (t.hasAttribute('data-push-copy')) {
    const ta = $('#pushCfg'); if (!ta) return;
    try { await navigator.clipboard.writeText(ta.value); toast('Көшірілді'); } catch { ta.select(); document.execCommand('copy'); toast('Көшірілді'); }
  }
});

// ---------- Шетінен сырғытып артқа қайту (басты экранға орнатылғанда) ----------
(() => {
  let sx = 0, sy = 0, dx = 0, active = false, decided = false;
  const W = () => innerWidth;
  document.addEventListener('touchstart', e => {
    if (!isStandalone() || depthOf(lastPath) === 0 || document.body.classList.contains('in-tasbih')) return;
    const t = e.touches[0];
    if (t.clientX > 28) return;
    sx = t.clientX; sy = t.clientY; dx = 0; active = true; decided = false;
  }, { passive: true });
  document.addEventListener('touchmove', e => {
    if (!active) return;
    const t = e.touches[0];
    dx = Math.max(0, t.clientX - sx);
    if (!decided) {
      if (Math.abs(t.clientY - sy) > 12 && Math.abs(t.clientY - sy) > dx) { active = false; return; }
      if (dx > 8) { decided = true; app.style.transition = 'none'; document.body.classList.add('swiping'); }
    }
    if (decided) { app.style.transform = `translate3d(${dx}px,0,0)`; app.style.boxShadow = '-20px 0 40px rgba(0,0,0,.18)'; }
  }, { passive: true });
  document.addEventListener('touchend', () => {
    if (!active) return; active = false;
    if (!decided) return;
    const go = dx > W() * .33;
    app.style.transition = 'transform .28s cubic-bezier(.22,1,.36,1)';
    app.style.transform = go ? `translate3d(${W()}px,0,0)` : 'translate3d(0,0,0)';
    setTimeout(() => {
      app.style.transition = ''; app.style.transform = ''; app.style.boxShadow = '';
      document.body.classList.remove('swiping');
      if (go) { skipVT = true; haptic(); history.length > 1 ? history.back() : (location.hash = '#/'); }
    }, 280);
  });
})();

// ---------- PWA ----------
let deferredPrompt = null;
window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredPrompt = e; });
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

// ---------- boot ----------
(async () => {
  try {
    DATA = await (await fetch('data/names.json')).json();
  } catch {
    app.innerHTML = '<div class="empty">Деректерді жүктеу мүмкін болмады.</div>'; return;
  }
  DATA.categories.forEach(c => { c.icon = ''; }); // эмодзисіз, таза мәтін
  DATA.catById = new Map(DATA.categories.map(c => [c.id, c]));
  for (const n of DATA.names) {
    n.bookCounters = n.counters.map((c, i) => ({ ...c, key: `${n.id}:${i}` }));
    byId.set(n.id, n); syncCounters(n); indexName(n);
  }
  lastPath = (location.hash.slice(1) || '/').split('?')[0];
  render();
  // ашылу экраны: жұмсақ жоғалады
  const sp = $('#splash'); if (sp) { setTimeout(() => { sp.classList.add('out'); setTimeout(() => sp.remove(), 600); }, 450); }
})();
