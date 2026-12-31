const TOKEN_KEY = "shopsense_token";
export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY));
export const getStoredUser = () => { try { return JSON.parse(localStorage.getItem("shopsense_user")); } catch { return null; } };
export const setStoredUser = (u) => (u ? localStorage.setItem("shopsense_user", JSON.stringify(u)) : localStorage.removeItem("shopsense_user"));

export async function api(path, { method = "GET", body, auth = false } = {}) {
  const headers = { "Content-Type": "application/json" };
  if (auth) { const t = getToken(); if (t) headers.Authorization = `Bearer ${t}`; }
  let res;
  try {
    res = await fetch(path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch {
    const e = new Error("Cannot reach the ShopSense server (port 5000). Start everything with `npm run dev` in the ShopSense folder, then try again.");
    e.code = "SERVER_DOWN";
    throw e;
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(data.error || `Request failed (${res.status})`); e.code = data.code; e.status = res.status; e.data = data; throw e; }
  return data;
}

export const inr = (n) => "₹" + Number(n || 0).toLocaleString("en-IN");
export const FREE_SHIPPING_OVER = 999;
export const SHIPPING = 79;
