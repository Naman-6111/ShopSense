const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", ".env") });

module.exports = {
  port: process.env.PORT || 5000,
  jwtSecret: process.env.JWT_SECRET || "shopsense-dev-secret-change-in-production",
  frontendUrl: process.env.FRONTEND_URL || "http://localhost:5173",
  mongoUri: process.env.MONGO_URI || "",
  stripeSecretKey: process.env.STRIPE_SECRET_KEY || "",
  stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET || "",
  mlServiceUrl: (process.env.ML_SERVICE_URL || "http://localhost:5001").replace(/\/$/, ""),
  isProd: process.env.NODE_ENV === "production",
  // Email (Nodemailer): generic SMTP takes precedence, else Gmail, else console.
  smtp: {
    host: process.env.SMTP_HOST || "",
    port: Number(process.env.SMTP_PORT || 587),
    user: process.env.SMTP_USER || "",
    pass: process.env.SMTP_PASS || "",
  },
  gmailUser: process.env.GMAIL_USER || "",
  gmailAppPassword: (process.env.GMAIL_APP_PASSWORD || "").replace(/\s/g, ""),
  mailFrom: process.env.MAIL_FROM || "",
  // Mobile OTP (MSG91)
  msg91ApiKey: process.env.MSG91_API_KEY || "",
  msg91SenderId: process.env.MSG91_SENDER_ID || "",
  msg91TemplateId: process.env.MSG91_TEMPLATE_ID || "",
};
