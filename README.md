# Steep Notes

A tea tasting notebook that runs in your browser. Log a tasting one infusion at a time, then turn it into a blog post or an Instagram caption in Markdown.

- **Three files:** `index.html` (structure), `style.css` (look) and `script.js` (behaviour), in plain HTML, CSS and JavaScript. No frameworks, no build step, no server.
- **To use it:** download the three files into the same folder and double-click `index.html`. It opens in your browser.
- **Responsive:** works from 320px phones up to desktop.
- **Your data:** saved in the browser's localStorage, on that device and in that browser only. Clearing site data deletes it, so export often.
- **AI placeholders:** quick capture (voice or a photo of paper notes turned into notes per infusion) and the post or caption draft show an example result for now. Search `script.js` for `AQUI ENTRA A IA`.
- **Export:** copy or download each tasting, or the whole notebook, as Markdown (`.md`).

## Publish it with GitHub Pages

1. In this repository, go to **Settings → Pages**.
2. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
3. Choose the `main` branch and the `/ (root)` folder, then click **Save**.
4. After a minute or two, the page is live at `https://mariameireles11.github.io/Steep-notes/`.

Each visitor's notes stay in their own browser. Nothing is sent to GitHub.
