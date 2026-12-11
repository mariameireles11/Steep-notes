# Steep Notes

A tea tasting notebook that runs in your browser. Log a tasting one infusion at a time, then turn it into a blog post or an Instagram caption in Markdown.

- **Three files:** `index.html` (structure), `style.css` (look) and `script.js` (behaviour), in plain HTML, CSS and JavaScript. No frameworks, no build step, no server.
- **To use it:** download the three files into the same folder and double-click `index.html`. It opens in your browser.
- **Responsive:** works from 320px phones up to desktop.
- **Your data:** saved in the browser's localStorage, on that device and in that browser only. Clearing site data deletes it, so export often.
- **AI (OpenAI, `gpt-5.4-mini`):** a photo of paper notes is read by AI, rough notes become notes per infusion, and "Write with AI" drafts the post or caption. Dictation uses the browser's own speech recognition (Chrome, Edge, Safari). AI only works on Netlify; everything else also works offline.
- **The API key never touches the code:** the browser calls `netlify/functions/chat.js`, which reads `OPENAI_API_KEY` from Netlify's environment variables.
- **Feedback:** a small round button in the bottom-left corner opens a short form. It goes to `netlify/functions/feedback.js`, which forwards it to Make (Google Sheet, then a weekly OpenAI summary in a "digest" tab). Set up in [docs/feedback-make.md](docs/feedback-make.md); needs `MAKE_FEEDBACK_WEBHOOK` in Netlify.
- **Export:** copy or download each tasting, or the whole notebook, as Markdown (`.md`).

## Deploy on Netlify (with AI)

1. In Netlify, choose **Add new project → Import an existing project** and pick this repository. No build command is needed; `netlify.toml` already sets the folder and the functions.
2. Go to **Project configuration → Environment variables → Add a variable**. Key: `OPENAI_API_KEY`. Value: your key from platform.openai.com. Keep **All scopes** (on paid plans, any choice that includes **Functions** works).
3. Redeploy (**Deploys → Trigger deploy**). Netlify only applies new or changed variables on the next deploy.

To try it on your computer: install the Netlify CLI and run `netlify dev` in this folder, with the key in a local `.env` file (`OPENAI_API_KEY=...`). `.env` is in `.gitignore`, so it never reaches GitHub.

## GitHub Pages (without AI)

GitHub Pages only serves static files, so the app works there but the AI buttons show an error. Settings → Pages → Deploy from a branch → `main`, `/ (root)`.

Each person's notes stay in their own browser. Only the text or photo you send to the AI leaves the device.
