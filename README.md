# Steep Notes

A tea tasting notebook that runs in your browser. Log a tasting one infusion at a time (steep timer with a target, vibration and beep, screen kept awake; earlier infusions fold into one line; **Next steep** adds the next infusion and starts its timer), then **Finish** (rating, takeaway, photo) and share it as a blog post or an Instagram caption in Markdown, through the phone's share sheet (text + photo) or Copy/Download.

- **Saving:** a tasting saves itself in the notebook once it has a name and a first note; there is no Save button. A new tasting without a name is kept as a draft. Back within 3 hours, the same tasting is still open; after a longer break a new tasting starts and a notice offers **Continue**, so a new tea is never typed over an old one. Finish never saves an empty tasting. An old tasting opened from the Notebook has **Done** (back to the Notebook) instead of Finish, and **Undo changes** puts it back as it was when first opened that day. Recent teas are suggested (and one tap away) when you start a new tasting.

- **Welcome page:** `welcome.html` (+ `welcome.css`, `welcome.js`), at `/welcome` on Netlify, says what Steep Notes is in one scroll. A browser with an empty notebook is sent there once; anyone with tastings goes straight to the app. The 亀鷺 seal and "How it works" link back to it.
- **Three files:** `index.html` (structure), `style.css` (look) and `script.js` (behaviour), in plain HTML, CSS and JavaScript. No frameworks, no build step, no server.
- **To use it:** download the three files into the same folder and double-click `index.html`. It opens in your browser.
- **Responsive:** works from 320px phones up to desktop.
- **Your data:** saved in the browser's localStorage, on that device and in that browser only. Clearing site data deletes it, so back up often: **Notebook → Back up** downloads one `.json` file with every tasting and photo, and **Restore** reads it back (on the same or another device). The Notebook (and the Log) warn when storage is nearly full, and the Log reminds you to back up every 5 tastings.
- **Help in the app:** "How it works" (Notebook, and the first-visit note) explains where data lives, what goes to the AI, seasons and sharing.
- **AI (OpenAI, `gpt-5.4-mini`):** a photo of paper notes is read by AI, rough notes become notes per infusion, and "Write with AI" drafts the post or caption. Dictation uses the browser's own speech recognition (Chrome, Edge, Safari). AI only works on Netlify; everything else also works offline. If the AI is unavailable (no credit, no key), the notes are split by line straight away (a new line or "first", "second"… starts an infusion); if it's only busy or fails, the app keeps the text and offers **Split without AI**. Quick capture results are added after the infusions you already have ("Replace all" is the other option). Each infusion card has its own mic for dictating while you taste. Once the AI has answered "unavailable", the AI buttons say "AI paused" until the tab is closed, and act without calling it. The steep timer suggests the time you used for the same infusion the last time you logged that tea. The technical reason goes to the browser console.
- **The API key never touches the code:** the browser calls `netlify/functions/chat.js`, which reads `OPENAI_API_KEY` from Netlify's environment variables.
- **Feedback:** a small round button at the left of the bottom bar opens a short form. It goes to `netlify/functions/feedback.js`, which forwards it to Make (Google Sheet, then a weekly OpenAI summary in a "digest" tab). Set up in [docs/feedback-make.md](docs/feedback-make.md); needs `MAKE_FEEDBACK_WEBHOOK` in Netlify.
- **Export:** copy or download each tasting, or the whole notebook, as Markdown (`.md`).

## Deploy on Netlify (with AI)

1. In Netlify, choose **Add new project → Import an existing project** and pick this repository. No build command is needed; `netlify.toml` already sets the folder and the functions.
2. Go to **Project configuration → Environment variables → Add a variable**. Key: `OPENAI_API_KEY`. Value: your key from platform.openai.com. Keep **All scopes** (on paid plans, any choice that includes **Functions** works).
3. Redeploy (**Deploys → Trigger deploy**). Netlify only applies new or changed variables on the next deploy.

To try it on your computer: install the Netlify CLI and run `netlify dev` in this folder, with the key in a local `.env` file (`OPENAI_API_KEY=...`). `.env` is in `.gitignore`, so it never reaches GitHub.

## GitHub Pages (without AI)

GitHub Pages only serves static files, so the app works there but the AI buttons show an error. Settings → Pages → Deploy from a branch → `main`, `/ (root)`.

Each person's notes stay in their own browser. Only the text or photo you send to the AI leaves the device.
