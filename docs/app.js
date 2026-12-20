'use strict';

/* ---------- Settings: change END to add more months ---------- */
const START = '2026-12-01';
const END = '2027-01-31';

const PRAYERS = [
  { id: 'sabah', name: 'Sabah' },
  { id: 'ogle', name: 'Öğle' },
  { id: 'ikindi', name: 'İkindi' },
  { id: 'aksam', name: 'Akşam' },
  { id: 'yatsi', name: 'Yatsı' },
];
const DAYS_SHORT = ['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'];
const DAYS = ['Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi', 'Pazar'];
const MONTHS = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];

/* Cell states: undefined = empty, d = prayed, l = to make up later, m = made up */
const STATE_TEXT = { d: 'kılındı', l: 'kazaya kaldı', m: 'kazası kılındı' };
const NEXT = { '': 'd', d: 'l', l: '', m: 'l' };

/* ---------- Dates (local time, keys like 2026-12-20) ---------- */
const pad = n => String(n).padStart(2, '0');
const keyOf = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const dateOf = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const weekday = d => (d.getDay() + 6) % 7; // Monday = 0
const longDate = k => { const d = dateOf(k); return `${d.getDate()} ${MONTHS[d.getMonth()]} ${DAYS[weekday(d)]}`; };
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
    for (const p of PRAYERS) if (['d', 'l', 'm'].includes(day[p.id])) (out[k] ||= {})[p.id] = day[p.id];
  }
  return out;
}
let data = {};
try { data = clean(JSON.parse(localStorage.getItem(STORE))); } catch { /* start empty */ }
function save() {
  try { localStorage.setItem(STORE, JSON.stringify(data)); return true; } catch { return false; }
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
const CITY = 'Den Haag', ZONE = 'Europe/Amsterdam';
function timesOf(k) {
  if (!TIMES[k]) return null;
  const [hijri, list] = TIMES[k].split('|');
  const [sabah, gunes, ogle, ikindi, aksam, yatsi] = list.split(' ');
  return { hijri, sabah, gunes, ogle, ikindi, aksam, yatsi };
}
const toMin = t => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const duration = n => [n >= 60 ? `${Math.floor(n / 60)} sa` : '', n % 60 ? `${n % 60} dk` : ''].filter(Boolean).join(' ');

// Always the clock of the city, also when the phone is in another country
function cityNow() {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone: ZONE, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date()).map(x => [x.type, x.value]));
  return { k: `${p.year}-${p.month}-${p.day}`, min: Number(p.hour) * 60 + Number(p.minute) };
}

/* Which prayer time is it, and what comes next? Returns null when the times are unknown. */
function nowInfo(k, min) {
  const t = timesOf(k);
  if (!t) return null;
  const at = id => toMin(t[id]);
  const step = (prayer, label, id) => ({ prayer, label, time: t[id], left: at(id) - min });
  if (min < at('sabah')) return step('yatsi', 'İmsak', 'sabah'); // last night's yatsı continues
  if (min < at('gunes')) return step('sabah', 'Güneş', 'gunes');
  if (min < at('ogle')) return step(null, 'Öğle', 'ogle');
  if (min < at('ikindi')) return step('ogle', 'İkindi', 'ikindi');
  if (min < at('aksam')) return step('ikindi', 'Akşam', 'aksam');
  if (min < at('yatsi')) return step('aksam', 'Yatsı', 'yatsi');
  const next = timesOf(keyOf(addDays(dateOf(k), 1)));
  return next ? { prayer: 'yatsi', label: 'İmsak', time: next.sabah, left: 1440 - min + toMin(next.sabah) } : { prayer: 'yatsi' };
}

function renderNow() {
  const { k, min } = cityNow(), n = nowInfo(k, min);
  $('now').hidden = !n;
  if (!n) return;
  const name = PRAYERS.find(p => p.id === n.prayer)?.name;
  const left = n.time ? `${name ? n.label + ' ' : ''}${n.time}, ${duration(n.left)} kaldı` : '';
  const html = `${win(n.prayer || 'ogle', n.prayer ? 'd' : '')}<div><strong>${name ? `Şimdi ${name} vakti` : `Sıradaki vakit ${n.label}`}</strong><span>${left}</span></div>`;
  if ($('now').dataset.html !== html) { $('now').dataset.html = html; $('now').innerHTML = html; }
}

/* The grid shows the times of one day per week: today, or the day you tap */
const picked = {};
const pickedDay = i => picked[i] || (WEEKS[i].includes(today) && inRange(today) ? today : WEEKS[i].find(inRange));
function renderTimes() {
  WEEKS.forEach((w, i) => {
    const k = pickedDay(i), t = timesOf(k), page = $('pager').children[i];
    page.querySelectorAll('.day').forEach(el => el.setAttribute('aria-pressed', el.dataset.day === k));
    page.querySelectorAll('.label small').forEach((el, r) => { el.textContent = t ? t[PRAYERS[r].id] : ''; });
  });
  const k = pickedDay(current), t = timesOf(k);
  $('day-info').innerHTML = t
    ? `<b>${longDate(k)}</b>, ${t.hijri}<br>Güneş ${t.gunes}. Vakitler: ${CITY}, Diyanet`
    : `<b>${longDate(k)}</b><br>Bu günün vakitleri henüz eklenmedi.`;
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
const cellLabel = (k, p) => `${p.name}, ${longDate(k)}: ${STATE_TEXT[get(k, p.id)] || 'boş'}`;

function buildPager() {
  $('pager').innerHTML = WEEKS.map(w => `<div class="week"><span class="corner"></span>${
    w.map((k, i) => `<button type="button" class="day${k === today ? ' is-today' : ''}${inRange(k) ? '' : ' off'}" data-day="${k}"${inRange(k) ? '' : ' disabled'} aria-label="${longDate(k)} vakitlerini göster">${DAYS_SHORT[i]}<b>${dateOf(k).getDate()}</b></button>`).join('')
  }${PRAYERS.map((p, r) => `<div class="label">${p.name}<small></small></div>${
    w.map(k => `<button type="button" class="cell${k === today ? ' is-today' : ''}${r === 4 ? ' last' : ''}" data-k="${k}" data-p="${p.id}"${inRange(k) && k <= today ? '' : ' disabled'} aria-label="${cellLabel(k, p)}">${win(p.id, get(k, p.id))}</button>`).join('')
  }`).join('')}</div>`).join('');
  WEEKS.flat().forEach(paintDay);
  goTo(current, false);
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
    ? `${a.getDate()} – ${b.getDate()} ${MONTHS[b.getMonth()]}`
    : `${a.getDate()} ${MONTHS[a.getMonth()]} – ${b.getDate()} ${MONTHS[b.getMonth()]}`;
  const here = current === weekOfToday();
  $('today').hidden = here;
  $('which').hidden = !here;
  $('which').textContent = w.includes(today) ? 'Bu hafta' : '';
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
  if (done === total) return 'Haftanın bütün pencereleri aydınlandı. Allah kabul etsin.';
  if (w[0] > today) return 'Bu hafta henüz başlamadı.';
  if (!w.includes(today) || !inRange(today)) return 'vakit kılındı.';
  if (dayCount(today) === 5) return 'Bugün beş vakit tamam. Allah kabul etsin.';
  const open = PRAYERS.filter(p => !get(today, p.id)).map(p => p.name);
  if (!open.length) return 'Bugünden kaza kaldı. Hazır olunca kılarsın.';
  if (open.length === 5) return 'Bugünün pencereleri seni bekliyor.';
  return `Bugün kalan: ${open.join(', ')}`;
}

function renderWeeks() {
  $('weeks').innerHTML = WEEKS.map((w, i) => {
    const { done, total } = weekStats(w), h = 45 * done / total, d = dateOf(w[0]);
    return `<button type="button" data-w="${i}" aria-label="${longDate(w[0])} haftası, ${done} / ${total}">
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
  $('kaza-n').textContent = list.length ? `${list.length} namaz` : '';
  $('kaza').innerHTML = (showAll ? list : list.slice(0, 5)).map(([k, p]) =>
    `<li>${win(p.id, 'l')}<div>${p.name}<small>${longDate(k)}</small></div><button type="button" class="solid" data-k="${k}" data-p="${p.id}" aria-label="${p.name}, ${longDate(k)} kazasını kıldım">Kıldım</button></li>`).join('');
  $('more').hidden = list.length <= 5;
  $('more').textContent = showAll ? 'Daha az göster' : `Hepsini göster (${list.length})`;
  $('kaza-empty').hidden = list.length > 0;
  $('kaza-empty').textContent = 'Bekleyen kazan yok. Bir vakti kaçırırsan kutusuna iki kez dokun, burada seni bekler.';

  const g = gaps();
  $('gaps').hidden = !g.length;
  $('gaps').innerHTML = g.length
    ? `<p>Geçmişte ${g.length} boş kutu var. Kıldıysan doldur, kılamadıysan kazaya ekle.</p><button type="button" class="solid">Kazaya ekle</button>` : '';
}

function renderInfo() { renderWeeks(); renderHeader(); renderKaza(); }

/* ---------- Changes and undo ---------- */
let undoList = null, toastTimer;
function apply(changes, animate) {
  const before = changes.map(([k, p]) => [k, p, get(k, p)]);
  for (const [k, p, s] of changes) {
    if (s) (data[k] ||= {})[p] = s;
    else if (data[k]) { delete data[k][p]; if (!Object.keys(data[k]).length) delete data[k]; }
    paintCell(k, p, animate);
  }
  const ok = save();
  renderInfo();
  if (!ok) toast('Kaydedilemedi. Telefonun hafızasını kontrol et.');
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
  if (!cell || cell.disabled) return;
  const { k, p } = cell.dataset, s = NEXT[get(k, p)], name = PRAYERS.find(x => x.id === p).name;
  navigator.vibrate?.(s === 'd' ? 12 : 6);
  change([[k, p, s]], s === 'l' ? `${name} kaza listene eklendi.` : null);
  if (s !== 'l') hideToast();
  if (s === 'd' && dayCount(k) === 5) toast('Beş vakit tamam. Allah kabul etsin.');
});

$('kaza').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  navigator.vibrate?.(12);
  change([[b.dataset.k, b.dataset.p, 'm']], 'Kazanı kıldın. Allah kabul etsin.');
});
$('gaps').addEventListener('click', e => {
  if (!e.target.closest('button')) return;
  const g = gaps();
  change(g.map(([k, p]) => [k, p, 'l']), `${g.length} namaz kaza listene eklendi.`);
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
  if (!loaded) return toast('Bu dosya bir Beş Vakit yedeği değil.');
  if (Object.keys(data).length && !confirm('Şu anki kayıtların yerine yedek yüklensin mi?')) return;
  data = loaded;
  const ok = save();
  buildPager(); renderInfo();
  toast(ok ? 'Yedek yüklendi.' : 'Kaydedilemedi. Telefonun hafızasını kontrol et.');
});

/* ---------- Start ---------- */
$('legend').innerHTML = [['d', 'Kıldım', '1 dokunuş'], ['l', 'Kazaya kaldı', '2 dokunuş'], ['m', 'Kaza ettim', 'listeden']]
  .map(([s, t, how]) => `<li>${win('aksam', s)}<span><b>${t}</b>${how}</span></li>`).join('');

renderWeeks();
buildPager();
renderKaza();
renderNow();

// A new day may have started while the app was in the background
function checkDay() {
  renderNow();
  const now = keyOf(new Date());
  if (now === today) return;
  today = now;
  for (const i in picked) delete picked[i];
  current = weekOfToday();
  buildPager(); renderInfo();
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkDay(); });
setInterval(checkDay, 10000);

navigator.storage?.persist?.().catch(() => {});
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
