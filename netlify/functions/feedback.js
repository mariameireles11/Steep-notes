/* ===========================================================
   STEEP NOTES · Netlify Function: /.netlify/functions/feedback
   -----------------------------------------------------------
   The feedback form sends here. This function checks the
   message and forwards it to a Make webhook, whose address
   lives in Netlify (environment variable MAKE_FEEDBACK_WEBHOOK),
   so it never appears in the page and bots can't call it.

   In Make: Webhook → Google Sheets (raw log, kept 30 days)
   → every Monday, once 5+ answers wait, OpenAI themes → "digest" tab.
   The steps are in docs/feedback-make.md.
   =========================================================== */

const MAX_MESSAGE = 1000;
const SCREENS = ['log', 'notebook'];

function reply(statusCode, data) {
  return {
    statusCode,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  };
}

exports.handler = async (event) => {
  if (event.httpMethod !== 'POST') return reply(405, { error: 'Use POST.' });

  const webhook = process.env.MAKE_FEEDBACK_WEBHOOK;
  if (!webhook) return reply(500, { error: 'no_webhook', message: 'Feedback is not set up yet.' });

  let body;
  try { body = JSON.parse(event.body || '{}'); }
  catch (e) { return reply(400, { error: 'bad_request', message: 'The request was not valid JSON.' }); }

  // Honeypot: people never see this field, bots fill it in.
  // Answer "ok" so the bot moves on, but send nothing to Make (no credits used).
  if (body.website) return reply(200, { ok: true });

  const message = String(body.message || '').trim().slice(0, MAX_MESSAGE);
  if (message.length < 3) return reply(400, { error: 'too_short', message: 'Write a few words.' });

  const rating = Number(body.rating);
  const email = String(body.email || '').trim().slice(0, 200);

  const row = {
    rating: Number.isInteger(rating) && rating >= 1 && rating <= 5 ? rating : '',
    message,
    email: /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : '',
    screen: SCREENS.includes(body.screen) ? body.screen : ''
  };

  try {
    const response = await fetch(webhook, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(row),
      signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) {
      console.error('Make webhook error', response.status);
      return reply(502, { error: 'make_failed', message: 'Could not save the feedback. Try again.' });
    }
    return reply(200, { ok: true });
  } catch (error) {
    console.error('Make webhook unreachable', error.name);
    return reply(502, { error: 'make_unreachable', message: 'Could not save the feedback. Try again.' });
  }
};
