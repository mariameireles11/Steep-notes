# Feedback in Make

How the **Leave feedback** button reaches you. The app only has the button and the form.
The rest runs in [Make](https://www.make.com), on the free plan (1,000 credits a month, 2 active scenarios).

```
Form in the app → netlify/functions/feedback.js → Make webhook → Google Sheet (30 days)
Every Monday 09:00 → answers since the last digest → 5 or more? → AI themes (Make AI Toolkit) → row in the "digest" tab
                                                  → delete rows older than 30 days
```

- The webhook address is kept in Netlify (`MAKE_FEEDBACK_WEBHOOK`), never in the page.
- The function drops bot messages (honeypot field) before they reach Make, so they cost no credits.
- Email addresses stay in the Sheet. They are never sent to the AI.

**How to type formulas in Make:** either build them with the mapping panel's buttons (no quotes needed), or paste them wrapped in `{{ }}` with text arguments in double quotes, e.g. `{{formatDate(now; "YYYY-MM-DD")}}`. Unquoted words in a pasted formula are read as empty variables. For Unix seconds use the built-in `{{timestamp}}`.

## Before you start

1. A Google Sheet called **Steep Notes feedback** with a tab called **raw** and this header row:
   `received_at | received_ts | rating | message | email | screen`
2. In Make, a Google Sheets connection. The AI step uses **Make AI Toolkit** with Make's own AI Provider, paid in Make credits, so no OpenAI account or key is needed. The digest goes to a **digest** tab of the same Sheet, not by email: Make blocks SMTP for Google accounts, and its Gmail app needs your own Google Cloud OAuth client for personal @gmail.com accounts. Add a Monday reminder to read it.
3. In Make, **Organization → Profile**: timezone Europe/Lisbon.

## Scenario A · Feedback intake (instant)

| # | Module | Settings |
|---|---|---|
| 1 | **Webhooks › Custom webhook** | Create a webhook called `steep-notes-feedback` (Maximum number of results: 10). Copy its address. Click **Re-determine data structure**, then send one test from the live site so Make learns the fields: `rating`, `message`, `email`, `screen`. |
| 2 | **Google Sheets › Add a row** | Spreadsheet *Steep Notes feedback*, sheet *raw*. `received_at` = `{{formatDate(now; "YYYY-MM-DD HH:mm")}}` · `received_ts` = `{{timestamp}}` · `rating`, `message`, `email`, `screen` from step 1. |

Scenario settings: turn on **Data is confidential**, so Make doesn't keep answers in its run history. Turn the scenario on (**Immediately as data arrives**).

**Credits:** 2 per answer.

Then in Netlify: **Project configuration → Environment variables → Add a variable**. Key `MAKE_FEEDBACK_WEBHOOK`, value the webhook address. Redeploy (**Deploys → Trigger deploy**).

## Scenario B · Weekly digest (scheduled)

Create a **Data store** called `feedback_state` (key: text, field `ts`: number) with one record, key `last_digest_ts`, `ts` = `0`.

| # | Module | Settings |
|---|---|---|
| 1 | **Data store › Get a record** | `feedback_state`, key `last_digest_ts`. |
| 2 | **Google Sheets › Search rows** | Sheet *raw*. Filter: `received_ts` *greater than* `{{1.ts}}`. Max 500. |
| 3 | **Tools › Text aggregator** | Source: step 2. Row separator: New row. Text: `[{{2.rating}}★ · {{2.screen}}] {{replace(2.message; newline; space)}}` (one line per answer, so lines = answers). **Don't map the email.** |
| 4 | **Router**, route *Send* | Filter (on the link before the AI module): `{{length(split(3.text; newline))}}` ≥ 5, **or** `{{timestamp}}` ≥ `{{ifempty(1.ts; 0) + 1814400}}` (21 days). So nothing reaches the 30-day delete unread. |
| 5 | **Make AI Toolkit › Simple Text Prompt** (Make's AI Provider, Small; ~2–3 Make credits a run, no OpenAI account) | One *Text* field: the prompt, then `Answers:` and the aggregator's text. Model size Small. |
| 6 | **JSON › Parse JSON** | JSON string: the AI module's **Answer**. Data structure generated from the sample in the prompt. |
| 7 | **Google Sheets › Add a row** | Sheet *digest* (headers: `sent_at | answers | summary | positive | neutral | negative | themes | bugs | ideas`). `sent_at` = `{{formatDate(now; "YYYY-MM-DD")}}`, `answers` = `length(split(3.text; newline))`, the rest from step 6; `themes` = `{{join(map(8.themes; "name"); newline)}}`, `bugs` and `ideas` = `{{join(8.bugs; newline)}}`. Step 9 also deletes the oldest rows with a **Delete a Row** whose Sheet Name is picked from the list (it needs the tab's internal id). |
| 8 | **Data store › Add/replace a record** | Key `last_digest_ts`, `ts` = `{{timestamp}}`. |
| 9 | **Router**, route *Clean up* (always) → **Google Sheets › Search rows** | Filter: `received_ts` *less than* `{{timestamp - 2592000}}` (30 days). |
| 10 | **Google Sheets › Delete a row** | Filter before it: step 9's *Row number* **Exists** (Search Rows returns one empty bundle when nothing matches). Sheet Name picked from the list; Row number from step 9. |

Schedule: **Days of the week**, Monday, 09:00. Also turn on email notifications for scenario errors: a week without a new digest row should mean "fewer than 5 answers", not "it broke".

**Credits:** 4 a week, 8 when it sends, plus 1 per deleted row. With 40 answers a month, about 155 of the 1,000 credits.

### AI prompt (paste into the Text field, then add the aggregator's text after `Answers:`)

```
You analyse user feedback for Steep Notes, a tea tasting notebook web app
used on phones at the tea table. The summary is read by its designer,
who built it alone. You receive the answers since the last digest
(usually 1 to 3 weeks, at least 5 answers unless 3 weeks passed), one per line,
in the form: [rating★ · screen] message. Rating may be empty.

Return JSON only, with this shape:
{
  "summary": "2 sentences the designer can read in 10 seconds",
  "sentiment": { "positive": int, "neutral": int, "negative": int },
  "themes": [
    { "name": "short label", "count": int, "sentiment": "positive|neutral|negative",
      "quote": "one short verbatim quote", "suggested_action": "one line" }
  ],
  "bugs": ["one line each, only clear malfunctions"],
  "ideas": ["one line each, feature requests"]
}

Rules:
- At most 5 themes, ordered by count. Merge near-duplicates.
- Counts must add up to the number of answers.
- Quotes are copied exactly; never invent or fix them.
- If an answer contains personal data (names, emails, phone numbers), do not quote it.
- If answers are fewer than 5, say so in the summary and don't over-generalise.
- Write in English, even if answers are in another language; keep quotes as written.
```

## Not yet checked in Make

- That *Search rows* filters `received_ts` as a number.
- What the aggregator returns when step 2 finds no rows (the 21-day rule assumes the text is empty then).
- Exact Make credits per AI Toolkit run (1 per operation plus tokens; about 1 credit per 18k input tokens on Small, per Make's Aug 2026 pricing).
