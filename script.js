/* ===========================================================
   STEEP NOTES · script.js
   Everything the app does. Read it top to bottom:
     JS 1  settings and reference data
     JS 2  small helpers
     JS 3  seasons
     JS 4  saving and loading (localStorage)
     JS 5  app state
     JS 6  Markdown templates (work offline)
     JS 6a talking to the AI (calls the Netlify Function)
     JS 6b AI drafts (post or caption)
     JS 6c quick capture (voice, photo of notes → notes per infusion)
     JS 7  unsaved work (drafts) and the status line
     JS 8  drawing the Log screen
     JS 9  Notes / Draft view
     JS 10 drawing the Notebook screen
     JS 11 switching screens, messages, Undo
     JS 12 events (clicks and typing)
     JS 13 start
     JS 14 feedback (small button bottom left → Make)
   The AI calls go through netlify/functions/chat.js, which holds
   the OpenAI key on the server. Search for "Was: \"// AQUI ENTRA A IA\""
   to find the three places that used to show example results.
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

// Seasons in Japanese colours: kanji, name, colour, light tint for the header, colour name
const SEASONS = {
  winter: { kanji: '冬', name: 'Winter', color: '#2e4b71', tint: '#a1aebf', colorName: '藍 ai' },
  spring: { kanji: '春', name: 'Spring', color: '#d9849b', tint: '#eec8d2', colorName: '桜 sakura' },
  summer: { kanji: '夏', name: 'Summer', color: '#3f8f68', tint: '#a9cdbb', colorName: '若竹 wakatake' },
  autumn: { kanji: '秋', name: 'Autumn', color: '#a35e47', tint: '#d6b7ac', colorName: '柿渋 kakishibu' }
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

// Paints the header in today's season colour (light tint, strong line under it)
function applyCurrentSeason() {
  const s = SEASONS[seasonOf(null)];
  document.documentElement.style.setProperty('--season', s.color);
  document.documentElement.style.setProperty('--season-tint', s.tint);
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


/* ===========================================================
   JS 6a · TALKING TO THE AI
   The browser never holds the OpenAI key. It calls our own
   Netlify Function (netlify/functions/chat.js), which adds the
   key on the server and calls OpenAI.
   =========================================================== */

const AI_URL = '/.netlify/functions/chat';

// Sends one job to the function and returns its answer.
// If anything fails, it throws an Error whose message is ready to show.
async function callAI(payload) {
  // Opened with a double-click (file://): there is no server, so no AI
  if (location.protocol === 'file:') {
    throw new Error('AI only works on the Netlify site. Everything else works offline.');
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 60000);   // give up after 60 s
  let response;
  try {
    response = await fetch(AI_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
  } catch (e) {
    throw new Error(e.name === 'AbortError'
      ? 'The AI took too long to answer. Try again.'
      : 'No connection to the AI. Check your internet and try again.');
  } finally {
    clearTimeout(timer);
  }

  if (response.status === 404) {
    throw new Error('The AI function was not found. It only runs on Netlify (or with "netlify dev").');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || 'The AI could not answer (error ' + response.status + '). Try again.');
  return data;
}

// Loading state for a button: disables it and swaps its label while waiting
function setBusy(button, busy, busyLabel) {
  if (busy) {
    button.dataset.label = button.textContent;
    button.textContent = busyLabel;
  } else if (button.dataset.label) {
    button.textContent = button.dataset.label;
  }
  button.disabled = busy;
  button.setAttribute('aria-busy', busy);
  button.classList.toggle('busy', busy);
}

// A message that stays until replaced (errors should not vanish after 2 seconds)
function showMsg(element, text, isError = false) {
  clearTimeout(element.timer);
  element.textContent = text;
  element.classList.toggle('error', isError);
}


/* ===========================================================
   JS 6b · AI DRAFTS (post or caption)
   The template (JS 6) stays as the live preview while you type.
   "Write with AI" asks the AI for a draft; that draft is kept
   for this visit, per tasting and per format.
   =========================================================== */

const aiDrafts = {};   // key "tastingId|post" → { text, basedOn }

// A fingerprint of the tasting, to notice when the notes change after an AI draft
function fingerprint(t) {
  const { photo, ...rest } = t;
  return JSON.stringify(rest);
}

// The draft shown in the preview, copied and downloaded:
// the AI draft if there is one, otherwise the template.
function makeDraft(t, kind) {
  const ai = aiDrafts[t.id + '|' + kind];
  return ai ? ai.text : toMarkdown(t, kind);
}

async function writeDraftWithAI() {
  const button = $('aiDraftBtn');
  const kind = format;
  const tasting = copyOf(current);
  if (!tasting.infusions.some((inf) => inf.notes.trim())) {
    showMsg($('aiDraftMsg'), 'Add some notes first, so the AI has something to write from.', true);
    return;
  }
  setBusy(button, true, 'Writing…');
  showMsg($('aiDraftMsg'), 'The AI is writing your ' + (kind === 'caption' ? 'caption' : 'post') + '…');
  try {
    // Was: "// AQUI ENTRA A IA" (template only)
    const data = await callAI({ task: 'draft', kind, tasting });
    aiDrafts[tasting.id + '|' + kind] = { text: data.markdown, basedOn: fingerprint(tasting) };
    showMsg($('aiDraftMsg'), '');
    renderMarkdown();
  } catch (error) {
    showMsg($('aiDraftMsg'), error.message + ' The template draft is still here.', true);
  } finally {
    setBusy(button, false);
  }
}


/* ===========================================================
   JS 6c · QUICK CAPTURE (voice or photo → notes per infusion)
   =========================================================== */

let captureResult = null;   // the last result, waiting for "Use these notes"

// Voice: uses the browser's own dictation (Web Speech API).
// It runs in the browser, needs no key and costs nothing.
// Works in Chrome, Edge and Safari; not in Firefox.
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let recognizer = null;

function captureVoice() {
  const button = $('voiceBtn');
  if (!SpeechRecognition) {
    showMsg($('captureMsg'), 'Dictation is not available in this browser. Try Chrome or Safari, or type your notes.', true);
    return;
  }
  if (recognizer) { recognizer.stop(); return; }   // second tap = stop

  recognizer = new SpeechRecognition();
  recognizer.lang = navigator.language || 'en-GB';
  recognizer.continuous = true;
  recognizer.interimResults = false;
  const before = $('captureText').value.trim();
  let heard = '';

  recognizer.onresult = (e) => {
    for (let i = e.resultIndex; i < e.results.length; i++) {
      if (e.results[i].isFinal) heard += e.results[i][0].transcript.trim() + ' ';
    }
    $('captureText').value = (before ? before + '\n' : '') + heard.trim();
  };
  recognizer.onerror = (e) => {
    const why = e.error === 'not-allowed' || e.error === 'service-not-allowed'
      ? 'Microphone access was refused. Allow it in the browser settings, or type your notes.'
      : e.error === 'no-speech' ? 'No speech heard. Try again closer to the microphone.'
      : 'Dictation stopped (' + e.error + '). Try again, or type your notes.';
    showMsg($('captureMsg'), why, true);
  };
  recognizer.onend = () => {
    recognizer = null;
    button.textContent = 'Dictate';
    button.setAttribute('aria-pressed', 'false');
    if (!$('captureMsg').classList.contains('error')) showMsg($('captureMsg'), heard ? 'Got it. Check the text, then make infusion notes.' : '');
  };

  recognizer.start();
  button.textContent = 'Stop';
  button.setAttribute('aria-pressed', 'true');
  showMsg($('captureMsg'), 'Listening… tap Stop when you are done.');
}

// Shrinks a photo to max 1600px JPEG, so it uploads fast and fits the function's limit
function shrinkPhoto(file, maxSize = 1600) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.width * scale);
      canvas.height = Math.round(img.height * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That file could not be read as an image.')); };
    img.src = url;
  });
}

// Photo of paper notes: the AI reads the handwriting into the text box,
// so you can fix anything it misread before making infusion notes
async function capturePhoto(file) {
  if (!file) return;
  const label = $('notesPhotoLabel');
  label.classList.add('busy');
  label.setAttribute('aria-disabled', 'true');
  $('voiceBtn').disabled = true;
  showMsg($('captureMsg'), 'Reading your notes…');
  try {
    const image = await shrinkPhoto(file);
    // Was: "// AQUI ENTRA A IA" (example text)
    const data = await callAI({ task: 'read', image });
    if (data.unreadable || !data.text) {
      showMsg($('captureMsg'), 'The AI could not read that photo. Try a sharper, well-lit one.', true);
      return;
    }
    const before = $('captureText').value.trim();
    $('captureText').value = (before ? before + '\n' : '') + data.text;
    showMsg($('captureMsg'), 'Read. Check the text, then make infusion notes.');
  } catch (error) {
    showMsg($('captureMsg'), error.message, true);
  } finally {
    label.classList.remove('busy');
    label.removeAttribute('aria-disabled');
    $('voiceBtn').disabled = false;
  }
}

// Rough text → notes per infusion: [{ notes, seconds, color, best }]
async function makeInfusionNotes() {
  const text = $('captureText').value.trim();
  if (!text) { showMsg($('captureMsg'), 'Dictate, add a photo or type something first.', true); return; }
  const button = $('captureBtn');
  setBusy(button, true, 'Making notes…');
  showMsg($('captureMsg'), '');
  try {
    // Was: "// AQUI ENTRA A IA" (example result)
    const data = await callAI({ task: 'notes', text });
    if (!data.infusions || !data.infusions.length) {
      showMsg($('captureMsg'), 'The AI found no infusions in that text. Add a bit more detail.', true);
      return;
    }
    captureResult = data.infusions;
    renderCaptureResult();
  } catch (error) {
    showMsg($('captureMsg'), error.message, true);
  } finally {
    setBusy(button, false);
  }
}

function renderCaptureResult() {
  const box = $('captureResult');
  box.hidden = !captureResult;
  if (!captureResult) return;
  box.innerHTML = `
    <b>Notes per infusion</b>
    <ol>${captureResult.map((inf) =>
      `<li>${escapeHtml(inf.notes)}${inf.seconds ? ` <span class="muted">(${escapeHtml(inf.seconds)} s)</span>` : ''}${inf.best ? ' <span class="muted">· Best</span>' : ''}</li>`
    ).join('')}</ol>
    <div class="capture-actions">
      <button class="btn small primary" id="captureUse">Use these notes</button>
      <button class="btn small ghost" id="captureDiscard">Discard</button>
    </div>
    <p class="why">This replaces the infusions below. You can undo it, and edit everything after.</p>`;
}


/* ===========================================================
   JS 7 · UNSAVED WORK (drafts) AND THE STATUS LINE
   Every change to the open tasting is kept straight away as a
   draft on this device, so leaving the screen, opening another
   tasting or reloading never loses anything. The draft only
   becomes part of the notebook when you press Save.
   =========================================================== */

const DRAFTS_KEY = 'steepnotes.drafts';   // { tastingId: { data, base, isNew, at } }
const LAST_KEY = 'steepnotes.last';       // id of the tasting that was open last

let drafts = {};
try { drafts = JSON.parse(readSetting(DRAFTS_KEY) || '{}') || {}; } catch (e) { drafts = {}; }

let baseline = '';        // the open tasting as it was when opened or last saved (JSON)
let lastSavedAt = null;   // time of the last Save in this visit

const asJson = (t) => JSON.stringify(t);
const isDirty = () => asJson(current) !== baseline;

function storeDrafts() {
  try { localStorage.setItem(DRAFTS_KEY, JSON.stringify(drafts)); }
  catch (e) { /* storage full or blocked: the draft lives only in memory this visit */ }
}

// Called after every change: keep or drop the draft, then update the status line
function keepDraft() {
  if (isDirty()) {
    drafts[current.id] = { data: copyOf(current), base: baseline, isNew: !isEditing, at: Date.now() };
  } else {
    delete drafts[current.id];
  }
  storeDrafts();
  writeSetting(LAST_KEY, current.id);
  renderStatus();
}

// Opens a tasting in the form (a saved one, a draft, or a new blank one)
function openTasting(tasting, editing) {
  const draft = drafts[tasting.id];
  if (draft) {                       // unsaved changes waiting: bring them back
    current = copyOf(draft.data);
    baseline = draft.base;
    isEditing = !draft.isNew;
  } else {
    current = copyOf(tasting);
    baseline = asJson(current);
    isEditing = editing;
  }
  lastSavedAt = null;
  confirmingDelete = false;
  setView('notes');
  renderLog();
  writeSetting(LAST_KEY, current.id);
}

function renderStatus() {
  const dirty = isDirty();
  const msg = $('saveMsg');
  if (!msg.flashing) {
    msg.textContent = dirty ? 'Unsaved changes, kept on this device'
      : lastSavedAt ? 'Saved · ' + lastSavedAt
      : isEditing ? 'Saved on this device'
      : 'Not in your notebook yet';
  }
  msg.classList.toggle('dirty', dirty);
  $('logDot').hidden = !dirty;
  renderDeleteArea();
}


/* ===========================================================
   JS 8 · DRAWING THE LOG SCREEN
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

  $('captureBox').open = !isEditing;   // open for a new tasting, folded when editing
  captureResult = null;
  renderCaptureResult();
  showMsg($('captureMsg'), '');
  showMsg($('aiDraftMsg'), '');

  renderInfusions();
  renderStars();
  renderPhoto();
  renderMarkdown();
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

// One card per infusion: seconds, Best, ⋯ menu, labelled notes, cup colour as a radio group
function renderInfusions() {
  $('infusions').innerHTML = current.infusions.map((inf, i) => `
    <div class="infusion">
      <div class="infusion-head">
        <b id="infTitle${i}">${ordinal(i + 1)} infusion</b>
        <span class="infusion-tools">
          <span class="seconds-field">
            <input class="seconds" type="text" inputmode="numeric" placeholder="sec" aria-label="${ordinal(i + 1)} infusion, steep time in seconds"
                   data-seconds="${i}" value="${escapeHtml(inf.seconds)}"><span aria-hidden="true">s</span>
          </span>
          <button class="best" data-best="${i}" aria-pressed="${inf.best}" aria-label="Best infusion">${inf.best ? '★' : '☆'} Best</button>
          ${current.infusions.length > 1 ? `
          <button class="more" data-more="${i}" aria-haspopup="true" aria-expanded="false" aria-label="More for ${ordinal(i + 1)} infusion">⋯</button>
          <span class="menu" id="menu${i}" hidden><button data-remove="${i}">Remove infusion</button></span>` : ''}
        </span>
      </div>
      <label for="notes${i}">Notes</label>
      <textarea id="notes${i}" data-notes="${i}" placeholder="Dry leaf · aroma · colour · taste · finish">${escapeHtml(inf.notes)}</textarea>
      <span class="label" id="cupLabel${i}">Cup colour: <span class="chosen">${LIQUOR[inf.color][0]}</span></span>
      <div class="swatches" role="radiogroup" aria-labelledby="cupLabel${i}">
        ${LIQUOR.map(([label, color], j) =>
          `<button role="radio" data-inf="${i}" data-color="${j}" style="background:${color}" title="${label}" aria-label="${label}"
                   aria-checked="${inf.color === j}" tabindex="${inf.color === j ? 0 : -1}"></button>`
        ).join('')}
      </div>
    </div>`).join('');
  renderCups();
}

function renderStars() {
  $('stars').innerHTML = [1, 2, 3, 4, 5].map((n) => `
    <button data-rating="${n}" class="${n <= current.rating ? 'on' : ''}" aria-label="${n} of 5" aria-pressed="${n === current.rating}">
      <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path fill="currentColor" d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.7 7-6.3-3.8-6.3 3.8 1.7-7L2 9.2l7.1-.6z"/></svg>
    </button>`).join('');
}

function renderPhoto() {
  const hasPhoto = Boolean(current.photo);
  $('photoImg').hidden = !hasPhoto;
  if (hasPhoto) $('photoImg').src = current.photo;
  $('photoRemove').hidden = !hasPhoto;
  $('photoNote').hidden = !hasPhoto;
}

// Called after every change: redraws the draft and keeps the unsaved work
function renderMarkdown() {
  $('markdownOut').textContent = makeDraft(current, format);

  // Show whether this is the AI draft, and if the notes changed after it
  const ai = aiDrafts[current.id + '|' + format];
  $('aiDraftState').textContent = !ai ? 'Template draft, built from your notes.'
    : ai.basedOn === fingerprint(current) ? 'AI draft.'
    : 'AI draft. Your notes changed since, so write again to update it.';
  $('templateBtn').hidden = !ai;
  $('copyBtn').textContent = format === 'caption' ? 'Copy caption' : 'Copy post';

  keepDraft();
}

// Bottom bar, left of Save: "Discard changes" when there are some, "Delete" for saved tastings
function renderDeleteArea() {
  const area = $('deleteArea');
  if (view === 'draft') { area.innerHTML = ''; return; }   // keep the bar short in Draft
  if (confirmingDelete) {
    area.innerHTML = `<span class="confirm">Delete for good? <button class="btn danger" id="deleteYes">Delete</button><button class="btn ghost" id="deleteNo">Keep</button></span>`;
    return;
  }
  area.innerHTML =
    (isDirty() ? `<button class="btn ghost" id="discardBtn">Discard changes</button>` : '') +
    (isEditing && !isDirty() ? `<button class="btn ghost" id="deleteBtn">Delete</button>` : '');
}


/* ===========================================================
   JS 9 · NOTES / DRAFT VIEW
   =========================================================== */

let view = 'notes';

function setView(name) {
  view = name;
  const isDraft = name === 'draft';
  $('panelNotes').hidden = isDraft;
  $('panelDraft').hidden = !isDraft;
  $('tabNotes').setAttribute('aria-selected', !isDraft);
  $('tabDraft').setAttribute('aria-selected', isDraft);
  $('tabNotes').tabIndex = isDraft ? -1 : 0;
  $('tabDraft').tabIndex = isDraft ? 0 : -1;
  // Bottom bar: Notes → Save is the main action. Draft → Copy is, Save stays next to it.
  $('copyBtn').hidden = !isDraft;
  $('saveBtn').classList.toggle('primary', !isDraft);
  renderDeleteArea();
}


/* ===========================================================
   JS 10 · DRAWING THE NOTEBOOK SCREEN
   Tastings sorted newest first, grouped by season.
   Unsaved new tastings show up too, marked "Draft".
   =========================================================== */

function renderBook() {
  const unsavedNew = Object.values(drafts).filter((d) => d.isNew).map((d) => ({ ...d.data, _draft: true }));
  const entries = book.concat(unsavedNew);
  const total = book.length;
  const samples = book.filter((b) => b.sample).length;
  $('bookSummary').textContent = (total
    ? `${total} tasting${total > 1 ? 's' : ''} on this device${samples ? `, ${samples} of them sample${samples > 1 ? 's' : ''} you can delete` : ''}.`
    : 'Nothing logged yet.') + (unsavedNew.length ? ` ${unsavedNew.length} unsaved draft${unsavedNew.length > 1 ? 's' : ''}.` : '');
  $('hemisphere').value = hemisphere;

  if (!entries.length) {
    $('seasonGroups').innerHTML = '<div class="empty">Your tastings will show up here.</div>';
    return;
  }

  // 1. Sort newest first
  const sorted = entries.slice().sort((a, b) => b.date.localeCompare(a.date));

  // 2. Put them into season groups (keeps the newest-first order)
  const groups = [];
  sorted.forEach((t) => {
    const g = seasonGroup(t.date);
    let group = groups.find((x) => x.key === g.key);
    if (!group) { group = { ...g, items: [] }; groups.push(group); }
    group.items.push(t);
  });

  // 3. Build the HTML
  const card = (t) => {
    const tag = t._draft ? '<span class="draft-tag">Draft, not saved</span>'
      : drafts[t.id] ? '<span class="draft-tag">Unsaved changes</span>' : '';
    return `
    <button class="card" data-id="${escapeHtml(t.id)}" style="--c:${SEASONS[seasonOf(t.date)].color}">
      ${t.photo ? `<img src="${escapeHtml(t.photo)}" alt="">` : ''}
      <div>
        <h3>${escapeHtml(t.tea || 'Untitled tea')}</h3>
        <p>${escapeHtml([t.vendor, niceDate(t.date)].filter(Boolean).join(' · '))}</p>
        ${t.takeaway ? `<p>${escapeHtml(t.takeaway)}</p>` : ''}
        <div class="card-cups">${t.infusions.map((inf) => `<i style="background:${LIQUOR[inf.color][1]}"></i>`).join('')}</div>
        ${t.sample ? '<span class="sample-tag">Sample</span>' : ''}${tag}
      </div>
    </button>`;
  };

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
   JS 11 · SWITCHING SCREENS, MESSAGES, UNDO
   =========================================================== */

function showScreen(name) {
  const isLog = name === 'log';
  $('viewLog').hidden = !isLog;
  $('viewBook').hidden = isLog;
  $('saveBar').hidden = !isLog;
  $('tabLog').setAttribute('aria-pressed', isLog);
  $('tabBook').setAttribute('aria-pressed', !isLog);
  if (!isLog) { renderBook(); hideToast(); }
  window.scrollTo(0, 0);
}

// Shows a message for 2 seconds, then goes back to the normal status
function flash(element, text, defaultText = '') {
  element.classList.remove('error');
  element.textContent = text;
  element.flashing = true;
  clearTimeout(element.timer);
  element.timer = setTimeout(() => {
    element.flashing = false;
    element.textContent = defaultText;
    if (element === $('saveMsg')) renderStatus();
  }, 2200);
}

// Copies text; if the browser refuses, selects it so you can copy by hand
async function copyText(text, messageEl) {
  try {
    await navigator.clipboard.writeText(text);
    flash(messageEl, 'Copied');
  } catch (e) {
    const range = document.createRange();
    range.selectNodeContents($('markdownOut'));
    getSelection().removeAllRanges();
    getSelection().addRange(range);
    flash(messageEl, 'Selected. Copy with your keyboard');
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

// Undo message: shows for 10 seconds; "Undo" runs the function you pass
let undoAction = null;
function showToast(text, onUndo) {
  undoAction = onUndo;
  $('toastText').textContent = text;
  $('toast').hidden = false;
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(hideToast, 10000);
}
function hideToast() { $('toast').hidden = true; undoAction = null; }
$('toastUndo').onclick = () => { if (undoAction) undoAction(); hideToast(); };

// Keeps --header-h and --bar-h in CSS up to date, so focus never hides behind them
function measureBars() {
  const root = document.documentElement.style;
  root.setProperty('--header-h', document.querySelector('header').offsetHeight + 'px');
  if (!$('saveBar').hidden) root.setProperty('--bar-h', $('saveBar').offsetHeight + 'px');
}
window.addEventListener('resize', measureBars);


/* ===========================================================
   JS 12 · EVENTS (what happens when you click or type)
   =========================================================== */

// Log / Notebook
$('tabLog').onclick = () => { showScreen('log'); measureBars(); };
$('tabBook').onclick = () => showScreen('book');

// Notes / Draft (click, or arrow keys like any tab list)
$('tabNotes').onclick = () => setView('notes');
$('tabDraft').onclick = () => { setView('draft'); window.scrollTo(0, 0); };
document.querySelector('.view-switch').addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  const next = view === 'notes' ? 'draft' : 'notes';
  setView(next);
  $(next === 'notes' ? 'tabNotes' : 'tabDraft').focus();
});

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
  if (el.dataset.seconds !== undefined) current.infusions[el.dataset.seconds].seconds = el.value.replace(/\D/g, '');
  renderMarkdown();
});

function closeMenus() {
  document.querySelectorAll('.menu').forEach((m) => { m.hidden = true; });
  document.querySelectorAll('.more').forEach((b) => b.setAttribute('aria-expanded', 'false'));
}

function chooseColour(i, j, focus) {
  current.infusions[i].color = j;
  renderInfusions();
  renderMarkdown();
  if (focus) document.querySelector(`[data-inf="${i}"][data-color="${j}"]`).focus();
}

// Clicks inside an infusion (Best, ⋯, Remove, colour)
$('infusions').addEventListener('click', (e) => {
  const button = e.target.closest('button');
  if (!button) return;

  if (button.dataset.best !== undefined) {           // only one infusion can be "Best"
    const i = Number(button.dataset.best);
    const turnOn = !current.infusions[i].best;
    current.infusions.forEach((inf) => { inf.best = false; });
    current.infusions[i].best = turnOn;
    renderInfusions();
    renderMarkdown();
    document.querySelector(`[data-best="${i}"]`).focus();
  } else if (button.dataset.more !== undefined) {
    const menu = $('menu' + button.dataset.more);
    const open = menu.hidden;
    closeMenus();
    menu.hidden = !open;
    button.setAttribute('aria-expanded', open);
    if (open) menu.querySelector('button').focus();
  } else if (button.dataset.remove !== undefined) {   // remove, with Undo
    const i = Number(button.dataset.remove);
    const before = copyOf(current.infusions);
    current.infusions.splice(i, 1);
    renderInfusions();
    renderMarkdown();
    showToast('Removed the ' + ordinal(i + 1) + ' infusion', () => {
      current.infusions = before;
      renderInfusions();
      renderMarkdown();
    });
  } else if (button.dataset.color !== undefined) {
    chooseColour(Number(button.dataset.inf), Number(button.dataset.color), true);
  }
});

// Arrow keys inside a colour group move the choice; Escape closes a ⋯ menu
$('infusions').addEventListener('keydown', (e) => {
  const el = e.target;
  if (e.key === 'Escape') {
    const open = document.querySelector('.menu:not([hidden])');
    if (open) { closeMenus(); open.previousElementSibling.focus(); }
    return;
  }
  if (el.dataset.color === undefined) return;
  const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!step) return;
  e.preventDefault();
  const j = (Number(el.dataset.color) + step + LIQUOR.length) % LIQUOR.length;
  chooseColour(Number(el.dataset.inf), j, true);
});

// Clicking anywhere else closes an open ⋯ menu
document.addEventListener('click', (e) => { if (!e.target.closest('.infusion-tools')) closeMenus(); });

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
  document.querySelector(`[data-rating="${n}"]`).focus();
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
  img.onerror = () => flash($('saveMsg'), 'That file could not be read as an image');
  img.src = url;
  e.target.value = '';
};
$('photoRemove').onclick = () => { current.photo = ''; renderPhoto(); renderMarkdown(); };

// Post / Caption switch
document.querySelectorAll('[data-format]').forEach((button) => {
  button.onclick = () => {
    format = button.dataset.format;
    document.querySelectorAll('[data-format]').forEach((b) => b.setAttribute('aria-pressed', b === button));
    renderMarkdown();
  };
});

// Quick capture (Dictate is hidden where the browser can't do it)
if (!SpeechRecognition) $('voiceBtn').hidden = true;
$('voiceBtn').onclick = captureVoice;
$('notesPhotoInput').onchange = (e) => { capturePhoto(e.target.files[0]); e.target.value = ''; };
$('captureBtn').onclick = makeInfusionNotes;
$('captureResult').onclick = (e) => {
  if (e.target.id === 'captureUse') {                 // replace the infusions, with Undo
    const before = copyOf(current.infusions);
    const count = captureResult.length;
    current.infusions = captureResult;
    captureResult = null;
    $('captureText').value = '';
    renderCaptureResult();
    renderInfusions();
    renderMarkdown();
    showToast('Replaced with ' + count + ' infusion' + (count > 1 ? 's' : '') + ' from your notes', () => {
      current.infusions = before;
      renderInfusions();
      renderMarkdown();
    });
  }
  if (e.target.id === 'captureDiscard') { captureResult = null; renderCaptureResult(); }
};

// AI draft, and going back to the template
$('aiDraftBtn').onclick = writeDraftWithAI;
$('templateBtn').onclick = () => {
  delete aiDrafts[current.id + '|' + format];
  showMsg($('aiDraftMsg'), '');
  renderMarkdown();
};

// Copy and download
$('copyBtn').onclick = () => copyText(makeDraft(current, format), $('saveMsg'));
$('downloadBtn').onclick = () => downloadFile(slug(current.tea) + (format === 'caption' ? '-caption' : '') + '.md', makeDraft(current, format));
$('downloadAllBtn').onclick = () => {
  const all = book.slice().sort((a, b) => b.date.localeCompare(a.date)).map((t) => makeDraft(t, 'post')).join('\n\n---\n\n');
  downloadFile('steep-notes-' + today() + '.md', all);
  flash($('bookMsg'), 'Downloaded');
};

// Save (button, or Ctrl/⌘ + S anywhere on the Log screen)
function saveTasting() {
  if (!current.tea.trim()) {
    flash($('saveMsg'), 'Give the tea a name first');
    setView('notes');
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
  baseline = asJson(current);
  lastSavedAt = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  delete drafts[current.id];
  storeDrafts();
  $('logTitle').textContent = 'Edit tasting';
  renderStatus();
  if (!ok) flash($('saveMsg'), 'Saved for this visit only. Storage is full or blocked');
}
$('saveBtn').onclick = saveTasting;
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && !$('viewLog').hidden) {
    e.preventDefault();
    saveTasting();
  }
});

// Discard changes (with Undo) and Delete (with an "are you sure?" step)
$('deleteArea').onclick = (e) => {
  const id = e.target.id;
  if (id === 'discardBtn') {
    const unsaved = copyOf(current);
    const wasEditing = isEditing;
    current = JSON.parse(baseline);
    renderLog();
    showToast('Changes discarded', () => {
      current = unsaved;
      isEditing = wasEditing;
      renderLog();
    });
  }
  if (id === 'deleteBtn') { confirmingDelete = true; renderDeleteArea(); }
  if (id === 'deleteNo')  { confirmingDelete = false; renderDeleteArea(); }
  if (id === 'deleteYes') {
    book = book.filter((b) => b.id !== current.id);
    saveBook(book);
    delete drafts[current.id];
    storeDrafts();
    openTasting(blankTasting(), false);
    showScreen('book');
  }
};

// Notebook: new tasting, open a card, change hemisphere
$('newBtn').onclick = () => {
  openTasting(blankTasting(), false);
  showScreen('log');
  measureBars();
  $('fTea').focus();
};

$('seasonGroups').onclick = (e) => {
  const card = e.target.closest('.card');
  if (!card) return;
  const id = card.dataset.id;
  const saved = book.find((b) => b.id === id);
  const draft = drafts[id];
  if (!saved && !draft) return;
  openTasting(saved || draft.data, Boolean(saved));
  showScreen('log');
  measureBars();
};

$('hemisphere').onchange = (e) => {
  hemisphere = e.target.value;
  writeSetting(HEMISPHERE_KEY, hemisphere);
  applyCurrentSeason();
  renderBook();
};


/* ===========================================================
   JS 13 · START
   Runs once when the page opens: brings back the tasting you
   were working on, or starts a new one (never opens a sample).
   =========================================================== */

applyCurrentSeason();
const lastId = readSetting(LAST_KEY);
if (lastId && drafts[lastId]) {
  const saved = book.find((b) => b.id === lastId);
  openTasting(saved || drafts[lastId].data, Boolean(saved));
} else {
  openTasting(blankTasting(), false);
}
measureBars();


/* ===========================================================
   JS 14 · FEEDBACK
   The round button in the bottom-left corner opens a short form.
   It sends to netlify/functions/feedback.js, which forwards to a
   Make webhook (Google Sheet → weekly OpenAI summary in the Sheet).
   Nothing from the notebook is sent: only what is typed here and
   which screen it was sent from.
   =========================================================== */

const FEEDBACK_URL = '/.netlify/functions/feedback';
let feedbackRating = 0;

function drawFeedbackStars() {
  $('fbStars').innerHTML = [1, 2, 3, 4, 5].map((n) => `
    <button type="button" data-fb-rate="${n}" class="${n <= feedbackRating ? 'on' : ''}"
            aria-label="${n} star${n > 1 ? 's' : ''}" aria-pressed="${n === feedbackRating}">
      <svg viewBox="0 0 24 24" width="30" height="30" aria-hidden="true"><path fill="currentColor" d="M12 2l2.9 6.6 7.1.6-5.4 4.7 1.7 7-6.3-3.8-6.3 3.8 1.7-7L2 9.2l7.1-.6z"/></svg>
    </button>`).join('');
}

function showFeedbackFieldError(input, errorId, show) {
  $(errorId).hidden = !show;
  if (show) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
}

function resetFeedback() {
  feedbackRating = 0;
  $('fbForm').reset();
  $('fbCount').textContent = '0/1000';
  $('fbError').hidden = true;
  showFeedbackFieldError($('fbMessage'), 'fbMessageErr', false);
  showFeedbackFieldError($('fbEmail'), 'fbEmailErr', false);
  $('fbSend').textContent = 'Send feedback';
  drawFeedbackStars();
}

function openFeedback() {
  // A half-written answer stays if the form was closed by mistake
  $('fbForm').hidden = false;
  $('fbDone').hidden = true;
  $('fbDialog').showModal();
  $('fbMessage').focus();
}

async function sendFeedback(event) {
  event.preventDefault();
  const message = $('fbMessage').value.trim();
  const emailInput = $('fbEmail');
  const badMessage = message.length < 3;
  const badEmail = emailInput.value.trim() !== '' && !emailInput.checkValidity();
  showFeedbackFieldError($('fbMessage'), 'fbMessageErr', badMessage);
  showFeedbackFieldError(emailInput, 'fbEmailErr', badEmail);
  if (badMessage) { $('fbMessage').focus(); return; }
  if (badEmail) { emailInput.focus(); return; }

  const button = $('fbSend');
  $('fbError').hidden = true;
  setBusy(button, true, 'Sending…');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const response = await fetch(FEEDBACK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        rating: feedbackRating || '',
        message,
        email: emailInput.value.trim(),
        screen: $('viewLog').hidden ? 'notebook' : 'log',
        website: $('fbWebsite').value
      }),
      signal: controller.signal
    });
    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error || 'status ' + response.status);
    }
    setBusy(button, false);
    resetFeedback();
    $('fbForm').hidden = true;
    $('fbDone').hidden = false;
    $('fbDoneTitle').focus();
  } catch (e) {
    // Keep everything they wrote, say what happened, offer to try again
    setBusy(button, false);
    button.textContent = 'Try again';
    // no_webhook = MAKE_FEEDBACK_WEBHOOK is missing in Netlify (see docs/feedback-make.md)
    $('fbError').textContent = location.protocol === 'file:'
      ? "Feedback only works on the Netlify site. Your text is still here."
      : e.message === 'no_webhook'
        ? "Feedback isn't set up on this site yet. Your text is still here."
        : "Couldn't send. Your text is still here. Check your connection and try again.";
    $('fbError').hidden = false;
  } finally {
    clearTimeout(timer);
  }
}

drawFeedbackStars();
$('fbOpen').onclick = openFeedback;
$('fbCancel').onclick = () => $('fbDialog').close();
$('fbClose').onclick = () => $('fbDialog').close();
$('fbForm').onsubmit = sendFeedback;
$('fbMessage').oninput = (e) => {
  $('fbCount').textContent = e.target.value.length + '/1000';
  if (e.target.value.trim().length >= 3) showFeedbackFieldError(e.target, 'fbMessageErr', false);
};
$('fbEmail').oninput = (e) => { if (e.target.value.trim() === '' || e.target.checkValidity()) showFeedbackFieldError(e.target, 'fbEmailErr', false); };
$('fbStars').onclick = (e) => {
  const star = e.target.closest('[data-fb-rate]');
  if (!star) return;
  const n = Number(star.dataset.fbRate);
  feedbackRating = feedbackRating === n ? 0 : n;   // tap the same star again to clear
  drawFeedbackStars();
  $('fbStars').querySelector(`[data-fb-rate="${n}"]`).focus();
};
// A click on the dark area around the form closes it
$('fbDialog').addEventListener('click', (e) => {
  const box = $('fbDialog').getBoundingClientRect();
  const outside = e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom;
  if (e.target === $('fbDialog') && outside) $('fbDialog').close();
});
