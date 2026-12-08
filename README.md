# SHUHART — Curated Cinema

A static, responsive film-discovery website with an editorial streaming interface. Built with plain HTML, CSS and JavaScript so it can be hosted for free on GitHub Pages.

## Features

- English-language interface and film descriptions (the interface is not translated into Uzbek).
- Dark, premium editorial design inspired by modern streaming platforms.
- Featured film hero, curated film grid and collection cards.
- Search by title, original title, director, cast, country or genre.
- Genre filters and sorting by rating or release year.
- Local watchlist and recently viewed titles (saved in the visitor's browser).
- Film details modal with metadata and screening area.
- pCloud share-page embed support.
- MoviPlayer support for direct MP4, HLS, MKV, WebM and other supported direct sources.
- External subtitle tracks and optional multiple audio/video sources.
- Responsive mobile layout. No sign-in or account system.

## Files

- `index.html` — page structure.
- `styles.css` — visual design and responsive layout.
- `films.js` — editable film catalogue and video-source settings.
- `app.js` — search, filters, watchlist, film details and player logic.

## Add or edit a title

Open `films.js` and add an object to `window.SHUHART_FILMS`.

### pCloud share page

```js
{
  id: "sample-film",
  title: "Sample Film",
  // other metadata...
  videoType: "pcloud",
  videoUrl: "https://e.pcloud.link/publink/show?code=YOUR_SHARE_CODE"
}
```

The pCloud share page is displayed in an iframe using pCloud's own player and branding. A share-page URL is not a direct video-file URL, so it cannot be skinned by MoviPlayer.

### Direct video URL for MoviPlayer

```js
{
  id: "sample-film",
  title: "Sample Film",
  // other metadata...
  videoType: "movi", // or mp4, hls, mkv, webm
  videoUrl: "https://media.example.com/path/sample-film.mp4",
  subtitleUrl: "https://media.example.com/path/sample-film.en.vtt",
  subtitleLabel: "English",
  subtitleLang: "en"
}
```

The remote host must allow browser playback, including the required CORS headers and byte-range requests. Some formats depend on browser support and the source server.

Only use video sources you own or are authorised to make available.

## Deploy on GitHub Pages

1. Create a **Public** repository named `shuhart`.
2. Extract this ZIP and upload the five files (`index.html`, `styles.css`, `app.js`, `films.js`, `README.md`) directly to the repository root (not inside a nested folder).
3. Open **Settings → Pages**.
4. Select **Deploy from a branch**, branch `main`, folder `/(root)`, then save.
5. Open `https://YOUR-GITHUB-USERNAME.github.io/shuhart/` after the first deployment completes.

No build step is required. The MoviPlayer web component is loaded from jsDelivr when a direct video source is opened; the rest of the site works as static files.

## Notes

Film entries are sample catalogue metadata. Posters/backdrops are illustrative remote image assets. Replace them with artwork you are authorised to use for your own project.


## Dune: Part Two source

The Dune: Part Two entry is connected to the pCloud share page supplied for that title. It opens in pCloud’s embedded player. The pCloud interface/branding remains controlled by pCloud; the share-page URL is not a direct MP4 stream and must not be passed to MoviPlayer.
