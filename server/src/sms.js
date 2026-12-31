// Mobile OTP delivery via MSG91 (India-friendly SMS provider).
// Set MSG91_API_KEY (and optionally MSG91_SENDER_ID / MSG91_TEMPLATE_ID) in
// server/.env to send real SMS. Without a key it runs in mock mode: the OTP
// is printed in the server terminal so the full flow works in demos.

const config = require("./config");

function normalizePhone(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (digits.length === 10) return "91" + digits; // default India
  if (digits.length === 12 && digits.startsWith("91")) return digits;
  if (digits.length >= 11 && digits.length <= 15) return digits; // international
  return null;
}

async function sendMobileOtp(phone, code) {
  if (!config.msg91ApiKey) {
    console.log(`\n[sms:mock] To: +${phone} | MSG91_API_KEY not set, mock OTP: ${code}\n`);
    return { delivered: false, mode: "mock" };
  }
  const params = new URLSearchParams({
    mobile: phone,
    otp: code,
    otpexpiry: "10",
  });
  if (config.msg91SenderId) params.set("sender", config.msg91SenderId);
  if (config.msg91TemplateId) params.set("template_id", config.msg91TemplateId);
  const res = await fetch(`https://api.msg91.com/api/v5/otp?${params.toString()}`, {
    headers: { authkey: config.msg91ApiKey, accept: "application/json" },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.type === "error") {
    throw new Error("MSG91 failed: " + (data.message || res.status));
  }
  return { delivered: true, mode: "msg91" };
}

module.exports = { sendMobileOtp, normalizePhone, isConfigured: () => !!config.msg91ApiKey };
