'use strict';

/* ---------- Settings: change END to add more months ---------- */
const START = '2026-12-01';
const END = '2027-12-31';

/* ---------- Language and theme ---------- */
const SETTINGS = 'besvakit.settings';
const DEFAULT_CITY = '13977'; // Den Haag; its times are built in (times.js)
const settings = { lang: 'tr', theme: 'auto', city: DEFAULT_CITY };
try {
  const saved = JSON.parse(localStorage.getItem(SETTINGS)) || {};
  if (STR.hasOwnProperty(saved.lang)) settings.lang = saved.lang;
  if (['light', 'dark', 'auto'].includes(saved.theme)) settings.theme = saved.theme;
  if (CITIES.some(c => c[0] === saved.city)) settings.city = saved.city;
} catch { /* keep the defaults */ }
let L = STR[settings.lang];

const PRAYERS = ['sabah', 'ogle', 'ikindi', 'aksam', 'yatsi'].map(id => ({ id, get name() { return L.prayers[id]; } }));

/* Cell states: undefined = empty, d = prayed, l = to make up later, m = made up */
/* 1 tap: prayed, 2 taps: kaza, a 3rd tap empties the box (a made-up one goes back to the list).
   Pressing and holding an empty or kaza box: made up. */
const NEXT = { '': 'd', d: 'l', l: '', m: 'l' };

/* ---------- Dates (local time, keys like 2026-12-20) ---------- */
const pad = n => String(n).padStart(2, '0');
const keyOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dateOf = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const weekday = d => (d.getDay() + 6) % 7; // Monday = 0
const longDate = k => { const d = dateOf(k); return L.date(d.getDate(), L.months[d.getMonth()], L.days[weekday(d)]); };
const inRange = k => k >= START && k <= END;

const WEEKS = [];
for (let d = addDays(dateOf(START), -weekday(dateOf(START))); keyOf(d) <= END; d = addDays(d, 7)) {
  WEEKS.push(Array.from({ length: 7 }, (_, i) => keyOf(addDays(d, i))));
}

/* ---------- Storage ---------- */
const STORE = 'besvakit.v1';
function clean(raw) {
  const out = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, day] of Object.entries(raw)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || !day || typeof day !== 'object') continue;
    for (const p of PRAYERS) if (['d', 'l', 'm'].includes(day[p.id])) (out[k] = out[k] || {})[p.id] = day[p.id];
  }
  return out;
}
let data = {};
try { data = clean(JSON.parse(localStorage.getItem(STORE))); } catch { /* start empty */ }
// When each box was last changed, so that two devices can be put together (sync.js)
const STAMPS = 'besvakit.stamps';
const copy = x => JSON.parse(JSON.stringify(x));
let stamps = {}, lastSaved = copy(data);
try { stamps = JSON.parse(localStorage.getItem(STAMPS)) || {}; } catch { /* nothing known yet */ }
function stampChanges() {
  for (const k of new Set([...Object.keys(lastSaved), ...Object.keys(data)])) {
    for (const { id } of PRAYERS) {
      if ((lastSaved[k]?.[id] || '') === get(k, id)) continue;
      stamps[k] = stamps[k] || {};
      stamps[k][id] = Math.max(Date.now(), (stamps[k][id] || 0) + 1); // also right when a clock was wrong
    }
  }
}
function save(fromSync = false) {
  if (!fromSync) stampChanges();
  lastSaved = copy(data);
  if (!fromSync) window.syncChanged?.();
  try {
    localStorage.setItem(STORE, JSON.stringify(data));
    localStorage.setItem(STAMPS, JSON.stringify(stamps));
    return true;
  } catch { return false; }
}

const get = (k, p) => data[k]?.[p] || '';
const prayed = s => s === 'd' || s === 'm';
const dayCount = k => PRAYERS.filter(p => prayed(get(k, p.id))).length;

let today = keyOf(new Date());
const weekOfToday = () => {
  const i = WEEKS.findIndex(w => w.includes(today));
  return i >= 0 ? i : today < START ? 0 : WEEKS.length - 1;
};
let current = weekOfToday();
let showAll = false;

/* ---------- Prayer times (data in times.js) ---------- */
const ZONE = 'Europe/Amsterdam';
const cityName = () => CITIES.find(c => c[0] === settings.city)[1];
// The times of the chosen city: built in for Den Haag, otherwise downloaded once and kept on the phone
const CITY_TIMES = 'besvakit.times';
let days = TIMES;
function useCity() {
  days = TIMES;
  if (settings.city === DEFAULT_CITY) return;
  days = {};
  try {
    const kept = JSON.parse(localStorage.getItem(CITY_TIMES));
    if (kept?.city === settings.city) days = kept.days;
  } catch { /* download below */ }
  const city = settings.city;
  fetch(`times/${city}.json`, { cache: 'no-cache' })
    .then(r => r.ok ? r.json() : Promise.reject())
    .then(got => {
      if (city !== settings.city) return; // another city was chosen meanwhile
      days = got;
      try { localStorage.setItem(CITY_TIMES, JSON.stringify({ city, days: got })); } catch { /* still shown now */ }
      nowDrawn = ''; renderNow(); renderTimes();
    })
    .catch(() => {}); // offline: the kept copy (or "not added yet") stays
}
function timesOf(k) {
  if (!days[k]) return null;
  const [hijriTr, list] = days[k].split('|');
  const hijri = hijriTr.replace(/\p{L}+/u, month => L.hijri[month] || month);
  const [sabah, gunes, ogle, ikindi, aksam, yatsi] = list.split(' ');
  return { hijri, sabah, gunes, ogle, ikindi, aksam, yatsi };
}
const toMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
// Always the clock of the city, also when the phone is in another country
function cityNow(at = new Date()) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).formatToParts(at).map(x => [x.type, x.value]));
  return { k: `${p.year}-${p.month}-${p.day}`, sec: Number(p.hour) * 3600 + Number(p.minute) * 60 + Number(p.second) };
}

// The clocks change twice a year: how many seconds the clock will have jumped after this many seconds
function clockJump(seconds) {
  const ahead = at => { const { k, sec } = cityNow(at); return Date.parse(k) / 1000 + sec - Math.floor(at / 1000); };
  const now = new Date();
  return ahead(new Date(now.getTime() + seconds * 1000)) - ahead(now);
}

/* The six times of the top panel: the five prayers and sunrise, which ends the time of sabah */
const SLOTS = [PRAYERS[0], { id: 'gunes', get name() { return L.sunrise; } }, ...PRAYERS.slice(1)];

/* The next time (sunrise counts too) and the seconds until it, or null when the times are unknown */
function nextPrayer(k, sec) {
  const t = timesOf(k);
  if (!t) return null;
  const p = SLOTS.find(x => toMin(t[x.id]) * 60 > sec);
  if (p) return { id: p.id, time: t[p.id], left: toMin(t[p.id]) * 60 - sec };
  const next = timesOf(keyOf(addDays(dateOf(k), 1)));
  return next && { id: 'sabah', time: next.sabah, left: 86400 - sec + toMin(next.sabah) * 60 };
}
const clock = s => `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}`;

let nowDrawn = '';
function renderNow() {
  const { k, sec } = cityNow(), t = timesOf(k), n = nextPrayer(k, sec);
  $('now-left').textContent = n ? clock(n.left - clockJump(n.left)) : '';
  const state = [settings.lang, settings.city, k, n?.id].join(); // the rest only changes with the day, prayer or language
  if (state === nowDrawn) return;
  nowDrawn = state;
  $('now-date').textContent = longDate(k);
  $('now-hijri').textContent = t?.hijri || '';
  $('now-place').textContent = cityName();
  $('now-name').textContent = n ? SLOTS.find(x => x.id === n.id).name : '';
  $('now-times').innerHTML = t
    ? SLOTS.map(p => `<li${n?.id === p.id ? ' class="next" aria-current="true"' : ''}>${p.name}<b>${n?.id === p.id ? n.time : t[p.id]}</b></li>`).join('')
    : `<li class="none">${L.noTimes}</li>`;
}

/* The grid shows the times of one day per week: today, or the day you tap */
const picked = {};
const pickedDay = i => picked[i] || (WEEKS[i].includes(today) && inRange(today) ? today : WEEKS[i].find(inRange));
function renderTimes() {
  for (const i of [current - 1, current, current + 1]) fillWeek(i);
  WEEKS.forEach((w, i) => {
    const page = $('pager').children[i];
    if (!page.firstChild) return;
    const k = pickedDay(i), t = timesOf(k);
    page.querySelectorAll('.day').forEach(el => el.setAttribute('aria-pressed', el.dataset.day === k));
    page.querySelectorAll('.label small').forEach((el, r) => { el.textContent = t ? t[PRAYERS[r].id] : ''; });
  });
  const k = pickedDay(current), t = timesOf(k);
  $('day-info').innerHTML = t
    ? `<b>${longDate(k)}</b>, ${t.hijri}<br>${L.source(t.gunes, cityName())}`
    : `<b>${longDate(k)}</b><br>${L.noTimes}`;
}

/* ---------- Drawing ---------- */
const $ = id => document.getElementById(id);
const ARCH = 'M3 46V20C3 11 13 8 20 1.5C27 8 37 11 37 20V46Z';
// The sun (or moon) sits where it would be in the sky at that time
const LIGHT = {
  sabah: '<circle cx="20" cy="46" r="9"/>',
  ogle: '<circle cx="20" cy="18" r="6"/>',
  ikindi: '<circle cx="26" cy="29" r="6"/>',
  aksam: '<circle cx="20" cy="43" r="7"/>',
  yatsi: '<path d="M23 15.5a8 8 0 1 0 5.5 12.5a7 7 0 0 1-5.5-12.5Z"/>',
};
function win(p, state) {
  return `<svg class="win${state ? ' s-' + state : ''}" viewBox="0 0 40 48" aria-hidden="true">
    <path class="frame" d="${ARCH}"/><path class="sky" d="${ARCH}" fill="url(#g-${p})"/>
    <g clip-path="url(#arch)"><g class="light">${LIGHT[p]}</g></g>
    <path class="inner" d="M6.5 42.5V21C6.5 14 14 11.500 20 6C26 11.500 33.500 14 33.500 21V42.500Z"/>
    <path class="mark" d="M20 20V29L25.500 32"/></svg>`;
}
const cellLabel = (k, p) => `${p.name}, ${longDate(k)}: ${L.states[get(k, p.id)]}`;

function buildPager() {
  $('pager').innerHTML = '<div class="week"></div>'.repeat(WEEKS.length);
  goTo(current, false);
}
// A year of weeks is slow to draw at once, so a week is drawn when it, or the week beside it, comes into view
function fillWeek(i) {
  const page = $('pager').children[i], w = WEEKS[i];
  if (!page || page.firstChild) return;
  page.innerHTML = `<span class="corner"></span>${
    w.map((k, i) => `<button type="button" class="day${k === today ? ' is-today' : ''}${inRange(k) ? '' : ' off'}" data-day="${k}"${inRange(k) ? '' : ' disabled'} aria-label="${L.showTimes(longDate(k))}">${L.daysShort[i]}<b>${dateOf(k).getDate()}</b></button>`).join('')
  }${PRAYERS.map((p, r) => `<div class="label">${p.name}<small></small></div>${
    w.map(k => `<button type="button" class="cell${k === today ? ' is-today' : ''}${r === 4 ? ' last' : ''}" data-k="${k}" data-p="${p.id}"${inRange(k) && k <= today ? '' : ' disabled'} aria-label="${cellLabel(k, p)}">${win(p.id, get(k, p.id))}</button>`).join('')
  }`).join('')}`;
  w.forEach(paintDay);
}

function paintDay(k) {
  document.querySelector(`[data-day="${k}"]`)?.classList.toggle('full', dayCount(k) === 5);
}
function paintCell(k, p, animate) {
  const cell = document.querySelector(`.cell[data-k="${k}"][data-p="${p}"]`);
  if (!cell) return;
  const s = get(k, p);
  cell.firstElementChild.setAttribute('class', `win${s ? ' s-' + s : ''}${animate && prayed(s) ? ' pop' : ''}`);
  cell.setAttribute('aria-label', cellLabel(k, PRAYERS.find(x => x.id === p)));
  paintDay(k);
}

function weekStats(w) {
  const days = w.filter(inRange);
  return { done: days.reduce((n, k) => n + dayCount(k), 0), total: days.length * 5 };
}

function renderHeader() {
  const w = WEEKS[current], a = dateOf(w[0]), b = dateOf(w[6]);
  $('range').textContent = a.getMonth() === b.getMonth()
    ? `${a.getDate()} – ${b.getDate()} ${L.months[b.getMonth()]}`
    : `${a.getDate()} ${L.months[a.getMonth()]} – ${b.getDate()} ${L.months[b.getMonth()]}`;
  // December comes twice in the table, so another year is named
  if (b.getFullYear() !== dateOf(today).getFullYear()) $('range').textContent += ` ${b.getFullYear()}`;
  const here = current === weekOfToday();
  $('today').hidden = here;
  $('which').hidden = !here;
  $('which').textContent = w.includes(today) ? L.thisWeek : '';
  $('prev').disabled = current === 0;
  $('next').disabled = current === WEEKS.length - 1;

  renderTimes();

  const { done, total } = weekStats(w);
  $('done').textContent = done;
  $('total').textContent = ` / ${total}`;
  $('message').textContent = message(w, done, total);

  document.querySelectorAll('#weeks button').forEach((el, i) => {
    if (i === current) el.setAttribute('aria-current', 'true'); else el.removeAttribute('aria-current');
  });
}

function message(w, done, total) {
  if (done === total) return L.weekFull;
  if (w[0] > today) return L.weekFuture;
  if (!w.includes(today) || !inRange(today)) return L.weekPast;
  if (dayCount(today) === 5) return L.dayFull;
  const open = PRAYERS.filter(p => !get(today, p.id)).map(p => p.name);
  if (!open.length) return L.dayKaza;
  if (open.length === 5) return L.dayEmpty;
  return L.dayLeft(open.join(', '));
}

function renderWeeks() {
  $('weeks').innerHTML = WEEKS.map((w, i) => {
    const { done, total } = weekStats(w), h = 45 * done / total, d = dateOf(w[0]);
    return `<button type="button" data-w="${i}" aria-label="${L.weekAria(longDate(w[0]), done, total)}">
      <svg viewBox="0 0 40 48" aria-hidden="true"><path class="frame" d="${ARCH}"/><g clip-path="url(#arch)"><rect x="0" y="${46 - h}" width="40" height="46"/></g></svg>${d.getDate()}.${d.getMonth() + 1}</button>`;
  }).join('');
}

/* Past empty boxes, counted only from the first day the user filled in */
function gaps() {
  const first = Object.keys(data).filter(inRange).sort()[0];
  if (!first) return [];
  return WEEKS.flat().filter(k => inRange(k) && k >= first && k < today)
    .flatMap(k => PRAYERS.filter(p => !get(k, p.id)).map(p => [k, p.id]));
}

function renderKaza() {
  const list = Object.keys(data).sort().flatMap(k => PRAYERS.filter(p => get(k, p.id) === 'l').map(p => [k, p]));
  $('kaza-n').textContent = list.length ? L.kazaCount(list.length) : '';
  $('kaza').innerHTML = (showAll ? list : list.slice(0, 5)).map(([k, p]) =>
    `<li>${win(p.id, 'l')}<div>${p.name}<small>${longDate(k)}</small></div><button type="button" class="solid" data-k="${k}" data-p="${p.id}" aria-label="${L.kazaAria(p.name, longDate(k))}">${L.prayedBtn}</button></li>`).join('');
  $('more').hidden = list.length <= 5;
  $('more').textContent = showAll ? L.showLess : L.showAll(list.length);
  $('kaza-empty').hidden = list.length > 0;
  $('kaza-empty').textContent = L.kazaEmpty;

  const g = gaps();
  $('gaps').hidden = !g.length;
  $('gaps').innerHTML = g.length
    ? `<p>${L.gaps(g.length)}</p><button type="button" class="solid">${L.gapsBtn}</button>` : '';
}

// One verse a day, in turn: everybody sees the same one, and it changes at midnight
function renderVerse() {
  const [text, from] = VERSES[Date.parse(today) / 864e5 % VERSES.length][settings.lang];
  $('verse-text').textContent = text;
  $('verse-from').textContent = from;
}

function renderInfo() { renderWeeks(); renderHeader(); renderKaza(); renderVerse(); }

/* ---------- Changes and undo ---------- */
let undoList = null, toastTimer;
function apply(changes, animate) {
  const before = changes.map(([k, p]) => [k, p, get(k, p)]);
  for (const [k, p, s] of changes) {
    if (s) (data[k] = data[k] || {})[p] = s;
    else if (data[k]) { delete data[k][p]; if (!Object.keys(data[k]).length) delete data[k]; }
    paintCell(k, p, animate);
  }
  const ok = save();
  renderInfo();
  if (!ok) toast(L.saveFail);
  return { before, ok };
}
function change(changes, text) {
  const { before, ok } = apply(changes, true);
  if (ok && text) toast(text, before);
}
function toast(text, undo) {
  undoList = undo || null;
  $('toast').firstElementChild.textContent = text;
  $('toast').lastElementChild.hidden = !undo;
  $('toast').classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, 5000);
}
function hideToast() { clearTimeout(toastTimer); $('toast').classList.remove('show'); }

$('pager').addEventListener('click', e => {
  const day = e.target.closest('.day');
  if (day && !day.disabled) { picked[current] = day.dataset.day; renderTimes(); return; }
  const cell = e.target.closest('.cell');
  if (!cell || cell.disabled || held) return;
  mark(cell, NEXT[get(cell.dataset.k, cell.dataset.p)]);
});
function mark(cell, s) {
  const { k, p } = cell.dataset, name = PRAYERS.find(x => x.id === p).name;
  navigator.vibrate?.(s === 'd' ? 12 : 6);
  change([[k, p, s]], s === 'l' ? L.addedOne(name) : s === 'm' ? L.madeUp : null);
  if (s !== 'l' && s !== 'm') hideToast();
  if (s === 'd' && dayCount(k) === 5) toast(L.fiveDone);
}

// Press and hold an empty or kaza box = made up. Moving the finger (swiping or scrolling) cancels it.
const HOLD_MS = 450, STEP_MS = 50;
let held = false, pressed = null, holdTimer;
function hold(cell) {
  clearInterval(holdTimer);
  if (!cell || cell.disabled || held) return;
  held = !!pressed; // the click that may follow this press must not count as a tap
  if (['', 'l'].includes(get(cell.dataset.k, cell.dataset.p))) mark(cell, 'm');
}
function release() {
  clearInterval(holdTimer);
  pressed = null;
  setTimeout(() => { if (!pressed) held = false; }, 50);
}
$('pager').addEventListener('pointerdown', e => {
  const cell = e.target.closest('.cell');
  clearInterval(holdTimer);
  held = false;
  pressed = cell && { x: e.clientX, y: e.clientY };
  if (!cell || e.button !== 0 || !e.isPrimary) return;
  // Count the press in small steps. If the phone freezes, that time does not count,
  // so a short tap during a hiccup never turns into a kaza.
  let time = 0, last = performance.now();
  holdTimer = setInterval(() => {
    const now = performance.now();
    time += Math.min(now - last, 2 * STEP_MS);
    last = now;
    if (time >= HOLD_MS) hold(cell);
  }, STEP_MS);
});
$('pager').addEventListener('pointermove', e => {
  if (pressed && Math.hypot(e.clientX - pressed.x, e.clientY - pressed.y) > 10) clearInterval(holdTimer);
});
for (const type of ['pointerup', 'pointercancel']) window.addEventListener(type, release);
$('pager').addEventListener('scroll', () => clearInterval(holdTimer), { passive: true });
// Also the phone's own long press, a right click, and the menu key on a keyboard
$('pager').addEventListener('contextmenu', e => {
  const cell = e.target.closest('.cell');
  if (!cell) return;
  e.preventDefault();
  hold(cell);
});

$('kaza').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  navigator.vibrate?.(12);
  change([[b.dataset.k, b.dataset.p, 'm']], L.madeUp);
});
$('gaps').addEventListener('click', e => {
  if (!e.target.closest('button')) return;
  const g = gaps();
  change(g.map(([k, p]) => [k, p, 'l']), L.addedMany(g.length));
});
$('toast').lastElementChild.addEventListener('click', () => {
  if (undoList) apply(undoList, false);
  hideToast();
});
$('more').addEventListener('click', () => { showAll = !showAll; renderKaza(); });

/* ---------- Moving between weeks ---------- */
let width = 0;
let target = null; // week a button is sliding to; scroll events are ignored until it arrives
function goTo(i, smooth = true) {
  const el = $('pager'), from = current;
  current = Math.max(0, Math.min(WEEKS.length - 1, i));
  const slide = smooth && Math.abs(current - from) === 1 && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  target = slide ? current : null;
  el.scrollTo({ left: current * el.clientWidth, behavior: slide ? 'smooth' : 'instant' });
  renderHeader();
}
$('pager').addEventListener('scroll', () => {
  const el = $('pager');
  if (el.clientWidth !== width) return; // rotating: the resize observer fixes the position
  if (target !== null) {
    if (Math.abs(el.scrollLeft - target * width) < 2) target = null;
    return;
  }
  const i = Math.round(el.scrollLeft / width);
  if (i !== current) { current = i; renderHeader(); }
}, { passive: true });
for (const type of ['touchstart', 'wheel']) $('pager').addEventListener(type, () => { target = null; }, { passive: true });
new ResizeObserver(() => { width = $('pager').clientWidth; goTo(current, false); }).observe($('pager'));
$('prev').addEventListener('click', () => goTo(current - 1));
$('next').addEventListener('click', () => goTo(current + 1));
$('today').addEventListener('click', () => goTo(weekOfToday()));
$('weeks').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (b) goTo(Number(b.dataset.w));
});

/* ---------- Backup ---------- */
$('export').addEventListener('click', () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify({ app: 'besvakit', version: 1, data }, null, 1)], { type: 'application/json' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: `bes-vakit-${today}.json` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});
$('import').addEventListener('click', () => $('file').click());
$('file').addEventListener('change', async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  let loaded;
  try { const j = JSON.parse(await file.text()); if (j.app === 'besvakit') loaded = clean(j.data); } catch { /* handled below */ }
  if (!loaded) return toast(L.badFile);
  if (Object.keys(data).length && !confirm(L.replace)) return;
  data = loaded;
  const ok = save();
  buildPager(); renderInfo();
  toast(ok ? L.restored : L.saveFail);
});

/* ---------- Menu ---------- */
const systemDark = matchMedia('(prefers-color-scheme: dark)');
function applyTheme() {
  const theme = settings.theme === 'auto' ? (systemDark.matches ? 'dark' : 'light') : settings.theme;
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]').content = theme === 'dark' ? '#10162b' : '#e9edf3';
}
systemDark.addEventListener('change', applyTheme);

function applyLanguage() {
  L = STR[settings.lang];
  document.documentElement.lang = settings.lang;
  document.querySelectorAll('[data-t]').forEach(el => { el.textContent = L[el.dataset.t]; });
  document.querySelectorAll('[data-aria]').forEach(el => el.setAttribute('aria-label', L[el.dataset.aria]));
  document.querySelectorAll('[data-ph]').forEach(el => { el.placeholder = L[el.dataset.ph]; });
  $('legend').innerHTML = L.legend.map(([s, t, how]) => `<li>${win('aksam', s)}<span><b>${t}</b>${how}</span></li>`).join('');
  renderWeeks();
  buildPager();
  renderKaza();
  renderVerse();
  renderNow();
  window.renderSync?.();
  window.renderUpdate?.();
}
function markOptions() {
  document.querySelectorAll('[data-set]').forEach(b => b.setAttribute('aria-pressed', settings[b.dataset.set] === b.dataset.value));
  $('city-value').textContent = cityName();
  for (const key of ['lang', 'theme']) $(`${key}-value`).textContent = document.querySelector(`[data-set="${key}"][data-value="${settings[key]}"]`).textContent;
}
$('menu-open').addEventListener('click', () => {
  hideToast();
  document.querySelectorAll('#menu details').forEach(d => { d.open = false; });
  $('city-search').value = '';
  filterCities();
  $('menu').showModal();
});
$('menu-close').addEventListener('click', () => $('menu').close());
$('menu').addEventListener('click', e => {
  if (e.target === $('menu')) return $('menu').close(); // tapped beside the menu
  const b = e.target.closest('[data-set]');
  if (!b) return;
  settings[b.dataset.set] = b.dataset.value;
  try { localStorage.setItem(SETTINGS, JSON.stringify(settings)); } catch { /* works until the app is closed */ }
  if (b.dataset.set === 'lang') applyLanguage();
  else if (b.dataset.set === 'city') { useCity(); nowDrawn = ''; renderNow(); renderTimes(); b.closest('details').open = false; }
  else applyTheme();
  markOptions(); // after the language change, so the names shown are translated too
});

// Inside the Android app the menu can also place the widget; in a browser this button stays hidden
$('add-widget').hidden = !window.BesVakitApp?.addWidget;
$('add-widget').addEventListener('click', () => { $('menu').close(); BesVakitApp.addWidget(); });

// The same for the prayer times as a notification. The app calls markNotice again after the phone asked for permission.
$('notice').hidden = !window.BesVakitApp?.notice;
function markNotice() { if (!$('notice').hidden) $('notice').setAttribute('aria-checked', BesVakitApp.notice()); }
$('notice').addEventListener('click', () => BesVakitApp.setNotice($('notice').getAttribute('aria-checked') !== 'true'));
$('menu-open').addEventListener('click', markNotice);

/* ---------- Cities ---------- */
$('cities').innerHTML = CITIES.map(([id, name]) => `<button type="button" data-set="city" data-value="${id}">${name}</button>`).join('');
// Search without caring about capitals or accents: "ijssel" finds "IJssel", "s-hertogenbosch" finds "'s-Hertogenbosch"
const plain = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').replace(/[^a-z0-9]/g, '');
function filterCities() {
  const q = plain($('city-search').value);
  let shown = 0;
  for (const b of $('cities').children) { b.hidden = !plain(b.textContent).includes(q); shown += !b.hidden; }
  $('city-none').hidden = shown > 0;
}
$('city-search').addEventListener('input', filterCities);
$('city-details').addEventListener('toggle', () => {
  if (!$('city-details').open) return;
  $('cities').querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'center' });
});

/* ---------- Start ---------- */
useCity();
applyTheme();
applyLanguage();
markOptions();

// A new day may have started while the app was in the background
function checkDay() {
  const now = keyOf(new Date());
  if (now === today) return;
  today = now;
  for (const i in picked) delete picked[i];
  current = weekOfToday();
  buildPager(); renderInfo();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) { checkDay(); renderNow(); } });
setInterval(checkDay, 10000);
setInterval(renderNow, 1000);

navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
