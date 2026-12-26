# Admin site: page load, crawlers and security headers

Checked by `npm run check:site -w admin` after a build. CI and the Vercel build both run it.

| Problem PageSpeed reported | Cause | Fix |
| --- | --- | --- |
| 262 KiB unused JavaScript, slow largest paint | `App.jsx` imported every page, so sign-in downloaded the whole admin | Each page is loaded with `lazy()`; React and Supabase are in their own files |
| Unused and render-blocking CSS | One stylesheet for everything | `entry.css` (sign-in, written into the page) and `shell.css` (loaded after sign-in) |
| Font found late (request chain) | The font was named only inside the CSS file | The sign-in CSS is now in the page |
| robots.txt invalid, 18 errors | No file existed; the catch-all rewrite answered with the app page | A real `public/robots.txt`; paths containing a dot are never rewritten |
| llms.txt and ARD manifest invalid | Same catch-all rewrite | They now return 404, which the audit treats as not applicable |
| No meta description | Missing from `index.html` | Added |
| CSP, COOP, clickjacking notes | No security headers | Set in `vercel.json` |
| Files downloaded again on every visit | No cache header | `/assets/*` is cached for a year (names change with content) |

## Left as is, on purpose

- **Source maps** are not published: they would make the admin code easy to read for anyone.
- **Trusted Types** is not enforced: it can break third-party code and React already escapes text.
- About 40 KiB of library code is unused on the sign-in page. It is used after sign-in.
- **Search engines:** the sign-in page may be indexed, as before. To hide it, add `X-Robots-Tag: noindex` in `vercel.json`
  (PageSpeed's SEO score will then drop, because it expects pages to be indexed).

## Rules for new code

- A new page is added to `App.jsx` with `lazy()`, never a direct import.
- New styles go in `shell.css`, not `entry.css`.
- A new outside service must be added to the Content-Security-Policy in `vercel.json`.
- A new file at the site root goes in `admin/public/`.
