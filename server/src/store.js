// Data layer with two interchangeable backends sharing one interface:
//  - Memory/file store (default): runs anywhere, seeded, persisted to data/db.json
//  - MongoDB store: used automatically when MONGO_URI is set
// Routes only ever call these functions, so switching is a one-line env change.

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const config = require("./config");
const { products: seedProducts, generateHistoryOrders } = require("./seedData");

const ADMIN = { name: "Store Admin", email: "admin@shopsense.in", password: "Admin123!", role: "admin" };
const CUSTOMER = { name: "Demo Customer", email: "customer@shopsense.in", password: "Customer123!", role: "customer" };
const id = (p) => `${p}${crypto.randomUUID().slice(0, 8)}`;

/* ---------------- Memory / file store ---------------- */
const DB_FILE = path.join(__dirname, "..", "data", "db.json");
let mem = null;

function memSave() {
  try {
    fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
    fs.writeFileSync(DB_FILE, JSON.stringify(mem, null, 2));
  } catch (e) { console.error("db save failed", e.message); }
}

function memInit() {
  if (mem) return mem;
  if (fs.existsSync(DB_FILE)) {
    try { mem = JSON.parse(fs.readFileSync(DB_FILE, "utf8")); return mem; } catch { /* reseed */ }
  }
  const adminUser = { _id: id("u"), ...ADMIN, passwordHash: bcrypt.hashSync(ADMIN.password, 10), emailVerified: true, phone: null };
  delete adminUser.password;
  const customerUser = { _id: id("u"), ...CUSTOMER, passwordHash: bcrypt.hashSync(CUSTOMER.password, 10), emailVerified: true, phone: "919876543210" };
  delete customerUser.password;
  mem = {
    users: [adminUser, customerUser],
    products: seedProducts.map((p) => ({ ...p })),
    orders: generateHistoryOrders(customerUser._id),
  };
  memSave();
  return mem;
}

const memoryStore = {
  async init() { memInit(); console.log("Store: built-in demo database (set MONGO_URI for MongoDB)"); },
  async listProducts() { return memInit().products.map((p) => ({ ...p })); },
  async getProduct(pid) { const p = memInit().products.find((x) => x._id === pid); return p ? { ...p } : null; },
  async createProduct(data) { const p = { _id: id("p"), sold: 0, reviews: 0, rating: 4.2, ...data }; mem.products.push(p); memSave(); return { ...p }; },
  async updateProduct(pid, data) { const p = mem.products.find((x) => x._id === pid); if (!p) return null; Object.assign(p, data); memSave(); return { ...p }; },
  async deleteProduct(pid) { mem.products = mem.products.filter((x) => x._id !== pid); memSave(); return true; },
  async findUserByEmail(email) { const u = memInit().users.find((x) => x.email === email.toLowerCase()); return u ? { ...u } : null; },
  async findUserByPhone(phone) { const u = memInit().users.find((x) => x.phone === phone); return u ? { ...u } : null; },
  async getUser(uid) { const u = memInit().users.find((x) => x._id === uid); return u ? { ...u } : null; },
  async createUser(data) { const u = { _id: id("u"), ...data }; mem.users.push(u); memSave(); return { ...u }; },
  async updateUser(uid, data) { const u = mem.users.find((x) => x._id === uid); if (!u) return null; Object.assign(u, data); memSave(); return { ...u }; },
  async listOrders(userId) {
    const list = memInit().orders;
    const filtered = userId ? list.filter((o) => o.userId === userId) : list;
    return filtered.map((o) => ({ ...o })).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  },
  async getOrder(oid) { const o = memInit().orders.find((x) => x._id === oid); return o ? { ...o } : null; },
  async createOrder(data) { const o = { _id: id("o"), createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(), ...data }; mem.orders.unshift(o); memSave(); return { ...o }; },
  async updateOrder(oid, data) { const o = mem.orders.find((x) => x._id === oid); if (!o) return null; Object.assign(o, data, { updatedAt: new Date().toISOString() }); memSave(); return { ...o }; },
};

/* ---------------- MongoDB store ---------------- */
function mongoStore(models) {
  const { Product, User, Order } = models;
  const plain = (d) => (d ? { ...d.toObject(), _id: String(d._id) } : null);
  return {
    async init() {
      const mongoose = require("mongoose");
      await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 8000 });
      if ((await Product.countDocuments()) === 0) {
        await Product.insertMany(seedProducts);
        const admin = await User.findOne({ email: ADMIN.email });
        let customer = await User.findOne({ email: CUSTOMER.email });
        if (!admin) await User.create({ ...ADMIN, passwordHash: bcrypt.hashSync(ADMIN.password, 10), emailVerified: true });
        if (!customer) customer = await User.create({ ...CUSTOMER, passwordHash: bcrypt.hashSync(CUSTOMER.password, 10), emailVerified: true, phone: "919876543210" });
        await Order.insertMany(generateHistoryOrders(String(customer._id)));
        console.log("Store: MongoDB connected + seeded");
      } else console.log("Store: MongoDB connected");
    },
    async listProducts() { return (await Product.find().lean()).map((p) => ({ ...p, _id: String(p._id) })); },
    async getProduct(pid) { return plain(await Product.findById(pid).catch(() => null)); },
    async createProduct(data) { return plain(await Product.create({ _id: id("p"), ...data })); },
    async updateProduct(pid, data) { return plain(await Product.findByIdAndUpdate(pid, data, { new: true })); },
    async deleteProduct(pid) { await Product.findByIdAndDelete(pid); return true; },
    async findUserByEmail(email) { return plain(await User.findOne({ email: email.toLowerCase() })); },
    async findUserByPhone(phone) { return plain(await User.findOne({ phone })); },
    async getUser(uid) { return plain(await User.findById(uid).catch(() => null)); },
    async createUser(data) { return plain(await User.create(data)); },
    async updateUser(uid, data) { return plain(await User.findByIdAndUpdate(uid, data, { new: true })); },
    async listOrders(userId) {
      const q = userId ? { userId } : {};
      return (await Order.find(q).sort({ createdAt: -1 }).lean()).map((o) => ({ ...o, _id: String(o._id) }));
    },
    async getOrder(oid) { return plain(await Order.findById(oid).catch(() => null)); },
    async createOrder(data) { return plain(await Order.create(data)); },
    async updateOrder(oid, data) { return plain(await Order.findByIdAndUpdate(oid, data, { new: true })); },
  };
}

let active = null;
async function getStore() {
  if (active) return active;
  if (config.mongoUri) {
    try { active = mongoStore(require("./models")); await active.init(); return active; }
    catch (e) { console.error("MongoDB unavailable (" + e.message + ") — falling back to built-in database"); }
  }
  active = memoryStore;
  await active.init();
  return active;
}

module.exports = { getStore, DEMO_ACCOUNTS: { admin: ADMIN, customer: CUSTOMER } };
