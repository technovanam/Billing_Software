# Backend

Express server for PDFs, payments, recurring invoices and the AI command bar (`/api/ai`).

The POS app (counter + warehouse) has its own backend in [`POS/backend`](../POS/README.md); this server has no POS or warehouse routes and accepts business-owner accounts only (POS cashier and `wh.` warehouse tokens get 403).

```bash
cd Backend
npm install
npm start        # http://localhost:5000
npm test         # unit tests (no Firebase needed; they use in-memory fakes)
```

## Getting credentials

The backend **refuses to start without Firebase Admin credentials**. It needs them to verify every sign-in token; there is no fallback that decodes tokens without checking them.

Use the **development** Firebase project for local work, never production.

1. Ask the project owner to add you to the development Firebase project (Firebase console → Project settings → Users and permissions). The **Editor** role is enough to create a key; a narrower custom role needs `iam.serviceAccountKeys.create`.
2. In the Firebase console open **Project settings → Service accounts → Generate new private key**. A JSON file downloads.
3. Save it as `Backend/serviceAccountKey.json` (git-ignored), **or** keep it elsewhere and set in `Backend/.env`:
   ```
   GOOGLE_APPLICATION_CREDENTIALS=C:/path/to/dev-service-account.json
   ```
4. Copy `Backend/.env.example` to `Backend/.env` and fill in what you need.
5. `npm start`. If credentials are missing you'll see `Firebase Admin credentials not found` and the process exits.

Keep the key private: it has full admin access to the project. Don't commit it, paste it into chat, or share it by email. If a key leaks, delete it in Google Cloud console → IAM → Service accounts → Keys and generate a new one.

## Useful scripts

| Script | What it does |
|---|---|
| `scripts/backfill-product-ids.js` | Add `productId` to old bill lines (dry run unless `--apply`) |
| `scripts/ai-live-eval.js` | Measure the AI command parser |
| `scripts/export-training-data.js` | Export confirmed AI commands as redacted JSONL |

## Free trial and autopay

New sign-ups get a 3-day free trial (`billing/subscription.js`, `firestore.rules` → `hasAccess`). To start it the owner picks a plan on `/billing` and pays ₹2, which sets up a Razorpay UPI / card autopay mandate; the plan price is charged automatically when the trial ends. Without autopay, or once payments stop, the app is locked and Firestore refuses writes to the books. Accounts created before this feature are not affected.

Setup:

1. Enable **Subscriptions** on your Razorpay account (Dashboard → Subscriptions).
2. Create plans with a monthly and/or yearly price in Super Admin → Subscription Plans. The backend creates the matching Razorpay plan on first use.
3. Add a webhook (Razorpay Dashboard → Webhooks) pointing to `https://<backend>/api/payment/webhook` with `RAZORPAY_WEBHOOK_SECRET` as the secret, and tick the `subscription.*` events (authenticated, activated, charged, updated, pending, halted, paused, resumed, cancelled, completed) alongside `payment.captured`.
4. Set `ALLOWED_ORIGINS` to the website's address(es), comma separated (e.g. `https://kanakkudesk.web.app,https://www.yourdomain.com`). Without it only `localhost` pages can call the API from a browser.

On `/billing` the owner sees the subscription (status, next billing date, next charge), can upgrade (starts now) or downgrade (starts at the next renewal, can be withdrawn), cancel (paid plans run to the end of the period), and open every Razorpay invoice. A failed renewal (`past_due`) keeps working for 7 days while Razorpay retries. Plan changes work for card mandates; Razorpay does not allow them on UPI autopay, and its message is shown.

Invoice payment links (`/pay/<token>`) are recorded only from Razorpay: the checkout signature is checked and the payment fetched from Razorpay (`/api/public/payment/confirm`), or the signed `payment.captured` webhook arrives. Each Razorpay payment is applied once.
