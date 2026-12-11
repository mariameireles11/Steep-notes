/* ===========================================================
   STEEP NOTES · Netlify Function: /.netlify/functions/chat
   -----------------------------------------------------------
   The browser never sees the OpenAI key. It calls this
   function, and the function calls OpenAI with the key that
   lives in Netlify (environment variable OPENAI_API_KEY).

   The function only does three jobs, so nobody can use it as
   a free general-purpose chatbot:
     "read"   photo of paper notes  → plain text
     "notes"  rough text            → notes per infusion (JSON)
     "draft"  a tasting             → blog post, Instagram caption or Notion page (Markdown)
   =========================================================== */

const MODEL = 'gpt-5.4-mini';
const OPENAI_URL = 'https://api.openai.com/v1/responses';

// Limits that keep requests small and cheap
const MAX_TEXT = 4000;                 // characters of rough notes
const MAX_IMAGE = 4 * 1024 * 1024;     // about 3 MB of photo (as base64 text)

// The six liquor colours, in the same order as LIQUOR in script.js
const COLOURS = 'pale, gold, amber, copper, ruby, green';

/* -----------------------------------------------------------
   1 · Small helpers
   ----------------------------------------------------------- */

// Sends a JSON answer back to the browser
function reply(statusCode, data) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  };
}

// Calls OpenAI's Responses API and returns the text it wrote
async function askOpenAI(body) {
  const response = await fetch(OPENAI_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + process.env.OPENAI_API_KEY
    },
    body: JSON.stringify({ model: MODEL, store: false, ...body })
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    // Keep OpenAI's own message in the Netlify logs, send a short one to the browser
    console.error('OpenAI error', response.status, data.error && data.error.message);
    const error = new Error('openai');
    error.status = response.status;
    error.code = data.error && data.error.code;   // e.g. 'insufficient_quota' (no credit)
    throw error;
  }

  // The answer is in the "message" item of the output list
  const message = (data.output || []).find((item) => item.type === 'message');
  const part = message && (message.content || []).find((c) => c.type === 'output_text');
  if (!part) throw new Error('empty');
  return part.text;
}

/* -----------------------------------------------------------
   2 · The three jobs
   ----------------------------------------------------------- */

// "read": photo of handwritten notes → text the person can still edit
async function readPhoto(image) {
  const text = await askOpenAI({
    instructions:
      'You read photos of handwritten tea tasting notes. Transcribe them as plain text, ' +
      'keeping the order and the infusion numbers. Do not add anything that is not written. ' +
      'If nothing is readable, answer exactly: NOTHING_READABLE',
    input: [{
      role: 'user',
      content: [
        { type: 'input_text', text: 'Transcribe these tasting notes.' },
        { type: 'input_image', image_url: image, detail: 'auto' }
      ]
    }],
    max_output_tokens: 1500
  });
  if (text.trim() === 'NOTHING_READABLE') return { text: '', unreadable: true };
  return { text: text.trim() };
}

// "notes": rough text → [{ notes, seconds, color, best }], the same shape the app uses
async function makeNotes(text) {
  const raw = await askOpenAI({
    instructions:
      'You turn rough, spoken or handwritten tea tasting notes into clean notes per infusion. ' +
      'Keep the taster\'s own words and descriptors; fix only grammar and filler. ' +
      'Never invent flavours. One item per infusion, in order. ' +
      'seconds: steep time in seconds as digits, or "" if not said. ' +
      'color: index of the liquor colour, 0 to 5, from this list: ' + COLOURS + '. Use 1 (gold) if not said. ' +
      'best: true only for the one infusion the taster liked most, if they said so.',
    input: text,
    text: {
      format: {
        type: 'json_schema',
        name: 'infusions',
        strict: true,
        schema: {
          type: 'object',
          additionalProperties: false,
          required: ['infusions'],
          properties: {
            infusions: {
              type: 'array',
              items: {
                type: 'object',
                additionalProperties: false,
                required: ['notes', 'seconds', 'color', 'best'],
                properties: {
                  notes: { type: 'string' },
                  seconds: { type: 'string' },
                  color: { type: 'integer' },
                  best: { type: 'boolean' }
                }
              }
            }
          }
        }
      }
    },
    max_output_tokens: 2000
  });

  // Clean up, in case a value comes back out of range
  const infusions = JSON.parse(raw).infusions.map((inf) => ({
    notes: String(inf.notes || ''),
    seconds: String(inf.seconds || '').replace(/\D/g, ''),
    color: Math.min(5, Math.max(0, Number(inf.color) || 0)),
    best: Boolean(inf.best)
  }));
  // Only one "Best"
  let seenBest = false;
  infusions.forEach((inf) => { if (inf.best) { inf.best = !seenBest; seenBest = true; } });
  return { infusions };
}

// "draft": a tasting → Markdown post or caption
async function makeDraft(tasting, kind) {
  const isCaption = kind === 'caption';
  const markdown = await askOpenAI({
    instructions: kind === 'notion'
      ? 'You turn a tea tasting into a Notion page in Markdown. Keep it factual and compact: a # title with the tea name, ' +
        'a bullet list of properties (Vendor, Date, Rating, Brewing, Steeps), the takeaway as a > quote, then "## Steep by steep" ' +
        'as a Markdown table with columns Steep | Time | Cup | Notes, cleaning up the notes into short phrases. ' +
        'Use only what is in the notes, never invent flavours. Write in the language the notes are written in.'
      : isCaption
      ? 'You write Instagram captions for a tea taster. Warm, precise, first person, no clichés, ' +
        'no emojis unless the notes use them. Under 120 words, then a line of 3 to 6 relevant hashtags. ' +
        'Use only what is in the notes. Write in the language the notes are written in.'
      : 'You write short blog or newsletter posts for a tea taster. First person, calm and precise, ' +
        'sensory but not flowery. Markdown: a # title with the tea name, an italic line with origin and date, ' +
        'a short opening paragraph, a "## Steep by steep" section, and the rating if given. ' +
        'Use only what is in the notes, never invent flavours. Write in the language the notes are written in.',
    input: 'Tasting data (JSON):\n' + JSON.stringify(tasting),
    max_output_tokens: 1500
  });
  return { markdown: markdown.trim() };
}

/* -----------------------------------------------------------
   3 · Entry point: Netlify calls this for every request
   ----------------------------------------------------------- */

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return reply(405, { error: 'Use POST.' });

  if (!process.env.OPENAI_API_KEY) {
    // 503 + "unavailable": the app says "AI isn't available right now" and offers a way without AI
    return reply(503, { error: 'unavailable', message: "AI isn't available right now.", detail: 'OPENAI_API_KEY is not set in Netlify.' });
  }

  let body;
  try { body = JSON.parse(event.body || '{}'); }
  catch (e) { return reply(400, { error: 'bad_request', message: 'The request was not valid JSON.' }); }

  try {
    if (body.task === 'read') {
      const image = String(body.image || '');
      if (!image.startsWith('data:image/')) return reply(400, { error: 'bad_request', message: 'No photo was sent.' });
      if (image.length > MAX_IMAGE) return reply(413, { error: 'too_big', message: 'The photo is too big.' });
      return reply(200, await readPhoto(image));
    }

    if (body.task === 'notes') {
      const text = String(body.text || '').trim();
      if (!text) return reply(400, { error: 'bad_request', message: 'There are no notes to tidy.' });
      return reply(200, await makeNotes(text.slice(0, MAX_TEXT)));
    }

    if (body.task === 'draft') {
      const t = body.tasting || {};
      // Only send what the draft needs (never the photo)
      const tasting = {
        tea: t.tea, vendor: t.vendor, date: t.date, takeaway: t.takeaway, rating: t.rating,
        brewing: { grams: t.grams, ml: t.ml, temp_c: t.temp },
        infusions: (t.infusions || []).slice(0, 20).map((inf, i) => ({
          number: i + 1, notes: String(inf.notes || '').slice(0, 1000), seconds: inf.seconds, best: inf.best
        }))
      };
      return reply(200, await makeDraft(tasting, body.kind));
    }

    return reply(400, { error: 'bad_request', message: 'Unknown task.' });
  } catch (error) {
    // Messages are for the person using the app; "detail" is for the developer (shown in the browser console)
    if (error.status === 401) return reply(503, { error: 'unavailable', message: "AI isn't available right now.", detail: 'OpenAI refused the key. Check OPENAI_API_KEY in Netlify.' });
    if (error.status === 429 && error.code === 'insufficient_quota') {
      return reply(503, { error: 'unavailable', message: "AI isn't available right now.", detail: 'The OpenAI account is out of credit.' });
    }
    if (error.status === 429) return reply(429, { error: 'busy', message: 'The AI is busy. Try again in a minute.' });
    console.error(error);
    return reply(502, { error: 'ai_failed', message: "The AI couldn't answer this time. Try again." });
  }
};
