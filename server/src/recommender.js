// Recommendation client: tries the Python ML service first, falls back to a
// built-in Node.js similarity scorer so the storefront never breaks.

const config = require("./config");

async function callMl(pathname, payload) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 2500);
  try {
    const res = await fetch(config.mlServiceUrl + pathname, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });
    if (!res.ok) throw new Error("ml " + res.status);
    return await res.json();
  } finally { clearTimeout(timer); }
}

const tokens = (p) => {
  const text = `${p.name} ${p.category} ${(p.tags || []).join(" ")} ${p.description || ""}`.toLowerCase();
  return new Map(text.split(/[^a-z0-9]+/).filter((w) => w.length > 2).map((w) => [w, (text.match(new RegExp(w, "g")) || []).length]));
};

function cosine(a, b) {
  let dot = 0, na = 0, nb = 0;
  for (const [k, v] of a) { na += v * v; dot += v * (b.get(k) || 0); }
  for (const v of b.values()) nb += v * v;
  return na && nb ? dot / (Math.sqrt(na) * Math.sqrt(nb)) : 0;
}

function fallbackSimilar(products, productId, limit = 4) {
  const target = products.find((p) => p._id === productId);
  if (!target) return [];
  const t = tokens(target);
  return products
    .filter((p) => p._id !== productId)
    .map((p) => ({ p, score: cosine(t, tokens(p)) + (p.category === target.category ? 0.15 : 0) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ p, score }) => ({ ...p, score: Number(score.toFixed(3)) }));
}

function fallbackForUser(products, purchasedIds = [], limit = 4) {
  const purchased = products.filter((p) => purchasedIds.includes(p._id));
  if (!purchased.length) {
    return [...products].sort((a, b) => (b.sold || 0) - (a.sold || 0)).slice(0, limit).map((p) => ({ ...p, score: p.sold || 0 }));
  }
  const profile = new Map();
  purchased.forEach((p) => tokens(p).forEach((v, k) => profile.set(k, (profile.get(k) || 0) + v)));
  return products
    .filter((p) => !purchasedIds.includes(p._id))
    .map((p) => ({ p, score: cosine(profile, tokens(p)) * 100 + Math.log10((p.sold || 0) + 1) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ p, score }) => ({ ...p, score: Number(score.toFixed(2)) }));
}

async function recommendSimilar(products, productId, limit = 4) {
  try {
    const out = await callMl("/recommend/similar", { products, productId, limit });
    const byId = Object.fromEntries(products.map((p) => [p._id, p]));
    const items = (out.recommendations || []).map((r) => ({ ...byId[r._id], score: r.score })).filter((p) => p._id);
    if (items.length) return { items, engine: "Python ML · TF-IDF cosine similarity" };
    throw new Error("empty");
  } catch { return { items: fallbackSimilar(products, productId, limit), engine: "Built-in smart picks (start the ML service for TF-IDF)" }; }
}

async function recommendForUser(products, purchasedIds, limit = 4) {
  try {
    const out = await callMl("/recommend/for-user", { products, purchasedIds, limit });
    const byId = Object.fromEntries(products.map((p) => [p._id, p]));
    const items = (out.recommendations || []).map((r) => ({ ...byId[r._id], score: r.score })).filter((p) => p._id);
    if (items.length) return { items, engine: "Python ML · purchase-history profile" };
    throw new Error("empty");
  } catch { return { items: fallbackForUser(products, purchasedIds, limit), engine: "Built-in smart picks (start the ML service for TF-IDF)" }; }
}

function fallbackForecast(daily, horizon = 14) {
  const ys = daily.map((d) => d.revenue);
  const n = ys.length;
  const meanX = (n - 1) / 2, meanY = ys.reduce((a, b) => a + b, 0) / Math.max(n, 1);
  let num = 0, den = 0;
  ys.forEach((y, x) => { num += (x - meanX) * (y - meanY); den += (x - meanX) ** 2; });
  const slope = den ? num / den : 0;
  const lastDate = daily.length ? new Date(daily[daily.length - 1].date) : new Date();
  const forecast = [];
  for (let h = 1; h <= horizon; h++) {
    const d = new Date(lastDate.getTime() + h * 86400000);
    const dow = d.getDay();
    const seasonal = dow === 0 || dow === 6 ? 1.35 : dow === 5 ? 1.15 : 1;
    forecast.push({ date: d.toISOString().slice(0, 10), revenue: Math.max(0, Math.round((meanY + slope * (n - 1 + h - meanX)) * seasonal)) });
  }
  return { forecast, engine: "Built-in trend forecaster (start the ML service for scikit-learn)", r2: null };
}

async function salesForecast(daily) {
  try {
    const out = await callMl("/forecast", { sales: daily, horizon: 14 });
    if (out.forecast?.length) return { forecast: out.forecast, engine: "Python ML · scikit-learn linear regression + weekly seasonality", r2: out.r2 ?? null };
    throw new Error("empty");
  } catch { return fallbackForecast(daily); }
}

async function mlHealth() {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 1500);
    const res = await fetch(config.mlServiceUrl + "/health", { signal: ctrl.signal });
    clearTimeout(t);
    return res.ok;
  } catch { return false; }
}

module.exports = { recommendSimilar, recommendForUser, salesForecast, mlHealth };
