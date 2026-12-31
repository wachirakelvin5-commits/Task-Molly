# M-Pesa (Daraja) fees

> **Payment model decided 2026-12-30. It replaces the 15% commission and payout plans below.**
> - The client pays the provider directly. Task Molly never collects, holds, advances or pays out
>   the job price.
> - Task Molly sends two STK prompts after a completed job: **KES 45** to the client and **KES 50**
>   to the provider (`CLIENT_SERVICE_CHARGE_KES` and `PROVIDER_FEE_KES` in `src/lib/requestModel.ts`).
> - The app never asks for, stores or shows the job price. Reports track only these two charges.
> - There are no B2C payouts, so payout fees no longer apply. The only M-Pesa cost is collecting
>   the two fees.
> - No VAT is charged until Task Molly is VAT-registered.

**Status (2026-12-30):** the code (`server/mpesa.ts`, `server/paymentRoutes.ts`) sends only these two
prompts, and is **switched off**. It stays off until the `MPESA_*` variables are set on the server and
`VITE_PAYMENTS_URL` is set for the website build, so no money moves and fees are KES 0 today.

**Until then (2026-12-31):** people send the charge themselves with M-Pesa Send Money to the number in
`src/lib/serviceCharge.ts`, enter the M-Pesa code in the app (`chargePayments` in Firestore), and an
admin checks each code on the admin site → Service charges. The app holds them on the pay pop-up
until a code is entered. Task Molly pays no fee to receive it. When the prompts are switched on,
remove this pop-up or make it read the `payments` records, or people will be asked twice.

## How the money works

- **Daraja API itself is free.** Safaricom charges normal M-Pesa transaction fees on the
  Paybill/Till the API uses.
- **Collections (client and provider each pay Task Molly)** — STK push ("Lipa na M-Pesa Online")
  into a Paybill or Till. The business pays a merchant fee per payment (set per Paybill/Till; for
  some Paybill setups the customer pays instead).
- **Moving money out** — withdrawing from the Paybill/Till to a bank or wallet has its own
  charge. Safaricom cut these by up to 50% from 7 Aug 2026.

## Where the rates come from

- **Consumer tariffs** (what *clients and providers* pay to send, withdraw, or pay a Paybill
  when the customer bears the fee): safaricom.co.ke → M-PESA → Tariffs & limits →
  Consumer tariffs. Matters when deciding whether Task Molly or the client pays the fee.
- **Business tariffs** (what *Task Molly* pays for collections and withdrawals): the M-PESA for Business tariff page, or the rate in the Paybill/Till
  contract from Safaricom. These are the numbers the budget needs.

## Rate card (fill in from the M-PESA for Business portal or the Safaricom account manager)

Do not guess these. Leave TBD until the user gives the real numbers.

```
SHORTCODE_TYPE:          Till (planned 2026-11-02; no Till yet)
WHO_PAYS_COLLECTION_FEE: business (Till fees are paid by the merchant)
RATE_CARD_DATE:          TBD   # fill in when Safaricom issues the Till
DARAJA_TEST_KEYS:        not yet (user will share when ready)
```

### Till decision (2026-11-02)

The user plans to collect payments through a **Till (Buy Goods)**. Until the Till exists:
- The rate card stays TBD.
- `server/mpesaRateCard.ts` stays null.
- The indicative Till rate below (0.55%, capped at KES 200) is the planning number.

**Settings for a Till.** Set these on Cloud Run when the Till is ready:
- `MPESA_TRANSACTION_TYPE=CustomerBuyGoodsOnline`
- `MPESA_SHORTCODE` = the store (head office) number
- `MPESA_PARTY_B` = the Till number
- `MPESA_PASSKEY` = the passkey Safaricom gives for that store number


| Transaction | Amount band (KES) | Fee (KES) |
|---|---|---|
| Collection (STK push) | TBD | TBD |
| Withdraw to bank | — | TBD |

## Indicative rates from news and third-party guides (2026-11-02, NOT confirmed)

Safaricom's own pages were blocked from the session, so these come from secondary sources.
Use them only for rough planning. They do not replace the rate card above.

- **Till (Buy Goods) collections:** about **0.55% of each payment, paid by the merchant**,
  free under KES 500, capped at KES 200 (from KES ~36,363 up).
  Source: paybillke.com, "M-Pesa Till charges for business 2026".
- **Paybill collections:** no public table. Guides say Safaricom
  **negotiates these per merchant** through a Safaricom Business Account Manager, with lower
  rates at high volume (5,000+ transactions a month).
- **Moving money out of a Till** (to a phone or a Paybill): cut by up to 50% from
  **7 Aug 2026**. Transfers of KES 100 or less are free. Reports did not say whether the cut
  continues past **31 Oct 2026**, so confirm before using it.
  Sources: The Standard, "Safaricom halves M-Pesa merchant fees in CBK-led move";
  tech-ish.com, "M-Pesa Pochi / Buy Goods tariff cuts 2026" (1 Aug 2026).

At the Till rate, both charges are under KES 500, so collecting them would be **free**.

## Estimate (from the unconfirmed rates above)

Each completed job is two collections, KES 45 and KES 50, for KES 95 of income.

| Shortcode | Cost per job | Share of income |
|---|---|---|
| Till, free under KES 500 | KES 0 | 0% |
| Paybill | TBD, negotiated with Safaricom | TBD |

A Paybill fee of about KES 5 per payment would already pass the 10% target (`FEE_TARGET_SHARE` in
`src/lib/adminMetrics.ts`), so confirm the rate before choosing one. Withdrawals to the bank are extra.

```
M-Pesa fees = (number of charges paid × collection fee) + withdrawal charges
```

## Tracking fees against income

- When a charge is paid, the server adds up the job's collection fees and copies the total onto the
  task (`serviceRequests.collectionFeeKes`).
- **Admin dashboard → Money tab** shows total fees, income after fees, jobs over the 10% target, jobs
  that lost money, and completed jobs with no fee recorded. Exports include the same numbers.
- A fee that isn't known stays blank, not 0. It stays blank until the rate card is filled in.

## When payments go live

What the code already does:
- **When it charges:** the client's sign-off asks the server to send both prompts. The amounts come
  from `src/lib/requestModel.ts`, never from the app, and only a completed job can be charged.
- **Records:** one per charge, `payments/{requestId}_client` and `payments/{requestId}_provider`, with
  `status` (pending, paid, failed, amount-mismatch), `amount`, `attempt`, `mpesaReceipt` and `feeKes`.
  Task details on the admin site show whether each side has paid.
- **Who can send a prompt:** each person for their own charge (at most 6 times), and an admin for
  both. A client can trigger the provider's first prompt only, and isn't told how it went.
- **No double payments:** one prompt at a time, two minutes apart. If Safaricom's reply was lost, the
  server asks Safaricom what happened before sending another. If someone still pays twice, the extra
  receipt is kept in `extraReceipts` so it can be refunded by hand.
- **Callbacks:** addresses carry a secret (`MPESA_CALLBACK_TOKEN`); requests without it get 403. A
  payment only counts if its amount matches.
- **Cost per job:** 2 prompts, 2 callbacks and about 10 Firestore reads and 8 writes.
- **Access:** each person can read only their own record, admins all. Nobody can write one from the app.

Still to do before switching on:
1. **Host the server where the live site can reach it, on the `task-molly` database.** The current
   Cloud Run server runs old code on a different database (see `inventory.md`).
2. **Add a "Pay" button** for someone who cancelled or missed the prompt, and one for admins. The
   server already accepts both (`POST /api/payment/charge-job`).
3. **Publish `firestore.rules`**, so a provider can read their own payment record.
4. **Fill in `server/mpesaRateCard.ts`** and the rate card above with the real Safaricom numbers.
5. **Test with the Daraja sandbox.** Keys are free from developer.safaricom.co.ke and need no Till; the
   test shortcode is `174379`. Set the `MPESA_*` variables (names in `.env.example`), with
   `MPESA_CALLBACK_TOKEN` a random string of at least 24 characters.
6. **Go live:** `MPESA_ENV=production` with the real Till or Paybill keys, kept in Secret Manager, and
   `VITE_PAYMENTS_URL` in the website build (`deploy.yml`).
