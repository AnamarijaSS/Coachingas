# anamarijaskof.com

Static bilingual site for Anamarija Škof, Executive & Leadership Coach.
No framework and no build step on Vercel: the repo root *is* the deployed site.

Pushing to `main` deploys to production automatically. Two Vercel projects are
connected to this repository: `anamarija-kof-coaching-9e342dcd`, which serves
anamarijaskof.com, and `coachingas`, which serves coachingas.vercel.app.

## Layout

```
index.html          Slovenian page   generated, do not edit by hand
en/index.html       English page     generated, do not edit by hand
style.css           all styling
app.js              interactivity only: mobile nav, FAQ accordion, scroll reveal
favicon.svg
assets/             portrait images
robots.txt  sitemap.xml  vercel.json

src/                build inputs, not deployed (see .vercelignore)
  content.js          Slovenian copy
  content.en.js       English copy
  index.html          Slovenian page shell
  en/index.html       English page shell
  render.js           builds the DOM from a content file
  build.mjs           prerenderer
```

## Changing the content

Edit `src/content.js` (Slovenian) or `src/content.en.js` (English), then
regenerate the two HTML files:

```sh
node src/build.mjs
```

This renders each page in headless Chromium, captures the resulting DOM and
writes it to the repo root. Commit the regenerated `index.html` and
`en/index.html` along with your source change. The build refuses to write if a
page logs a JavaScript error.

Editing `index.html` or `en/index.html` directly will work until the next build
overwrites it. Change `src/` instead.

## Why it is prerendered

The pages used to ship an empty `<main>` and assemble themselves in the
browser. Prerendering means the content is in the HTML for search engines and
for anyone whose JavaScript does not run, and the browser no longer downloads
the content and renderer scripts at all.

Two things depend on this and are easy to break:

- The scroll-reveal animation is hidden behind `html.js .reveal` in `style.css`,
  and an inline script in `<head>` adds that `js` class. Without it, a visitor
  with no JavaScript would get a page of invisible sections. `build.mjs` strips
  the class from the captured HTML for the same reason.
- `app.js` attaches the FAQ accordion by event delegation, because the buttons
  are now in the markup rather than being created in the browser.

## Images

`assets/anamarija-portrait.jpg` is the 1400x950 master, used only for
`og:image` and the JSON-LD. The page itself uses `portrait-760` and
`portrait-480` in WebP with JPEG fallbacks. These are pre-cropped to the 4:5
box the CSS displays, so the browser downloads no pixels it will not show.

Regenerate them from the master with any image tool at quality ~84 (JPEG) and
~82 (WebP), keeping the centred 4:5 crop.

Assets are served with a 30 day cache. Filenames are not content-hashed, so
**give a changed image a new filename** rather than overwriting one in place.
