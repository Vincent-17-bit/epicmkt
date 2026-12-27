# Performance rules

These are for the seller portal (`seller/`). Each one exists because breaking it made the sign-in page slow or broken.

1. **A signed-out page makes no network call.** Read the saved session first (`useHasSession`). Start a query only when there is a session. `seller/src/startup.test.jsx` checks this.
2. **New routes are lazy.** Only Login is imported directly in `App.jsx`. Import heavy libraries (maps, PDF, 3D) where they are used.
3. **Nothing extra at startup.** `main.jsx` renders the app. Background work such as the exchange rate waits for a signed-in page and an idle browser.
4. **Static files go in `seller/public/`.** The Vercel rewrite skips any path ending in a file extension, so a missing file is a 404 and not the app.
5. **`noindex` stays.** The portal is private. A Lighthouse SEO score of about 45 is expected and is not a fault.
6. **Source maps are never deployed.** The build moves them to `seller/sourcemaps/`. Nothing uploads them anywhere yet, so on Vercel they are discarded with the build.
7. **Fonts are Latin subsets.** Other scripts use the system font.

## Checks

    npm run build -w seller
    node scripts/check-seller-bundle.mjs          # entry JavaScript budget
    node scripts/perf-seller-login.mjs --check    # LCP, TBT, JS, unused CSS, network calls

The second script needs `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` set at build time (any placeholder works) and a Chromium from `npx playwright install chromium`.
