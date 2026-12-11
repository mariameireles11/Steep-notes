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
     JS 12b back up and restore, storage space
     JS 12c how it works, first visit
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
  winter: { kanji: '冬', name: 'Winter', color: '#2e4b71', tint: '#a1aebf', colorName: '藍 ai, indigo' },
  spring: { kanji: '春', name: 'Spring', color: '#d9849b', tint: '#eec8d2', colorName: '桜 sakura, cherry blossom' },
  summer: { kanji: '夏', name: 'Summer', color: '#3f8f68', tint: '#a9cdbb', colorName: '若竹 wakatake, young bamboo' },
  autumn: { kanji: '秋', name: 'Autumn', color: '#a35e47', tint: '#d6b7ac', colorName: '柿渋 kakishibu, persimmon' }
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
    open: true,      // not finished yet: listed under "To finish" in the Notebook until Finish
    grams: '', ml: '', temp: '',
    infusions: [{ notes: '', color: 1, seconds: '', best: false }]
  };
}

let current = blankTasting();
let isEditing = false;        // true when the form shows a tasting that's already saved
// Share formats: everyone shares somewhere else, so the last one used is remembered on this device
const FORMATS = {
  caption: { label: 'Instagram', what: 'caption', copy: 'Copy caption', file: '-instagram' },
  post:    { label: 'Blog · Substack', what: 'post', copy: 'Copy post', file: '' },
  notion:  { label: 'Notion', what: 'Notion page', copy: 'Copy for Notion', file: '-notion' }
};
let format = FORMATS[readSetting('steepnotes.format')] ? readSetting('steepnotes.format') : 'post';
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

  // --- Notion page: properties, then one table row per infusion (Notion turns pasted Markdown into blocks) ---
  if (kind === 'notion') {
    const cell = (text) => String(text).replace(/\|/g, '/').replace(/\s*\n\s*/g, ' ');
    const props = [
      t.vendor && '- **Vendor:** ' + t.vendor,
      t.date && '- **Date:** ' + niceDate(t.date),
      stars && '- **Rating:** ' + stars,
      brewing && '- **Brewing:** ' + brewing,
      notes.length && '- **Steeps:** ' + notes.length + (best ? ' (best: ' + ordinal(best.number) + ')' : '')
    ].filter(Boolean).join('\n');
    const rows = notes.map((inf) => '| ' + [ordinal(inf.number) + (inf.best ? ' ★' : ''), inf.seconds ? inf.seconds + ' s' : '',
      LIQUOR[inf.color][0], cell(inf.notes.trim())].join(' | ') + ' |');
    return [
      '# ' + name,
      props,
      t.takeaway && '> ' + t.takeaway,
      '## Steep by steep',
      rows.length ? '| Steep | Time | Cup | Notes |\n| --- | --- | --- | --- |\n' + rows.join('\n') : '_No notes yet._'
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

// Once the AI has said "unavailable", the app stops asking for the rest of the visit (until the tab closes):
// the AI buttons say "paused" and act straight away (split by line, keep the template).
const AI_PAUSED_KEY = 'steepnotes.aiPaused';
let aiPaused = false;
try { aiPaused = sessionStorage.getItem(AI_PAUSED_KEY) === '1'; } catch (e) { aiPaused = false; }
function pauseAI() {
  aiPaused = true;
  try { sessionStorage.setItem(AI_PAUSED_KEY, '1'); } catch (e) { /* this page only */ }
  renderAIPaused();
}
function renderAIPaused() {
  document.querySelectorAll('.ai-tag').forEach((tag) => {
    tag.textContent = aiPaused ? 'AI paused' : 'AI';
    tag.classList.toggle('paused', aiPaused);
  });
  if (!aiController) $('captureBtn').textContent = aiPaused ? 'Split into infusions' : 'Make infusion notes';
}

// Sends one job to the function and returns its answer.
// If anything fails, it throws an Error whose message is ready to show,
// with error.code = 'unavailable' (AI can't answer at all right now), 'busy',
// 'cancelled' or 'failed'. Details for the developer go to the console.
async function callAI(payload, controller = new AbortController()) {
  const fail = (code, message, devNote) => {
    if (devNote) console.warn('[Steep Notes AI]', devNote);
    const error = new Error(message);
    error.code = code;
    return error;
  };

  if (aiPaused) throw fail('unavailable', "AI is paused right now.");
  // Opened with a double-click (file://): there is no server, so no AI
  if (location.protocol === 'file:') {
    throw fail('unavailable', "AI isn't available when the app is opened as a file.", 'Open the Netlify site, or run "netlify dev".');
  }

  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; controller.abort(); }, 60000);   // give up after 60 s
  let response;
  try {
    response = await fetch(AI_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal
    });
  } catch (e) {
    if (e.name === 'AbortError' && !timedOut) throw fail('cancelled', 'Cancelled.');
    throw e.name === 'AbortError'
      ? fail('busy', 'The AI took too long to answer. Try again.')
      : fail('failed', 'No internet connection. Check it and try again.');
  } finally {
    clearTimeout(timer);
  }

  const data = await response.json().catch(() => ({}));
  if (response.ok) return data;
  // 404: no function on this site. 503: no credit or no key (see chat.js).
  if (response.status === 404 || response.status === 503 || data.error === 'unavailable') {
    pauseAI();
    throw fail('unavailable', "AI isn't available right now.", data.detail || 'AI function missing or not set up (status ' + response.status + ').');
  }
  if (response.status === 429) throw fail('busy', 'The AI is busy. Try again in a minute.');
  throw fail('failed', data.message || "The AI couldn't answer this time. Try again.", 'Status ' + response.status);
}

// Busy state for an AI button: the button stays active and becomes "Cancel"
let aiController = null;
function startAI(button, busyText, msgEl) {
  aiController = new AbortController();
  button.dataset.label = button.innerHTML;
  button.textContent = 'Cancel';
  button.setAttribute('aria-busy', 'true');
  button.classList.add('cancellable');
  showMsg(msgEl, busyText);
  return aiController;
}
function stopAI(button) {
  aiController = null;
  if (button.dataset.label) button.innerHTML = button.dataset.label;
  button.removeAttribute('aria-busy');
  button.classList.remove('cancellable');
  renderAIPaused();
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
  if (aiController) { aiController.abort(); return; }   // second tap = cancel
  const kind = format;
  const tasting = copyOf(current);
  if (!tasting.infusions.some((inf) => inf.notes.trim())) {
    showMsg($('aiDraftMsg'), 'Add some notes first, so the AI has something to write from.', true);
    return;
  }
  const controller = startAI(button, 'The AI is writing your ' + FORMATS[kind].what + '…', $('aiDraftMsg'));
  try {
    // Was: "// AQUI ENTRA A IA" (template only)
    const data = await callAI({ task: 'draft', kind, tasting }, controller);
    aiDrafts[tasting.id + '|' + kind] = { text: data.markdown, basedOn: fingerprint(tasting) };
    showMsg($('aiDraftMsg'), '');
    renderMarkdown();
  } catch (error) {
    if (error.code === 'cancelled') showMsg($('aiDraftMsg'), 'Cancelled. The template draft is still here.');
    else if (error.code === 'unavailable') showMsg($('aiDraftMsg'), 'AI is paused right now. The template draft below is ready to copy.');
    else showMsg($('aiDraftMsg'), error.message + ' The template draft below is ready to copy.', true);
  } finally {
    stopAI(button);
  }
}


/* ===========================================================
   JS 6c · QUICK CAPTURE (voice or photo → notes per infusion)
   =========================================================== */

let captureResult = null;   // the last result, waiting for "Use these notes"

// Voice: uses the browser's own dictation (Web Speech API).
// It runs in the browser, needs no key and costs nothing.
// Works in Chrome, Edge and Safari; not in Firefox.
// One dictation at a time. It writes either into the Quick capture box
// (target 'capture') or straight into one infusion's notes (target = its index).
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
let dictation = null;      // { recognizer, target }
let dictationMsg = null;   // { target, text, error, fix }: the message under the mic that was used
let dictatedFrom = {};     // target → where this dictation's text starts in the field, for "Fix words"
// Dictation mishears in a noisy room: after each dictation the field is marked "check me" and
// "Fix words" selects what was just heard, ready to type over. The mark goes once you edit or tap in.
const FIX_TEXT = 'Noise can mix up words. Tap the text to fix it.';

const MIC_SVG = '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" fill="none" stroke="currentColor" stroke-width="2"/><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';

// Shows a dictation message where it belongs: in the capture box, the Finish sheet, or under the infusion
function dictationNote(target, text, isError = false) {
  if (target === 'capture') { showMsg($('captureMsg'), text, isError); return; }
  if (target === 'takeaway') { showMsg($('takeawayMsg'), text, isError); return; }
  dictationMsg = text ? { target, text, error: isError } : null;
  const el = $('infMsg' + target);
  if (el) showMsg(el, text, isError);
}

// The field that dictation writes into
function dictationField(target) {
  return target === 'capture' ? $('captureText') : target === 'takeaway' ? $('fTakeaway') : $('notes' + target);
}
// After a dictation: mark the field and offer "Fix words"
function askToCheck(target) {
  const field = dictationField(target);
  if (field) field.classList.add('check');
  const msg = target === 'capture' ? $('captureMsg') : target === 'takeaway' ? $('takeawayMsg') : $('infMsg' + target);
  if (target !== 'capture' && target !== 'takeaway') dictationMsg = { target, text: FIX_TEXT, fix: true };
  if (!msg) return;
  showMsg(msg, target === 'capture' ? 'Got it. ' + FIX_TEXT + ' Then make infusion notes.' : FIX_TEXT);
  msg.insertAdjacentHTML('beforeend', ` <button class="link fix-btn" type="button" data-fix="${target}">Fix words</button>`);
}
function clearCheck(field) {
  if (!field || !field.classList.contains('check')) return;
  field.classList.remove('check');
  const target = field.id === 'captureText' ? 'capture' : field.id === 'fTakeaway' ? 'takeaway' : Number(field.dataset.notes);
  const msg = target === 'capture' ? $('captureMsg') : target === 'takeaway' ? $('takeawayMsg') : $('infMsg' + target);
  if (msg && msg.querySelector('.fix-btn')) showMsg(msg, '');
  if (dictationMsg && dictationMsg.target === target) dictationMsg = null;
}
// "Fix words": select the text from the last dictation, so typing replaces it
function fixWords(target) {
  const field = dictationField(target);
  if (!field) return;
  const from = Math.min(dictatedFrom[target] || 0, field.value.length);
  clearCheck(field);
  field.focus();
  field.setSelectionRange(from, field.value.length);
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-fix]');
  if (!b) return;
  const t = b.dataset.fix;
  fixWords(t === 'capture' || t === 'takeaway' ? t : Number(t));
});
// Tapping into the field or editing it counts as checking it
document.addEventListener('focusin', (e) => { if (e.target.classList && e.target.classList.contains('check')) clearCheck(e.target); });

// Keeps every mic button in step with the dictation state (without redrawing the cards)
function updateMicButtons() {
  const voice = $('voiceBtn');
  const onCapture = Boolean(dictation && dictation.target === 'capture');
  voice.setAttribute('aria-pressed', onCapture);
  voice.setAttribute('aria-label', onCapture ? 'Stop dictation' : 'Dictate rough notes');
  const onTakeaway = Boolean(dictation && dictation.target === 'takeaway');
  $('takeawayMic').setAttribute('aria-pressed', onTakeaway);
  $('takeawayMic').setAttribute('aria-label', onTakeaway ? 'Stop dictation' : 'Dictate the takeaway');
  document.querySelectorAll('[data-mic]').forEach((b) => {
    const i = Number(b.dataset.mic);
    const on = Boolean(dictation && dictation.target === i);
    b.setAttribute('aria-pressed', on);
    b.setAttribute('aria-label', on ? 'Stop dictation' : 'Dictate notes for the ' + ordinal(i + 1) + ' infusion');
  });
}

function stopDictation() {
  if (dictation) dictation.recognizer.stop();
}

// Adds one piece of dictated text to the right place
function addDictated(target, text, newSession) {
  if (newSession) {
    const field = dictationField(target);
    const len = target === 'capture' ? (field ? field.value.replace(/\s+$/, '').length : 0)
      : target === 'takeaway' ? current.takeaway.replace(/\s+$/, '').length
      : current.infusions[target] ? current.infusions[target].notes.replace(/\s+$/, '').length : 0;
    dictatedFrom[target] = len ? len + (target === 'capture' ? 1 : target === 'takeaway' ? 1 : 2) : 0;
  }
  if (target === 'capture') {
    const box = $('captureText');
    const before = box.value.replace(/\s+$/, '');
    // Each dictation session starts on a new line, so "Split" can tell infusions apart
    box.value = before ? before + (newSession ? '\n' : ' ') + text : text;
    return;
  }
  if (target === 'takeaway') {
    const before = current.takeaway.replace(/\s+$/, '');
    current.takeaway = before ? before + ' ' + text : text.charAt(0).toUpperCase() + text.slice(1);
    $('fTakeaway').value = current.takeaway;
    renderMarkdown();
    return;
  }
  const inf = current.infusions[target];
  if (!inf) return;
  const before = inf.notes.replace(/\s+$/, '');
  const piece = before ? text : text.charAt(0).toUpperCase() + text.slice(1);
  // Dictated phrases arrive without punctuation: join them with a comma
  inf.notes = before ? before + (/[.,;:!?]$/.test(before) ? ' ' : ', ') + piece : piece;
  const area = $('notes' + target);
  if (area) area.value = inf.notes;
  renderMarkdown();
}

function startDictation(target) {
  if (!SpeechRecognition) {
    dictationNote(target, 'Dictation is not available in this browser. Try Chrome or Safari, or type your notes.', true);
    return;
  }
  const same = dictation && dictation.target === target;
  stopDictation();          // second tap = stop; a tap on another mic moves the dictation there
  if (same) return;

  const recognizer = new SpeechRecognition();
  recognizer.lang = navigator.language || 'en-GB';
  recognizer.continuous = true;
  recognizer.interimResults = true;      // show what's being heard as you speak, so mistakes are easy to spot
  let heard = false;
  let failed = false;

  recognizer.onresult = (e) => {
    let hearing = '';
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const text = e.results[i][0].transcript.trim();
      if (!e.results[i].isFinal) { hearing += ' ' + text; continue; }
      if (text) { addDictated(target, text, !heard); heard = true; }
    }
    hearing = hearing.trim();
    dictationNote(target, hearing ? 'Hearing: “' + hearing + '…”' : 'Listening… tap the mic again to stop.');
  };
  recognizer.onerror = (e) => {
    failed = true;
    const why = e.error === 'not-allowed' || e.error === 'service-not-allowed'
      ? 'Microphone access was refused. Allow it in the browser settings, or type your notes.'
      : e.error === 'no-speech' ? 'No speech heard. Try again closer to the microphone.'
      : 'Dictation stopped (' + e.error + '). Try again, or type your notes.';
    dictationNote(target, why, true);
  };
  recognizer.onend = () => {
    if (dictation && dictation.recognizer === recognizer) dictation = null;
    updateMicButtons();
    if (failed) return;
    dictationNote(target, '');
    if (heard) askToCheck(target);
  };

  dictation = { recognizer, target };
  recognizer.start();
  updateMicButtons();
  dictationNote(target, target === 'capture' ? 'Listening… tap the mic again when you are done.' : 'Listening… tap the mic again to stop.');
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
  openCapture(false);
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
    showMsg($('captureMsg'), error.message + ' Type or dictate your notes instead.', true);
  } finally {
    label.classList.remove('busy');
    label.removeAttribute('aria-disabled');
    $('voiceBtn').disabled = false;
  }
}

// Rough text → notes per infusion: [{ notes, seconds, color, best }]
async function makeInfusionNotes() {
  const button = $('captureBtn');
  if (aiController) { aiController.abort(); return; }   // second tap = cancel
  const text = $('captureText').value.trim();
  if (!text) { showMsg($('captureMsg'), 'Dictate, add a photo or type something first.', true); return; }
  $('captureFallback').hidden = true;
  const controller = startAI(button, 'Making notes…', $('captureMsg'));
  try {
    // Was: "// AQUI ENTRA A IA" (example result)
    const data = await callAI({ task: 'notes', text }, controller);
    if (!data.infusions || !data.infusions.length) {
      showMsg($('captureMsg'), 'The AI found no infusions in that text. Add a bit more detail.', true);
      return;
    }
    showMsg($('captureMsg'), '');
    captureResult = data.infusions;
    renderCaptureResult();
  } catch (error) {
    if (error.code === 'cancelled') { showMsg($('captureMsg'), 'Cancelled.'); return; }
    // The AI can't answer at all (no credit, no key, opened as a file): don't make
    // people fail first, split the text without AI straight away
    if (error.code === 'unavailable') {
      splitWithoutAI('AI is paused, so your notes were split by line. Check them.');
      return;
    }
    // Busy or failed: retrying may work, so keep the text and offer both ways
    showMsg($('captureMsg'), error.message + ' Your text is still here.', true);
    $('captureFallback').hidden = false;
  } finally {
    stopAI(button);
  }
}

// Splits rough notes into infusions without AI.
// A new line starts an infusion; on one line, words like "first", "second",
// "next" (or "primeira", "segunda"…) do. "45 s" becomes the steep time,
// "best" marks the best infusion.
const STEP_WORDS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth', 'ninth', 'tenth',
  '1st', '2nd', '3rd', '\\d+th', 'next', 'then', 'last',
  'primeir[ao]', 'segund[ao]', 'terceir[ao]', 'quart[ao]', 'quint[ao]', 'sext[ao]', 'sétim[ao]', 'oitav[ao]', 'a seguir', 'depois'];
function splitLocally(text) {
  let parts = text.split(/\n+/).map((x) => x.trim()).filter(Boolean);
  if (parts.length < 2) {
    const marker = new RegExp('(?:^|[.,;!?]\\s*|\\s)(?=(?:' + STEP_WORDS.join('|') + ')\\b)', 'i');
    parts = text.split(marker).map((x) => x.trim()).filter(Boolean);
  }
  const lead = new RegExp('^(?:' + STEP_WORDS.join('|') + ')\\b\\s*(?:one|steep|infusion|cup|infusão|chávena)?\\s*[:,.-]?\\s*', 'i');
  return parts.map((part) => {
    const time = part.match(/(\d+)\s*(?:s|sec|secs|seconds|segundos)\b/i);
    const notes = part.replace(lead, '').replace(/^[-–•\d.)\s]+/, '')
      .replace(time ? time[0] : /$^/, '')
      .replace(/,?\s*\b(?:the best|best|the one|a melhor|melhor)\b/i, '')
      .replace(/\s+([,.;])/g, '$1').replace(/[\s,;.]+$/, '').trim();
    return {
      notes: notes ? notes.charAt(0).toUpperCase() + notes.slice(1) : part,
      seconds: time ? time[1] : '',
      color: 1,
      best: /\b(best|the one|melhor)\b/i.test(part)
    };
  }).filter((inf) => inf.notes);
}

function splitWithoutAI(message = 'Split without AI. Check the result.') {
  const text = $('captureText').value.trim();
  if (!text) { showMsg($('captureMsg'), 'Dictate or type something first.', true); return; }
  const infusions = splitLocally(text);
  // only one "best"
  let seen = false;
  infusions.forEach((inf) => { if (inf.best && seen) inf.best = false; if (inf.best) seen = true; });
  $('captureFallback').hidden = true;
  showMsg($('captureMsg'), message);
  captureResult = infusions;
  renderCaptureResult();
}

// Infusions that already have something in them (empty cards at the end don't count)
function filledInfusions() {
  const list = current.infusions.slice();
  while (list.length && !list[list.length - 1].notes.trim() && !list[list.length - 1].seconds && !list[list.length - 1].best) list.pop();
  return list;
}

function renderCaptureResult() {
  const box = $('captureResult');
  box.hidden = !captureResult;
  if (!captureResult) return;
  const kept = filledInfusions().length;
  const n = captureResult.length;
  const plural = n > 1 ? 's' : '';
  // With notes already in the cards, the result is added after them (tastings happen one infusion at a time)
  const actions = kept
    ? `<button class="btn small primary" id="captureAdd">Add as ${ordinal(kept + 1)}${n > 1 ? '–' + ordinal(kept + n) : ''} infusion${plural}</button>
       <button class="btn small ghost" id="captureUse">Replace all</button>
       <button class="btn small ghost" id="captureDiscard">Discard</button>`
    : `<button class="btn small primary" id="captureUse">Use these notes</button>
       <button class="btn small ghost" id="captureDiscard">Discard</button>`;
  const why = kept
    ? `Adds after your ${kept} infusion${kept > 1 ? 's' : ''}. "Replace all" swaps them out (you can undo it).`
    : 'This fills the infusions below. You can edit everything after.';
  box.innerHTML = `
    <b>Notes per infusion</b>
    <ol start="${kept ? kept + 1 : 1}">${captureResult.map((inf) =>
      `<li>${escapeHtml(inf.notes)}${inf.seconds ? ` <span class="muted">(${escapeHtml(inf.seconds)} s)</span>` : ''}${inf.best ? ' <span class="muted">· Best</span>' : ''}</li>`
    ).join('')}</ol>
    <div class="capture-actions">${actions}</div>
    <p class="why">${why}</p>`;
}

// Opens the text part of Quick capture (Type, Dictate and Photo all do this)
function openCapture(focusText) {
  $('captureMore').hidden = false;
  $('typeBtn').setAttribute('aria-expanded', 'true');
  if (focusText) $('captureText').focus();
}
function closeCapture() {
  $('captureMore').hidden = true;
  $('typeBtn').setAttribute('aria-expanded', 'false');
}


/* ===========================================================
   JS 7 · SAVING AS YOU GO (autosave, drafts) AND THE STATUS LINE
   Once the tea has a name (or the tasting is already in the
   notebook), every change is saved to the notebook a moment
   later: there is no Save step to forget.
   A new tasting without a name is kept as a draft on this
   device until it gets a name or you Finish it.
   "Undo changes" puts an old tasting back as it was when opened.
   =========================================================== */

const DRAFTS_KEY = 'steepnotes.drafts';   // { tastingId: { data, base, isNew, at } }
const LAST_KEY = 'steepnotes.last';       // id of the tasting that was open last
const LAST_AT_KEY = 'steepnotes.lastAt';  // when it last changed (ms)
const BASELINES_KEY = 'steepnotes.baselines';   // { tastingId: { base, day } }: old tastings as they were when first opened today
const REOPEN_HOURS = 3;                   // back within 3 hours: the same tasting is still open; later: a new one, with "Continue?"
// A tasting stays unfinished (open: true) until Finish, however long that takes: it waits in the
// Notebook under "To finish", so you can taste at a friend's and finish at home. Tastings saved
// before this existed have no "open" and count as finished.
const isUnfinished = (t) => Boolean(t && t.open);

let baselines = {};
try { baselines = JSON.parse(readSetting(BASELINES_KEY) || '{}') || {}; } catch (e) { baselines = {}; }
// "Undo changes" lasts until the next Finish / Done, or until the day ends
Object.keys(baselines).forEach((id) => { if (baselines[id].day !== today()) delete baselines[id]; });
function storeBaselines() { writeSetting(BASELINES_KEY, JSON.stringify(baselines)); }
function forgetBaseline(id) { if (baselines[id]) { delete baselines[id]; storeBaselines(); } }
function rememberLast(id) { writeSetting(LAST_KEY, id); writeSetting(LAST_AT_KEY, String(Date.now())); }

let drafts = {};
try { drafts = JSON.parse(readSetting(DRAFTS_KEY) || '{}') || {}; } catch (e) { drafts = {}; }

let baseline = '';        // the open tasting as it was when opened (JSON), for Discard / Undo changes
let savedJson = '';       // the open tasting as it is in the notebook (JSON); '' = not in the notebook
let openedSaved = false;  // was it already in the notebook when it was opened?
let resumed = false;      // the tasting in progress, brought back after a reload or with "Continue"
// An old tasting opened from the Notebook (not the one you're tasting now): Done, Delete, Undo changes
const isOld = () => openedSaved && !resumed;
let saveTimer = null;     // pending autosave
let statusError = '';     // a problem that stays in the status line until it's fixed (e.g. storage full)
let lastSavedAt = null;   // time of the last Save in this visit

const asJson = (t) => JSON.stringify(t);
const isDirty = () => asJson(current) !== baseline;          // changed since it was opened
const isUnsaved = () => asJson(current) !== savedJson;       // the notebook doesn't have the latest yet
// A new tasting starts saving once it has a name and something else (a note, a time, a rating…),
// so tapping a recent tea by mistake doesn't add an empty tasting
const hasNotes = (t = current) => Boolean(t.takeaway.trim() || t.rating || t.photo ||
  t.infusions.some((inf) => inf.notes.trim() || inf.seconds || inf.best));
const canAutosave = () => isEditing || Boolean(current.tea.trim() && hasNotes());
const isDraftOnly = () => !canAutosave() && isDirty();       // unnamed new tasting with something in it
const hasContent = (t = current) => Boolean(t.tea.trim() || hasNotes(t));

// Writes the open tasting into the notebook now (Finish, Share, or the autosave timer).
// Works without a name too: it shows as "Untitled tea".
function writeToBook() {
  clearTimeout(saveTimer);
  saveTimer = null;
  if (isDirty()) delete current.sample;         // once you change it, it's yours
  const entry = copyOf(current);
  const i = book.findIndex((b) => b.id === entry.id);
  if (i > -1) book[i] = entry; else book.push(entry);
  const ok = saveBook(book);
  isEditing = true;
  savedJson = asJson(current);
  lastSavedAt = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  delete drafts[current.id];
  storeDrafts();
  statusError = ok ? '' : "Not saved on this device: storage is full or blocked. Back up from the Notebook and remove some photos.";
  renderTastingNo();
  renderTitle();
  $('againBtn').hidden = false;
  renderStatus();
  return ok;
}

// Saves a pending change straight away (before opening another tasting, or when the page is hidden)
function flushSave() {
  if (saveTimer) writeToBook();
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushSave(); });
window.addEventListener('pagehide', flushSave);

function storeDrafts() {
  try { localStorage.setItem(DRAFTS_KEY, JSON.stringify(drafts)); }
  catch (e) { /* storage full or blocked: the draft lives only in memory this visit */ }
}

// Called after every change: autosave (named or already saved), or keep a draft (unnamed new tasting)
function keepDraft() {
  if (canAutosave()) {
    delete drafts[current.id];
    if (isUnsaved() && (isDirty() || isEditing)) {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(writeToBook, 600);
      rememberLast(current.id);                 // reopen it after a reload, until you Finish
      // An old tasting changed for the first time today: keep how it was, for "Undo changes"
      if (isOld() && isDirty() && !baselines[current.id]) {
        baselines[current.id] = { base: baseline, day: today() };
        storeBaselines();
      }
    }
  } else if (isDirty()) {
    drafts[current.id] = { data: copyOf(current), base: baseline, isNew: true, at: Date.now() };
    rememberLast(current.id);
  } else {
    delete drafts[current.id];
  }
  storeDrafts();
  renderStatus();
}

// Opens a tasting in the form (a saved one, a draft, or a new blank one)
function openTasting(tasting, editing, resume = false) {
  flushSave();
  stopTimer();
  const saved = book.find((b) => b.id === tasting.id);
  const draft = drafts[tasting.id];
  if (draft) {                       // unsaved changes waiting (older versions kept edits as drafts too): bring them back
    current = copyOf(draft.data);
    baseline = draft.base;
  } else {
    current = copyOf(tasting);
    // Opened before today and changed: "Undo changes" still goes back to that first version
    baseline = saved && baselines[tasting.id] ? baselines[tasting.id].base : asJson(current);
  }
  isEditing = Boolean(saved) || (editing && !draft);
  openedSaved = Boolean(saved);
  resumed = resume;
  finishedNow = false;
  savedJson = saved ? asJson(saved) : '';
  lastSavedAt = null;
  confirmingDelete = false;
  const msg = $('saveMsg');            // a message about the previous tasting doesn't carry over
  clearTimeout(msg.timer);
  msg.flashing = false;
  setView('notes');
  renderLog();
}

function renderStatus() {
  const draftOnly = isDraftOnly();
  const msg = $('saveMsg');
  msg.classList.toggle('error', Boolean(statusError) && !msg.flashing);
  if (statusError && !msg.flashing) msg.textContent = statusError;
  else if (!msg.flashing) {
    msg.textContent = draftOnly ? (current.tea.trim() ? 'Draft. Saves with your first note' : 'Draft. Name the tea to save it')
      : saveTimer ? 'Saving…'
      : lastSavedAt ? 'Saved · ' + lastSavedAt
      : isEditing ? 'In your notebook'
      : current.tea.trim() ? 'Saves with your first note' : 'Saves once the tea has a name';
  }
  msg.classList.toggle('dirty', draftOnly);
  $('logDot').hidden = !draftOnly;
  // Finish for a tasting in progress; Done for an old one opened from the Notebook
  $('saveBtn').textContent = finishedNow ? '+ New tasting' : isOld() ? 'Done' : 'Finish';
  // Just finished: say where it went (its number in the notebook)
  if (finishedNow && !msg.flashing && !statusError && !saveTimer) {
    const n = book.filter((b) => !b.sample).findIndex((b) => b.id === current.id) + 1;
    msg.textContent = 'Saved · No. ' + n + ' in your notebook';
  }
  $('saveBtn').setAttribute('aria-haspopup', isOld() || finishedNow ? 'false' : 'dialog');
  renderDeleteArea();
}


/* ===========================================================
   JS 8 · DRAWING THE LOG SCREEN
   Each render… function rebuilds one part of the screen
   from "current".
   =========================================================== */

// The title is the tea's name once it's in the notebook, so it's clear which tasting is open
function renderDetails() {
  const when = current.date === today() ? 'Today' : niceDate(current.date);
  const brew = [current.grams && current.grams + ' g', current.ml && current.ml + ' ml', current.temp && current.temp + ' °C'].filter(Boolean).join(', ');
  const missing = [!current.vendor.trim() && 'vendor', !brew && 'brewing'].filter(Boolean);
  $('detailsSummary').textContent = [when, current.vendor.trim(), brew, missing.length && 'add ' + missing.join(', ')].filter(Boolean).join(' · ');
}
let finishedNow = false;   // Finish was tapped in this visit: the bar offers "+ New tasting"
function renderTitle() {
  $('logTitle').textContent = isEditing && current.tea.trim() ? current.tea.trim() : isEditing ? 'Untitled tea' : 'New tasting';
}

function renderLog() {
  renderTitle();
  renderTastingNo();
  $('againBtn').hidden = !isEditing;
  $('captureFallback').hidden = true;

  $('fTea').value = current.tea;
  $('fVendor').value = current.vendor;
  $('fDate').value = current.date;
  $('fTakeaway').value = current.takeaway;
  $('fGrams').value = current.grams;
  $('fMl').value = current.ml;
  $('fTemp').value = current.temp;
  

  stopDictation();
  renderDetails();
  dictationMsg = null;
  if ($('captureText').value.trim()) openCapture(false); else closeCapture();
  captureResult = null;
  foldAllButLast();
  renderCaptureResult();
  showMsg($('captureMsg'), '');
  showMsg($('aiDraftMsg'), '');

  renderTeaHelpers();
  renderInfusions();
  renderStars();
  renderPhoto();
  renderMarkdown();
}

// Tea names from the notebook: all of them as typing suggestions, the last three as chips
// (chips only on a new tasting that has no name yet)
function recentTeas() {
  const seen = new Set();
  return book.filter((b) => !b.sample && b.tea.trim() && b.id !== current.id)
    .sort((a, b) => b.date.localeCompare(a.date))
    .filter((b) => { const k = b.tea.trim().toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; });
}
function renderTeaHelpers() {
  const teas = recentTeas();
  $('teaList').innerHTML = teas.map((t) => `<option value="${escapeHtml(t.tea.trim())}"></option>`).join('');
  const show = !isEditing && !current.tea.trim() && teas.length > 0;
  $('recentTeas').hidden = !show;
  $('recentTeas').innerHTML = show
    ? '<span class="muted">Again:</span>' + teas.slice(0, 3).map((t) =>
      `<button class="chip" type="button" data-again="${escapeHtml(t.id)}">${escapeHtml(t.tea.trim())}</button>`).join('')
    : '';
}

// "TASTING NO. 04 · YESTERDAY": counts only your own tastings, never the samples;
// the date shows when it isn't today
function relativeDay(isoDate) {
  if (!isoDate || isoDate === today()) return '';
  const d = new Date(isoDate + 'T12:00:00');
  const y = new Date(); y.setDate(y.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return 'yesterday';
  return niceDate(isoDate);
}
function renderTastingNo() {
  const own = book.filter((b) => !b.sample);
  const position = own.findIndex((b) => b.id === current.id);
  const n = position > -1 ? position + 1 : own.length + 1;
  const when = relativeDay(current.date);
  $('tastingNo').textContent = (current.sample ? 'SAMPLE TASTING' : 'TASTING NO. ' + String(n).padStart(2, '0')) + (when ? ' · ' + when.toUpperCase() : '');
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

// Cups at the top: one per infusion. Tapping one opens that infusion
// (keyboard and screen reader users get the same from the folded summaries).
function renderCups() {
  $('cups').hidden = current.infusions.length < 2;   // one cup says nothing yet, and it pushes the first steep down
  $('cups').innerHTML = current.infusions.map((inf, i) =>
    cupSvg(inf.color, i).replace('<div class="cup">', `<div class="cup" data-cup="${i}">`)).join('');
}

/* Folding: earlier infusions shrink to a one-line summary, so the page doesn't
   grow by a full card each time and the infusion you're tasting stays in view.
   Which cards are open is screen state only, never saved. */
let openInfusions = new Set([0]);

function foldAllButLast() {
  openInfusions = new Set([current.infusions.length - 1]);
}

function isOpen(i) {
  return current.infusions.length === 1 || openInfusions.has(i) || Boolean(steepTimer && steepTimer.i === i);
}

// Suggested steep time (shown in grey, used as the timer's target):
// the same infusion the last time you logged this tea, otherwise the previous infusion plus 10 s
function pastSameTea() {
  const name = current.tea.trim().toLowerCase();
  if (!name) return null;
  return book.filter((b) => b.id !== current.id && b.tea.trim().toLowerCase() === name && b.infusions.some((inf) => Number(inf.seconds)))
    .sort((a, b) => b.date.localeCompare(a.date))[0] || null;
}
function suggestedSeconds(i) {
  const past = pastSameTea();
  if (past && past.infusions[i] && Number(past.infusions[i].seconds)) return String(Number(past.infusions[i].seconds));
  const prev = current.infusions[i - 1];
  return prev && Number(prev.seconds) ? String(Number(prev.seconds) + 10) : '';
}

function infusionSummary(inf, i) {
  const snippet = inf.notes.trim().replace(/\s+/g, ' ');
  // The steep just before the last one shows its whole note: it's the one you compare with
  const prev = i === current.infusions.length - 2;
  return `
    <div class="infusion folded">
      <button class="inf-summary${prev ? ' prev' : ''}" type="button" data-open="${i}" aria-expanded="false">
        <b>${ordinal(i + 1)}</b>
        <span class="dot" style="background:${LIQUOR[inf.color][1]}" aria-hidden="true"></span>
        <span class="visually-hidden">${LIQUOR[inf.color][0]},</span>
        ${inf.seconds ? `<span class="muted">${escapeHtml(inf.seconds)} s</span>` : ''}
        ${inf.best ? '<span class="best-mark">★ Best</span>' : ''}
        <span class="snippet">${snippet ? escapeHtml(snippet) : '<span class="muted">No notes yet</span>'}</span>
        <span class="chev" aria-hidden="true">›</span>
      </button>
    </div>`;
}

// One card per infusion: seconds, timer, Best, ⋯ menu, notes with a mic, cup colour as a radio group
function renderInfusions() {
  const many = current.infusions.length > 1;
  $('infusions').innerHTML = current.infusions.map((inf, i) => !isOpen(i) ? infusionSummary(inf, i) : `
    <div class="infusion">
      <div class="infusion-head">
        ${many
          ? `<button class="inf-title" type="button" data-fold="${i}" aria-expanded="true" id="infTitle${i}"><span class="chev" aria-hidden="true">›</span>${ordinal(i + 1)} infusion</button>`
          : `<b id="infTitle${i}">${ordinal(i + 1)} infusion</b>`}
        <span class="infusion-tools">
          <span class="seconds-field">
            <input class="seconds" type="text" inputmode="numeric" placeholder="${suggestedSeconds(i) || 'sec'}" aria-label="${ordinal(i + 1)} infusion, steep time in seconds${suggestedSeconds(i) ? ' (suggested ' + suggestedSeconds(i) + ')' : ''}"
                   data-seconds="${i}" value="${escapeHtml(inf.seconds)}"><span aria-hidden="true">s</span>
          </span>
          ${timerButton(i)}
          <button class="best" data-best="${i}" aria-pressed="${inf.best}" aria-label="Best infusion">${inf.best ? '★' : '☆'} Best</button>
          ${many ? `
          <button class="more" data-more="${i}" aria-haspopup="true" aria-expanded="false" aria-label="More for ${ordinal(i + 1)} infusion">⋯</button>
          <span class="menu" id="menu${i}" hidden><button data-remove="${i}">Remove infusion</button></span>` : ''}
        </span>
      </div>
      <label for="notes${i}">Notes</label>
      <div class="notes-field">
        <textarea id="notes${i}" data-notes="${i}"${dictationMsg && dictationMsg.target === i && dictationMsg.fix ? ' class="check"' : ''} placeholder="${i === 0 ? 'Dry leaf · aroma · colour · taste · finish' : 'Aroma · colour · taste · finish'}">${escapeHtml(inf.notes)}</textarea>
        ${SpeechRecognition ? `<button class="icon-btn mic" type="button" data-mic="${i}" aria-pressed="false" title="Dictate">${MIC_SVG}</button>` : ''}
      </div>
      <p class="note inf-msg${dictationMsg && dictationMsg.target === i && dictationMsg.error ? ' error' : ''}" id="infMsg${i}" role="status" aria-live="polite">${dictationMsg && dictationMsg.target === i ? escapeHtml(dictationMsg.text) +
        (dictationMsg.fix ? ` <button class="link fix-btn" type="button" data-fix="${i}">Fix words</button>` : '') : ''}</p>
      <span class="label" id="cupLabel${i}">Cup colour: <span class="chosen">${LIQUOR[inf.color][0]}</span></span>
      <div class="swatches" role="radiogroup" aria-labelledby="cupLabel${i}">
        ${LIQUOR.map(([label, color], j) =>
          `<button role="radio" data-inf="${i}" data-color="${j}" style="background:${color}" title="${label}" aria-label="${label}"
                   aria-checked="${inf.color === j}" tabindex="${inf.color === j ? 0 : -1}"></button>`
        ).join('')}
      </div>
    </div>`).join('');
  renderCups();
  updateMicButtons();
  renderAddButton();
}

// "+ Add infusion" becomes "Next steep" (adds the infusion and starts its timer)
// once the last infusion has something in it
const TIMER_SVG = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="13" r="8" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 9v4l2.5 2M9.5 2.5h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
function lastIsUsed() {
  const last = current.infusions[current.infusions.length - 1];
  return Boolean(last && (last.notes.trim() || last.seconds || last.best));
}
function renderAddButton() {
  const next = lastIsUsed();
  const button = $('addInfusion');
  if (button.dataset.next === String(next)) return;
  button.dataset.next = String(next);
  button.innerHTML = next ? TIMER_SVG + ' Next steep' : '+ Add infusion';
  button.setAttribute('aria-label', next ? 'Next steep: add the ' + ordinal(current.infusions.length + 1) + ' infusion and start its timer' : 'Add infusion');
  $('addPlain').hidden = !next;
}

/* Steep timer. With a target (the seconds in the field, or the grey suggestion)
   it counts down, then vibrates, beeps and counts the extra time; with no target
   it counts up. Tap again to stop: the real steep time fills the seconds.
   One timer at a time. The screen is kept awake while it runs, so it doesn't
   lock mid-steep. */
let steepTimer = null;   // { i, start, target, tick, alerted }

function timerButton(i) {
  const running = steepTimer && steepTimer.i === i;
  if (!running) {
    const target = Number(current.infusions[i].seconds) || Number(suggestedSeconds(i));
    return `<button class="timer" data-timer="${i}" aria-pressed="false"
              aria-label="Start steep timer for the ${ordinal(i + 1)} infusion${target ? ', ' + target + ' seconds' : ''}">
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><circle cx="12" cy="13" r="8" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 9v4l2.5 2M9.5 2.5h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>
    </button>`;
  }
  const { text, due } = timerDisplay();
  return `<button class="timer running${due ? ' due' : ''}" data-timer="${i}" aria-pressed="true"
            aria-label="Stop timer and fill the seconds"><span class="timer-time">${text}</span></button>`;
}

function formatTimer(ms) {
  const sec = Math.floor(ms / 1000);
  return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0');
}

// What the running timer shows: "0:25" counting down, then "+0:03" once it's time to pour
function timerDisplay() {
  const elapsed = Date.now() - steepTimer.start;
  if (!steepTimer.target) return { text: formatTimer(elapsed), due: false };
  const left = steepTimer.target * 1000 - elapsed;
  return left > 0 ? { text: formatTimer(left + 999), due: false } : { text: '+' + formatTimer(-left), due: true };
}

// Keep the screen on while steeping (Wake Lock; where the browser doesn't have it, nothing happens)
let wakeLock = null;
async function keepAwake(on) {
  try {
    if (on && !wakeLock && 'wakeLock' in navigator) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener('release', () => { wakeLock = null; });
    } else if (!on && wakeLock) {
      await wakeLock.release();
      wakeLock = null;
    }
  } catch (e) { wakeLock = null; /* refused (battery saver, hidden tab): the timer still works */ }
}
// The browser drops the lock when the tab is hidden; take it again on return
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && steepTimer) keepAwake(true);
});

// "Time to pour": vibration where the phone has it, and two soft beeps
let audio = null;
function pourAlert(i) {
  if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
  try {
    if (audio) {
      [0, 0.25].forEach((delay) => {
        const t = audio.currentTime + delay;
        const osc = audio.createOscillator();
        const gain = audio.createGain();
        osc.frequency.value = 880;
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.15, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
        osc.connect(gain).connect(audio.destination);
        osc.start(t);
        osc.stop(t + 0.2);
      });
    }
  } catch (e) { /* no sound: the vibration and the screen still say it */ }
  $('timerLive').textContent = 'Time to pour the ' + ordinal(i + 1) + ' infusion.';
}

function stopTimer() {
  if (!steepTimer) return null;
  clearInterval(steepTimer.tick);
  const stopped = steepTimer;
  steepTimer = null;
  keepAwake(false);
  $('timerLive').textContent = '';
  return stopped;
}

function toggleTimer(i) {
  const stopped = stopTimer();
  if (stopped && stopped.i === i) {                        // stop: fill the real steep time
    if (current.infusions[i]) current.infusions[i].seconds = String(Math.max(1, Math.round((Date.now() - stopped.start) / 1000)));
    renderInfusions();
    renderMarkdown();
    // Poured: next thing is to taste and say what you notice, so bring that card's mic forward
    const mic = document.querySelector(`[data-mic="${i}"]`);
    if (mic) {
      mic.focus();
      mic.classList.add('nudge');
      setTimeout(() => mic.classList.remove('nudge'), 1600);
    } else {
      document.querySelector(`[data-timer="${i}"]`)?.focus();
    }
    return;
  }
  // Sound needs a tap to be allowed, so prepare it now
  try {
    audio = audio || new (window.AudioContext || window.webkitAudioContext)();
    if (audio.state === 'suspended') audio.resume();
  } catch (e) { audio = null; }
  const target = Number(current.infusions[i].seconds) || Number(suggestedSeconds(i)) || 0;
  steepTimer = { i, start: Date.now(), target, alerted: false, tick: setInterval(() => {
    if (!steepTimer) return;
    const { text, due } = timerDisplay();
    const button = document.querySelector(`[data-timer="${steepTimer.i}"]`);
    if (button) {
      const el = button.querySelector('.timer-time');
      if (el) el.textContent = text;
      button.classList.toggle('due', due);
    }
    if (due && !steepTimer.alerted) { steepTimer.alerted = true; pourAlert(steepTimer.i); }
  }, 250) };
  keepAwake(true);
  openInfusions.add(i);
  renderInfusions();
  document.querySelector(`[data-timer="${i}"]`)?.focus();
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
  $('copyBtn').textContent = FORMATS[format].copy;
  $('downloadPhotoBtn').hidden = !current.photo;
  renderFinishSummary();
  renderAddButton();

  keepDraft();
}

// The "Rating · takeaway · photo" line at the end of the form
function renderFinishSummary() {
  const bits = [];
  if (current.rating) bits.push('<span class="fs-stars">' + '★'.repeat(current.rating) + '☆'.repeat(5 - current.rating) + '</span>');
  if (current.takeaway.trim()) bits.push('“' + escapeHtml(current.takeaway.trim()) + '”');
  if (current.photo) bits.push('Photo');
  $('finishSummaryBody').innerHTML = bits.length ? bits.join(' · ') : '<span class="muted">Added when you finish</span>';
}

// Bottom bar, left of Save: "Discard changes" when there are some, "Delete" for saved tastings
function renderDeleteArea() {
  const area = $('deleteArea');
  if (confirmingDelete) {
    area.innerHTML = `<span class="confirm">Delete for good? <button class="btn danger" id="deleteYes">Delete</button><button class="btn ghost" id="deleteNo">Keep</button></span>`;
    return;
  }
  // Unnamed draft: Discard. Old tasting changed in this visit: Undo changes. Otherwise, saved: Delete.
  // A tasting started in this visit hides Delete behind ⋯, so it isn't one tap from Finish with wet hands.
  area.innerHTML = isDraftOnly() ? `<button class="btn ghost" id="discardBtn">Discard</button>`
    : isOld() && isDirty() ? `<button class="btn ghost" id="revertBtn">Undo changes</button>`
    : isEditing && !isOld() ? `<button class="more" id="deleteBtn" aria-label="More: delete this tasting" title="Delete">⋯</button>`
    : isEditing ? `<button class="btn ghost" id="deleteBtn">Delete</button>` : '';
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
  // The bottom bar stays the same in both views (Save); Copy sits at the top of the Share panel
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
  // Only the samples so far: say what they are for, so the Notebook reads as an example, not someone else's data
  $('bookSummary').textContent = (total && samples === total
    ? `Nothing of yours yet. These ${total} example tasting${total > 1 ? 's' : ''} show what a notebook looks like; delete them whenever you like.`
    : total
    ? `${total} tasting${total > 1 ? 's' : ''} on this device${samples ? `, ${samples} of them sample${samples > 1 ? 's' : ''} you can delete` : ''}.`
    : 'Nothing logged yet.') + (unsavedNew.length ? ` ${unsavedNew.length} unsaved draft${unsavedNew.length > 1 ? 's' : ''}.` : '')
    + (book.some(isUnfinished) ? ` ${book.filter(isUnfinished).length} not finished yet.` : '');
  $('hemisphere').value = hemisphere;
  renderBackupNote();
  renderStorageWarning();

  if (!entries.length) {
    $('seasonGroups').innerHTML = '<div class="empty">Your tastings will show up here.</div>';
    return;
  }

  // 1. Keep what matches the search, sorted newest first
  const query = $('search').value.trim().toLowerCase();
  const matches = (t) => !query || [t.tea, t.vendor, t.takeaway, ...t.infusions.map((inf) => inf.notes)]
    .join(' ').toLowerCase().includes(query);
  const all = entries.filter(matches).sort((a, b) => b.date.localeCompare(a.date));
  // Not finished yet (and drafts) go first, in their own group, so they're easy to pick up again
  const toFinish = all.filter((t) => t._draft || isUnfinished(t));
  const sorted = all.filter((t) => !toFinish.includes(t));
  if (!all.length) {
    $('seasonGroups').innerHTML = `<div class="empty">No tastings match “${escapeHtml(query)}”.</div>`;
    return;
  }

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
      : drafts[t.id] ? '<span class="draft-tag">Unsaved changes</span>'
      : isUnfinished(t) ? '<span class="unfinished-tag">Not finished</span>' : '';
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

  const finishGroup = toFinish.length ? `
      <section class="season-group unfinished-group">
        <h3 class="season-title">
          <span class="season-badge" aria-hidden="true">…</span>
          <span>To finish</span>
          <small>${toFinish.length} tasting${toFinish.length > 1 ? 's' : ''} · tap to continue, then Finish</small>
        </h3>
        <div class="cards">${toFinish.map(card).join('')}</div>
      </section>` : '';
  $('seasonGroups').innerHTML = finishGroup + groups.map((g) => {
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
  $('logBarItems').hidden = !isLog;
  $('bookBarItems').hidden = isLog;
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
function showToast(text, onUndo, actionLabel = 'Undo') {
  undoAction = onUndo;
  $('toastText').textContent = text;
  $('toastUndo').textContent = actionLabel;
  $('toastUndo').hidden = !onUndo;          // a message with nothing to undo shows no button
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
  root.setProperty('--bar-h', $('saveBar').offsetHeight + 'px');
}
window.addEventListener('resize', measureBars);
// The bar changes height when its content changes (Discard, Delete?, long messages)
if (window.ResizeObserver) new ResizeObserver(measureBars).observe($('saveBar'));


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
    if (key === 'date' || key === 'vendor' || key === 'grams' || key === 'ml' || key === 'temp') renderDetails();
    if (key === 'tea' && !isEditing) renderTeaHelpers();
    if (key === 'date') renderTastingNo();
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

  if (button.dataset.open !== undefined) {                 // open a folded infusion
    const i = Number(button.dataset.open);
    openInfusions.add(i);
    renderInfusions();
    document.querySelector(`[data-fold="${i}"]`)?.focus();
  } else if (button.dataset.fold !== undefined) {          // fold an open one
    const i = Number(button.dataset.fold);
    if (steepTimer && steepTimer.i === i) return;            // keep the running timer in view
    if (dictation && dictation.target === i) stopDictation();
    openInfusions.delete(i);
    renderInfusions();
    document.querySelector(`[data-open="${i}"]`)?.focus();
  } else if (button.dataset.mic !== undefined) {
    startDictation(Number(button.dataset.mic));
  } else if (button.dataset.timer !== undefined) {
    toggleTimer(Number(button.dataset.timer));
  } else if (button.dataset.best !== undefined) {           // only one infusion can be "Best"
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
    stopTimer();
    stopDictation();
    const before = copyOf(current.infusions);
    current.infusions.splice(i, 1);
    foldAllButLast();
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

// Add an infusion (starts with the same colour as the previous one).
// "Next steep" also starts its timer; "Add without timer" is for notes written after the fact.
function addInfusion(withTimer, focusNotes = false) {
  if (withTimer && steepTimer) toggleTimer(steepTimer.i);   // a timer left running: stop it and keep its time
  const last = current.infusions[current.infusions.length - 1];
  current.infusions.push({ notes: '', color: last ? last.color : 1, seconds: '', best: false });
  const i = current.infusions.length - 1;
  foldAllButLast();
  renderInfusions();
  renderMarkdown();
  if (withTimer) toggleTimer(i);                            // renders the card and focuses its timer
  const card = document.querySelector(`[data-timer="${i}"]`).closest('.infusion');
  if (focusNotes) $('notes' + i).focus();
  else document.querySelector(`[data-timer="${i}"]`).focus();
  card.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}
$('addInfusion').onclick = () => addInfusion(lastIsUsed());
$('addPlain').onclick = () => addInfusion(false, true);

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

// Photo: shrink it to max 800px so it fits in browser storage
$('photoInput').onchange = (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const img = new Image();
  const url = URL.createObjectURL(file);
  img.onload = () => {
    const scale = Math.min(1, 800 / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    current.photo = canvas.toDataURL('image/jpeg', 0.7);
    URL.revokeObjectURL(url);
    renderPhoto();
    renderMarkdown();
  };
  img.onerror = () => flash($('saveMsg'), 'That file could not be read as an image');
  img.src = url;
  e.target.value = '';
};
$('photoRemove').onclick = () => { current.photo = ''; renderPhoto(); renderMarkdown(); };

// The photo as a file, named like the Markdown link (tea-name.jpg)
function photoFile(t) {
  const [head, data] = t.photo.split(',');
  const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
  return new File([bytes], slug(t.tea) + '.jpg', { type: (head.match(/data:([^;]+)/) || [])[1] || 'image/jpeg' });
}
$('downloadPhotoBtn').onclick = () => {
  saveIfContent();
  const link = document.createElement('a');
  link.href = current.photo;
  link.download = slug(current.tea) + '.jpg';
  link.click();
};

// Format switch: Instagram / Blog · Substack / Notion (starts on the last one used)
document.querySelectorAll('[data-format]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.format === format));
document.querySelectorAll('[data-format]').forEach((button) => {
  button.onclick = () => {
    format = button.dataset.format;
    writeSetting('steepnotes.format', format);
    document.querySelectorAll('[data-format]').forEach((b) => b.setAttribute('aria-pressed', b === button));
    renderMarkdown();
  };
});

// Quick capture (Dictate is hidden where the browser can't do it)
if (!SpeechRecognition) $('voiceBtn').hidden = true;
$('voiceBtn').onclick = () => { openCapture(false); startDictation('capture'); };
$('typeBtn').onclick = () => {
  if ($('captureMore').hidden) openCapture(true);
  else if (!$('captureText').value.trim() && !captureResult) closeCapture();
  else $('captureText').focus();
};
// Cups at the top: open that infusion and bring it into view
$('cups').addEventListener('click', (e) => {
  const cup = e.target.closest('[data-cup]');
  if (!cup) return;
  const i = Number(cup.dataset.cup);
  openInfusions.add(i);
  renderInfusions();
  document.querySelector(`[data-timer="${i}"]`)?.closest('.infusion').scrollIntoView({ block: 'start', behavior: 'smooth' });
});
$('notesPhotoInput').onchange = (e) => { capturePhoto(e.target.files[0]); e.target.value = ''; };
$('captureBtn').onclick = makeInfusionNotes;
$('captureResult').onclick = (e) => {
  const add = e.target.id === 'captureAdd';
  if (add || e.target.id === 'captureUse') {           // add after the filled infusions, or replace them (both with Undo)
    const before = copyOf(current.infusions);
    const count = captureResult.length;
    const fresh = captureResult;
    if (add) {
      if (fresh.some((inf) => inf.best)) current.infusions.forEach((inf) => { inf.best = false; });
      current.infusions = filledInfusions().concat(fresh);
    } else {
      current.infusions = fresh;
    }
    captureResult = null;
    $('captureText').value = '';
    renderCaptureResult();
    closeCapture();
    foldAllButLast();
    renderInfusions();
    renderMarkdown();
    showToast((add ? 'Added ' : 'Replaced with ') + count + ' infusion' + (count > 1 ? 's' : '') + ' from your notes', () => {
      current.infusions = before;
      foldAllButLast();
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

// Share, copy and download. Each one also saves the tasting (if there's anything in it),
// so a shared tasting never stays a draft.
// Share sends plain text: chat apps and Instagram show Markdown as # and ** (Copy and Download keep Markdown)
function plainText(md) {
  return md.replace(/^# (.*)$/m, (m, a) => a.toUpperCase()).replace(/^## (.*)$/gm, '$1').replace(/!\[[^\]]*\]\([^)]*\)\n*/g, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1').replace(/(^|\s)\*([^*]+)\*/g, '$1$2').replace(/^> (.*)$/gm, '“$1”').replace(/_([^_]+)_/g, '$1');
}
function saveIfContent() {
  if (hasContent() && (isUnsaved() || !isEditing)) writeToBook();
}
// Blog · Substack: Substack and most blog editors don't read Markdown, so Copy puts formatted text
// (headings, bold, quotes) on the clipboard, with the plain text as a fallback.
function inlineHtml(text) {
  return escapeHtml(text).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/(^|\s)\*([^*]+)\*/g, '$1<em>$2</em>')
    .replace(/(^|\s)_([^_]+)_/g, '$1<em>$2</em>');
}
function richHtml(md) {
  return md.split(/\n{2,}/).map((block) => {
    if (/^!\[/.test(block)) return '';                                  // the photo goes in by hand
    const h = block.match(/^(#{1,3}) (.*)$/);
    if (h) return '<h' + h[1].length + '>' + inlineHtml(h[2]) + '</h' + h[1].length + '>';
    if (/^> /.test(block)) return '<blockquote>' + inlineHtml(block.replace(/^> /gm, '')) + '</blockquote>';
    return '<p>' + inlineHtml(block).replace(/\n/g, '<br>') + '</p>';
  }).join('');
}
async function copyFormatted(md, messageEl) {
  try {
    await navigator.clipboard.write([new ClipboardItem({
      'text/html': new Blob([richHtml(md)], { type: 'text/html' }),
      'text/plain': new Blob([plainText(md)], { type: 'text/plain' })
    })]);
    flash(messageEl, 'Copied with formatting. Paste it into Substack or your blog');
  } catch (e) {
    copyText(md, messageEl);
  }
}
$('copyBtn').onclick = () => {
  saveIfContent();
  const text = makeDraft(current, format);
  if (format === 'post' && window.ClipboardItem) copyFormatted(text, $('saveMsg'));
  else copyText(text, $('saveMsg'));      // Instagram: plain text; Notion: Markdown, which Notion turns into blocks
};
$('downloadBtn').onclick = () => { saveIfContent(); downloadFile(slug(current.tea) + FORMATS[format].file + '.md', makeDraft(current, format)); };

// Phone share sheet: text + photo. The text is copied too, because some apps
// (Instagram) take only the photo from a share.
if (navigator.share) {
  $('shareBtn').hidden = false;
  $('copyBtn').classList.remove('primary');
}
$('shareBtn').onclick = async () => {
  saveIfContent();
  const text = plainText(makeDraft(current, format));
  let copied = false;
  try { await navigator.clipboard.writeText(text); copied = true; } catch (e) { /* not allowed: the share still has the text */ }
  const data = { title: current.tea || 'Tea tasting', text };
  if (current.photo) {
    try {
      const file = photoFile(current);
      if (navigator.canShare && navigator.canShare({ files: [file] })) data.files = [file];
    } catch (e) { /* share without the photo */ }
  }
  try {
    await navigator.share(data);
    flash($('saveMsg'), copied ? 'Shared. The text is copied too' : 'Shared');
  } catch (e) {
    if (e.name === 'AbortError') { if (copied) flash($('saveMsg'), 'Text copied'); return; }
    copyText(text, $('saveMsg'));
  }
};
$('downloadAllBtn').onclick = () => {
  $('backupMenu').open = false;
  const all = book.slice().sort((a, b) => b.date.localeCompare(a.date)).map((t) => makeDraft(t, 'post')).join('\n\n---\n\n');
  downloadFile('steep-notes-' + today() + '.md', all);
  flash($('bookMsg'), 'Downloaded');
};

// Finish: one sheet with the closing questions (name if missing, rating, takeaway, photo),
// then Save or Save & share. A name isn't required: without one it's "Untitled tea".
function openFinish() {
  stopDictation();
  $('finishErr').hidden = true;
  const unnamed = !current.tea.trim();
  $('finishTeaRow').hidden = !unnamed;
  $('fTeaFinish').value = current.tea;
  $('takeawayMic').hidden = !SpeechRecognition;
  showMsg($('takeawayMsg'), '');
  $('finishDialog').showModal();
  $('finishTitle').focus();          // no keyboard popping up straight away
}
function finishTasting(share) {
  if (!hasContent()) { $('finishErr').hidden = false; return; }   // no empty "Untitled tea" in the notebook
  stopDictation();
  stopTimer();
  delete current.open;               // finished: leaves "To finish" in the Notebook
  const ok = writeToBook();
  writeSetting(LAST_KEY, '');        // finished: next visit starts a new tasting
  forgetBaseline(current.id);
  $('finishDialog').close();
  if (share) {
    setView('draft');
    window.scrollTo(0, 0);
    ($('shareBtn').hidden ? $('copyBtn') : $('shareBtn')).focus();
  } else {
    $('saveBtn').focus();
  }
  finishedNow = true;
  $('saveBtn').setAttribute('aria-haspopup', 'false');
  renderStatus();
  // Storage or backup reminder, if due: on top of the Log, and as a toast here at the bottom
  if (showNotice()) showToast($('noticeText').textContent, () => $('noticeAction').click(), 'Back up');
}
// Done (an old tasting): save what's pending and go back to the Notebook
function doneEditing() {
  stopDictation();
  stopTimer();
  if (isUnsaved()) writeToBook(); else flushSave();
  writeSetting(LAST_KEY, '');
  forgetBaseline(current.id);
  openTasting(blankTasting(), false);
  showScreen('book');
  flash($('bookMsg'), 'Saved in your notebook');
}
// Bottom bar: Finish opens the sheet; Done (old tasting) closes it. The summary line always opens the sheet.
$('saveBtn').onclick = () => { if (finishedNow) { finishedNow = false; startNew(); } else if (isOld()) doneEditing(); else openFinish(); };
$('finishSummary').onclick = openFinish;
$('finishSave').onclick = () => finishTasting(false);
$('finishShare').onclick = () => finishTasting(true);
$('finishLater').onclick = () => {
  $('finishDialog').close();
  if (hasContent()) { saveIfContent(); flash($('saveMsg'), 'Kept. It waits in the Notebook under To finish'); }
};
$('finishDialog').addEventListener('click', (e) => { if (e.target === $('finishDialog')) $('finishDialog').close(); });
$('finishDialog').addEventListener('close', () => { if (dictation && dictation.target === 'takeaway') stopDictation(); });
$('takeawayMic').innerHTML = MIC_SVG;
$('takeawayMic').onclick = () => startDictation('takeaway');
$('fTeaFinish').addEventListener('input', (e) => {
  current.tea = e.target.value;
  $('fTea').value = current.tea;
  renderMarkdown();
});

// Ctrl/⌘ + S on the Log screen saves straight away
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's' && !$('viewLog').hidden) {
    e.preventDefault();
    if (!hasContent()) flash($('saveMsg'), 'Nothing to save yet');
    else if (writeToBook()) flash($('saveMsg'), 'Saved in your notebook');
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
  if (id === 'revertBtn') {                 // back to how it was when opened, saved straight away
    const changed = copyOf(current);
    stopTimer();
    current = JSON.parse(baseline);
    writeToBook();
    renderLog();
    showToast('Changes undone', () => {
      current = changed;
      writeToBook();
      renderLog();
    });
  }
  if (id === 'deleteBtn') { confirmingDelete = true; renderDeleteArea(); }
  if (id === 'deleteNo')  { confirmingDelete = false; renderDeleteArea(); }
  if (id === 'deleteYes') {
    clearTimeout(saveTimer);                // a pending autosave must not bring it back
    saveTimer = null;
    const index = book.findIndex((b) => b.id === current.id);
    const removed = book[index];
    book = book.filter((b) => b.id !== current.id);
    saveBook(book);
    delete drafts[current.id];
    storeDrafts();
    writeSetting(LAST_KEY, '');
    forgetBaseline(current.id);
    openTasting(blankTasting(), false);
    showScreen('book');
    showToast('Deleted “' + (removed.tea || 'Untitled tea') + '”', () => {
      book.splice(index, 0, removed);
      saveBook(book);
      renderBook();
    });
  }
};

// New tasting (Notebook bar or Log screen). Unsaved changes stay as a draft.
function startNew(tasting = blankTasting()) {
  const keptDraft = isDraftOnly();
  openTasting(tasting, false);
  showScreen('log');
  measureBars();
  $('fTea').focus();
  if (keptDraft) flash($('saveMsg'), 'Your other tasting is kept as a draft in the Notebook');
}
$('newBtn').onclick = () => startNew();
$('logNewBtn').onclick = () => startNew();

// Taste again: a new tasting of the same tea, with vendor and brewing filled in
$('againBtn').onclick = () => {
  const t = blankTasting();
  Object.assign(t, { tea: current.tea, vendor: current.vendor, grams: current.grams, ml: current.ml, temp: current.temp });
  startNew(t);
  $('fDate').focus();
};

// Recent tea chips: same tea again, with vendor and brewing filled in
$('recentTeas').onclick = (e) => {
  const chip = e.target.closest('[data-again]');
  if (!chip) return;
  const from = book.find((b) => b.id === chip.dataset.again);
  if (!from) return;
  Object.assign(current, { tea: from.tea.trim(), vendor: from.vendor, grams: from.grams, ml: from.ml, temp: from.temp });
  $('fTea').value = current.tea;
  $('fVendor').value = current.vendor;
  $('fGrams').value = current.grams;
  $('fMl').value = current.ml;
  $('fTemp').value = current.temp;
  
  renderTeaHelpers();
  renderDetails();
  renderMarkdown();
  document.querySelector('[data-timer="0"]')?.focus();
};

// Notebook: open a card, search, change hemisphere
$('search').addEventListener('input', renderBook);

$('seasonGroups').onclick = (e) => {
  const card = e.target.closest('.card');
  if (!card) return;
  const id = card.dataset.id;
  const saved = book.find((b) => b.id === id);
  const draft = drafts[id];
  if (!saved && !draft) return;
  const t = saved || draft.data;
  openTasting(t, Boolean(saved), !saved || isUnfinished(t));
  if (!saved || isUnfinished(t)) rememberLast(id);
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
   JS 12b · BACK UP AND RESTORE, STORAGE SPACE
   Back up = one .json file with every tasting (photos included).
   Restore reads it back: tastings with the same id are replaced,
   new ones are added. Undo puts the notebook back as it was.
   =========================================================== */

const BACKUP_KEY = 'steepnotes.lastBackup';
const STORAGE_LIMIT = 5 * 1024 * 1024;   // most browsers give a site about 5 MB

// Rough size of what this site keeps in the browser (2 bytes per character)
function storageUsed() {
  let chars = 0;
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      chars += key.length + (localStorage.getItem(key) || '').length;
    }
  } catch (e) { return 0; }
  return chars * 2;
}

function renderStorageWarning() {
  const share = storageUsed() / STORAGE_LIMIT;
  const warn = $('storageWarn');
  warn.hidden = share < 0.8;
  if (!warn.hidden) {
    warn.textContent = 'Storage is ' + Math.round(share * 100) + '% full. Back up now, then remove photos you don’t need, or new tastings may not save.';
  }
}

function renderBackupNote() {
  const last = readSetting(BACKUP_KEY);
  const own = book.filter((b) => !b.sample).length;
  $('backupNote').textContent = !own ? 'Back up saves every tasting, with photos, in one file you can restore.'
    : last ? 'Last backup: ' + niceDate(last) + '.'
    : 'No backup yet. Your notes live only in this browser.';
}

const BACKUP_COUNT_KEY = 'steepnotes.backupAt';   // how many own tastings there were at the last backup (or "Later")
const ownCount = () => book.filter((b) => !b.sample && hasContent(b)).length;
function backupDue() {
  return ownCount() - (Number(readSetting(BACKUP_COUNT_KEY)) || 0) >= 5;
}

function backUp() {
  const backup = { app: 'steep-notes', version: 1, exportedAt: new Date().toISOString(), hemisphere, tastings: book };
  const blob = new Blob([JSON.stringify(backup)], { type: 'application/json' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'steep-notes-backup-' + today() + '.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  writeSetting(BACKUP_KEY, today());
  writeSetting(BACKUP_COUNT_KEY, String(ownCount()));
  renderBackupNote();
}
$('backupBtn').onclick = () => { $('backupMenu').open = false; backUp(); flash($('bookMsg'), 'Backup downloaded'); };
$('restoreLabel').addEventListener('click', () => { $('backupMenu').open = false; });
document.addEventListener('click', (e) => { if (!e.target.closest('#backupMenu')) $('backupMenu').open = false; });
$('backupMenu').addEventListener('keydown', (e) => { if (e.key === 'Escape') { $('backupMenu').open = false; $('backupMenu').querySelector('summary').focus(); } });

$('restoreInput').onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  let tastings;
  try {
    const data = JSON.parse(await file.text());
    tastings = Array.isArray(data) ? data : data.tastings;
    if (!Array.isArray(tastings) || tastings.some((t) => !t || typeof t !== 'object' || !t.id)) throw new Error('shape');
    tastings = tastings.map(upgradeOldEntry);
  } catch (err) {
    showToast('That file isn’t a Steep Notes backup. Nothing changed.', null);
    return;
  }
  const before = copyOf(book);
  let added = 0, updated = 0;
  tastings.forEach((t) => {
    const i = book.findIndex((b) => b.id === t.id);
    if (i > -1) { book[i] = t; updated++; } else { book.push(t); added++; }
  });
  const ok = saveBook(book);
  renderBook();
  showToast((ok ? 'Restored ' : 'Restored for this visit only (storage full): ') + added + ' new, ' + updated + ' updated', () => {
    book = before;
    saveBook(book);
    renderBook();
  });
};

/* ===========================================================
   JS 12c · HOW IT WORKS, FIRST VISIT
   =========================================================== */

const INTRO_KEY = 'steepnotes.introSeen';
document.addEventListener('click', (e) => {
  if (e.target.closest('[data-help]')) { $('helpDialog').showModal(); $('helpTitle').focus(); $('helpDialog').scrollTop = 0; }
});
$('helpClose').onclick = () => $('helpDialog').close();
$('helpDialog').addEventListener('click', (e) => { if (e.target === $('helpDialog')) $('helpDialog').close(); });
// People who came through the welcome page already read where the notes live
$('intro').hidden = Boolean(readSetting(INTRO_KEY) || readSetting('steepnotes.welcomeSeen'));

// One notice at a time on top of the Log: storage nearly full > continue the last tasting > backup reminder
let noticeHandlers = null;
function setNotice(text, actionLabel, onAction, closeLabel, onClose, middle = null) {
  $('notice').hidden = !text;
  $('noticeAction2').hidden = !middle;
  if (!text) { noticeHandlers = null; return; }
  $('noticeText').textContent = text;
  $('noticeAction').textContent = actionLabel;
  $('noticeClose').textContent = closeLabel;
  if (middle) $('noticeAction2').textContent = middle.label;
  noticeHandlers = { onAction, onClose, onMiddle: middle && middle.onAction };
  $('intro').hidden = true;
  measureBars();
}
$('noticeAction').onclick = () => { const h = noticeHandlers; setNotice(''); if (h && h.onAction) h.onAction(); };
$('noticeAction2').onclick = () => { const h = noticeHandlers; setNotice(''); if (h && h.onMiddle) h.onMiddle(); };
$('noticeClose').onclick = () => { const h = noticeHandlers; setNotice(''); if (h && h.onClose) h.onClose(); };

function showNotice() {
  const share = storageUsed() / STORAGE_LIMIT;
  if (share >= 0.8) {
    setNotice('Storage is ' + Math.round(share * 100) + '% full. Back up now, then remove photos you don’t need.',
      'Back up', backUp, 'Later', null);
    return true;
  } else if (backupDue()) {
    setNotice(ownCount() + ' tastings live only in this browser. Back them up to a file?',
      'Back up', () => { backUp(); flash($('saveMsg'), 'Backup downloaded'); }, 'Later',
      () => writeSetting(BACKUP_COUNT_KEY, String(ownCount())));
    return true;
  }
  return false;
}
$('introClose').onclick = () => { writeSetting(INTRO_KEY, '1'); $('intro').hidden = true; };

$('splitBtn').onclick = splitWithoutAI;
// Photo reading needs the AI: while it's paused, say so before the camera opens
$('notesPhotoLabel').addEventListener('click', (e) => {
  if (!aiPaused) return;
  e.preventDefault();
  openCapture(false);
  showMsg($('captureMsg'), 'Reading a photo needs the AI, which is paused right now. Type or dictate your notes instead.', true);
});


/* ===========================================================
   JS 13 · START
   Runs once when the page opens: brings back the tasting you
   were working on, or starts a new one (never opens a sample).
   =========================================================== */

applyCurrentSeason();
renderAIPaused();
// The last tasting comes back if it wasn't finished (a draft, or saved but not through Finish),
// e.g. after the phone closed the tab mid-tasting. After a longer break (REOPEN_HOURS) a new
// tasting starts instead, and a notice offers to continue the last one: typing a new tea into
// yesterday's tasting would rename it.
const lastId = readSetting(LAST_KEY);
const lastSaved = lastId && book.find((b) => b.id === lastId);
const lastTasting = lastId && (lastSaved || (drafts[lastId] && drafts[lastId].data));
const lastAt = Number(readSetting(LAST_AT_KEY)) || 0;
// Saved before "To finish" existed: the tasting in progress was never finished, so mark it
if (lastSaved && !('open' in lastSaved)) { lastSaved.open = true; saveBook(book); }
if (lastTasting && Date.now() - lastAt < REOPEN_HOURS * 3600 * 1000) {
  openTasting(lastTasting, Boolean(lastSaved), true);
} else {
  openTasting(blankTasting(), false);
  if (lastTasting) {
    const name = lastTasting.tea && lastTasting.tea.trim();
    const when = lastAt ? relativeDay(new Date(lastAt - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10)) : '';
    const reopen = () => { openTasting(lastTasting, Boolean(lastSaved), true); measureBars(); };
    // Finish catches the closing questions (rating, takeaway, photo) for people who put the phone down after the last cup
    // "Later" doesn't lose it: it stays under "To finish" in the Notebook, and this notice stops asking
    setNotice((name || 'Your last tasting') + (when ? ' from ' + when : '') + ' isn’t finished. Finish it now, or later from the Notebook.',
      'Finish', () => { reopen(); openFinish(); },
      'Later', () => writeSetting(LAST_KEY, ''),
      { label: 'Continue', onAction: reopen });
  } else {
    showNotice();
  }
}
// Coming from the welcome page's "Notebook" link
if (location.hash === '#notebook') showScreen('book');
if (location.hash) history.replaceState(null, '', location.pathname + location.search);
measureBars();


/* ===========================================================
   JS 14 · FEEDBACK
   The round button at the left of the bottom bar opens a short form.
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
