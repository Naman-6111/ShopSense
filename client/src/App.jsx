import { useEffect, useMemo, useState } from "react";
import { api, inr, getToken, setToken, getStoredUser, setStoredUser, FREE_SHIPPING_OVER, SHIPPING } from "./api.js";

const loadCart = () => { try { return JSON.parse(localStorage.getItem("shopsense_cart")) || []; } catch { return [] }; };
const saveCart = (c) => localStorage.setItem("shopsense_cart", JSON.stringify(c));
const ORDER_STEPS = ["Confirmed", "Shipped", "Out for delivery", "Delivered"];

const Icon = ({ d, size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);
const IcCart = (p) => <Icon {...p} d="M6 7h15l-1.5 9H7L5 3H2M9 21a1 1 0 1 0 0-2 1 1 0 0 0 0 2Zm12 0a1 1 0 1 0 0-2 1 1 0 0 0 0 2Z" />;
const IcSearch = (p) => <Icon {...p} d="m21 21-4.3-4.3M11 19a8 8 0 1 1 0-16 8 8 0 0 1 0 16Z" />;
const IcUser = (p) => <Icon {...p} d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z" />;
const IcChart = (p) => <Icon {...p} d="M3 3v18h18M8 17V9m5 8V5m5 12v-6" />;
const IcBox = (p) => <Icon {...p} d="M21 8 12 3 3 8v8l9 5 9-5V8ZM3 8l9 5 9-5M12 13v8" />;

export default function App() {
  const [view, setView] = useState("home");
  const [products, setProducts] = useState([]);
  const [categories, setCategories] = useState(["All"]);
  const [stats, setStats] = useState(null);
  const [cart, setCart] = useState(loadCart);
  const [user, setUser] = useState(getStoredUser());
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [sort, setSort] = useState("featured");
  const [selected, setSelected] = useState(null);
  const [similar, setSimilar] = useState([]);
  const [forYou, setForYou] = useState([]);
  const [recEngine, setRecEngine] = useState("");
  const [authOpen, setAuthOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const [loading, setLoading] = useState(true);
  const [orders, setOrders] = useState([]);
  const [checkoutForm, setCheckoutForm] = useState({ name: "", email: "", phone: "", address: "" });

  const notify = (msg) => { setToast(msg); setTimeout(() => setToast(null), 3400); };

  async function loadProducts() {
    try {
      const data = await api(`/api/products?sort=${sort}`);
      setProducts(data.products); setCategories(data.categories);
    } catch (e) { notify("Could not load products — is the server running on port 5000?"); }
    setLoading(false);
  }
  async function loadStats() { try { setStats(await api("/api/analytics/public")); } catch { /* silent */ } }
  async function loadForYou() {
    try { const d = await api("/api/recommend/for-you", { auth: true }); setForYou(d.recommendations); setRecEngine(d.engine); } catch { /* silent */ }
  }

  useEffect(() => { loadProducts(); loadStats(); loadForYou(); }, [sort]);
  useEffect(() => { saveCart(cart); }, [cart]);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    if (q.get("checkout") === "success") { notify("Payment successful — your order is confirmed."); setView("orders"); loadOrders(); window.history.replaceState({}, "", "/"); }
    if (q.get("checkout") === "cancelled") { notify("Checkout cancelled. Your cart is still saved."); window.history.replaceState({}, "", "/"); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function loadOrders() {
    try { const d = await api("/api/orders", { auth: true }); setOrders(d.orders); } catch (e) { notify(e.message); }
  }
  useEffect(() => { if (view === "orders" && user) loadOrders(); if (view === "orders" && !user) setAuthOpen(true); }, [view]); // eslint-disable-line

  const visible = useMemo(() => {
    let list = products;
    if (category !== "All") list = list.filter((p) => p.category === category);
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter((p) => `${p.name} ${p.category} ${(p.tags || []).join(" ")}`.toLowerCase().includes(q));
    }
    return list;
  }, [products, category, search]);

  const cartDetailed = cart.map((c) => ({ ...c, product: products.find((p) => p._id === c.productId) })).filter((c) => c.product);
  const subtotal = cartDetailed.reduce((s, c) => s + c.product.price * c.qty, 0);
  const shipping = subtotal === 0 || subtotal >= FREE_SHIPPING_OVER ? 0 : SHIPPING;
  const cartCount = cart.reduce((s, c) => s + c.qty, 0);

  function addToCart(p, qty = 1) {
    setCart((prev) => {
      const ex = prev.find((c) => c.productId === p._id);
      if (ex) return prev.map((c) => (c.productId === p._id ? { ...c, qty: Math.min(c.qty + qty, p.stock) } : c));
      return [...prev, { productId: p._id, qty }];
    });
    notify(`${p.name} added to cart`);
  }
  function setQty(id, qty) {
    setCart((prev) => qty <= 0 ? prev.filter((c) => c.productId !== id) : prev.map((c) => (c.productId === id ? { ...c, qty } : c)));
  }

  async function openProduct(p) {
    setSelected(p); setView("detail"); setSimilar([]);
    window.scrollTo({ top: 0 });
    try { const d = await api(`/api/recommend/similar/${p._id}`); setSimilar(d.recommendations); } catch { /* silent */ }
  }

  function onAuth(userData, token) {
    setToken(token); setStoredUser(userData); setUser(userData); setAuthOpen(false);
    notify(`Welcome, ${userData.name.split(" ")[0]}${userData.role === "admin" ? " — admin access unlocked" : ""}`);
    loadForYou();
    if (userData.role === "admin") setView("dashboard");
  }
  function logout() { setToken(null); setStoredUser(null); setUser(null); setOrders([]); setView("home"); notify("Logged out"); }

  async function placeOrder(e) {
    e.preventDefault();
    try {
      const d = await api("/api/orders/checkout", {
        method: "POST", auth: true,
        body: { items: cart, customer: { ...checkoutForm, name: checkoutForm.name || user?.name, email: checkoutForm.email || user?.email } },
      });
      if (d.mode === "stripe" && d.url) { window.location.href = d.url; return; }
      setCart([]); setView("orders");
      notify(d.note || "Order placed successfully");
      loadProducts(); loadOrders();
    } catch (err) { notify(err.message); }
  }

  const go = (v) => { setView(v); window.scrollTo({ top: 0 }); if (v === "dashboard") loadForYou(); };

  return (
    <>
      <div className="topbar"><div className="wrap">
        <span>Free shipping on orders over {inr(FREE_SHIPPING_OVER)}</span>
        <span>{stats?.stripeEnabled ? "Secure checkout by Stripe" : "Demo Pay active — add Stripe keys in server/.env"} {stats?.mlOnline ? "· AI recommendations online" : ""}</span>
      </div></div>

      <header className="site"><div className="wrap">
        <button className="logo" onClick={() => go("home")}>Shop<span>Sense</span></button>
        <nav className="main">
          <button className={view === "home" ? "active" : ""} onClick={() => go("home")}>Home</button>
          <button className={["shop", "detail"].includes(view) ? "active" : ""} onClick={() => go("shop")}>Shop</button>
          <button className={view === "orders" ? "active" : ""} onClick={() => go("orders")}>My orders</button>
          <button className={view === "dashboard" ? "active" : ""} onClick={() => go("dashboard")}>Analytics</button>
        </nav>
        <div className="header-actions">
          <label className="searchbox"><IcSearch size={17} />
            <input value={search} onChange={(e) => { setSearch(e.target.value); if (view !== "shop") setView("shop"); }} placeholder="Search products…" aria-label="Search products" />
          </label>
          <button className="iconbtn" onClick={() => go("cart")} aria-label="Cart"><IcCart />{cartCount > 0 && <span className="cart-count">{cartCount}</span>}</button>
          {user ? (
            <span className="userchip"><span className="avatar">{user.name.split(" ").map((w) => w[0]).slice(0, 2).join("")}</span>{user.name.split(" ")[0]}
              <button onClick={logout} style={{ fontWeight: 700, color: "var(--accent)", fontSize: 13 }}>Log out</button></span>
          ) : (
            <button className="btn btn-dark btn-sm" onClick={() => setAuthOpen(true)}><IcUser size={16} /> Log in</button>
          )}
        </div>
      </div></header>

      <main className="wrap">
        {view === "home" && (
          <>
            <section className="hero"><div className="hero-grid">
              <div>
                <h1>Everything you love, <em>recommended</em> for you.</h1>
                <p className="lede">ShopSense learns from what you love and what the store sells — surfacing picks that fit your taste, with secure Stripe checkout and honest sales analytics behind the scenes.</p>
                <div className="hero-cta">
                  <button className="btn btn-accent" onClick={() => go("shop")}>Start shopping</button>
                  <button className="btn btn-ghost" onClick={() => go("dashboard")}><IcChart size={17} /> See the analytics</button>
                </div>
                <div className="hero-stats">
                  <div><b>{products.length || "—"}</b><span>Curated products</span></div>
                  <div><b>{stats ? stats.unitsSold.toLocaleString("en-IN") : "—"}</b><span>Orders delivered</span></div>
                  <div><b>{stats ? stats.avgRating + " / 5" : "—"}</b><span>Average rating</span></div>
                  <div><b>{stats?.mlOnline ? "Live" : "Built-in"}</b><span>ML recommendations</span></div>
                </div>
              </div>
              {products[1] && (
                <div className="hero-card">
                  <img src={products[1].image} alt={products[1].name} />
                  <div className="body">
                    <div className="cat" style={{ color: "var(--accent)", fontWeight: 800, fontSize: 12.5, textTransform: "uppercase" }}>{products[1].badge || products[1].category}</div>
                    <h3 style={{ margin: "6px 0" }}>{products[1].name}</h3>
                    <span className="price">{inr(products[1].price)}<s>{inr(products[1].mrp)}</s></span>
                    <button className="btn btn-dark btn-sm" style={{ float: "right" }} onClick={() => addToCart(products[1])}>Add to cart</button>
                  </div>
                </div>
              )}
            </div></section>

            {forYou.length > 0 && (
              <section className="block">
                <div className="section-head">
                  <div><h2>Picked for you</h2><p>{user ? `Based on ${user.name.split(" ")[0]}'s purchase history` : "Trending with ShopSense shoppers right now"}</p></div>
                  <span className="engine-tag">{recEngine || "Smart recommendations"}</span>
                </div>
                <div className="grid" style={{ paddingBottom: 8 }}>{forYou.map((p) => <ProductCard key={p._id} p={p} onOpen={openProduct} onAdd={addToCart} />)}</div>
              </section>
            )}

            <section className="block">
              <div className="section-head"><div><h2>Bestsellers</h2><p>The products shoppers keep coming back for</p></div>
                <button className="btn btn-light btn-sm" onClick={() => go("shop")}>Browse all products</button></div>
              <div className="grid" style={{ paddingBottom: 8 }}>
                {[...products].sort((a, b) => b.sold - a.sold).slice(0, 4).map((p) => <ProductCard key={p._id} p={p} onOpen={openProduct} onAdd={addToCart} />)}
              </div>
            </section>
          </>
        )}

        {view === "shop" && (
          <>
            <div className="page-head"><h1>Shop all products</h1><p>{visible.length} product{visible.length !== 1 ? "s" : ""} {category !== "All" ? `in ${category}` : ""} {search && `matching “${search}”`}</p></div>
            <div className="filters" style={{ margin: "22px 0 26px" }}>
              {categories.map((c) => <button key={c} className={`chip ${category === c ? "active" : ""}`} onClick={() => setCategory(c)}>{c}</button>)}
              <select className="select" value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Sort products" style={{ marginLeft: "auto" }}>
                <option value="featured">Sort: Featured</option><option value="popular">Most popular</option>
                <option value="priceLow">Price: low to high</option><option value="priceHigh">Price: high to low</option><option value="rating">Top rated</option>
              </select>
            </div>
            {loading ? <div className="empty"><h3>Loading products…</h3></div>
              : visible.length === 0 ? <div className="empty"><h3>Nothing matches that search</h3><p>Try a different word, or browse a category above.</p></div>
              : <div className="grid">{visible.map((p) => <ProductCard key={p._id} p={p} onOpen={openProduct} onAdd={addToCart} />)}</div>}
          </>
        )}

        {view === "detail" && selected && (
          <ProductDetail p={selected} similar={similar} onAdd={addToCart} onOpen={openProduct} onBack={() => go("shop")} />
        )}

        {view === "cart" && (
          <>
            <div className="page-head"><h1>Your cart</h1><p>{cartCount} item{cartCount !== 1 ? "s" : ""}</p></div>
            {cartDetailed.length === 0 ? (
              <div className="empty"><h3>Your cart is empty</h3><p>Add something you will love.</p><br />
                <button className="btn btn-accent" onClick={() => go("shop")}>Browse products</button></div>
            ) : (
              <div className="twocol">
                <div className="panel">
                  {cartDetailed.map(({ product: p, qty }) => (
                    <div className="cartline" key={p._id}>
                      <img src={p.image} alt={p.name} />
                      <div style={{ flex: 1 }}><h4>{p.name}</h4><div className="price">{inr(p.price)}</div>
                        <button className="remove" onClick={() => setQty(p._id, 0)}>Remove</button></div>
                      <QtyCtl qty={qty} max={p.stock} onChange={(q) => setQty(p._id, q)} />
                      <b style={{ minWidth: 80, textAlign: "right" }}>{inr(p.price * qty)}</b>
                    </div>
                  ))}
                </div>
                <div className="panel">
                  <h3>Order summary</h3>
                  <div style={{ fontSize: 14, fontWeight: 600 }}>{subtotal >= FREE_SHIPPING_OVER ? "You have free shipping" : `Add ${inr(FREE_SHIPPING_OVER - subtotal)} more for free shipping`}</div>
                  <div className="shipbar"><i style={{ width: `${Math.min(100, (subtotal / FREE_SHIPPING_OVER) * 100)}%` }} /></div>
                  <div className="summary-row"><span>Subtotal</span><span>{inr(subtotal)}</span></div>
                  <div className="summary-row"><span>Shipping</span><span>{shipping === 0 ? "Free" : inr(shipping)}</span></div>
                  <div className="summary-row total"><span>Total</span><span>{inr(subtotal + shipping)}</span></div>
                  <button className="btn btn-accent" style={{ width: "100%", marginTop: 18 }} onClick={() => go("checkout")}>Proceed to checkout</button>
                  <button className="btn btn-light" style={{ width: "100%", marginTop: 10 }} onClick={() => go("shop")}>Continue shopping</button>
                </div>
              </div>
            )}
          </>
        )}

        {view === "checkout" && (
          <>
            <div className="page-head"><h1>Checkout</h1><p>Almost yours — {cartCount} item{cartCount !== 1 ? "s" : ""}, total {inr(subtotal + shipping)}</p></div>
            <form className="twocol" onSubmit={placeOrder}>
              <div className="panel">
                <h3>Delivery details</h3>
                <div className="field"><label>Full name</label><input required value={checkoutForm.name} onChange={(e) => setCheckoutForm({ ...checkoutForm, name: e.target.value })} placeholder={user?.name || "Your name"} /></div>
                <div className="field"><label>Email</label><input required type="email" value={checkoutForm.email} onChange={(e) => setCheckoutForm({ ...checkoutForm, email: e.target.value })} placeholder={user?.email || "you@example.com"} /></div>
                <div className="field"><label>Phone</label><input value={checkoutForm.phone} onChange={(e) => setCheckoutForm({ ...checkoutForm, phone: e.target.value })} placeholder="+91 …" /></div>
                <div className="field"><label>Delivery address</label><textarea required rows={3} value={checkoutForm.address} onChange={(e) => setCheckoutForm({ ...checkoutForm, address: e.target.value })} placeholder="House no, street, city, PIN" /></div>
              </div>
              <div className="panel">
                <h3>Payment</h3>
                <div className="paynote">{stats?.stripeEnabled
                  ? <><b>Secure payment by Stripe.</b> You will be redirected to Stripe's test checkout — use card 4242 4242 4242 4242, any future date and CVC.</>
                  : <><b>Demo Pay is active.</b> No real card is charged. Add STRIPE_SECRET_KEY to server/.env and restart to enable real Stripe test payments.</>}</div>
                {cartDetailed.map(({ product: p, qty }) => (
                  <div className="summary-row" key={p._id}><span>{p.name} × {qty}</span><span>{inr(p.price * qty)}</span></div>
                ))}
                <div className="summary-row"><span>Shipping</span><span>{shipping === 0 ? "Free" : inr(shipping)}</span></div>
                <div className="summary-row total"><span>Total</span><span>{inr(subtotal + shipping)}</span></div>
                <button className="btn btn-accent" style={{ width: "100%", marginTop: 18 }} disabled={cartDetailed.length === 0}>
                  {stats?.stripeEnabled ? "Pay securely with Stripe" : "Place order (Demo Pay)"}
                </button>
                {!user && <p style={{ fontSize: 13, color: "var(--muted)", marginTop: 12, textAlign: "center" }}>You can check out as a guest, or <button type="button" onClick={() => setAuthOpen(true)} style={{ color: "var(--accent)", fontWeight: 700 }}>log in</button> to track this order.</p>}
              </div>
            </form>
          </>
        )}

        {view === "orders" && user && (
          <>
            <div className="page-head"><h1>My orders</h1><p>{orders.length} order{orders.length !== 1 ? "s" : ""} for {user.email}</p></div>
            <div style={{ padding: "26px 0 50px" }}>
              {orders.length === 0 ? <div className="empty"><h3>No orders yet</h3><p>When you place an order, its live status will appear here.</p></div>
                : orders.map((o) => <OrderCard key={o._id} o={o} />)}
            </div>
          </>
        )}

        {view === "dashboard" && (
          <Dashboard user={user} onLogin={() => setAuthOpen(true)} notify={notify} reloadProducts={loadProducts} />
        )}
      </main>

      <footer className="site"><div className="wrap cols">
        <div><div className="logo">Shop<span>Sense</span></div>
          <p style={{ marginTop: 10, maxWidth: "38ch" }}>An AI-powered MERN e-commerce platform with Stripe checkout, ML recommendations and sales analytics.</p></div>
        <div><h4>Shop</h4><ul><li><button onClick={() => go("shop")}>All products</button></li><li><button onClick={() => go("cart")}>Cart</button></li><li><button onClick={() => go("orders")}>Track order</button></li></ul></div>
        <div><h4>Store</h4><ul><li><button onClick={() => go("dashboard")}>Analytics dashboard</button></li><li>Admin demo login inside</li></ul></div>
        <div><h4>Built with</h4><ul><li>MongoDB · Express · React · Node</li><li>Stripe API</li><li>Python · scikit-learn</li></ul></div>
      </div></footer>

      {authOpen && <AuthModal onClose={() => setAuthOpen(false)} onAuth={onAuth} notify={notify} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}

function ProductCard({ p, onOpen, onAdd }) {
  const off = p.mrp > p.price ? Math.round((1 - p.price / p.mrp) * 100) : 0;
  return (
    <article className="card">
      <div className="media" onClick={() => onOpen(p)}>
        <img src={p.image} alt={p.name} loading="lazy" />
        {p.badge && <span className="badge">{p.badge}</span>}
      </div>
      <div className="body">
        <div className="cat">{p.category}</div>
        <h3 onClick={() => onOpen(p)}>{p.name}</h3>
        <div className="stars">{"★".repeat(Math.round(p.rating))}<span>{p.rating} ({p.reviews?.toLocaleString("en-IN")} reviews)</span></div>
        <span className={p.stock < 20 ? "stock-low" : "stock-ok"}>{p.stock === 0 ? "Out of stock" : p.stock < 20 ? `Only ${p.stock} left` : "In stock"}</span>
        <div className="row">
          <span className="price">{inr(p.price)}<s>{inr(p.mrp)}</s>{off > 0 && <span className="off">{off}% off</span>}</span>
          <button className="btn btn-dark btn-sm" disabled={p.stock === 0} onClick={() => onAdd(p)}>Add</button>
        </div>
      </div>
    </article>
  );
}

function QtyCtl({ qty, max, onChange }) {
  return (
    <span className="qtyctl">
      <button type="button" onClick={() => onChange(qty - 1)} aria-label="Decrease quantity">−</button>
      <b>{qty}</b>
      <button type="button" onClick={() => qty < max && onChange(qty + 1)} aria-label="Increase quantity">+</button>
    </span>
  );
}

function ProductDetail({ p, similar, onAdd, onOpen, onBack }) {
  const [qty, setQty] = useState(1);
  const off = p.mrp > p.price ? Math.round((1 - p.price / p.mrp) * 100) : 0;
  return (
    <>
      <div className="detail">
        <img className="main" src={p.image} alt={p.name} />
        <div>
          <button onClick={onBack} style={{ fontWeight: 700, color: "var(--muted)", marginBottom: 14 }}>← Back to shop</button>
          <div className="cat" style={{ color: "var(--accent)", fontWeight: 800, fontSize: 13, textTransform: "uppercase" }}>{p.category}</div>
          <h1>{p.name}</h1>
          <div className="stars" style={{ marginTop: 10 }}>{"★".repeat(Math.round(p.rating))}<span>{p.rating} · {p.reviews?.toLocaleString("en-IN")} reviews · {p.sold?.toLocaleString("en-IN")} sold</span></div>
          <p className="desc">{p.description}</p>
          <div className="tagrow">{(p.tags || []).map((t) => <span className="tag" key={t}>{t}</span>)}</div>
          <div style={{ fontSize: 30 }} className="price">{inr(p.price)}<s>{inr(p.mrp)}</s>{off > 0 && <span className="off" style={{ fontSize: 16 }}>{off}% off</span>}</div>
          <div style={{ display: "flex", gap: 14, alignItems: "center", marginTop: 22, flexWrap: "wrap" }}>
            <QtyCtl qty={qty} max={p.stock} onChange={setQty} />
            <button className="btn btn-accent" disabled={p.stock === 0} onClick={() => onAdd(p, qty)}>{p.stock === 0 ? "Out of stock" : "Add to cart"}</button>
          </div>
          <div className="perks">
            <div className="perk"><b>Free shipping</b>On orders over {inr(FREE_SHIPPING_OVER)}</div>
            <div className="perk"><b>Easy returns</b>7-day no-questions returns</div>
            <div className="perk"><b>Secure payment</b>Stripe test checkout</div>
          </div>
        </div>
      </div>
      {similar.length > 0 && (
        <section className="block">
          <div className="section-head"><div><h2>You may also like</h2><p>Similar products from the recommendation engine</p></div>
            <span className="engine-tag">AI pick · similarity matched</span></div>
          <div className="grid" style={{ paddingBottom: 30 }}>{similar.map((s) => <ProductCard key={s._id} p={s} onOpen={onOpen} onAdd={onAdd} />)}</div>
        </section>
      )}
    </>
  );
}

function OrderCard({ o }) {
  const stepIdx = o.status === "Cancelled" ? -1 : ORDER_STEPS.indexOf(o.status === "Pending payment" ? "Confirmed" : o.status);
  return (
    <div className="order">
      <div className="order-head">
        <div><b>Order {String(o._id).slice(0, 12)}</b><div style={{ color: "var(--muted)", fontSize: 13.5, marginTop: 3 }}>{new Date(o.createdAt).toLocaleString("en-IN")} · {o.items.length} item(s) · {o.paymentMode === "stripe" ? "Stripe" : "Demo Pay"}</div></div>
        <div style={{ textAlign: "right" }}><span className={`pill ${o.status === "Pending payment" ? "warn" : ""}`}>{o.status}</span><div className="price" style={{ marginTop: 7 }}>{inr(o.total)}</div></div>
      </div>
      {o.items.map((i) => (
        <div className="summary-row" key={i.productId} style={{ padding: "5px 0" }}><span>{i.name} × {i.qty}</span><span>{inr(i.price * i.qty)}</span></div>
      ))}
      {stepIdx >= 0 && (
        <div className="timeline">
          {ORDER_STEPS.map((s, i) => <div key={s} className={`tstep ${i <= stepIdx ? "done" : ""}`}>{s}</div>)}
        </div>
      )}
    </div>
  );
}

/* ---------- Auth: Password | Email OTP (Nodemailer) | Mobile OTP (MSG91) ---------- */
function AuthModal({ onClose, onAuth, notify }) {
  const [tab, setTab] = useState("password");           // password | email | mobile
  const [pmode, setPmode] = useState("login");          // login | register | verify | forgot | reset
  const [estep, setEstep] = useState("request");        // request | verify
  const [mstep, setMstep] = useState("request");        // request | verify
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [phone, setPhone] = useState("");
  const [mname, setMname] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [purpose, setPurpose] = useState("login");
  const [err, setErr] = useState("");
  const [info, setInfo] = useState("");
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [server, setServer] = useState(null); // null=checking, false=down, {mailMode,smsMode}=up

  useEffect(() => {
    let alive = true;
    (async () => {
      try { const h = await api("/api/health"); if (alive) setServer({ mailMode: h.mailMode, smsMode: h.smsMode }); }
      catch { if (alive) setServer(false); }
    })();
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    if (!cooldown) return;
    const t = setTimeout(() => setCooldown(cooldown - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const switchTab = (t) => { setTab(t); setErr(""); setInfo(""); setCode(""); setEstep("request"); setMstep("request"); if (t === "password") setPmode("login"); };
  async function run(fn) { setErr(""); setInfo(""); setBusy(true); try { await fn(); } catch (e) { setErr(e.message); } finally { setBusy(false); } }

  async function demo(email, password) {
    run(async () => { const d = await api("/api/auth/login", { method: "POST", body: { email, password } }); onAuth(d.user, d.token); })
      .catch(() => notify("Demo login failed — is the server running?"));
  }

  /* --- password tab --- */
  async function passwordSubmit(e) {
    e.preventDefault();
    if (pmode === "login") {
      setErr(""); setInfo(""); setBusy(true);
      try {
        const d = await api("/api/auth/login", { method: "POST", body: { email: form.email, password: form.password } });
        onAuth(d.user, d.token);
      } catch (ex) {
        if (ex.code === "EMAIL_NOT_VERIFIED") {
          setPmode("verify");
          const d = await api("/api/auth/otp/email/request", { method: "POST", body: { email: form.email, purpose: "register" } }).catch(() => null);
          setInfo(`Your email isn't verified yet. ${d ? "A fresh OTP was sent" : "Request an OTP below"}${d?.mailMode === "console" ? " (console mail mode: see the server terminal)" : ""}.`);
          setCooldown(30);
        } else setErr(ex.message);
      } finally { setBusy(false); }
      return;
    }
    run(async () => {
      if (pmode === "register") {
        const d = await api("/api/auth/register", { method: "POST", body: form });
        if (d.needsVerification) { setPurpose("register"); setPmode("verify"); setInfo(`OTP sent to ${d.email}${d.mailMode === "console" ? " — in console mail mode the code prints in the server terminal" : ""}`); setCooldown(30); }
      } else if (pmode === "verify") {
        const d = await api("/api/auth/otp/email/verify", { method: "POST", body: { email: form.email, code, purpose: "register" } });
        onAuth(d.user, d.token);
      } else if (pmode === "forgot") {
        const d = await api("/api/auth/otp/email/request", { method: "POST", body: { email: form.email, purpose: "reset" } });
        setPmode("reset"); setInfo(`Reset OTP sent to ${form.email}${d.mailMode === "console" ? " — see the server terminal" : ""}`); setCooldown(30);
      } else if (pmode === "reset") {
        if (!resetToken) {
          const d = await api("/api/auth/otp/email/verify", { method: "POST", body: { email: form.email, code, purpose: "reset" } });
          setResetToken(d.resetToken); setInfo("OTP verified — now set a new password below.");
        } else {
          const d = await api("/api/auth/reset-password", { method: "POST", body: { resetToken, newPassword } });
          setInfo(d.message); setPmode("login"); setResetToken(""); setCode("");
        }
      }
    }).catch(() => { /* surfaced via err */ });
  }

  /* --- email OTP tab --- */
  async function emailRequest(e) {
    e.preventDefault();
    run(async () => {
      const d = await api("/api/auth/otp/email/request", { method: "POST", body: { email: form.email, purpose: "auto", name: form.name } });
      setPurpose(d.purpose); setEstep("verify"); setCooldown(30);
      setInfo(`OTP sent to ${form.email}${d.mailMode === "console" ? " — console mail mode: the code is printed in the server terminal" : ""}. ${d.purpose === "register" ? "We'll create your account after verification." : ""}`);
    }).catch(() => {});
  }
  async function emailVerify(e) {
    e.preventDefault();
    run(async () => {
      const d = await api("/api/auth/otp/email/verify", { method: "POST", body: { email: form.email, code, purpose, name: form.name } });
      onAuth(d.user, d.token);
    }).catch(() => {});
  }

  /* --- mobile OTP tab --- */
  async function mobileRequest(e) {
    e.preventDefault();
    run(async () => {
      const d = await api("/api/auth/otp/mobile/request", { method: "POST", body: { phone } });
      setMstep("verify"); setCooldown(30);
      setInfo(`OTP sent to +${d.phone}${d.smsMode === "mock" ? " — mock SMS mode (set MSG91_API_KEY in server/.env for real SMS): the code is printed in the server terminal" : ""}`);
    }).catch(() => {});
  }
  async function mobileVerify(e) {
    e.preventDefault();
    run(async () => {
      const d = await api("/api/auth/otp/mobile/verify", { method: "POST", body: { phone, code, name: mname } });
      onAuth(d.user, d.token);
    }).catch(() => {});
  }

  const otpField = (
    <div className="field"><label>6-digit OTP</label>
      <input className="otp-input" required inputMode="numeric" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} placeholder="••••••" autoFocus /></div>
  );

  return (
    <div className="overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Login">
        <h2>Welcome to ShopSense</h2>
        <p className="sub">Choose how you want to sign in — password, email OTP, or mobile OTP.</p>
        {server === false && (
          <div className="errbox">Server not reachable on port 5000. In the ShopSense folder run <b>npm run dev</b> (starts API + ML + Web together), keep that terminal open, then try again.</div>
        )}
        {server && (
          <div className="okbox" style={{ fontSize: 13 }}>Server connected — email OTP via {server.mailMode === "console" ? "console (codes in server terminal)" : server.mailMode}, mobile OTP via {server.smsMode === "mock" ? "mock SMS (codes in server terminal)" : "MSG91"}.</div>
        )}
        <div className="tabs">
          <button type="button" className={tab === "password" ? "active" : ""} onClick={() => switchTab("password")}>Password</button>
          <button type="button" className={tab === "email" ? "active" : ""} onClick={() => switchTab("email")}>Email OTP</button>
          <button type="button" className={tab === "mobile" ? "active" : ""} onClick={() => switchTab("mobile")}>Mobile OTP</button>
        </div>
        {err && <div className="errbox">{err}</div>}
        {info && <div className="okbox">{info}</div>}

        {tab === "password" && (
          <>
            <div className="tabs" style={{ marginBottom: 16 }}>
              <button type="button" className={pmode === "login" || pmode === "forgot" || pmode === "reset" ? "active" : ""} onClick={() => { setPmode("login"); setErr(""); setInfo(""); }}>Log in</button>
              <button type="button" className={pmode === "register" || pmode === "verify" ? "active" : ""} onClick={() => { setPmode("register"); setErr(""); setInfo(""); }}>Register</button>
            </div>
            <form onSubmit={passwordSubmit}>
              {(pmode === "register") && (
                <div className="field"><label>Full name</label><input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Your name" /></div>
              )}
              {pmode !== "reset" && (
                <div className="field"><label>Email</label><input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" /></div>
              )}
              {(pmode === "login" || pmode === "register") && (
                <div className="field"><label>Password</label><input required type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} placeholder="••••••••" /></div>
              )}
              {(pmode === "verify" || (pmode === "reset" && !resetToken)) && otpField}
              {pmode === "reset" && resetToken && (
                <div className="field"><label>New password</label><input required type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="6+ characters" /></div>
              )}
              <button className="btn btn-dark" style={{ width: "100%" }} disabled={busy}>
                {busy ? <span className="spinner" /> : pmode === "login" ? "Log in" : pmode === "register" ? "Send OTP & create account" : pmode === "verify" ? "Verify OTP" : pmode === "forgot" ? "Send reset OTP" : resetToken ? "Set new password" : "Verify OTP"}
              </button>
            </form>
            <div style={{ display: "flex", justifyContent: "space-between", marginTop: 14 }}>
              {pmode === "login" && <button type="button" className="linkbtn" onClick={() => { setPmode("forgot"); setErr(""); setInfo(""); }}>Forgot password?</button>}
              {(pmode === "verify" || (pmode === "reset" && !resetToken)) && (
                <button type="button" className="linkbtn" disabled={cooldown > 0 || busy} onClick={() => run(async () => {
                  const d = await api("/api/auth/otp/email/request", { method: "POST", body: { email: form.email, purpose: pmode === "verify" ? "register" : "reset" } });
                  setCooldown(30); setCode("");
                  setInfo(`New OTP sent to ${form.email}${d.mailMode === "console" ? " — see the server terminal" : ""}.`);
                }).catch(() => {})}>
                  {cooldown > 0 ? `Resend OTP in ${cooldown}s` : "Resend OTP"}
                </button>
              )}
            </div>
          </>
        )}

        {tab === "email" && estep === "request" && (
          <form onSubmit={emailRequest}>
            <div className="field"><label>Your name <span style={{ color: "var(--muted)", fontWeight: 600 }}>(new here? we'll create your account)</span></label>
              <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Optional" /></div>
            <div className="field"><label>Email</label><input required type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} placeholder="you@example.com" /></div>
            <button className="btn btn-dark" style={{ width: "100%" }} disabled={busy}>{busy ? <span className="spinner" /> : "Send OTP to email"}</button>
            <p style={{ fontSize: 13, color: "var(--muted)", marginTop: 12, textAlign: "center" }}>Delivered by Nodemailer — Gmail SMTP when configured in `server/.env`, otherwise printed in the server terminal.</p>
          </form>
        )}
        {tab === "email" && estep === "verify" && (
          <form onSubmit={emailVerify}>
            {otpField}
            <button className="btn btn-dark" style={{ width: "100%" }} disabled={busy}>{busy ? <span className="spinner" /> : "Verify & log in"}</button>
            <div style={{ textAlign: "center", marginTop: 12 }}>
              <button type="button" className="linkbtn" disabled={cooldown > 0} onClick={(e) => { setEstep("request"); setCode(""); }}>
                {cooldown > 0 ? `Resend in ${cooldown}s` : "Use a different email"}
              </button>
            </div>
          </form>
        )}

        {tab === "mobile" && mstep === "request" && (
          <form onSubmit={mobileRequest}>
            <div className="field"><label>Your name <span style={{ color: "var(--muted)", fontWeight: 600 }}>(if new)</span></label>
              <input value={mname} onChange={(e) => setMname(e.target.value)} placeholder="Optional" /></div>
            <div className="field"><label>Mobile number</label><input required type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98XXXXXXXX (10 digits)" /></div>
            <button className="btn btn-dark" style={{ width: "100%" }} disabled={busy}>{busy ? <span className="spinner" /> : "Send OTP via SMS"}</button>
            <p style={{ fontSize: 13, color: "var(--muted)", marginTop: 12, textAlign: "center" }}>Sent through MSG91 when `MSG91_API_KEY` is set in `server/.env` — until then, mock SMS prints the code in the server terminal.</p>
          </form>
        )}
        {tab === "mobile" && mstep === "verify" && (
          <form onSubmit={mobileVerify}>
            {otpField}
            <button className="btn btn-dark" style={{ width: "100%" }} disabled={busy}>{busy ? <span className="spinner" /> : "Verify & log in"}</button>
            <div style={{ textAlign: "center", marginTop: 12 }}>
              <button type="button" className="linkbtn" disabled={cooldown > 0} onClick={() => { setMstep("request"); setCode(""); }}>
                {cooldown > 0 ? `Resend in ${cooldown}s` : "Use a different number"}
              </button>
            </div>
          </form>
        )}

        <div className="demo-box">
          <p><b style={{ color: "var(--ink)" }}>One-click demo accounts</b> (seeded automatically)</p>
          <div className="row">
            <button className="btn btn-light btn-sm" disabled={busy} onClick={() => demo("customer@shopsense.in", "Customer123!")}>Customer demo</button>
            <button className="btn btn-light btn-sm" disabled={busy} onClick={() => demo("admin@shopsense.in", "Admin123!")}>Admin demo</button>
          </div>
        </div>
        <button onClick={onClose} style={{ width: "100%", textAlign: "center", marginTop: 16, fontWeight: 700, color: "var(--muted)" }}>Continue as guest</button>
      </div>
    </div>
  );
}

/* ---------- Dashboard ---------- */
function LineChart({ data, forecast = [], height = 220, label = "Daily revenue" }) {
  const all = [...data, ...forecast];
  const max = Math.max(...all.map((d) => d.revenue), 1);
  const W = 720, H = height, pad = 8;
  const pts = (series, offset) => series.map((d, i) => `${((i + offset) / Math.max(all.length - 1, 1)) * (W - 2 * pad) + pad},${H - pad - (d.revenue / max) * (H - 2 * pad)}`).join(" ");
  const area = data.length ? `${pad},${H - pad} ${pts(data, 0)} ${((data.length - 1) / Math.max(all.length - 1, 1)) * (W - 2 * pad) + pad},${H - pad}` : "";
  return (
    <svg viewBox={`0 0 ${W} ${H}`} style={{ width: "100%", height: "auto" }} role="img" aria-label={label}>
      {area && <polygon points={area} fill="rgba(232,179,61,.14)" />}
      {data.length > 1 && <polyline points={pts(data, 0)} fill="none" stroke="#e8b33d" strokeWidth="2.5" strokeLinejoin="round" />}
      {forecast.length > 1 && <polyline points={pts(forecast, data.length - 1)} fill="none" stroke="#f2f0ea" strokeWidth="2.5" strokeDasharray="6 5" strokeLinejoin="round" />}
      <line x1={pad} y1={H - pad} x2={W - pad} y2={H - pad} stroke="#2b2f38" strokeWidth="1.5" />
    </svg>
  );
}

function Dashboard({ user, onLogin, notify, reloadProducts }) {
  const [data, setData] = useState(null);
  const [products, setProducts] = useState([]);
  const [newP, setNewP] = useState({ name: "", category: "Audio", price: "", mrp: "", stock: "", image: "", description: "", tags: "" });
  const [rangeDays, setRangeDays] = useState(30);

  async function load() {
    try { setData(await api("/api/analytics/overview", { auth: true })); } catch (e) { notify(e.message); }
    try { const d = await api("/api/products"); setProducts(d.products); } catch { /* */ }
  }
  useEffect(() => { if (user?.role === "admin") load(); }, [user]); // eslint-disable-line

  if (!user) return (
    <div className="empty" style={{ paddingTop: 90 }}>
      <h3>Analytics is for the store team</h3><p>Log in with the admin demo account to see sales, forecasts and product controls.</p><br />
      <button className="btn btn-dark" onClick={onLogin}>Log in as admin</button>
    </div>
  );
  if (user.role !== "admin") return (
    <div className="empty" style={{ paddingTop: 90 }}>
      <h3>{user.name.split(" ")[0]}, the dashboard needs admin access</h3><p>You are logged in as a customer. Use the admin demo account from the login screen.</p>
    </div>
  );
  if (!data) return <div className="empty"><h3>Crunching your sales data…</h3></div>;

  const k = data.kpis;
  const maxCat = Math.max(...data.byCategory.map((c) => c.value), 1);

  async function updateStatus(orderId, status) {
    try { await api(`/api/orders/${orderId}/status`, { method: "PUT", auth: true, body: { status } }); notify("Order status updated"); load(); }
    catch (e) { notify(e.message); }
  }
  async function saveProduct(id, patch) {
    try { await api(`/api/products/${id}`, { method: "PUT", auth: true, body: patch }); notify("Product updated"); load(); reloadProducts(); }
    catch (e) { notify(e.message); }
  }
  async function deleteProduct(id) {
    try { await api(`/api/products/${id}`, { method: "DELETE", auth: true }); notify("Product deleted"); load(); reloadProducts(); }
    catch (e) { notify(e.message); }
  }
  async function addProduct(e) {
    e.preventDefault();
    try {
      await api("/api/products", { method: "POST", auth: true, body: { ...newP, price: Number(newP.price), mrp: Number(newP.mrp || newP.price), stock: Number(newP.stock || 0), tags: newP.tags.split(",").map((t) => t.trim()).filter(Boolean) } });
      notify("Product added to the store"); setNewP({ name: "", category: "Audio", price: "", mrp: "", stock: "", image: "", description: "", tags: "" }); load(); reloadProducts();
    } catch (ex) { notify(ex.message); }
  }

  return (
    <>
      <div className="page-head"><h1>Store analytics</h1><p>180 days of sales history · forecast powered by the ML service</p></div>
      <div className="kpis">
        <div className="kpi"><span>Total revenue</span><b>{inr(k.revenue)}</b></div>
        <div className="kpi"><span>Orders</span><b>{k.orders.toLocaleString("en-IN")}</b></div>
        <div className="kpi"><span>Units sold</span><b>{k.units.toLocaleString("en-IN")}</b></div>
        <div className="kpi"><span>Avg. order value</span><b>{inr(k.avgOrderValue)}</b></div>
        <div className="kpi"><span>Low stock alerts</span><b style={{ color: k.lowStock ? "var(--red)" : "inherit" }}>{k.lowStock}</b></div>
      </div>

      <div className="dash-grid">
        <div className="panel">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 10 }}>
            <h3 style={{ marginBottom: 0 }}>Revenue — last {rangeDays} days</h3>
            <span className="tabs" style={{ marginBottom: 0, padding: 3 }}>
              {[7, 30, 90].map((d) => <button key={d} className={rangeDays === d ? "active" : ""} onClick={() => setRangeDays(d)} style={{ padding: "6px 14px" }}>{d}d</button>)}
            </span>
          </div>
          <LineChart data={data.daily.slice(-rangeDays)} />
          <p style={{ fontSize: 13, color: "var(--muted)" }}><span style={{ color: "#e8b33d", fontWeight: 800 }}>— Actual</span> &nbsp; <span style={{ fontWeight: 800, color: "#f2f0ea" }}>–– Forecast (next 14 days)</span></p>
        </div>
        <div className="panel">
          <h3>Sales by category</h3>
          {data.byCategory.map((c) => (
            <div className="bar-row" key={c.name}><span>{c.name}</span><span className="bar-track"><span className="bar-fill" style={{ display: "block", width: `${(c.value / maxCat) * 100}%` }} /></span><span style={{ textAlign: "right" }}>{inr(c.value)}</span></div>
          ))}
          <h3 style={{ marginTop: 24 }}>Top products</h3>
          <table><thead><tr><th>Product</th><th>Units</th><th>Revenue</th></tr></thead>
            <tbody>{data.topProducts.map((p) => <tr key={p.productId}><td>{p.name}</td><td>{p.qty}</td><td><b>{inr(p.revenue)}</b></td></tr>)}</tbody></table>
          <p style={{ fontSize: 12.5, color: "var(--muted)", marginTop: 14 }}>{data.forecastEngine}{data.forecastR2 != null ? ` · R² ${data.forecastR2}` : ""}</p>
        </div>
      </div>

      <div className="dash-grid">
        <div className="panel">
          <h3>Recent orders</h3>
          <div style={{ overflowX: "auto" }}><table><thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Status</th></tr></thead>
            <tbody>{data.recentOrders.map((o) => (
              <tr key={o._id}><td>{String(o._id).slice(0, 10)}<div style={{ color: "var(--muted)", fontSize: 12 }}>{new Date(o.createdAt).toLocaleDateString("en-IN")}</div></td>
                <td>{o.customerName}</td><td>{o.items.reduce((s, i) => s + i.qty, 0)}</td><td><b>{inr(o.total)}</b></td>
                <td><select className="mini" value={o.status} onChange={(e) => updateStatus(o._id, e.target.value)}>
                  {["Pending payment", "Confirmed", "Shipped", "Out for delivery", "Delivered", "Cancelled"].map((s) => <option key={s}>{s}</option>)}
                </select></td></tr>
            ))}</tbody></table></div>
        </div>
        <div className="panel">
          <h3>14-day revenue forecast</h3>
          <LineChart data={data.daily.slice(-14)} forecast={data.forecast} height={150} label="Sales forecast" />
          <table><tbody>{data.forecast.slice(0, 5).map((f) => <tr key={f.date}><td>{f.date}</td><td style={{ textAlign: "right" }}><b>{inr(f.revenue)}</b></td></tr>)}</tbody></table>
          <p style={{ fontSize: 13, color: "var(--muted)", marginTop: 10 }}>Next 14 days projected: <b style={{ color: "var(--ink)" }}>{inr(data.forecast.reduce((s, f) => s + f.revenue, 0))}</b></p>
        </div>
      </div>

      <div className="panel" style={{ marginBottom: 26 }}>
        <h3>Manage products</h3>
        <div style={{ overflowX: "auto" }}><table><thead><tr><th>Product</th><th>Price</th><th>Stock</th><th></th></tr></thead>
          <tbody>{products.map((p) => (
            <tr key={p._id}><td><b>{p.name}</b><div style={{ color: "var(--muted)", fontSize: 12.5 }}>{p.category} · {p.sold} sold</div></td>
              <td>{inr(p.price)}</td>
              <td><QtyCtl qty={p.stock} max={999} onChange={(q) => saveProduct(p._id, { stock: q })} /></td>
              <td><button className="remove" onClick={() => deleteProduct(p._id)}>Delete</button></td></tr>
          ))}</tbody></table></div>
      </div>

      <div className="panel" style={{ marginBottom: 50 }}>
        <h3>Add a product</h3>
        <form onSubmit={addProduct} style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))", gap: 12 }}>
          <div className="field"><label>Name *</label><input required value={newP.name} onChange={(e) => setNewP({ ...newP, name: e.target.value })} /></div>
          <div className="field"><label>Category</label><select value={newP.category} onChange={(e) => setNewP({ ...newP, category: e.target.value })}>{["Audio", "Bags", "Wearables", "Home", "Fitness"].map((c) => <option key={c}>{c}</option>)}</select></div>
          <div className="field"><label>Price (₹) *</label><input required type="number" min="1" value={newP.price} onChange={(e) => setNewP({ ...newP, price: e.target.value })} /></div>
          <div className="field"><label>MRP (₹)</label><input type="number" min="0" value={newP.mrp} onChange={(e) => setNewP({ ...newP, mrp: e.target.value })} /></div>
          <div className="field"><label>Stock</label><input type="number" min="0" value={newP.stock} onChange={(e) => setNewP({ ...newP, stock: e.target.value })} /></div>
          <div className="field"><label>Image URL</label><input value={newP.image} onChange={(e) => setNewP({ ...newP, image: e.target.value })} placeholder="https://…" /></div>
          <div className="field" style={{ gridColumn: "1 / -1" }}><label>Tags (comma separated)</label><input value={newP.tags} onChange={(e) => setNewP({ ...newP, tags: e.target.value })} placeholder="wireless, music, gift" /></div>
          <div className="field" style={{ gridColumn: "1 / -1" }}><label>Description</label><textarea rows={2} value={newP.description} onChange={(e) => setNewP({ ...newP, description: e.target.value })} /></div>
          <button className="btn btn-accent" type="submit">Add product</button>
        </form>
      </div>
    </>
  );
}
