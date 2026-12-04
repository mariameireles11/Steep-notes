/* ===========================================================
   STEEP NOTES · script.js
   Everything the app does. Read it top to bottom:
     JS 1  settings and reference data
     JS 2  small helpers
     JS 3  seasons
     JS 4  saving and loading (localStorage)
     JS 5  app state
     JS 6  Markdown drafts            ← AI will go here (draft)
     JS 6b quick capture              ← AI will go here (voice / photo)
     JS 7  drawing the Log screen
     JS 8  drawing the Notebook screen
     JS 9  switching screens and small messages
     JS 10 events (clicks and typing)
     JS 11 start
   Search for "AQUI ENTRA A IA" to find every place where AI will go.
   =========================================================== */

/* ===========================================================
   JS 1 · SETTINGS AND REFERENCE DATA
   Lists the app needs: liquor colours, seasons, sample tastings.
   =========================================================== */

// Where data is saved in the browser
const STORAGE_KEY = 'steepnotes.v1';
const HEMISPHERE_KEY = 'steepnotes.hemi';

// Liquor colours you can tap for each infusion: [name, colour]
const LIQUOR = [
  ['Pale',   '#efe3a6'],
  ['Gold',   '#e6c35a'],
  ['Amber',  '#d08a2c'],
  ['Copper', '#a8551e'],
  ['Ruby',   '#7a2a1a'],
  ['Green',  '#b7c96a']
];

// Seasons in Japanese colours: kanji, name, colour, colour name
const SEASONS = {
  winter: { kanji: '冬', name: 'Winter', color: '#2e4b71', colorName: '藍 ai' },
  spring: { kanji: '春', name: 'Spring', color: '#d9849b', colorName: '桜 sakura' },
  summer: { kanji: '夏', name: 'Summer', color: '#3f8f68', colorName: '若竹 wakatake' },
  autumn: { kanji: '秋', name: 'Autumn', color: '#a35e47', colorName: '柿渋 kakishibu' }
};

// Example tastings shown the first time, so the app isn't empty
const SAMPLES = [
  { id: 's1', sample: true, tea: 'Lishan oolong', vendor: 'Taiwan, spring 2026', date: '2026-11-28',
    takeaway: 'Orchid and pear up front, buttery all the way down.', rating: 5, photo: '',
    grams: '5', ml: '100', temp: '95',
    infusions: [
      { notes: 'Orchid, fresh pear skin. Thick, almost creamy.', color: 1, seconds: '45', best: false },
      { notes: 'Lilac, sweet pea, a mineral edge.',               color: 1, seconds: '30', best: true },
      { notes: 'Butter and cooked greens, long sweet finish.',    color: 2, seconds: '45', best: false },
      { notes: 'Fading but clean. Sugarcane.',                    color: 0, seconds: '90', best: false }
    ] },
  { id: 's2', sample: true, tea: 'Dian Hong golden tips', vendor: 'Yunnan', date: '2026-11-30',
    takeaway: 'Malty, cocoa, zero bitterness. A Sunday morning tea.', rating: 4, photo: '',
    grams: '', ml: '', temp: '',
    infusions: [
      { notes: 'Malt, sweet potato, cocoa dust.', color: 2, seconds: '', best: true },
      { notes: 'Honey and a little pepper.',      color: 3, seconds: '', best: false },
      { notes: 'Thinner, still sweet.',           color: 2, seconds: '', best: false }
    ] },
  { id: 's3', sample: true, tea: 'Gyokuro Yame', vendor: 'Fukuoka', date: '2026-05-17',
    takeaway: 'Broth, seaweed, a sweetness that coats the tongue.', rating: 4, photo: '',
    grams: '6', ml: '60', temp: '55',
    infusions: [
      { notes: 'Umami first: broth, nori, steamed spinach.', color: 5, seconds: '90', best: true },
      { notes: 'Grassier, sweet pea.',                       color: 5, seconds: '20', best: false }
    ] }
];


/* ===========================================================
   JS 2 · SMALL HELPERS
   Tiny functions used all over the code.
   =========================================================== */

// Shortcut: $('fTea') is the same as document.getElementById('fTea')
const $ = (id) => document.getElementById(id);

// Makes text safe to put inside HTML (so "<b>" in a note shows as text)
function escapeHtml(text) {
  return String(text ?? '').replace(/[&<>"']/g, (c) =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// 1 → "1st", 2 → "2nd", 3 → "3rd", 4 → "4th"
function ordinal(n) {
  return ['1st', '2nd', '3rd'][n - 1] || n + 'th';
}

// Today's date as "2026-12-04" (local time, not UTC)
function today() {
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

// "2026-12-04" → "4 Dec 2026"
function niceDate(isoDate) {
  if (!isoDate) return '';
  const [y, m, d] = isoDate.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

// "Lishan Oolong!" → "lishan-oolong" (for file names)
function slug(text) {
  return (text || 'tea').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'tea';
}

// Deep copy of an object, so editing the form doesn't change saved data
const copyOf = (obj) => JSON.parse(JSON.stringify(obj));


/* ===========================================================
   JS 3 · SEASONS
   A tasting's season comes from its date + the hemisphere
   where the person lives. Seasons are meteorological:
   in the north, Dec–Feb is winter, Mar–May spring, and so on.
   =========================================================== */

// Guess the hemisphere from the device's time zone (the person can change it)
function guessHemisphere() {
  try {
    const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
    const south = /^(Australia|Antarctica|Pacific\/Auckland|America\/(Sao_Paulo|Argentina|Buenos_Aires|Santiago|Montevideo|Asuncion|Lima|La_Paz)|Africa\/(Johannesburg|Maputo|Harare|Windhoek|Gaborone|Lusaka|Luanda)|Indian\/(Mauritius|Reunion))/;
    return south.test(zone) ? 'south' : 'north';
  } catch (e) {
    return 'north';
  }
}

let hemisphere = readSetting(HEMISPHERE_KEY) || guessHemisphere();

// Season of a date ("2026-12-04"). With no date, uses today.
function seasonOf(isoDate) {
  let month = isoDate ? Number(isoDate.split('-')[1]) - 1 : new Date().getMonth(); // 0 = January
  if (hemisphere === 'south') month = (month + 6) % 12;   // the south is 6 months shifted
  if (month === 11 || month < 2) return 'winter';
  if (month < 5) return 'spring';
  if (month < 8) return 'summer';
  return 'autumn';
}

// Group label, e.g. "Autumn 2026" or "Winter 2026–27" (winter crosses New Year)
function seasonGroup(isoDate) {
  const year = Number(isoDate.split('-')[0]);
  const month = Number(isoDate.split('-')[1]) - 1;
  const season = seasonOf(isoDate);
  const crossesNewYear = (hemisphere === 'north' && season === 'winter') || (hemisphere === 'south' && season === 'summer');
  const startYear = crossesNewYear && month < 2 ? year - 1 : year;
  const label = SEASONS[season].name + ' ' + (crossesNewYear ? startYear + '–' + String(startYear + 1).slice(2) : startYear);
  return { key: season + '-' + startYear, label, season };
}

// Paints the header in today's season colour
function applyCurrentSeason() {
  const s = SEASONS[seasonOf(null)];
  document.documentElement.style.setProperty('--season', s.color);
  $('seasonKanji').textContent = s.kanji;
}


/* ===========================================================
   JS 4 · SAVING AND LOADING (localStorage)
   try/catch everywhere: some browsers block storage
   (private windows). Then the app still works for that visit.
   =========================================================== */

let memoryCopy = null;   // backup in memory if storage is blocked

function loadBook() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) return JSON.parse(saved).map(upgradeOldEntry);
  } catch (e) { /* storage blocked or broken: use samples */ }
  return memoryCopy ?? copyOf(SAMPLES);
}

function saveBook(entries) {
  memoryCopy = entries;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    return true;
  } catch (e) {
    return false;   // full (photos take space) or blocked
  }
}

function readSetting(key) {
  try { return localStorage.getItem(key); } catch (e) { return null; }
}
function writeSetting(key, value) {
  try { localStorage.setItem(key, value); } catch (e) { /* ignore */ }
}

// Earlier versions of the prototype used short field names. This converts them.
function upgradeOldEntry(t) {
  if (t.infusions) return t;
  return {
    id: t.id, sample: t.sample, tea: t.tea || '', vendor: t.vendor || '', date: t.date || today(),
    takeaway: t.take || '', rating: t.rating || 0, photo: t.photo || '',
    grams: t.g || '', ml: t.ml || '', temp: t.tc || '',
    infusions: (t.infs || []).map((x) => ({ notes: x.n || '', color: x.c ?? 1, seconds: x.s || '', best: !!x.b }))
  };
}


/* ===========================================================
   JS 5 · APP STATE
   "book"    = all saved tastings
   "current" = the tasting open in the form
   =========================================================== */

let book = loadBook();

function blankTasting() {
  return {
    id: 't' + Date.now(), tea: '', vendor: '', date: today(), takeaway: '', rating: 0, photo: '',
    grams: '', ml: '', temp: '',
    infusions: [{ notes: '', color: 1, seconds: '', best: false }]
  };
}

let current = blankTasting();
let isEditing = false;        // true when the form shows a tasting that's already saved
let format = 'post';          // 'post' or 'caption'
let confirmingDelete = false;


/* ===========================================================
   JS 6 · MARKDOWN TEMPLATES
   Turn a tasting into text ready to publish.
   No AI: the text is built from the tasting's own data.
   =========================================================== */

function toMarkdown(t, kind) {
  const name = t.tea || 'Untitled tea';
  const notes = t.infusions
    .map((inf, i) => ({ ...inf, number: i + 1 }))
    .filter((inf) => inf.notes.trim());                  // skip empty infusions
  const best = notes.find((inf) => inf.best);
  const stars = t.rating ? '★'.repeat(t.rating) + '☆'.repeat(5 - t.rating) : '';
  const brewing = [t.grams && t.grams + ' g', t.ml && t.ml + ' ml', t.temp && t.temp + ' °C'].filter(Boolean).join(', ');

  // --- Short Instagram caption ---
  if (kind === 'caption') {
    const toTag = (s) => '#' + String(s).normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^A-Za-z0-9 ]/g, '').replace(/(^| )([a-z])/g, (m, a, c) => c.toUpperCase()).replace(/ /g, '');
    const tags = ['#tea', '#teatasting', t.tea && toTag(t.tea), t.vendor && toTag(t.vendor.split(',')[0])]
      .filter((tag) => tag && tag.length > 1);

    return [
      name + (t.vendor ? ', ' + t.vendor : '') + '.',
      t.takeaway,
      notes.map((inf) => ordinal(inf.number) + ': ' + inf.notes.trim()).join('\n'),
      best ? 'The ' + ordinal(best.number) + ' steep was the one.' : '',
      [notes.length ? notes.length + ' steeps' : '', brewing, stars].filter(Boolean).join(' · '),
      tags.join(' ')
    ].filter(Boolean).join('\n\n');
  }

  // --- Long blog / newsletter post ---
  const meta = [t.vendor, niceDate(t.date)].filter(Boolean).join(' · ');
  const photo = t.photo ? '![' + name + '](' + slug(t.tea) + '.jpg)' : '';
  const opener = best
    ? 'I steeped it ' + notes.length + ' times, and the ' + ordinal(best.number) +
      ' infusion was where it came alive: ' + best.notes.trim().replace(/\.$/, '').toLowerCase() + '.'
    : '';
  const steepLine = (inf) => {
    const details = [inf.seconds && inf.seconds + ' s', LIQUOR[inf.color][0].toLowerCase() + ' cup'].filter(Boolean).join(', ');
    return '**' + ordinal(inf.number) + '** (' + details + '): ' + inf.notes.trim();
  };

  return [
    '# ' + name,
    meta && '*' + meta + '*',
    photo,
    t.takeaway && '> ' + t.takeaway,
    opener,
    brewing && '**Brewing:** ' + brewing,
    '## Steep by steep',
    notes.length ? notes.map(steepLine).join('\n\n') : '_No notes yet._',
    stars && '**Rating:** ' + stars,
    '#tea #teatasting'
  ].filter(Boolean).join('\n\n');
}


// The draft shown in the preview, copied and downloaded.
// Today it is the template above. Later, AI will write it.
function makeDraft(t, kind) {
  // AQUI ENTRA A IA
  // Send the tasting (t) and the kind ('post' or 'caption') to the AI,
  // with a few of the person's past posts so it writes in their voice.
  // Until then, the template result is the example.
  return toMarkdown(t, kind);
}


/* ===========================================================
   JS 6b · QUICK CAPTURE (voice or photo → notes per infusion)
   No AI yet: each step shows an example result so you can
   see the flow end to end.
   =========================================================== */

// What a dictation or a photo of paper notes might give back as raw text
const EXAMPLE_TRANSCRIPT =
  'ok first steep, 45 seconds, really floral, orchid, a bit thin. ' +
  'second one 30 seconds, this is the one, sweet pea and a mineral thing, pale gold. ' +
  'third, longer, buttery now, cooked greens, still sweet.';

// What the AI might return: tidy notes, one per infusion
const EXAMPLE_CAPTURE_RESULT = [
  { notes: 'Floral, orchid. A little thin.',        seconds: '45', color: 0, best: false },
  { notes: 'Sweet pea, mineral edge. The best one.', seconds: '30', color: 1, best: true },
  { notes: 'Buttery, cooked greens, still sweet.',  seconds: '',   color: 2, best: false }
];

let captureResult = null;   // the last result, waiting for "Use these notes"

// Voice: today it pastes an example transcript
function captureVoice() {
  // AQUI ENTRA A IA
  // Record audio with the microphone and turn it into text (speech to text).
  $('captureText').value = EXAMPLE_TRANSCRIPT;
  flash($('captureMsg'), 'Example transcript added');
}

// Photo of paper notes: today it pastes the same example text
function capturePhoto(file) {
  if (!file) return;
  // AQUI ENTRA A IA
  // Send the photo to the AI to read the handwriting (OCR).
  $('captureText').value = EXAMPLE_TRANSCRIPT;
  flash($('captureMsg'), 'Example text read from "' + file.name + '"');
}

// Rough text → notes per infusion
function notesFromCapture(roughText) {
  // AQUI ENTRA A IA
  // Send roughText to the AI and ask for a list of infusions:
  // [{ notes, seconds, color, best }], the same shape the app already uses.
  // Until then, it always returns the example result.
  return copyOf(EXAMPLE_CAPTURE_RESULT);
}

function renderCaptureResult() {
  const box = $('captureResult');
  box.hidden = !captureResult;
  if (!captureResult) return;
  box.innerHTML = `
    <b>Example result</b>
    <ol>${captureResult.map((inf) =>
      `<li>${escapeHtml(inf.notes)}${inf.seconds ? ` <span class="muted">(${escapeHtml(inf.seconds)} s)</span>` : ''}${inf.best ? ' <span class="muted">· Best</span>' : ''}</li>`
    ).join('')}</ol>
    <div class="capture-actions">
      <button class="btn small primary" id="captureUse">Use these notes</button>
      <button class="btn small ghost" id="captureDiscard">Discard</button>
    </div>
    <p class="why">This replaces the infusions below. You can edit everything after.</p>`;
}


/* ===========================================================
   JS 7 · DRAWING THE LOG SCREEN
   Each render… function rebuilds one part of the screen
   from "current".
   =========================================================== */

function renderLog() {
  $('logTitle').textContent = isEditing ? 'Edit tasting' : 'New tasting';
  const position = book.findIndex((b) => b.id === current.id);
  $('tastingNo').textContent = 'TASTING NO. ' + String(position > -1 ? position + 1 : book.length + 1).padStart(2, '0');

  $('fTea').value = current.tea;
  $('fVendor').value = current.vendor;
  $('fDate').value = current.date;
  $('fTakeaway').value = current.takeaway;
  $('fGrams').value = current.grams;
  $('fMl').value = current.ml;
  $('fTemp').value = current.temp;
  $('brewBox').open = Boolean(current.grams || current.ml || current.temp);

  $('captureBox').open = !isEditing;   // open for a new tasting, closed when editing
  captureResult = null;
  renderCaptureResult();

  renderInfusions();
  renderStars();
  renderPhoto();
  renderMarkdown();
  renderDeleteArea();
}

// A small SVG cup filled with the liquor colour
function cupSvg(colorIndex, i) {
  const fill = LIQUOR[colorIndex][1];
  return `<div class="cup">
    <svg viewBox="0 0 56 52" aria-hidden="true">
      <path d="M6 10h44l-4 30a8 8 0 0 1-8 7H18a8 8 0 0 1-8-7z" fill="var(--bg)" stroke="var(--soft)" stroke-width="2"/>
      <path d="M8.6 16h38.8l-3.3 23.5a6 6 0 0 1-6 5H18a6 6 0 0 1-6-5z" fill="${fill}"/>
    </svg>${ordinal(i + 1)}</div>`;
}

function renderCups() {
  $('cups').innerHTML = current.infusions.map((inf, i) => cupSvg(inf.color, i)).join('');
}

function renderInfusions() {
  $('infusions').innerHTML = current.infusions.map((inf, i) => `
    <div class="infusion">
      <div class="infusion-head">
        <b>${ordinal(i + 1)} infusion</b>
        <span class="infusion-tools">
          <input class="seconds" type="text" inputmode="numeric" placeholder="sec" aria-label="Steep time in seconds"
                 data-seconds="${i}" value="${escapeHtml(inf.seconds)}">
          <button class="best" data-best="${i}" aria-pressed="${inf.best}">Best</button>
          ${current.infusions.length > 1 ? `<button class="btn ghost" data-remove="${i}" aria-label="Remove">×</button>` : ''}
        </span>
      </div>
      <textarea id="notes${i}" data-notes="${i}" placeholder="Dry leaf · aroma · colour · taste · finish">${escapeHtml(inf.notes)}</textarea>
      <div class="swatches" role="group" aria-label="Liquor colour">
        ${LIQUOR.map(([label, color], j) =>
          `<button data-inf="${i}" data-color="${j}" style="background:${color}" title="${label}" aria-label="${label}" aria-pressed="${inf.color === j}"></button>`
        ).join('')}
      </div>
    </div>`).join('');
  renderCups();
}

function renderStars() {
  $('stars').innerHTML = [1, 2, 3, 4, 5].map((n) => `
    <button data-rating="${n}" class="${n <= current.rating ? 'on' : ''}" aria-label="${n} of 5">
      <svg viewBox="0 0 24 24" width="30" height="30"><path fill="currentColor" d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.7 7-6.3-3.8-6.3 3.8 1.7-7L2 9.2l7.1-.6z"/></svg>
    </button>`).join('');
}

function renderPhoto() {
  const hasPhoto = Boolean(current.photo);
  $('photoImg').hidden = !hasPhoto;
  if (hasPhoto) $('photoImg').src = current.photo;
  $('photoRemove').hidden = !hasPhoto;
  $('photoNote').hidden = !hasPhoto;
}

function renderMarkdown() {
  $('markdownOut').textContent = makeDraft(current, format);
}

function renderDeleteArea() {
  if (!isEditing) { $('deleteArea').innerHTML = ''; return; }
  $('deleteArea').innerHTML = confirmingDelete
    ? `<span class="confirm">Delete for good? <button class="btn danger" id="deleteYes">Delete</button><button class="btn ghost" id="deleteNo">Keep</button></span>`
    : `<button class="btn ghost" id="deleteBtn">Delete</button>`;
}


/* ===========================================================
   JS 8 · DRAWING THE NOTEBOOK SCREEN
   Tastings sorted newest first, grouped by season.
   =========================================================== */

function renderBook() {
  const total = book.length;
  const samples = book.filter((b) => b.sample).length;
  $('bookSummary').textContent = total
    ? `${total} tasting${total > 1 ? 's' : ''} on this device${samples ? `, ${samples} of them sample${samples > 1 ? 's' : ''} you can delete` : ''}.`
    : 'Nothing logged yet.';
  $('hemisphere').value = hemisphere;

  if (!total) {
    $('seasonGroups').innerHTML = '<div class="empty">Your tastings will show up here.</div>';
    return;
  }

  // 1. Sort newest first
  const sorted = book.slice().sort((a, b) => b.date.localeCompare(a.date));

  // 2. Put them into season groups (keeps the newest-first order)
  const groups = [];
  sorted.forEach((t) => {
    const g = seasonGroup(t.date);
    let group = groups.find((x) => x.key === g.key);
    if (!group) { group = { ...g, items: [] }; groups.push(group); }
    group.items.push(t);
  });

  // 3. Build the HTML
  const card = (t) => `
    <button class="card" data-id="${escapeHtml(t.id)}" style="--c:${SEASONS[seasonOf(t.date)].color}">
      ${t.photo ? `<img src="${escapeHtml(t.photo)}" alt="">` : ''}
      <div>
        <h3>${escapeHtml(t.tea || 'Untitled tea')}</h3>
        <p>${escapeHtml([t.vendor, niceDate(t.date)].filter(Boolean).join(' · '))}</p>
        ${t.takeaway ? `<p>${escapeHtml(t.takeaway)}</p>` : ''}
        <div class="card-cups">${t.infusions.map((inf) => `<i style="background:${LIQUOR[inf.color][1]}"></i>`).join('')}</div>
        ${t.sample ? '<span class="sample-tag">Sample</span>' : ''}
      </div>
    </button>`;

  $('seasonGroups').innerHTML = groups.map((g) => {
    const s = SEASONS[g.season];
    return `
      <section class="season-group" style="--c:${s.color}">
        <h3 class="season-title">
          <span class="season-badge" aria-hidden="true">${s.kanji}</span>
          <span>${escapeHtml(g.label)}</span>
          <small>${s.colorName} · ${g.items.length} tasting${g.items.length > 1 ? 's' : ''}</small>
        </h3>
        <div class="cards">${g.items.map(card).join('')}</div>
      </section>`;
  }).join('');
}


/* ===========================================================
   JS 9 · SWITCHING SCREENS AND SMALL MESSAGES
   =========================================================== */

function showScreen(name) {
  const isLog = name === 'log';
  $('viewLog').hidden = !isLog;
  $('viewBook').hidden = isLog;
  $('saveBar').hidden = !isLog;
  $('tabLog').setAttribute('aria-pressed', isLog);
  $('tabBook').setAttribute('aria-pressed', !isLog);
  if (!isLog) renderBook();
  window.scrollTo(0, 0);
}

// Shows a message for 2 seconds, then goes back to the default text
function flash(element, text, defaultText = '') {
  element.textContent = text;
  clearTimeout(element.timer);
  element.timer = setTimeout(() => { element.textContent = defaultText; }, 2200);
}

// Copies text; if the browser refuses, selects it so you can copy by hand
async function copyText(text, messageEl) {
  try {
    await navigator.clipboard.writeText(text);
    flash(messageEl, 'Copied', 'Stored on this device');
  } catch (e) {
    const range = document.createRange();
    range.selectNodeContents($('markdownOut'));
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    flash(messageEl, 'Selected. Copy with your keyboard', 'Stored on this device');
  }
}

// Saves text as a .md file in the Downloads folder
function downloadFile(fileName, text) {
  const blob = new Blob([text], { type: 'text/markdown' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}


/* ===========================================================
   JS 10 · EVENTS (what happens when you click or type)
   =========================================================== */

// Tabs
$('tabLog').onclick = () => showScreen('log');
$('tabBook').onclick = () => showScreen('book');

// Simple text fields: copy what you type into "current"
const fieldMap = { fTea: 'tea', fVendor: 'vendor', fDate: 'date', fTakeaway: 'takeaway', fGrams: 'grams', fMl: 'ml', fTemp: 'temp' };
Object.entries(fieldMap).forEach(([inputId, key]) => {
  $(inputId).addEventListener('input', (e) => {
    current[key] = e.target.value;
    renderMarkdown();
  });
});

// Typing inside an infusion (notes or seconds)
$('infusions').addEventListener('input', (e) => {
  const el = e.target;
  if (el.dataset.notes !== undefined) current.infusions[el.dataset.notes].notes = el.value;
  if (el.dataset.seconds !== undefined) current.infusions[el.dataset.seconds].seconds = el.value;
  renderMarkdown();
});

// Clicks inside an infusion (Best, remove, colour)
$('infusions').addEventListener('click', (e) => {
  const button = e.target.closest('button');
  if (!button) return;

  if (button.dataset.best !== undefined) {           // only one infusion can be "Best"
    const i = Number(button.dataset.best);
    const turnOn = !current.infusions[i].best;
    current.infusions.forEach((inf) => { inf.best = false; });
    current.infusions[i].best = turnOn;
    renderInfusions();
  } else if (button.dataset.remove !== undefined) {
    current.infusions.splice(Number(button.dataset.remove), 1);
    renderInfusions();
  } else if (button.dataset.color !== undefined) {
    current.infusions[button.dataset.inf].color = Number(button.dataset.color);
    button.parentNode.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b === button));
    renderCups();
  }
  renderMarkdown();
});

// Add an infusion (starts with the same colour as the previous one)
$('addInfusion').onclick = () => {
  const last = current.infusions[current.infusions.length - 1];
  current.infusions.push({ notes: '', color: last ? last.color : 1, seconds: '', best: false });
  renderInfusions();
  renderMarkdown();
  $('notes' + (current.infusions.length - 1)).focus();
};

// Stars: tap the same star again to clear the rating
$('stars').onclick = (e) => {
  const button = e.target.closest('button');
  if (!button) return;
  const n = Number(button.dataset.rating);
  current.rating = current.rating === n ? 0 : n;
  renderStars();
  renderMarkdown();
};

// Photo: shrink it to max 900px so it fits in browser storage
$('photoInput').onchange = (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const img = new Image();
  const url = URL.createObjectURL(file);
  img.onload = () => {
    const scale = Math.min(1, 900 / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    current.photo = canvas.toDataURL('image/jpeg', 0.72);
    URL.revokeObjectURL(url);
    renderPhoto();
    renderMarkdown();
  };
  img.onerror = () => flash($('saveMsg'), 'That file could not be read as an image', 'Stored on this device');
  img.src = url;
  e.target.value = '';
};
$('photoRemove').onclick = () => { current.photo = ''; renderPhoto(); renderMarkdown(); };

// Blog post / Instagram caption switch
document.querySelectorAll('[data-format]').forEach((button) => {
  button.onclick = () => {
    format = button.dataset.format;
    document.querySelectorAll('[data-format]').forEach((b) => b.setAttribute('aria-pressed', b === button));
    renderMarkdown();
  };
});

// Quick capture
$('voiceBtn').onclick = captureVoice;
$('notesPhotoInput').onchange = (e) => { capturePhoto(e.target.files[0]); e.target.value = ''; };
$('captureBtn').onclick = () => {
  const text = $('captureText').value.trim();
  if (!text) { flash($('captureMsg'), 'Dictate, add a photo or type something first'); return; }
  captureResult = notesFromCapture(text);
  renderCaptureResult();
};
$('captureResult').onclick = (e) => {
  if (e.target.id === 'captureUse') {
    current.infusions = captureResult;
    captureResult = null;
    $('captureText').value = '';
    renderCaptureResult();
    renderInfusions();
    renderMarkdown();
    flash($('captureMsg'), 'Notes added below');
  }
  if (e.target.id === 'captureDiscard') { captureResult = null; renderCaptureResult(); }
};

// Copy and download
$('copyBtn').onclick = () => copyText(makeDraft(current, format), $('saveMsg'));
$('downloadBtn').onclick = () => downloadFile(slug(current.tea) + (format === 'caption' ? '-caption' : '') + '.md', makeDraft(current, format));
$('downloadAllBtn').onclick = () => {
  const all = book.slice().sort((a, b) => b.date.localeCompare(a.date)).map((t) => makeDraft(t, 'post')).join('\n\n---\n\n');
  downloadFile('steep-notes-' + today() + '.md', all);
  flash($('bookMsg'), 'Downloaded');
};

// Save
$('saveBtn').onclick = () => {
  if (!current.tea.trim()) {
    flash($('saveMsg'), 'Give the tea a name first', 'Stored on this device');
    $('fTea').focus();
    return;
  }
  const entry = copyOf(current);
  delete entry.sample;                          // once you save it, it's yours
  const i = book.findIndex((b) => b.id === entry.id);
  if (i > -1) book[i] = entry; else book.push(entry);
  const ok = saveBook(book);
  current = entry;
  isEditing = true;
  renderDeleteArea();
  flash($('saveMsg'), ok ? 'Saved' : 'Saved for this visit only. Storage is full or blocked', 'Stored on this device');
};

// Delete, with an "are you sure?" step
$('deleteArea').onclick = (e) => {
  const id = e.target.id;
  if (id === 'deleteBtn') { confirmingDelete = true; renderDeleteArea(); }
  if (id === 'deleteNo')  { confirmingDelete = false; renderDeleteArea(); }
  if (id === 'deleteYes') {
    book = book.filter((b) => b.id !== current.id);
    saveBook(book);
    current = blankTasting();
    isEditing = false;
    confirmingDelete = false;
    renderLog();
    showScreen('book');
  }
};

// Notebook: new tasting, open a card, change hemisphere
$('newBtn').onclick = () => {
  current = blankTasting();
  isEditing = false;
  confirmingDelete = false;
  renderLog();
  showScreen('log');
  $('fTea').focus();
};

$('seasonGroups').onclick = (e) => {
  const card = e.target.closest('.card');
  if (!card) return;
  const found = book.find((b) => b.id === card.dataset.id);
  if (!found) return;
  current = copyOf(found);
  isEditing = true;
  confirmingDelete = false;
  renderLog();
  showScreen('log');
};

$('hemisphere').onchange = (e) => {
  hemisphere = e.target.value;
  writeSetting(HEMISPHERE_KEY, hemisphere);
  applyCurrentSeason();
  renderBook();
};


/* ===========================================================
   JS 11 · START
   Runs once when the page opens.
   =========================================================== */

applyCurrentSeason();
if (book[0]) {                // open the first tasting so the form isn't empty
  current = copyOf(book[0]);
  isEditing = true;
}
renderLog();
