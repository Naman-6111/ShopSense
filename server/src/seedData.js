// Deterministic seed catalog + 180 days of sales history.
// Same seed every time, so analytics/forecast demos are reproducible.

const IMG = (id) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=900&q=80`;

const products = [
  { _id: "p1", name: "Aurora Wireless Headphones", category: "Audio", price: 4999, mrp: 7999, stock: 42, rating: 4.7, reviews: 2314, sold: 1840, badge: "Bestseller", tags: ["wireless", "bluetooth", "noise cancelling", "headphones", "music"], image: IMG("photo-1505740420928-5e560c06d30e"), description: "Adaptive noise cancellation, 40-hour battery and plush memory-foam cushions tuned for long listening sessions." },
  { _id: "p2", name: "Pulse True-Wireless Earbuds", category: "Audio", price: 2999, mrp: 4999, stock: 86, rating: 4.5, reviews: 5102, sold: 3210, badge: "Trending", tags: ["wireless", "earbuds", "bluetooth", "music", "sport"], image: IMG("photo-1590658268037-6bf12165a8df"), description: "Feather-light buds with punchy bass, wireless charging and IPX5 sweat resistance for workouts and commutes." },
  { _id: "p3", name: "Echo Studio Speaker", category: "Audio", price: 8999, mrp: 11999, stock: 18, rating: 4.6, reviews: 964, sold: 720, tags: ["speaker", "smart home", "music", "bluetooth"], image: IMG("photo-1608043152269-423dbba4e7e1"), description: "Room-filling 360° sound with a built-in voice assistant and multi-room pairing." },
  { _id: "p4", name: "Nomad Everyday Backpack", category: "Bags", price: 2499, mrp: 3999, stock: 64, rating: 4.6, reviews: 1876, sold: 1490, tags: ["backpack", "travel", "laptop", "water resistant"], image: IMG("photo-1553062407-98eeb64c6a62"), description: "22L padded everyday carry with a suspended 16-inch laptop sleeve, hidden passport pocket and weather-proof shell." },
  { _id: "p5", name: "Voyager Duffel 40L", category: "Bags", price: 3299, mrp: 4999, stock: 31, rating: 4.4, reviews: 642, sold: 505, tags: ["duffel", "travel", "gym", "weekend"], image: IMG("photo-1553735558-47b7bb81f5d8"), description: "Cabin-sized 40L duffel that converts to a backpack, with shoe garage and water-resistant zips." },
  { _id: "p6", name: "Heritage Leather Wallet", category: "Bags", price: 1499, mrp: 2499, stock: 120, rating: 4.5, reviews: 2210, sold: 1980, tags: ["wallet", "leather", "minimal", "gift"], image: IMG("photo-1627123424574-724758594e93"), description: "Full-grain leather bifold with RFID shielding, ageing beautifully with every carry." },
  { _id: "p7", name: "Chrono Steel Watch", category: "Wearables", price: 9999, mrp: 14999, stock: 14, rating: 4.8, reviews: 731, sold: 430, badge: "Premium", tags: ["watch", "steel", "luxury", "gift"], image: IMG("photo-1524592094714-0f0654e20314"), description: "Sapphire glass, Japanese automatic movement and a brushed-steel bracelet — quiet, precise, timeless." },
  { _id: "p8", name: "Stride Smart Fitness Band", category: "Wearables", price: 3499, mrp: 5999, stock: 73, rating: 4.3, reviews: 6845, sold: 4920, badge: "Trending", tags: ["fitness", "smartwatch", "health", "sport", "tracker"], image: IMG("photo-1575311373937-040b8e1fd5b6"), description: "Tracks sleep, SpO2, heart rate and 120+ workouts with a 14-day battery and bright always-on display." },
  { _id: "p9", name: "Solstice Sunglasses", category: "Wearables", price: 1999, mrp: 3499, stock: 55, rating: 4.4, reviews: 1188, sold: 960, tags: ["sunglasses", "summer", "uv protection", "fashion"], image: IMG("photo-1572635196237-14b3f281503f"), description: "Polarised UV400 lenses in a hand-finished acetate frame that suits almost every face." },
  { _id: "p10", name: "Lumen Desk Lamp Pro", category: "Home", price: 1799, mrp: 2999, stock: 48, rating: 4.5, reviews: 1430, sold: 1120, tags: ["lamp", "desk", "smart home", "led", "work from home"], image: IMG("photo-1507473885765-e6ed057f782c"), description: "Auto-dimming LED lamp with circadian colour modes, USB-C charging base and touch controls." },
  { _id: "p11", name: "Terra Ceramic Dinner Set", category: "Home", price: 4499, mrp: 6999, stock: 22, rating: 4.6, reviews: 517, sold: 388, tags: ["ceramic", "kitchen", "dinnerware", "gift"], image: IMG("photo-1603199506016-b9a594b593c0"), description: "16-piece hand-glazed stoneware set — dinner plates, bowls and mugs in a warm earthy finish." },
  { _id: "p12", name: "AromaStone Diffuser", category: "Home", price: 1299, mrp: 2199, stock: 94, rating: 4.2, reviews: 2604, sold: 2050, tags: ["diffuser", "aromatherapy", "home", "wellness"], image: IMG("photo-1608571423902-eed4a5ad8108"), description: "Ultrasonic diffuser with stone finish, 7 ambient lights and whisper-quiet mist for calm rooms." },
  { _id: "p13", name: "FlexPro Yoga Mat 6mm", category: "Fitness", price: 1199, mrp: 1999, stock: 110, rating: 4.4, reviews: 3305, sold: 2760, tags: ["yoga", "fitness", "mat", "wellness", "sport"], image: IMG("photo-1601925260368-ae2f83cf8b7f"), description: "Extra-grippy 6mm TPE mat with alignment lines and a carry strap — kind to joints, tough on floors." },
  { _id: "p14", name: "CoreFit Resistance Set", category: "Fitness", price: 1599, mrp: 2799, stock: 67, rating: 4.5, reviews: 1980, sold: 1540, tags: ["strength", "resistance bands", "fitness", "home workout"], image: IMG("photo-1598289431512-b97b0917affc"), description: "Five stackable resistance levels with handles, door anchor and a guided workout program." },
  { _id: "p15", name: "Hydra Steel Bottle 1L", category: "Fitness", price: 899, mrp: 1499, stock: 180, rating: 4.6, reviews: 5420, sold: 4310, badge: "Bestseller", tags: ["bottle", "steel", "gym", "hydration", "sport"], image: IMG("photo-1602143407151-7111542de6e8"), description: "Vacuum-insulated steel bottle keeping drinks cold 24h / hot 12h, with a leak-proof flip straw lid." },
  { _id: "p16", name: "AirFlow Running Shoes", category: "Fitness", price: 5999, mrp: 8999, stock: 27, rating: 4.6, reviews: 2874, sold: 1690, tags: ["shoes", "running", "sport", "fitness"], image: IMG("photo-1542291026-7eec264c27ff"), description: "Nitrogen-infused midsole, breathable knit upper and reflective trims for daily miles." },
];

// Small deterministic PRNG (mulberry32) so history is identical on every boot.
function rng(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const customerNames = [
  ["Aarav Mehta", "aarav@example.com"], ["Priya Sharma", "priya@example.com"],
  ["Rohan Gupta", "rohan@example.com"], ["Sneha Patel", "sneha@example.com"],
  ["Kabir Singh", "kabir@example.com"], ["Ananya Iyer", "ananya@example.com"],
  ["Vikram Nair", "vikram@example.com"], ["Meera Joshi", "meera@example.com"],
  ["Arjun Kapoor", "arjun@example.com"], ["Isha Verma", "isha@example.com"],
  ["Dev Malhotra", "dev@example.com"], ["Sara Khan", "sara@example.com"],
];

function generateHistoryOrders(demoCustomerId) {
  const rand = rng(20261210);
  const orders = [];
  const today = new Date(); today.setHours(12, 0, 0, 0);
  let n = 0;
  for (let day = 179; day >= 0; day--) {
    const date = new Date(today.getTime() - day * 86400000);
    // weekly seasonality + slow upward trend so the forecast has something to learn
    const dow = date.getDay();
    const weekendBoost = dow === 0 || dow === 6 ? 1.5 : dow === 5 ? 1.25 : 1;
    const trend = 1 + (179 - day) / 900;
    const count = Math.max(1, Math.round((2 + rand() * 3) * weekendBoost * trend));
    for (let i = 0; i < count; i++) {
      const itemCount = rand() < 0.65 ? 1 : rand() < 0.8 ? 2 : 3;
      const picked = [];
      const used = new Set();
      for (let k = 0; k < itemCount; k++) {
        // popularity-weighted pick
        let p, guard = 0;
        do { p = products[Math.floor(Math.pow(rand(), 1.6) * products.length)]; guard++; } while (used.has(p._id) && guard < 9);
        used.add(p._id);
        picked.push({ productId: p._id, name: p.name, category: p.category, price: p.price, qty: rand() < 0.3 ? 2 : 1, image: p.image });
      }
      const subtotal = picked.reduce((s, it) => s + it.price * it.qty, 0);
      const shipping = subtotal >= 999 ? 0 : 79;
      const [name, email] = customerNames[Math.floor(rand() * customerNames.length)];
      const isDemoCustomer = rand() < 0.22;
      const status = day === 0 ? (rand() < 0.5 ? "Confirmed" : "Shipped") : day <= 3 ? "Shipped" : "Delivered";
      orders.push({
        _id: `seed-${++n}`,
        userId: isDemoCustomer ? demoCustomerId : null,
        customerName: isDemoCustomer ? "Demo Customer" : name,
        email: isDemoCustomer ? "customer@shopsense.in" : email,
        phone: "+91 98" + String(10000000 + Math.floor(rand() * 89999999)),
        address: "Seeded demo order",
        items: picked,
        subtotal, shipping, total: subtotal + shipping,
        status, paymentStatus: "paid", paymentMode: "demo",
        createdAt: new Date(date.getTime() + Math.floor(rand() * 43200000)).toISOString(),
        updatedAt: new Date(date.getTime() + 86400000).toISOString(),
      });
    }
  }
  return orders;
}

module.exports = { products, generateHistoryOrders };
