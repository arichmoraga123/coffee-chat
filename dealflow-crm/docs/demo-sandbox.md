# Demo sandbox

A shareable demo for other clubs. Each visitor to `/demo` who clicks **Try the demo** gets their own throwaway account (role `DEMO`) with sample data. Nobody shares a login, and nothing they do is visible to anyone else.

## Turning it on

Set `DEMO_ENABLED=true` in the Vercel environment and redeploy. With it off, `/demo` says the demo isn't open and `POST /api/demo/start` returns 404. No database migration is needed.

Share link: `https://<your-domain>/demo`. The login page also links to it.

## What a demo account gets

- A pre-filled workspace: 4 firms, 5 contacts, coffee-chat notes, a pipeline, tasks and an interview debrief. All names are made up.
- A sample club, **Demo Capital Club** at "Demo University", with 6 made-up members (role `DEMO_NPC`, can't sign in), announcements, events and assignments. Seeded once on the first demo start, upsert-only.
- Lessons, practice and the daily set.
- The Underwriting Lab with 3 of the 26 cases: `summit-lender`, `summit-sponsor` and `patchbay-seed` (`DEMO_LAB_CASES` in `src/lib/demo.ts`).
- A banner on every page and a "Bring Prospect to your club" link.

## What's fenced off

`src/proxy.ts` reads the session token. For `DEMO` accounts only, it applies `demoDecision()` from `src/lib/demo.ts`. Every other user passes straight through.

- **Pages:** an allowlist. Anything else redirects to `/demo/locked`, which describes the feature: messages, study groups, challenges, member directory and standings, vault, timelines, recruiting tracker, integrations and admin.
- **Paid AI:** every AI route returns 403 with a short explanation. `src/lib/anthropic.ts` also refuses demo users, as a backstop.
- **APIs:**
  - Always closed: admin, messages, groups, alumni, billing, integrations, sharing, community submissions and joining someone else's deal room.
  - Writes are allowed only to the visitor's own workspace (contacts, pipeline, tasks, lab attempts, practice and similar). Profile edits are blocked, so nobody can claim a real email address.
- **Lab:** other cases' pages, seller decks and attempt creation are refused (403 or the locked page).
- **Email:** outbound mail to `@demo.prospect.invalid` is dropped, and demo users are skipped by the daily digests.

## Limits and cleanup

- 5 new demos per IP per hour, and at most 500 live demo accounts.
- The daily cron deletes demo accounts older than 48 hours. Their data is removed with them.

## Tests

- `npm run test:demo`: fence rules (unit).
- `tests/demo.spec.ts`: end to end. Needs `DEMO_ENABLED=true` on the dev server.

Note: the old root `middleware.ts` was never loaded, because the app lives under `src/` and Next 16 reads `src/proxy.ts`. It was removed. Login gating still happens in each page through `requireUserId()`.
