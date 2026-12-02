// Prépare un compte Stripe pour Upclose (à lancer une fois en test, puis une fois en live).
// Crée : les produits upclose_plus / upclose_black, l'espace client (portail) et le webhook signé.
// Usage : STRIPE_SECRET_KEY=sk_... APP_URL=https://upclose.world node scripts/stripe-setup.mjs
// Affiche STRIPE_WEBHOOK_SECRET et STRIPE_PORTAL_CONFIG à ranger dans Vercel.
const key = process.env.STRIPE_SECRET_KEY;
const app = (process.env.APP_URL ?? "https://upclose.world").replace(/\/$/, "");
if (!key) throw new Error("STRIPE_SECRET_KEY manquante");

function flatten(obj, prefix = "", out = []) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const name = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === "object") flatten(v, name, out);
    else out.push([name, String(v)]);
  }
  return out;
}
async function call(method, path, params) {
  const body = params ? new URLSearchParams(flatten(params)).toString() : undefined;
  const res = await fetch(`https://api.stripe.com/v1${path}${method === "GET" && body ? `?${body}` : ""}`, {
    method,
    headers: { authorization: `Bearer ${key}`, ...(method === "POST" ? { "content-type": "application/x-www-form-urlencoded" } : {}) },
    body: method === "POST" ? body : undefined,
  });
  const json = await res.json();
  return { ok: res.ok, json };
}

for (const [id, name] of [["upclose_plus", "Upclose+"], ["upclose_black", "Upclose Black"]]) {
  const got = await call("GET", `/products/${id}`);
  if (!got.ok) {
    const r = await call("POST", "/products", { id, name });
    if (!r.ok) throw new Error(`produit ${id}: ${r.json.error?.message}`);
  }
  console.log(`produit ${id} prêt`);
}

const portal = await call("POST", "/billing_portal/configurations", {
  business_profile: { headline: "Upclose : ton abonnement", privacy_policy_url: `${app}/confidentialite` },
  default_return_url: `${app}/premium`,
  features: {
    invoice_history: { enabled: true },
    payment_method_update: { enabled: true },
    customer_update: { enabled: true, allowed_updates: { 0: "email", 1: "address", 2: "tax_id" } },
    subscription_cancel: { enabled: true, mode: "at_period_end" },
  },
});
if (!portal.ok) throw new Error(`portail: ${portal.json.error?.message}`);

const url = `${app}/api/billing/webhook`;
const existing = await call("GET", "/webhook_endpoints", { limit: 100 });
for (const w of existing.json.data ?? []) {
  if (w.url === url) {
    await call("DELETE", `/webhook_endpoints/${w.id}`);
    console.log(`ancien webhook ${w.id} remplacé`);
  }
}
const events = ["checkout.session.completed", "customer.subscription.created", "customer.subscription.updated", "customer.subscription.deleted", "invoice.paid", "invoice.payment_failed"];
const hook = await call("POST", "/webhook_endpoints", { url, enabled_events: Object.fromEntries(events.map((e, i) => [i, e])), description: "Upclose abonnements" });
if (!hook.ok) throw new Error(`webhook: ${hook.json.error?.message}`);

console.log(JSON.stringify({ mode: key.startsWith("sk_live_") ? "live" : "test", STRIPE_WEBHOOK_SECRET: hook.json.secret, STRIPE_PORTAL_CONFIG: portal.json.id, webhook: hook.json.id }));
