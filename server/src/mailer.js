// Email delivery via Nodemailer.
// Priority: explicit SMTP_* settings → Gmail (GMAIL_USER + GMAIL_APP_PASSWORD)
// → console mode (OTP printed in the server terminal, perfect for demos
// and local development). Set the env vars in server/.env to send real mail.

const config = require("./config");
// Nodemailer is required lazily inside init() only when real SMTP is
// configured — console mode (the default) never pays the load cost.

let transporter = null;
let mode = "console";

function init() {
  try {
    if (config.smtp.host && config.smtp.user) {
      const nodemailer = require("nodemailer");
      transporter = nodemailer.createTransport({
        host: config.smtp.host,
        port: config.smtp.port,
        secure: config.smtp.port === 465,
        auth: { user: config.smtp.user, pass: config.smtp.pass },
      });
      mode = "smtp";
    } else if (config.gmailUser && config.gmailAppPassword) {
      const nodemailer = require("nodemailer");
      transporter = nodemailer.createTransport({
        service: "gmail",
        auth: { user: config.gmailUser, pass: config.gmailAppPassword },
      });
      mode = "gmail";
    } else {
      mode = "console";
    }
  } catch (e) {
    // e.g. nodemailer not installed yet (npm --prefix server install) —
    // never crash the API over mail config; fall back to console OTPs.
    console.error(`Mail: failed to load nodemailer (${e.message}) — falling back to console mode. Run: npm --prefix server install`);
    transporter = null;
    mode = "console";
  }
  console.log(`Mail: ${mode === "console" ? "console mode (OTPs print in this terminal — set SMTP_*/GMAIL_* in .env for real email)" : mode + " SMTP ready"}`);
  return mode;
}

async function sendOtpEmail(email, code, name = "") {
  const from = config.mailFrom || config.smtp.user || config.gmailUser || "ShopSense <no-reply@shopsense.local>";
  const subject = "Your ShopSense OTP code";
  const text = `Hi ${name || "there"},\n\nYour ShopSense one-time password is: ${code}\n\nIt expires in 10 minutes. Never share this code with anyone.\n\n— Team ShopSense`;
  const html = `
    <div style="font-family:Arial,sans-serif;background:#0e0f11;padding:32px;color:#f2f0ea">
      <div style="max-width:480px;margin:0 auto;background:#17191d;border:1px solid #2a2c33;border-radius:16px;padding:32px">
        <h2 style="margin:0 0 8px;color:#e8b33d">Shop<span style="color:#f2f0ea">Sense</span></h2>
        <p style="color:#c9cdd6">Hi ${name || "there"}, your one-time password is:</p>
        <div style="font-size:36px;font-weight:800;letter-spacing:8px;text-align:center;background:#0e0f11;border:1px solid #2a2c33;border-radius:12px;padding:18px;margin:20px 0;color:#ffffff">${code}</div>
        <p style="color:#9aa0a6;font-size:13px">Expires in 10 minutes. Never share this code — ShopSense will never ask for it.</p>
      </div>
    </div>`;
  if (!transporter) init();
  if (mode === "console") {
    console.log(`\n[mail:console] To: ${email} | Subject: ${subject} | OTP: ${code}\n`);
    return { delivered: false, mode };
  }
  await transporter.sendMail({ from, to: email, subject, text, html });
  return { delivered: true, mode };
}

module.exports = { init, sendOtpEmail, getMode: () => mode };
