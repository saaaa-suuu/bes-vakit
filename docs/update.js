'use strict';

/* Inside the Android app only: tells when a newer app was published, and lets the app install it.
   The website itself always updates on its own (sw.js). */
const LATEST = location.hostname === 'localhost' ? 'latest.json' : 'https://api.github.com/repos/saaaa-suuu/bes-vakit/releases/latest';
const LATER = 'besvakit.later', HOUR = 36e5;
let newer = null, lastLook = 0, updating = 0, wanted = false; // wanted: the user wants the update now, also after an earlier "later"

// Apps up to 1.5 could not tell their version yet; 1.5 is the first with the notification
const appVersion = () => BesVakitApp.version?.() || (BesVakitApp.notice ? '1.5' : '1.0');
function isNewer(a, b) {
  const x = a.split('.').map(Number), y = b.split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
}
async function lookForUpdate() {
  if (!window.BesVakitApp || location.hostname.endsWith('.workers.dev') || Date.now() - lastLook < HOUR) return;
  lastLook = Date.now();
  try {
    const got = await (await fetch(LATEST, { cache: 'no-cache' })).json();
    const version = String(got.tag_name).replace(/^v/, ''), file = got.assets.find(a => a.name === 'BesVakit.apk');
    newer = /^\d+(\.\d+)+$/.test(version) && file && isNewer(version, appVersion()) ? { version, url: file.browser_download_url } : null;
  } catch { lastLook = 0; /* offline: look again next time */ }
  renderUpdate();
}
/** The way through the browser, and what to do when a Samsung blocks the app. */
function showHelp(on) { $('update-browser').hidden = $('update-help').hidden = !on; }
/** Also called by the app itself when nothing was installed. */
function renderUpdate() {
  clearTimeout(updating);
  updating = 0;
  let later = null;
  try { later = JSON.parse(localStorage.getItem(LATER)); } catch { /* ask */ }
  $('update').hidden = !newer || (!wanted && later?.version === newer.version && later.day === today); // "later" = ask again tomorrow
  $('update-setting').hidden = !newer;
  showHelp(wanted);
  if (newer) $('update-value').textContent = newer.version;
  if (newer) $('update-text').textContent = L.updateText(newer.version);
}
function startUpdate() {
  if (!BesVakitApp.update) { location.href = newer.url; return; } // an older app: the browser downloads it
  $('update-text').textContent = L.updateBusy;
  wanted = true;
  $('update').hidden = false;
  clearTimeout(updating);
  // Still here after a while: the phone did not do it, so offer the way through the browser too
  updating = setTimeout(() => { updating = 0; showHelp(true); }, 20000);
  BesVakitApp.update(newer.url);
}
$('update-now').addEventListener('click', startUpdate);
$('update-browser').addEventListener('click', () => { location.href = newer.url; });
// After "later" the update stays in the settings
$('update-setting').addEventListener('click', () => { $('menu').close(); scrollTo(0, 0); startUpdate(); });
$('update-later').addEventListener('click', () => {
  try { localStorage.setItem(LATER, JSON.stringify({ version: newer.version, day: today })); } catch { /* hidden until the next start */ }
  wanted = false;
  clearTimeout(updating);
  updating = 0;
  $('update').hidden = true;
});
// The version of the app, at the bottom of the settings
$('menu-open').addEventListener('click', () => {
  $('version').hidden = !window.BesVakitApp?.version;
  if (!$('version').hidden) $('version').textContent = L.version(appVersion());
});
lookForUpdate();
document.addEventListener('visibilitychange', () => { if (!document.hidden) { if (!updating) renderUpdate(); lookForUpdate(); } });
