# Notes for working on this repo

- Owner: mobile phone dealer (Mohammadia Digital, Satkhira). Talks in Bengali; reply in Bengali.
- App is one file `public/index.html` (vanilla JS, no build). Server is `src/worker.js` (Cloudflare Worker + D1 `mohammadia-ims-db`, id `ac3cd905-bc0c-4fd9-a5b4-8a28c562cb20`).
- Data model: each concern's data is a set of collections (`sales`, `purchases`, `imeis`, …) stored row-by-row in the `records` table; non-array values (`company`, `opening`, …) in `kv`. The client diffs against its last snapshot and sends only changed rows to `/api/sync`, which rejects stale writes with 409.
- Roles: Super Admin, Admin, Manager, SR. Menu permissions live in settings `perms`; SR writes are also restricted server-side (`SR_COLLS`).
- Pushing to `main` deploys automatically once Cloudflare Workers Builds is connected. Test locally with `npx wrangler dev --local` before pushing.
- `tools/to_server.py` was the one-time converter from the browser demo; edit `public/index.html` directly from now on.
- `NOTES.md` = numbered problem list from the old site; new problems continue the numbering.
- SR data is filtered on the server (`filterForSR` in `src/worker.js`): an SR gets only shared lists (products, IMEIs, …) and their own customers' rows, plus `maxIds` so new ids don't collide with rows they can't see (`MAXID` + `nid` in the app). SR writes are checked row by row in `checkSRWrite`.
