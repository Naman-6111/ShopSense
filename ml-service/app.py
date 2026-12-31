"""ShopSense ML service — Flask + scikit-learn.

Endpoints
  GET  /health
  POST /recommend/similar   {products, productId, limit}
  POST /recommend/for-user  {products, purchasedIds, limit}
  POST /forecast            {sales: [{date, revenue}], horizon}

Uses TF-IDF + cosine similarity for recommendations and a linear-regression
trend with weekly seasonality for sales forecasting. Falls back to pure-Python
math if scikit-learn is unavailable, so the service always starts.
"""

import math
from datetime import date, timedelta
from flask import Flask, request, jsonify

try:
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.metrics.pairwise import cosine_similarity
    from sklearn.linear_model import LinearRegression
    import numpy as np
    HAS_SKLEARN = True
except Exception:  # pragma: no cover
    HAS_SKLEARN = False

app = Flask(__name__)


def product_text(p):
    tags = " ".join(p.get("tags") or [])
    return f"{p.get('name','')} {p.get('category','')} {tags} {p.get('description','')}".lower()


def similar_scores(products, target_idx):
    """Cosine similarity of every product to the target, best first."""
    texts = [product_text(p) for p in products]
    if HAS_SKLEARN:
        vec = TfidfVectorizer(ngram_range=(1, 2), min_df=1)
        mat = vec.fit_transform(texts)
        sims = cosine_similarity(mat[target_idx], mat)[0]
        return [float(s) for s in sims]
    # pure-python TF cosine fallback
    def vec(text):
        counts = {}
        for w in text.split():
            counts[w] = counts.get(w, 0) + 1
        return counts
    tv = vec(texts[target_idx])
    tn = math.sqrt(sum(v * v for v in tv.values())) or 1
    out = []
    for t in texts:
        v = vec(t)
        vn = math.sqrt(sum(x * x for x in v.values())) or 1
        out.append(sum(tv[k] * v.get(k, 0) for k in tv) / (tn * vn))
    return out


@app.get("/health")
def health():
    return jsonify(ok=True, service="ShopSense ML", sklearn=HAS_SKLEARN)


@app.post("/recommend/similar")
def recommend_similar():
    data = request.get_json(force=True)
    products, pid = data.get("products", []), data.get("productId")
    limit = int(data.get("limit", 4))
    idx = next((i for i, p in enumerate(products) if p.get("_id") == pid), None)
    if idx is None:
        return jsonify(recommendations=[]), 404
    scores = similar_scores(products, idx)
    ranked = sorted(
        ((round(float(s) + (0.15 if products[i].get("category") == products[idx].get("category") else 0), 4), products[i].get("_id"))
         for i, s in enumerate(scores) if i != idx),
        reverse=True,
    )[:limit]
    return jsonify(recommendations=[{"_id": pid_, "score": s} for s, pid_ in ranked], engine="tfidf-cosine")


@app.post("/recommend/for-user")
def recommend_for_user():
    data = request.get_json(force=True)
    products = data.get("products", [])
    purchased = set(data.get("purchasedIds") or [])
    limit = int(data.get("limit", 4))
    if not purchased:
        ranked = sorted(products, key=lambda p: -(p.get("sold") or 0))[:limit]
        return jsonify(recommendations=[{"_id": p["_id"], "score": p.get("sold", 0)} for p in ranked], engine="popularity")
    # average similarity to everything the user bought + a popularity prior
    purchased_idx = [i for i, p in enumerate(products) if p.get("_id") in purchased]
    scores = [0.0] * len(products)
    for idx in purchased_idx:
        sims = similar_scores(products, idx)
        for i, s in enumerate(sims):
            scores[i] += float(s)
    ranked = []
    for i, p in enumerate(products):
        if p.get("_id") in purchased:
            continue
        score = scores[i] / max(len(purchased_idx), 1) + math.log10((p.get("sold") or 0) + 1) / 25
        ranked.append((round(score, 4), p.get("_id")))
    ranked.sort(reverse=True)
    return jsonify(recommendations=[{"_id": pid, "score": s} for s, pid in ranked[:limit]], engine="purchase-profile")


def _parse_date(s):
    try:
        return date.fromisoformat(str(s)[:10])
    except Exception:
        return date.today()


@app.post("/forecast")
def forecast():
    data = request.get_json(force=True)
    sales = data.get("sales") or []
    horizon = int(data.get("horizon", 14))
    if len(sales) < 3:
        return jsonify(forecast=[], r2=None)
    ys = [float(s.get("revenue") or 0) for s in sales]
    last = _parse_date(sales[-1].get("date"))
    # weekly seasonality factors learned from the supplied series
    dow_sum, dow_n = {}, {}
    for s, y in zip(sales, ys):
        d = _parse_date(s.get("date")).weekday()
        dow_sum[d] = dow_sum.get(d, 0) + y
        dow_n[d] = dow_n.get(d, 0) + 1
    mean_y = sum(ys) / len(ys) or 1
    seasonal = {d: (dow_sum[d] / dow_n[d]) / mean_y for d in dow_n}

    # 7-day rolling mean removes day-to-day noise so the trend fit is meaningful
    smoothed = []
    for i in range(len(ys)):
        window = ys[max(0, i - 6): i + 1]
        smoothed.append(sum(window) / len(window))
    mean_s = sum(smoothed) / len(smoothed)

    r2 = None
    if HAS_SKLEARN:
        x = np.arange(len(smoothed)).reshape(-1, 1)
        model = LinearRegression().fit(x, np.array(smoothed))
        r2 = round(float(model.score(x, np.array(smoothed))), 3)
        future_x = np.arange(len(smoothed), len(smoothed) + horizon).reshape(-1, 1)
        preds = model.predict(future_x)
    else:
        n = len(smoothed)
        mx = (n - 1) / 2
        slope = sum((i - mx) * (y - mean_s) for i, y in enumerate(smoothed)) / max(sum((i - mx) ** 2 for i in range(n)), 1)
        preds = [mean_s + slope * (n + h - mx) for h in range(horizon)]

    out = []
    for h in range(horizon):
        d = last + timedelta(days=h + 1)
        factor = seasonal.get(d.weekday(), 1.0)
        # deseasonalise-then-reseasonalise keeps the trend level sensible
        base = float(preds[h])
        out.append({"date": d.isoformat(), "revenue": max(0, round(base * (0.65 + 0.35 * factor)))})
    return jsonify(forecast=out, r2=r2, engine="sklearn" if HAS_SKLEARN else "pure-python")


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5001, debug=False)
