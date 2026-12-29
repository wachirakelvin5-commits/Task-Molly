# Task Molly Admin (separate website)

The admin dashboard: Today, Live operations, Performance, Money, Complaints, Site analytics,
Provider verifications, Accounts and Task checker.
It's a separate website from the customer/provider app, and the admin screens are only included here.

- Screens: shared from `src/pages/Admin*.tsx` and `src/lib/adminMetrics.ts`.
- Sign-in: Google only. Only the emails in `src/lib/admin.ts` get in; anyone else is signed out.
  The data itself is protected by `isAdmin()` in `firestore.rules` (keep both lists the same).
- Firebase settings: always the live copy in `.github/live-config/`, even if AI Studio changes the root file.

## Run locally

```
npm run dev:admin      # http://localhost:3001
npm run build:admin    # output in admin/dist
```

## Cloudflare Pages settings

| Setting | Value |
| --- | --- |
| Framework preset | None |
| Build command | `npm run build:admin` |
| Build output directory | `admin/dist` |
| Root directory | *(leave empty)* |
| Production branch | `main` |

Every domain the site is served on (the `.pages.dev` address and any custom domain) must be added in
Firebase console → Authentication → Settings → Authorized domains, or Google sign-in is blocked.

## Mark as verified and the document lock (`/admin-verifications`)

Approving a service lets a provider take jobs. **Mark as verified** is a separate step, once per
provider: it records what was checked, the reference and the fee (`providerChecks/<uid>`, admins
only), sets `docsVerifiedAt` on their user record, and locks their documents.

- Locking encrypts the files and ID number in the admin's browser (AES-256-GCM, key from the
  passphrase). The passphrase is never saved. **If it is lost, locked documents can't be opened.**
- All admins share one passphrase. It's set the first time and can't be replaced from the site.
- Needs the current `firestore.rules` published in the Firebase console. Without them the prompt
  says the lock couldn't load, and nothing changes.
- Don't use the old `isVerified` field: every new account starts with it set to true.

## Task checker (`/admin-task-check`)

Shows, for each provider, the categories saved on their record, how many open tasks they should see
now, and any approved service whose category isn't saved (so no tasks reach them), with how to fix it.
It only reads: provider records, verification records and the last 24 hours of requests (up to 500 of
each), once when opened and on "Check again".

## Accounts page (`/admin-accounts`)

Every service provider and customer, with search and filters. Actions:

- **Review & approve** (providers): opens Provider verifications for that person. Approval is per
  service, so a provider gains each category when its documents are approved.
- **Suspend / Reactivate**: sets `suspended` on their user record. They see a "suspended" screen
  in the app, and `firestore.rules` refuses their new requests, offers, messages, complaints and
  profile edits. A suspended provider is also taken out of what clients see.
- **Delete**: refused while they have a task in progress. Otherwise their record is cut down to a
  stub with no personal details (`deleted: true`, so the same sign-in can't make a new account),
  their public profile and verification documents are deleted and their open requests cancelled.

The sign-in record itself is in Firebase Authentication, which the browser can't remove for
someone else. Remove it in Firebase console → Authentication → Users (free on Spark) if the
person should be able to sign up again from scratch. Helpers: `src/lib/accountStatus.ts`.
