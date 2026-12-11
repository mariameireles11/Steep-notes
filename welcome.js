/* =========================================================
   STEEP NOTES · WELCOME PAGE BEHAVIOUR
   1. Remembers that this device has seen the page (index.html stops sending people here)
   2. Paints the header in today's season colour, like the app
   3. Returning visitors (own tastings or drafts on this device): Log · Notebook + "Welcome back"
   Reads the same localStorage keys as script.js. Writes only steepnotes.welcomeSeen.
   ========================================================= */

const SEASON_COLOURS = {
  winter: { kanji: '冬', color: '#2e4b71', tint: '#a1aebf' },
  spring: { kanji: '春', color: '#d9849b', tint: '#eec8d2' },
  summer: { kanji: '夏', color: '#3f8f68', tint: '#a9cdbb' },
  autumn: { kanji: '秋', color: '#a35e47', tint: '#d6b7ac' }
};

function read(key) {
  try { return localStorage.getItem(key); } catch (e) { return null; }
}

// 1 · Seen
try { localStorage.setItem('steepnotes.welcomeSeen', '1'); } catch (e) { /* storage blocked: links carry #log anyway */ }

// 2 · Season (same rule as script.js: meteorological, south shifted 6 months)
(function paintSeason() {
  let month = new Date().getMonth();
  if (read('steepnotes.hemi') === 'south') month = (month + 6) % 12;
  const season = (month === 11 || month < 2) ? 'winter' : month < 5 ? 'spring' : month < 8 ? 'summer' : 'autumn';
  const s = SEASON_COLOURS[season];
  document.documentElement.style.setProperty('--season', s.color);
  document.documentElement.style.setProperty('--season-tint', s.tint);
  document.getElementById('seasonKanji').textContent = s.kanji;
})();

// 3 · Returning visitor?
(function welcomeBack() {
  let own = [];
  let drafts = {};
  try { own = (JSON.parse(read('steepnotes.v1') || '[]') || []).filter((t) => t && !t.sample && (t.tea || '').trim()); } catch (e) { own = []; }
  try { drafts = JSON.parse(read('steepnotes.drafts') || '{}') || {}; } catch (e) { drafts = {}; }
  if (!own.length && !Object.keys(drafts).length) return;

  document.getElementById('navOpen').hidden = true;
  document.getElementById('navLog').hidden = false;
  document.getElementById('navBook').hidden = false;
  document.getElementById('backCard').hidden = false;

  const n = own.length;
  document.getElementById('backTitle').textContent = n
    ? `Welcome back. You have ${n} tasting${n > 1 ? 's' : ''} on this device.`
    : 'Welcome back. You have a tasting in progress.';
  if (n) {
    const last = own.slice().sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')))[0];
    let when = '';
    try { when = new Date(last.date + 'T12:00:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }); } catch (e) { when = ''; }
    document.getElementById('backLast').textContent = 'Last: ' + last.tea + (when && when !== 'Invalid Date' ? ', ' + when : '');
  }
})();
