# getbitcoinoil.org

The BitcoinOil website: one static page, no build step, no trackers, no cookies.

## Preview
```bash
python3 -m http.server 8000 -d public
```

## Hosting
Vercel serves the `public/` folder as is (see `vercel.json`, which also sets the security headers). Every push to `main` goes live.

Live network figures come from the community explorer set in `data-explorer` on `<body>` in `public/index.html`. Its origin must also be in `connect-src` in `vercel.json`.

## Each release
Update the version, file names, links and the "Last reviewed" date in `public/index.html`.

## Contributing
Open an issue or a pull request. Keep claims factual and dated.
