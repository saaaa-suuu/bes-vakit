'use strict';

/* Keeps the records of your own devices the same. The pairing code is the key: the records are locked with it on
   the device, so the server (server/worker.js) only ever sees unreadable text. Per box the last change counts. */
const SYNC = location.hostname === 'localhost' ? 'http://localhost:8787' : 'https://besvakit-sync.besvakit.workers.dev'; // on this computer: npx wrangler dev
const PAIR = 'besvakit.pair';
const LETTERS = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // no I, L, O or U: easy to mix up

let code = '', keys = null, rev = 0;         // rev: the newest version of the server that is already in this device
let changed = false, running = false, again = false, syncTimer;
let status = '', lastSync = null;

/* ---------- Code and encryption ---------- */
const tidyCode = s => s.toUpperCase().replace(/O/g, '0').replace(/[IİL]/g, '1').replace(/[^0-9A-Z]/g, '');
const goodCode = s => s.length === 16 && [...s].every(c => LETTERS.includes(c));
const showCode = s => s.match(/.{4}/g).join('-');
const newCode = () => [...crypto.getRandomValues(new Uint8Array(16))].map(n => LETTERS[n & 31]).join('');

async function keysOf(c) {
  const text = s => new TextEncoder().encode(s);
  const base = await crypto.subtle.importKey('raw', text(c), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-512', salt: text('besvakit-sync-1'), iterations: 100000 }, base, 512));
  return {
    id: [...bits.slice(0, 32)].map(b => b.toString(16).padStart(2, '0')).join(''), // the name on the server
    key: await crypto.subtle.importKey('raw', bits.slice(32), 'AES-GCM', false, ['encrypt', 'decrypt']),
  };
}
async function lock(boxes, key) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const secret = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(boxes))));
  let s = '';
  for (const b of [iv, secret]) for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192));
  return `1.${btoa(s)}`;
}
async function unlock(body, key) {
  const all = Uint8Array.from(atob(body.slice(2)), c => c.charCodeAt(0));
  return tidyBoxes(JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: all.slice(0, 12) }, key, all.slice(12)))));
}

/* ---------- Boxes: { '2026-12-24 sabah': ['d', time of the last change] } ---------- */
function tidyBoxes(raw) {
  const out = {};
  for (const [name, box] of Object.entries(raw || {})) {
    const [k, p] = name.split(' ');
    if (/^\d{4}-\d{2}-\d{2}$/.test(k) && PRAYERS.some(x => x.id === p) && ['', 'd', 'l', 'm'].includes(box?.[0]) && Number.isSafeInteger(box[1]) && box[1] >= 0) out[name] = [box[0], box[1]];
  }
  return out;
}
function myBoxes() {
  const out = {};
  for (const k of new Set([...Object.keys(data), ...Object.keys(stamps)])) {
    for (const { id } of PRAYERS) {
      const s = get(k, id), t = stamps[k]?.[id] || 0;
      if (s || t) out[`${k} ${id}`] = [s, t];
    }
  }
  return out;
}
// The last change wins. Marks from before this was kept have no time: then a filled box wins from an empty one.
const RANK = ['', 'l', 'd', 'm'];
const wins = (a, b) => !b || (a[1] !== b[1] ? a[1] > b[1] : RANK.indexOf(a[0]) > RANK.indexOf(b[0]));

/* Puts the newer boxes of the other device in this one. Returns true when this device has something newer itself. */
function takeOver(theirs) {
  const mine = myBoxes(), news = [];
  for (const [name, box] of Object.entries(theirs)) if (wins(box, mine[name])) news.push([...name.split(' '), ...box]);
  for (const [k, p, s, t] of news) {
    (stamps[k] = stamps[k] || {})[p] = t;
    if (s) (data[k] = data[k] || {})[p] = s;
    else if (data[k]) { delete data[k][p]; if (!Object.keys(data[k]).length) delete data[k]; }
  }
  if (news.length) {
    save(true);
    for (const [k, p] of news) paintCell(k, p);
    renderInfo();
  }
  return Object.entries(mine).some(([name, box]) => wins(box, theirs[name]));
}

/* ---------- Talking to the server ---------- */
const ask = (id, query, options) => fetch(`${SYNC}/${id}${query}`, { cache: 'no-store', signal: AbortSignal.timeout?.(15000), ...options });

async function round() {
  const { id, key } = keys, mine = code;
  const res = await ask(id, rev ? `?rev=${rev}` : '');
  if (mine !== code) return;
  if (res.status === 200) {
    const got = await res.json(), boxes = await unlock(got.body, key);
    if (mine !== code) return;
    if (takeOver(boxes)) changed = true;
    rev = got.rev;
  } else if (res.status === 404) { rev = 0; changed = true; }
  else if (res.status !== 204) throw new Error(`server ${res.status}`);

  for (let i = 0; changed && i < 5; i++) {
    changed = false; // a tap from here on sets it again
    let sent;
    try { sent = await ask(id, '', { method: 'POST', body: JSON.stringify({ rev, body: await lock(myBoxes(), key) }) }); }
    catch (e) { changed = true; throw e; }
    if (mine !== code) return;
    if (sent.status !== 200 && sent.status !== 409) { changed = true; throw new Error(`server ${sent.status}`); }
    const got = await sent.json();
    if (sent.status === 409) { // another device was first: take its changes and try again
      const boxes = got.body ? await unlock(got.body, key) : {};
      if (mine !== code) return;
      changed = takeOver(boxes) || changed;
    }
    rev = got.rev;
  }
}
async function sync() {
  if (!code || !SYNC) return;
  if (running) { again = true; return; }
  running = true;
  try {
    keys = keys || await keysOf(code);
    await round();
    status = 'ok'; lastSync = new Date();
  } catch { status = 'wait'; }
  running = false;
  renderSync();
  if (again) { again = false; syncSoon(); }
}
function syncSoon() { clearTimeout(syncTimer); syncTimer = setTimeout(sync, 800); }
// Called by save() after every change on this device
function syncChanged() { changed = true; if (code) syncSoon(); }

function pair(c, k, start) {
  code = c; keys = k; rev = start; changed = true; status = '';
  try { if (c) localStorage.setItem(PAIR, c); else localStorage.removeItem(PAIR); } catch { /* until the app is closed */ }
  renderSync();
}

/* ---------- Menu ---------- */
function renderSync() {
  $('sync-details').hidden = !SYNC;
  $('sync-value').textContent = code ? L.syncOn : L.syncOff;
  $('sync-off').hidden = !!code;
  $('sync-on').hidden = !code;
  $('sync-code').textContent = code ? showCode(code) : '';
  $('sync-status').textContent = !code ? '' : status === 'wait' ? L.syncWait
    : lastSync ? L.syncLast(`${pad(lastSync.getHours())}:${pad(lastSync.getMinutes())}`) : '';
}
const syncNote = text => { $('sync-note').textContent = text; };
async function busy(work) {
  const buttons = $('sync-off').querySelectorAll('button');
  buttons.forEach(b => { b.disabled = true; });
  syncNote(L.syncBusy);
  try { syncNote(await work() || ''); } catch { syncNote(L.syncNoNet); }
  buttons.forEach(b => { b.disabled = false; });
}
// The code is only shown once the records are really on the server, so it always works on the other device
$('sync-new').addEventListener('click', () => busy(async () => {
  const c = newCode(), k = await keysOf(c);
  const res = await ask(k.id, '', { method: 'POST', body: JSON.stringify({ rev: 0, body: await lock(myBoxes(), k.key) }) });
  if (res.status !== 200) throw new Error();
  pair(c, k, 1);
  sync();
}));
$('sync-form').addEventListener('submit', e => {
  e.preventDefault();
  const c = tidyCode($('sync-input').value);
  if (!goodCode(c)) return syncNote(L.syncBad);
  $('sync-input').blur();
  busy(async () => {
    const k = await keysOf(c), res = await ask(k.id, '');
    if (res.status === 404) return L.syncUnknown;
    if (res.status !== 200) throw new Error();
    pair(c, k, 0);
    $('sync-input').value = '';
    await sync();
  });
});
$('sync-copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(showCode(code)); $('sync-copy').textContent = L.syncCopied; }
  catch { getSelection().selectAllChildren($('sync-code')); }
  setTimeout(() => { $('sync-copy').textContent = L.syncCopy; }, 2000);
});
$('sync-stop').addEventListener('click', () => { if (confirm(L.syncStopAsk)) { pair('', null, 0); syncNote(''); } });
$('menu-open').addEventListener('click', () => syncNote(''));

/* ---------- Start ---------- */
try { const kept = localStorage.getItem(PAIR); if (kept && goodCode(kept)) code = kept; } catch { /* not paired */ }
renderSync();
sync();
document.addEventListener('visibilitychange', () => { clearTimeout(syncTimer); sync(); }); // also on leaving: send the last tap
window.addEventListener('online', sync);
setInterval(() => { if (!document.hidden) sync(); }, 20000);
