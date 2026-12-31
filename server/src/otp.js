// One-time-password manager: generates 6-digit codes, stores only a salted
// SHA-256 hash, enforces expiry (10 min), resend cooldown (30 s) and a max
// number of verification attempts. Single-instance in-memory by design —
// swap for Redis to scale horizontally.

const crypto = require("crypto");
const config = require("./config");

const TTL_MS = 10 * 60 * 1000;
const COOLDOWN_MS = 30 * 1000;
const MAX_ATTEMPTS = 5;
const records = new Map(); // key -> {hash, expiresAt, attempts, lastSentAt, purpose}

const hash = (code) => crypto.createHmac("sha256", config.jwtSecret).update(code).digest("hex");

function create(channel, identifier, purpose) {
  const key = `${channel}:${identifier}:${purpose}`;
  const existing = records.get(key);
  const now = Date.now();
  if (existing && existing.expiresAt > now && now - existing.lastSentAt < COOLDOWN_MS) {
    const wait = Math.ceil((COOLDOWN_MS - (now - existing.lastSentAt)) / 1000);
    const err = new Error(`Please wait ${wait}s before requesting another OTP`);
    err.status = 429;
    throw err;
  }
  const code = String(crypto.randomInt(100000, 1000000));
  records.set(key, { hash: hash(code), expiresAt: now + TTL_MS, attempts: 0, lastSentAt: now, purpose });
  return code;
}

function verify(channel, identifier, purpose, code) {
  const key = `${channel}:${identifier}:${purpose}`;
  const rec = records.get(key);
  if (!rec) return { ok: false, error: "No OTP was requested for this. Please request a new code." };
  if (Date.now() > rec.expiresAt) {
    records.delete(key);
    return { ok: false, error: "This OTP has expired. Please request a new code." };
  }
  rec.attempts++;
  const given = hash(String(code || "").trim());
  if (!crypto.timingSafeEqual(Buffer.from(given), Buffer.from(rec.hash))) {
    if (rec.attempts >= MAX_ATTEMPTS) {
      records.delete(key);
      return { ok: false, error: "Too many wrong attempts. Please request a new OTP." };
    }
    return { ok: false, error: `Incorrect OTP (${MAX_ATTEMPTS - rec.attempts} attempts left)` };
  }
  records.delete(key); // single-use
  return { ok: true };
}

module.exports = { create, verify };
