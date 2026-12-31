const mongoose = require("mongoose");

const productSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    name: { type: String, required: true },
    category: { type: String, required: true, index: true },
    description: String,
    price: { type: Number, required: true },
    mrp: Number,
    stock: { type: Number, default: 0 },
    rating: { type: Number, default: 4.2 },
    reviews: { type: Number, default: 0 },
    tags: [String],
    image: String,
    badge: String,
    sold: { type: Number, default: 0 },
  },
  { timestamps: true }
);

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    passwordHash: { type: String, required: true },
    phone: { type: String, default: null, index: true },
    emailVerified: { type: Boolean, default: false },
    role: { type: String, enum: ["admin", "customer"], default: "customer" },
  },
  { timestamps: true }
);

const orderItemSchema = new mongoose.Schema(
  {
    productId: String,
    name: String,
    category: String,
    price: Number,
    qty: Number,
    image: String,
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    userId: { type: String, default: null, index: true },
    customerName: String,
    email: String,
    phone: String,
    address: String,
    items: [orderItemSchema],
    subtotal: Number,
    shipping: Number,
    total: Number,
    status: { type: String, default: "Confirmed" },
    paymentStatus: { type: String, default: "paid" },
    paymentMode: { type: String, default: "demo" },
    stripeSessionId: String,
  },
  { timestamps: true }
);

module.exports = {
  Product: mongoose.models.Product || mongoose.model("Product", productSchema),
  User: mongoose.models.User || mongoose.model("User", userSchema),
  Order: mongoose.models.Order || mongoose.model("Order", orderSchema),
};
