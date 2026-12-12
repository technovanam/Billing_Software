# Security Overview

The browser is never trusted. Firestore and Storage access is decided by `firestore.rules` / `storage.rules`; everything that needs a secret or touches money or an outside system goes through the backend (`Backend/server.js`), which verifies the Firebase ID token on every protected route.

## Accounts

- **Business owners**: email + password. A verification email is sent at sign-up; PDFs, e-invoices, GST upload, AI and owner checkout need a verified email (backend check). Password reset is on the sign-in page.
- **Team members** (Settings → Team): only a verified email that the owner added counts. Accountants write, viewers read.
- **Platform admins**: password **and** an authenticator-app code (TOTP, checked by the backend, replay-protected, 5 wrong codes lock it for 15 minutes). The backend then issues a session carrying `adminMfa` / `adminMfaAt` claims; `firestore.rules` and every `/api/super-admin` route refuse admin sessions without a 2FA from the last 12 hours. Secrets live in `adminSecrets`, which no client can read.
- Tokens of the retired POS app (cashier, `wh.` warehouse) are refused.

## Data access (firestore.rules)

- Each business's data lives under `users/{uid}/...` and is readable only by its owner and verified team members.
- The owner can change only profile and bank fields on `users/{uid}`; plan, status, expiry and feature switches are platform-only.
- A suspended business is read-only.
- Invoices are never deleted, and each invoice number is claimed once (`invoiceNumbers/{number}`), so numbers are unique.
- Admins read a business's books only with the `View Business Data` permission (invoices/payments also with `View Payments`). Browser-written admin log entries must name the signed-in admin.
- `users/*/gspCredentials` and `adminSecrets` are backend-only; everything not listed is denied.
- Tests: `rules-tests/` runs the rules in the Firestore emulator.

## Payments

- Payment links use a random per-invoice token (or business uid + random document id), never the invoice number.
- An invoice is marked paid only after Razorpay confirms it: checkout signature + the payment fetched from Razorpay (captured, same order, real amount), or the signed webhook (HMAC over the raw body, constant-time compare). Each payment is applied once.
- A customer's UPI/UTR reference is a claim for the business to verify, not a payment.
- Order endpoints need a signed-in, verified owner; invoice-link orders carry server-set notes that client orders cannot imitate.

## GST / e-invoice

- The platform's GSP account is in the server `.env`. Each business saves its own e-invoice API user and GST portal username (Settings → GST Connect). The password is encrypted with `CREDENTIALS_ENCRYPTION_KEY` (AES-256-GCM) and never returned to the browser.
- An IRN or GSTR-1 upload is accepted only for the business's own profile GSTIN.

## Backend hardening

- CORS allows only `FRONTEND_ORIGINS`; JSON bodies are capped (2 MB, 12 MB for PDFs); security headers on every response.
- PDF rendering runs untrusted HTML with JavaScript off and network access limited to the site, Firebase Storage and Google Fonts; one shared browser, a concurrency cap and a per-user limit.
- Per-IP rate limits on public and OTP routes (set `TRUST_PROXY` behind a load balancer; with several instances, add a shared limiter in front).
- Super Admin backups leave out `adminSecrets`, `gspCredentials` and old cashier PIN hashes.

## Website (Firebase Hosting)

`firebase.json` sends a Content-Security-Policy (scripts only from the site and Razorpay checkout, no framing), `X-Frame-Options: DENY`, `nosniff`, HSTS, `Referrer-Policy` and `Permissions-Policy`.

## Deployment checklist

1. Backend `.env`: Razorpay keys and `RAZORPAY_WEBHOOK_SECRET`, `FRONTEND_ORIGINS`, `CREDENTIALS_ENCRYPTION_KEY`, `TRUST_PROXY` (behind a proxy), SMTP, GSP platform settings.
2. Deploy the backend and website first, then `firebase deploy --only firestore:rules,firestore:indexes,storage,hosting`.
3. Grant `View Business Data` / `View Payments` to admin roles that need them (Security → Roles & Permissions).
4. Every admin sets up an authenticator app at the next sign-in.
5. Add the live site to Firebase Auth's authorized domains and to `cors.json` (Storage CORS).
