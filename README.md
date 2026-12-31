# ShopSense — AI-Powered E-Commerce & Smart Billing Platform

A full-stack MERN e-commerce platform with Stripe checkout, a machine-learning recommendation engine, sales forecasting, and an admin analytics dashboard. It runs end-to-end out of the box — no MongoDB install required (see *Databases* below).

![Stack](https://img.shields.io/badge/MongoDB-47A248) ![Stack](https://img.shields.io/badge/Express-000000) ![Stack](https://img.shields.io/badge/React-61DAFB) ![Stack](https://img.shields.io/badge/Node.js-339933) ![Stripe](https://img.shields.io/badge/Stripe_API-635BFF) ![Python](https://img.shields.io/badge/Python_scikit--learn-3776AB)

## Features

**Storefront**
- Product catalogue with search, category filters, sorting (price, rating, popularity), ratings, discounts and stock states
- Product detail pages with quantity picker and AI "You may also like" recommendations
- Personalised "Picked for you" rail based on each logged-in customer's purchase history
- Cart with free-shipping progress bar (free over ₹999), checkout with delivery form, and guess-friendly order tracking timeline

**Payments**
- Real Stripe Checkout (test mode) when `STRIPE_SECRET_KEY` is set — Checkout Session + signed webhook (`checkout.session.completed`) that settles the order and decrements stock
- Graceful **Demo Pay** fallback when no Stripe key is present, so the full flow always works for demos

**Machine learning (Python micro-service)**
- Product similarity recommendations — TF-IDF (1–2 grams) over name/category/tags/description + cosine similarity, with a same-category boost
- Purchase-history recommender — averages similarity to everything a user bought, plus a popularity prior
- Sales forecasting — 7-day smoothed linear regression (scikit-learn) with learned weekly seasonality, projecting the next 14 days of revenue
- If the ML service is offline, the Node API transparently falls back to a built-in scorer — the storefront never breaks

**Admin analytics dashboard**
- KPIs: revenue, orders, units, average order value, low-stock alerts (180 days of seeded sales history)
- Revenue chart with actuals vs. forecast, category revenue bars, top products table
- Recent orders with live status management (Confirmed → Shipped → Out for delivery → Delivered)
- Product management: add products, adjust stock inline, delete

**Auth & security — three ways in (login modal tabs)**
- **Password:** bcrypt-hashed passwords + JWT, role-based access (admin/customer). New password registrations must verify their email with an OTP before they can log in.
- **Email OTP (Nodemailer):** passwordless login for existing accounts, auto-registration for new emails, and forgot-password reset — 6-digit codes, SHA-256 hashed at rest, 10-minute expiry, 30-second resend cooldown, max 5 attempts. Delivery: any SMTP provider (`SMTP_*`) or Gmail (`GMAIL_USER` + `GMAIL_APP_PASSWORD`) from `server/.env`; with neither set, codes print in the server terminal (console mode) so demos work instantly.
- **Mobile OTP (MSG91):** passwordless SMS login — entering your number finds or creates your account. Set `MSG91_API_KEY` (+ optional sender/template IDs) in `server/.env` for real SMS; without it, mock mode prints the code in the server terminal.
- Server-side price/stock validation at checkout — prices are never trusted from the client

## Quick start

Prerequisites: Node.js 18+, Python 3.10+.

```bash
# 1. Install everything
npm run install-all

# 2. Run ALL services in ONE terminal / ONE command (logs prefixed api|ml|web, Ctrl+C stops all):
npm run dev
#    …or on Windows simply double-click start-all.bat

# Manual (separate terminals) also works:
npm run server     # API on http://localhost:5000
npm run ml         # ML service on http://localhost:5001
npm run client     # Web app on http://localhost:5173
```

Open **http://localhost:5173**. Keep the terminal running — closing it stops the server.

> **"Failed to fetch" / OTP not working?** That means the API (port 5000) isn't
> running. The login modal now shows a red "Server not reachable" banner in
> that case. Fix: stop any old terminals, run `npm run dev:kill` if a port is
> stuck, then `npm run dev` and keep it open. Also re-run `npm run install-all`
> once after pulling updates so new packages (nodemailer, concurrently) install.
> In console/mail-mock mode, OTP codes appear in the `npm run dev` terminal
> (`[mail:console]` / `[sms:mock]` lines) — copy them into the modal.

### Demo accounts (seeded automatically)

| Role | Email | Password |
|---|---|---|
| Admin | `admin@shopsense.in` | `Admin123!` |
| Customer | `customer@shopsense.in` | `Customer123!` |

One-click demo-login buttons are on the login screen.

### Optional: enable real Stripe test payments

1. Copy `server/.env.example` to `server/.env` and set `STRIPE_SECRET_KEY=sk_test_…` (from your Stripe Dashboard test mode).
2. Optionally set `STRIPE_WEBHOOK_SECRET=whsec_…` and expose the server (`stripe listen --forward-to localhost:5000/api/webhooks/stripe`) so orders settle via webhook.
3. Restart the API. Checkout now redirects to Stripe — test card **4242 4242 4242 4242**, any future date/CVC.

### Databases

ShopSense has two interchangeable stores behind one interface (`server/src/store.js`):

- **Default (zero-config):** a seeded built-in database persisted to `server/data/db.json`. 16 products, both demo users, and 180 days of deterministic sales history are generated on first boot, so analytics/forecasting have real data immediately. Reset anytime with `npm run seed:reset`.
- **MongoDB:** set `MONGO_URI` in `server/.env` (Atlas or local `mongodb://localhost:27017/shopsense`). If the database is empty it is seeded with the same catalog/history; Mongoose models live in `server/src/models.js`. If Mongo is unreachable the API falls back to the built-in store and logs a warning.

## Architecture

```
React (Vite, :5173) ──► Express API (:5000) ──► MongoDB  (MONGO_URI set)
        ▲                      │              └─► Built-in seeded store (default)
        │                      ├──► Stripe Checkout + webhook (optional)
        └── fetch via Vite proxy                └──► Python ML service (:5001)
                                                       TF-IDF · cosine · regression
```

| Folder | What lives there |
|---|---|
| `client/` | React storefront + admin dashboard (no router — view-state routing) |
| `server/` | Express API: auth, products, cart/checkout, orders, analytics, Stripe webhook |
| `ml-service/` | Flask + scikit-learn: `/recommend/similar`, `/recommend/for-user`, `/forecast`, `/health` |

## API reference

| Method & path | Auth | Description |
|---|---|---|
| `GET /api/health` | – | API + Stripe/ML status |
| `GET /api/products?search=&category=&sort=&maxPrice=` | – | Filtered product list + categories |
| `GET /api/products/:id` | – | Single product |
| `POST /api/products` · `PUT` · `DELETE` | Admin | Product management |
| `POST /api/auth/register` · `/login` · `GET /me` | – / JWT | Password accounts (register emails a verification OTP) |
| `POST /api/auth/otp/email/request` · `/verify` | – | Email OTP: login / auto-register / reset (Nodemailer) |
| `POST /api/auth/reset-password` | Reset token | Set a new password after a verified reset OTP |
| `POST /api/auth/otp/mobile/request` · `/verify` | – | Mobile OTP login via MSG91 (mock SMS until key is set) |
| `GET /api/recommend/similar/:productId` | – | TF-IDF similar products |
| `GET /api/recommend/for-you` | Optional | Purchase-history recommendations |
| `POST /api/orders/checkout` | Optional | Creates order; returns Stripe URL or Demo-Pay confirmation |
| `GET /api/orders` · `GET /api/orders/:id` | JWT | Customer's orders (admin: `?all=1`) |
| `PUT /api/orders/:id/status` | Admin | Advance order status |
| `POST /api/webhooks/stripe` | Stripe signature | Settles paid orders |
| `GET /api/analytics/overview` | Admin | KPIs, revenue series, forecast, categories, top products |
| `GET /api/analytics/public` | – | Storefront stats strip |

## ML service

```bash
cd ml-service && python app.py        # or: bash run.sh
```
Endpoints accept the product catalog in the request body (the API forwards it), so the service stays stateless. Runs with pure-Python fallbacks if scikit-learn is missing.

## Verified behaviour

Smoke-tested end-to-end: catalog (16 products) → TF-IDF similar items for a product → personalised picks → admin login → analytics overview (≈790 orders in seeded history; forecast R² reported honestly) → customer checkout (Demo Pay, total recomputed server-side, stock decremented) → customer forbidden from analytics (403) → Vite production build succeeds.

## Suggested demo script (2 minutes)

1. Land on the home page — point at "Picked for you" and the hero stats.
2. Log in as the demo customer → picks change to match purchase history.
3. Open a product → "You may also like" from TF-IDF similarity.
4. Add to cart → free-shipping bar → checkout (Demo Pay, or Stripe with keys set).
5. Track the order in *My orders*.
6. Log in as admin → dashboard: revenue vs. 14-day forecast, category bars, update that order to *Shipped*, adjust a low-stock product.

## Roadmap ideas

Coupons & GST invoice PDFs ("smart billing"), image-based search, collaborative filtering once real user data exists, Redis caching, Docker compose, PWA offline cart sync.
