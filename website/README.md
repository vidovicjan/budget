# Budget Tracker website

A one-page landing site for the app. Plain HTML, CSS and JavaScript, with no build step.

| File | What it does |
| --- | --- |
| `index.html` | The page and all its text |
| `styles.css` | Layout; colours and fonts match the app (`../src/styles.css`), light and dark |
| `main.js` | Header, the budgets legend, and the download button. It asks GitHub for the newest release with an installer and links straight to the `.exe`, showing its version and size |
| `scenes.js` | The three 3D models (three.js, loaded from jsDelivr): the app icon, a month of budgets as a donut, and the seven daily copies |
| `img/` | Favicon and the Advisor mascots (exported from `../src/lib/mascotArt.ts`) |

The models only render while on screen, hold still for people who turn on reduced motion, and are
left out cleanly if WebGL or the CDN isn't available. Everything else on the page works without them.

## Preview

From the repo root:

```sh
npm run site     # http://127.0.0.1:5175
```

Opening `index.html` straight from disk won't work, because browsers block module scripts on `file://`.

## Publish

Any static host works (Netlify, Cloudflare Pages, GitHub Pages): upload the contents of this folder.
GitHub Pages can only serve a branch's root or `docs/` folder directly, so for this folder use a
Pages workflow that uploads `website/`.
