const express = require("express");
const cors = require("cors");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const config = require("./config");
const { getStore, DEMO_ACCOUNTS } = require("./store");
const rec = require("./recommender");
const mailer = require("./mailer");
const sms = require("./sms");
const otp = require("./otp");

const app = express();
let store;
let stripe = null;
try { if (config.stripeSecretKey) stripe = require("stripe")(config.stripeSecretKey); } catch (e) { console.error("Stripe init failed", e.message); }

app.use(cors({ origin: config.frontendUrl.split(",").map((s) => s.trim()) }));

/* Stripe webhook must receive the raw body — register before express.json() */
app.post("/api/webhooks/stripe", express.raw({ type: "application/json" }), async (req, res) => {
  if (!stripe || !config.stripeWebhookSecret) return res.status(400).json({ error: "Stripe webhook not configured" });
  let event;
  try { event = stripe.webhooks.constructEvent(req.body, req.headers["stripe-signature"], config.stripeWebhookSecret); }
  catch (e) { return res.status(400).json({ error: "Invalid signature: " + e.message }); }
  if (event.type === "checkout.session.completed") {
    const orderId = event.data.object.metadata?.orderId;
    if (orderId) await settleOrder(orderId, "stripe");
  }
  res.json({ received: true });
});

app.use(express.json({ limit: "1mb" }));

/* ---------- helpers ---------- */
const FREE_SHIPPING_OVER = 999, SHIPPING = 79;
const publicUser = (u) => ({ _id: u._id, name: u.name, email: u.email, phone: u.phone || null, emailVerified: u.emailVerified !== false, role: u.role });
const sign = (u) => jwt.sign({ id: u._id, role: u.role }, config.jwtSecret, { expiresIn: "7d" });
const asyncH = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

function auth(req, res, next) {
  const h = req.headers.authorization || "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : null;
  if (!token) return res.status(401).json({ error: "Please log in first" });
  try { req.user = jwt.verify(token, config.jwtSecret); next(); }
  catch { res.status(401).json({ error: "Session expired, please log in again" }); }
}
function optionalAuth(req, res, next) {
  const h = req.headers.authorization || "";
  if (h.startsWith("Bearer ")) { try { req.user = jwt.verify(h.slice(7), config.jwtSecret); } catch { /* guest */ } }
  next();
}
const requireAdmin = (req, res, next) => (req.user?.role === "admin" ? next() : res.status(403).json({ error: "Admin access only" }));

async function settleOrder(orderId, mode) {
  const order = await store.getOrder(orderId);
  if (!order || order.paymentStatus === "paid") return order;
  await store.updateOrder(orderId, { paymentStatus: "paid", paymentMode: mode, status: "Confirmed" });
  for (const it of order.items) {
    const p = await store.getProduct(it.productId);
    if (p) await store.updateProduct(p._id, { stock: Math.max(0, p.stock - it.qty), sold: (p.sold || 0) + it.qty });
  }
  return store.getOrder(orderId);
}

/* ---------- routes ---------- */
app.get("/api/health", asyncH(async (req, res) => {
  res.json({ ok: true, service: "ShopSense API", stripe: !!stripe, mlOnline: await rec.mlHealth(), mailMode: mailer.getMode(), smsMode: sms.isConfigured() ? "msg91" : "mock", time: new Date().toISOString() });
}));

app.get("/api/products", asyncH(async (req, res) => {
  let list = await store.listProducts();
  const { search = "", category = "All", sort = "featured", maxPrice } = req.query;
  if (category !== "All") list = list.filter((p) => p.category === category);
  if (search) {
    const q = search.toLowerCase();
    list = list.filter((p) => `${p.name} ${p.category} ${(p.tags || []).join(" ")}`.toLowerCase().includes(q));
  }
  if (maxPrice) list = list.filter((p) => p.price <= Number(maxPrice));
  const sorts = { priceLow: (a, b) => a.price - b.price, priceHigh: (a, b) => b.price - a.price, rating: (a, b) => b.rating - a.rating, popular: (a, b) => (b.sold || 0) - (a.sold || 0) };
  if (sorts[sort]) list.sort(sorts[sort]);
  res.json({ products: list, categories: ["All", ...new Set((await store.listProducts()).map((p) => p.category))] });
}));

app.get("/api/products/:id", asyncH(async (req, res) => {
  const p = await store.getProduct(req.params.id);
  if (!p) return res.status(404).json({ error: "Product not found" });
  res.json({ product: p });
}));

app.post("/api/products", auth, requireAdmin, asyncH(async (req, res) => {
  const { name, category, price } = req.body;
  if (!name || !category || !Number(price)) return res.status(400).json({ error: "Name, category and price are required" });
  const p = await store.createProduct({ description: "", mrp: Number(req.body.mrp || price), stock: Number(req.body.stock || 0), rating: 4.2, reviews: 0, tags: req.body.tags || [], image: req.body.image || "", badge: "", ...req.body, price: Number(price) });
  res.status(201).json({ product: p });
}));

app.put("/api/products/:id", auth, requireAdmin, asyncH(async (req, res) => {
  const p = await store.updateProduct(req.params.id, req.body);
  if (!p) return res.status(404).json({ error: "Product not found" });
  res.json({ product: p });
}));

app.delete("/api/products/:id", auth, requireAdmin, asyncH(async (req, res) => {
  await store.deleteProduct(req.params.id);
  res.json({ ok: true });
}));

/* Auth — password accounts with email verification, plus passwordless OTP.
   Registration creates an UNVERIFIED account and emails an OTP; the account
   only becomes login-able once that OTP is verified.                     */
app.post("/api/auth/register", asyncH(async (req, res) => {
  const { name, email, password } = req.body;
  if (!name || !email || !password || password.length < 6) return res.status(400).json({ error: "Name, email and a 6+ character password are required" });
  const existing = await store.findUserByEmail(email);
  if (existing && existing.emailVerified !== false) return res.status(409).json({ error: "An account with this email already exists — try logging in" });
  let u = existing;
  if (!u) u = await store.createUser({ name, email: email.toLowerCase(), passwordHash: bcrypt.hashSync(password, 10), phone: null, emailVerified: false, role: "customer" });
  else await store.updateUser(u._id, { name, passwordHash: bcrypt.hashSync(password, 10) });
  const code = otp.create("email", u.email, "register");
  const sent = await mailer.sendOtpEmail(u.email, code, name).catch(() => ({ delivered: false }));
  res.status(201).json({ needsVerification: true, email: u.email, mailMode: sent.mode, message: "OTP sent to your email — verify to activate your account" });
}));

app.post("/api/auth/login", asyncH(async (req, res) => {
  const { email, password } = req.body;
  const u = email ? await store.findUserByEmail(email) : null;
  if (!u || !u.passwordHash || !bcrypt.compareSync(password || "", u.passwordHash)) return res.status(401).json({ error: "Invalid email or password" });
  if (u.emailVerified === false) return res.status(403).json({ error: "Please verify your email with the OTP first", code: "EMAIL_NOT_VERIFIED", email: u.email });
  res.json({ token: sign(u), user: publicUser(u) });
}));

/* Email OTP: purpose "login" (existing account) · "register" (new account,
   auto-created on verify) · "reset" (password reset) */
app.post("/api/auth/otp/email/request", asyncH(async (req, res) => {
  const email = String(req.body.email || "").toLowerCase().trim();
  const purpose = req.body.purpose || "auto";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: "Enter a valid email address" });
  const u = await store.findUserByEmail(email);
  let mode = purpose;
  if (purpose === "auto") mode = u ? "login" : "register";
  if ((mode === "login" || mode === "reset") && !u) return res.status(404).json({ error: "No account found for this email" });
  if (mode === "register" && u && u.emailVerified !== false) return res.status(409).json({ error: "Account exists — use the Login OTP tab instead" });
  const code = otp.create("email", email, mode);
  const sent = await mailer.sendOtpEmail(email, code, req.body.name || u?.name || "");
  res.json({ ok: true, purpose: mode, mailMode: sent.mode, message: sent.delivered ? `OTP sent to ${email}` : "OTP generated (console mail mode — see server terminal)" });
}));

app.post("/api/auth/otp/email/verify", asyncH(async (req, res) => {
  const email = String(req.body.email || "").toLowerCase().trim();
  const purpose = req.body.purpose || "auto";
  const check = otp.verify("email", email, purpose, req.body.code);
  if (!check.ok) return res.status(400).json({ error: check.error });
  let u = await store.findUserByEmail(email);
  if (purpose === "reset") {
    if (!u) return res.status(404).json({ error: "Account not found" });
    const resetToken = jwt.sign({ id: u._id, purpose: "reset" }, config.jwtSecret, { expiresIn: "10m" });
    return res.json({ ok: true, resetToken, message: "OTP verified — set your new password" });
  }
  if (!u) {
    if (purpose !== "register") return res.status(404).json({ error: "Account not found" });
    const name = String(req.body.name || "").trim() || email.split("@")[0];
    u = await store.createUser({ name, email, passwordHash: bcrypt.hashSync(cryptoRandom(), 10), phone: null, emailVerified: true, role: "customer" });
  } else {
    u = await store.updateUser(u._id, { emailVerified: true });
  }
  res.json({ token: sign(u), user: publicUser(u) });
}));
const cryptoRandom = () => require("crypto").randomBytes(24).toString("hex");

app.post("/api/auth/reset-password", asyncH(async (req, res) => {
  const { resetToken, newPassword } = req.body;
  if (!newPassword || newPassword.length < 6) return res.status(400).json({ error: "New password must be 6+ characters" });
  let claims;
  try { claims = jwt.verify(resetToken, config.jwtSecret); } catch { return res.status(401).json({ error: "Reset session expired — request a new OTP" }); }
  if (claims.purpose !== "reset") return res.status(401).json({ error: "Invalid reset session" });
  const u = await store.getUser(claims.id);
  if (!u) return res.status(404).json({ error: "Account not found" });
  await store.updateUser(u._id, { passwordHash: bcrypt.hashSync(newPassword, 10), emailVerified: true });
  res.json({ ok: true, message: "Password updated — log in with your new password" });
}));

/* Mobile OTP via MSG91 (mock console mode until MSG91_API_KEY is set).
   Verification finds the account by phone or creates one — passwordless. */
app.post("/api/auth/otp/mobile/request", asyncH(async (req, res) => {
  const phone = sms.normalizePhone(req.body.phone);
  if (!phone) return res.status(400).json({ error: "Enter a valid mobile number (10 digits, or with country code)" });
  const code = otp.create("mobile", phone, "login");
  const sent = await sms.sendMobileOtp(phone, code);
  res.json({ ok: true, phone, smsMode: sent.mode, message: sent.delivered ? `OTP sent to +${phone}` : "OTP generated (mock SMS mode — see server terminal)" });
}));

app.post("/api/auth/otp/mobile/verify", asyncH(async (req, res) => {
  const phone = sms.normalizePhone(req.body.phone);
  if (!phone) return res.status(400).json({ error: "Enter a valid mobile number" });
  const check = otp.verify("mobile", phone, "login", req.body.code);
  if (!check.ok) return res.status(400).json({ error: check.error });
  let u = await store.findUserByPhone(phone);
  if (!u) {
    const name = String(req.body.name || "").trim() || "ShopSense User";
    u = await store.createUser({ name, email: `mobile-${phone}@shopsense.local`, passwordHash: bcrypt.hashSync(cryptoRandom(), 10), phone, emailVerified: false, role: "customer" });
  }
  res.json({ token: sign(u), user: publicUser(u) });
}));

app.get("/api/auth/me", auth, asyncH(async (req, res) => {
  const u = await store.getUser(req.user.id);
  if (!u) return res.status(404).json({ error: "User not found" });
  res.json({ user: publicUser(u) });
}));

app.get("/api/demo-accounts", (req, res) => res.json({ accounts: DEMO_ACCOUNTS }));

/* Recommendations */
app.get("/api/recommend/similar/:productId", asyncH(async (req, res) => {
  const products = await store.listProducts();
  const { items, engine } = await rec.recommendSimilar(products, req.params.productId, Number(req.query.limit || 4));
  res.json({ recommendations: items, engine });
}));

app.get("/api/recommend/for-you", optionalAuth, asyncH(async (req, res) => {
  const products = await store.listProducts();
  let purchasedIds = [];
  if (req.user) {
    const orders = await store.listOrders(req.user.id);
    purchasedIds = [...new Set(orders.flatMap((o) => o.items.map((i) => i.productId)))];
  }
  const { items, engine } = await rec.recommendForUser(products, purchasedIds, 4);
  res.json({ recommendations: items, engine, basedOnPurchases: purchasedIds.length });
}));

/* Orders + checkout */
app.post("/api/orders/checkout", optionalAuth, asyncH(async (req, res) => {
  const { items, customer = {} } = req.body;
  if (!Array.isArray(items) || !items.length) return res.status(400).json({ error: "Your cart is empty" });
  const products = await store.listProducts();
  const priced = [];
  for (const it of items) {
    const p = products.find((x) => x._id === it.productId);
    if (!p) return res.status(400).json({ error: "A product in your cart is no longer available" });
    if (p.stock < it.qty) return res.status(400).json({ error: `Only ${p.stock} left in stock for ${p.name}` });
    priced.push({ productId: p._id, name: p.name, category: p.category, price: p.price, qty: it.qty, image: p.image });
  }
  const subtotal = priced.reduce((s, i) => s + i.price * i.qty, 0);
  const shipping = subtotal >= FREE_SHIPPING_OVER ? 0 : SHIPPING;
  const order = await store.createOrder({
    userId: req.user?.id || null,
    customerName: customer.name || req.user?.name || "Guest",
    email: customer.email || "guest@shopsense.in",
    phone: customer.phone || "", address: customer.address || "",
    items: priced, subtotal, shipping, total: subtotal + shipping,
    status: "Pending payment", paymentStatus: "pending", paymentMode: stripe ? "stripe" : "demo",
  });

  if (stripe) {
    try {
      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        success_url: `${config.frontendUrl}/?checkout=success&order=${order._id}`,
        cancel_url: `${config.frontendUrl}/?checkout=cancelled`,
        customer_email: order.email.includes("@shopsense") ? undefined : order.email,
        metadata: { orderId: String(order._id) },
        line_items: priced.map((i) => ({ quantity: i.qty, price_data: { currency: "inr", unit_amount: Math.round(i.price * 100), product_data: { name: i.name } } })),
        ...(shipping ? { shipping_options: [{ shipping_rate_data: { type: "fixed_amount", fixed_amount: { amount: shipping * 100, currency: "inr" }, display_name: "Standard shipping" } }] } : {}),
      });
      await store.updateOrder(order._id, { stripeSessionId: session.id });
      return res.json({ mode: "stripe", url: session.url, orderId: order._id });
    } catch (e) {
      console.error("Stripe checkout failed, using demo pay:", e.message);
      const settled = await settleOrder(order._id, "demo");
      return res.json({ mode: "demo", order: settled, note: "Stripe was unavailable, so this order used Demo Pay." });
    }
  }
  const settled = await settleOrder(order._id, "demo");
  res.json({ mode: "demo", order: settled, note: "Demo Pay — add STRIPE_SECRET_KEY in server/.env to take real test payments." });
}));

app.get("/api/orders", auth, asyncH(async (req, res) => {
  const orders = req.user.role === "admin" && req.query.all === "1" ? await store.listOrders() : await store.listOrders(req.user.id);
  res.json({ orders });
}));

app.get("/api/orders/:id", auth, asyncH(async (req, res) => {
  const o = await store.getOrder(req.params.id);
  if (!o || (req.user.role !== "admin" && o.userId !== req.user.id)) return res.status(404).json({ error: "Order not found" });
  res.json({ order: o });
}));

app.put("/api/orders/:id/status", auth, requireAdmin, asyncH(async (req, res) => {
  const allowed = ["Confirmed", "Shipped", "Out for delivery", "Delivered", "Cancelled"];
  if (!allowed.includes(req.body.status)) return res.status(400).json({ error: "Invalid status" });
  const o = await store.updateOrder(req.params.id, { status: req.body.status });
  if (!o) return res.status(404).json({ error: "Order not found" });
  res.json({ order: o });
}));

/* Analytics */
function dailySeries(orders, days = 60) {
  const map = new Map();
  const today = new Date(); today.setHours(0, 0, 0, 0);
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(today.getTime() - i * 86400000);
    map.set(d.toISOString().slice(0, 10), { date: d.toISOString().slice(0, 10), revenue: 0, orders: 0 });
  }
  for (const o of orders) {
    if (o.paymentStatus !== "paid") continue;
    const key = String(o.createdAt).slice(0, 10);
    if (map.has(key)) { map.get(key).revenue += o.total; map.get(key).orders++; }
  }
  return [...map.values()];
}

app.get("/api/analytics/overview", auth, requireAdmin, asyncH(async (req, res) => {
  const [orders, products] = [await store.listOrders(), await store.listProducts()];
  const paid = orders.filter((o) => o.paymentStatus === "paid");
  const revenue = paid.reduce((s, o) => s + o.total, 0);
  const units = paid.flatMap((o) => o.items).reduce((s, i) => s + i.qty, 0);
  const byCategory = {}, byProduct = {};
  for (const o of paid) for (const it of o.items) {
    byCategory[it.category] = (byCategory[it.category] || 0) + it.price * it.qty;
    const cur = byProduct[it.productId] || { productId: it.productId, name: it.name, category: it.category, qty: 0, revenue: 0 };
    cur.qty += it.qty; cur.revenue += it.price * it.qty; byProduct[it.productId] = cur;
  }
  const daily = dailySeries(orders, 90);
  const fc = await rec.salesForecast(dailySeries(orders, 180).concat([]));
  res.json({
    kpis: {
      revenue, orders: paid.length, units, avgOrderValue: paid.length ? Math.round(revenue / paid.length) : 0,
      products: products.length, lowStock: products.filter((p) => p.stock < 20).length,
    },
    daily, forecast: fc.forecast, forecastEngine: fc.engine, forecastR2: fc.r2,
    byCategory: Object.entries(byCategory).map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value),
    topProducts: Object.values(byProduct).sort((a, b) => b.revenue - a.revenue).slice(0, 6),
    recentOrders: orders.slice(0, 8),
  });
}));

app.get("/api/analytics/public", asyncH(async (req, res) => {
  const products = await store.listProducts();
  const orders = await store.listOrders();
  const paid = orders.filter((o) => o.paymentStatus === "paid");
  res.json({
    products: products.length, orders: paid.length,
    avgRating: Number((products.reduce((s, p) => s + p.rating, 0) / Math.max(products.length, 1)).toFixed(1)),
    unitsSold: paid.flatMap((o) => o.items).reduce((s, i) => s + i.qty, 0),
    mlOnline: await rec.mlHealth(), stripeEnabled: !!stripe,
  });
}));

app.use((req, res) => res.status(404).json({ error: "Route not found" }));
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => { console.error(err); res.status(500).json({ error: err.message || "Server error" }); });

(async () => {
  mailer.init();
  console.log(`Mobile OTP: ${sms.isConfigured() ? "MSG91 live" : "mock mode (set MSG91_API_KEY in .env for real SMS)"}`);
  store = await getStore();
  app.listen(config.port, () => {
    console.log(`\nShopSense API running at http://localhost:${config.port}`);
    console.log(`Payments: ${stripe ? "Stripe (test mode)" : "Demo Pay (set STRIPE_SECRET_KEY to enable Stripe)"}`);
    console.log(`Demo logins — admin@shopsense.in / Admin123!  ·  customer@shopsense.in / Customer123!\n`);
  });
})();
