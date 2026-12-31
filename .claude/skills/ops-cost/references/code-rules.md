# Code rules to keep costs down

Check these before changing Firestore, analytics, `server.ts` or adding a service.
Always state the estimated extra **reads/day** and **writes/day** a change adds, using
today's traffic (ask the user, or use the admin Site Analytics numbers).

## Firestore (Spark: 50,000 reads / 20,000 writes per day)

1. **Every query needs a `limit()`.** No unbounded `getDocs` / `onSnapshot`.
2. **Live listeners (`onSnapshot`) only where people need to see changes instantly** — chat,
   a task's status. For lists that rarely change, use a one-off `getDocs` or a refresh button.
   A listener re-reads every changed doc for every screen that has it open.
3. **Unsubscribe** listeners when the screen closes (return the unsubscribe from `useEffect`).
4. **Counts:** use `getCountFromServer` (1 read per 1,000 docs counted) instead of loading
   docs just to count them.
5. **Don't write on every small event.** Group tracking events, or skip ones nobody reads.

## Tracking visits and events

**Visits are counted by Cloudflare Web Analytics** (`src/lib/webAnalytics.ts`, since 2026-11).
It costs no Firestore reads or writes, has no cookies, and the numbers are in the Cloudflare
dashboard (Analytics & Logs → Web Analytics). The old Firestore `analytics` collection is
read-only history: its rule refuses all writes, and the admin "Visit history" loads it only
when asked (up to 10,000 reads per load).

Cloudflare counts **page addresses**. Things that open without changing the address (blog
articles and the home page's pop-up sections, which open in place) are not counted
separately. To count them, give them their own address (a route), not a Firestore event.

**Before adding any tracking:**

1. **Prefer Cloudflare** (or another outside tool with a free tier) over Firestore. Never add
   a Firestore write that signed-out visitors can make: it reopens the hole where a script can
   use up the 20,000 writes/day for everyone. (Random is the single, owner-approved exception;
   see "Random is open to signed-out visitors" below.)
2. **If something must be stored in Firestore** (e.g. a business event for signed-in users,
   such as "request posted"), account for the cost and write it in the PR description:
   - **New event type, or an event sent more often:** adds **writes**. Estimate
     `events per user per day × users per day` against 20,000/day (`references/limits.md`).
     Anything that fires more than about once per screen needs a reason.
   - **New field on an existing record:** no extra writes (a write costs the same whatever
     its size), but more **stored data** (1 GiB limit) and index entries. Estimate
     `bytes × records per day × 365`. Keep values short and cap their length.
   - **Reading it back:** every record a screen loads is a read. Load summaries or use
     `getCountFromServer`, not thousands of raw records, and never in a live listener.
   - **On the pay-as-you-go plan:** also give the cost in KES (prices in `references/limits.md`).
3. **Lock the rule to the exact shape.** List the fields with `hasOnly`, check each type and
   size, require `timestamp == request.time` and the signed-in user's id. Add a rules test that
   sends the real record, built by the same code the app uses, so a field added to the app but
   not the rule fails the "Firestore rules tests" step of the PR check. A mismatch is otherwise
   silent if the app hides the error, as tracking code usually does.
4. **No personal data in tracking.** No names, emails, phone numbers, IP addresses or exact
   locations. Under Kenya's Data Protection Act, adding any of these needs a privacy-policy
   change first. A new outside tracking tool also needs a line on the privacy page
   (`src/components/PrivacyView.tsx`).
5. **Publish the rules before the site ships a new field.** `deploy.yml` publishes only the
   website, not the rules, so records sent before the new rules are live are lost. Publish
   `firestore.rules` first (Firebase console, or
   `firebase deploy --only firestore:rules --project task-molly`), then merge. For removals,
   merge first, then publish.
6. **Update this file** (hot spots below) and `references/limits.md`.

The same exact-shape pattern covers Randoms, the anonymous posts in `forum` (`src/lib/randomPosts.ts`,
shown by `src/components/RandomFeed.tsx`; comments load once when opened, not live), and
complaints (`src/components/ComplaintModal.tsx`): a new field there needs the rule updated
too. Those show an error to the user rather than failing silently.

## Known hot spots (2026-11-02)

| Where | Cost | Suggested fix |
|---|---|---|
| `src/pages/AdminAnalytics.tsx` — "Visit history" loads up to 10,000 old `analytics` docs | Up to 10,000 reads, but only when an admin clicks "Load history" (fixed 2026-11; it used to be a live query on every open). | Fine as is. If the history is no longer needed, export it and delete the collection. |
| ~~Firestore visit tracking~~ | Removed 2026-11: visits moved to Cloudflare Web Analytics, so no more writes or growth from page views. | — |
| Open Forum photos (`src/lib/forumPosts.ts`): up to 20 post reads per visit to `/blog`, plus 1 read (up to ~200 KB) per photo swiped near | Photos stay in Firestore on the free plan: ~200 KB each, 30 per provider, and downloads count towards 10 GiB/month (about 50,000 full-size photo views) | Loaded once, not live, one photo ahead. If photo views or storage grow, move photos to file storage; video needs that anyway. |
| 13 files use `onSnapshot` (dashboards, chat, forum, complaints, admin) | Reads scale with users × open screens | Review each against rule 2. |

## Cloud Run (`server.ts`)

- The live site can't reach Cloud Run through relative `/api/...` calls (see inventory.md,
  "Cloud Run: is it used?"). Don't add new `/api` features until that's decided.

- Keep **minimum instances = 0** and a low maximum (e.g. 2–3) so a traffic spike or bot can't
  run up a bill.
- Socket.IO chat keeps connections open and billed. Task chat already uses Firestore
  (`src/lib/taskChat.ts`); prefer that over adding more Socket.IO features.
- Don't add work that runs on a timer inside the server — Cloud Run bills while it runs.
- New environment variables / secrets go in Cloud Run settings, never in the repo.

## New paid services

Before adding any SDK or API that can bill: add it to `inventory.md`, note its free limit in
`limits.md`, and tell the user what it will cost at today's traffic and at 10× traffic.

## Random is open to signed-out visitors

Since 2026-11-21, by the owner's decision, Random (the home page's anonymous posts, in the
`forum` collection) can be posted to, reacted to and commented on **without an account**. It
is the only signed-out write in `firestore.rules`; a rules test checks that every other
collection still refuses signed-out writes. Keep it that way.

What limits the damage: each write is held to an exact shape and size (1,000 characters a
Random, 500 a comment), Randoms can't be edited or deleted, and counts move by one per write.
What it does **not** stop: a script posting or reacting thousands of times. On Spark that
uses up the 20,000 writes/day, and then sign-ups, requests and job updates fail for everyone
until the reset (≈ 10:00–11:00 Nairobi time).

Watch Firestore → Usage for unusual write spikes. If it is abused, in order of effort:
1. Turn on **Firebase App Check** (with reCAPTCHA; check its current free limits) and enforce it for
   Firestore, so only the real site can write.
2. Use silent **Anonymous sign-in** for Random and rate-limit per anonymous account in the
   rules (needs a small per-visitor counter document).
3. Put the sign-in requirement back on Random (`isSignedIn()` in the `forum` rules).

