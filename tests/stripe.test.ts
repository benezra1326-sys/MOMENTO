import { createHmac } from "node:crypto";
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { cancelPremium, confirmCheckout, getBilling, handleStripeEvent, startCheckout, verifyStripeSignature } from "@/server/billing";
import { POST as webhook } from "@/app/api/billing/webhook/route";
import type { Viewer } from "@/lib/auth";
import { makeUser, resetDb } from "./helpers";

/** Faux Stripe en mémoire : produits, sessions Checkout, abonnements. */
type Sub = { id: string; status: string; customer: string; cancel_at_period_end: boolean; metadata: Record<string, string>; items: { data: { id: string; current_period_start: number; current_period_end: number; price: { unit_amount: number; currency: string; product: string; recurring: { interval: string } } }[] } };
const fake = { products: new Set<string>(), subs: new Map<string, Sub>(), sessions: new Map<string, Record<string, unknown>>(), calls: [] as string[] };
const now = () => Math.floor(Date.now() / 1000);

function makeSub(userId: string, plan: string, interval: string, amount: number): Sub {
  const id = `sub_${fake.subs.size + 1}`;
  const sub: Sub = {
    id,
    status: "active",
    customer: `cus_${userId}`,
    cancel_at_period_end: false,
    metadata: { userId, plan, interval },
    items: { data: [{ id: `si_${id}`, current_period_start: now(), current_period_end: now() + 30 * 86400, price: { unit_amount: amount, currency: "eur", product: `upclose_${plan}`, recurring: { interval } } }] },
  };
  fake.subs.set(id, sub);
  return sub;
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

async function fakeFetch(input: RequestInfo | URL, init?: RequestInit) {
  const url = new URL(String(input));
  const path = url.pathname.replace("/v1", "");
  const method = init?.method ?? "GET";
  const p = new URLSearchParams(String(init?.body ?? ""));
  fake.calls.push(`${method} ${path}`);
  let m: RegExpMatchArray | null;
  if ((m = path.match(/^\/products\/(.+)$/))) return fake.products.has(m[1]) ? json({ id: m[1] }) : json({ error: { message: "No such product" } }, 404);
  if (path === "/products") {
    fake.products.add(p.get("id")!);
    return json({ id: p.get("id") });
  }
  if (path === "/checkout/sessions" && method === "POST") {
    if (!fake.products.has(p.get("line_items[0][price_data][product]")!)) return json({ error: { message: "bad product" } }, 400);
    const id = `cs_test_${fake.sessions.size + 1}`;
    fake.sessions.set(id, {
      id,
      url: `https://checkout.stripe.com/c/pay/${id}`,
      client_reference_id: p.get("client_reference_id"),
      amount: Number(p.get("line_items[0][price_data][unit_amount]")),
      plan: p.get("metadata[plan]"),
      interval: p.get("metadata[interval]"),
      status: "open",
    });
    return json(fake.sessions.get(id));
  }
  if ((m = path.match(/^\/checkout\/sessions\/(.+)$/))) {
    const s = fake.sessions.get(m[1])!;
    return json({ ...s, subscription: s.subscription ? fake.subs.get(s.subscription as string) : null });
  }
  if ((m = path.match(/^\/subscriptions\/(.+)$/))) {
    const sub = fake.subs.get(m[1]);
    if (!sub) return json({ error: { message: "No such subscription" } }, 404);
    if (method === "POST") {
      if (p.has("cancel_at_period_end")) sub.cancel_at_period_end = p.get("cancel_at_period_end") === "true";
      if (p.has("items[0][price_data][unit_amount]")) {
        const it = sub.items.data[0];
        it.price = { unit_amount: Number(p.get("items[0][price_data][unit_amount]")), currency: "eur", product: p.get("items[0][price_data][product]")!, recurring: { interval: p.get("items[0][price_data][recurring][interval]")! } };
        sub.metadata = { userId: p.get("metadata[userId]")!, plan: p.get("metadata[plan]")!, interval: p.get("metadata[interval]")! };
      }
    }
    return json(sub);
  }
  return json({ error: { message: `non simulé: ${method} ${path}` } }, 400);
}

/** Simule le paiement réussi d'une session Checkout côté Stripe. */
function payCheckout(sessionId: string) {
  const s = fake.sessions.get(sessionId)!;
  const sub = makeSub(s.client_reference_id as string, s.plan as string, s.interval as string, s.amount as number);
  s.status = "complete";
  s.subscription = sub.id;
  return sub;
}

const SECRET = "whsec_test_secret";
function signed(body: string, secret = SECRET, t = now()) {
  const sig = createHmac("sha256", secret).update(`${t}.${body}`).digest("hex");
  return new Request("https://upclose.world/api/billing/webhook", { method: "POST", body, headers: { "stripe-signature": `t=${t},v1=${sig}` } });
}
async function fresh(v: Viewer): Promise<Viewer> {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: v.id } });
  return { ...v, premiumUntil: u.premiumUntil, premiumPlan: u.premiumPlan };
}

beforeEach(async () => {
  await resetDb();
  // Les produits restent d'un test à l'autre, comme dans Stripe (le serveur les garde en cache).
  fake.subs.clear();
  fake.sessions.clear();
  fake.calls = [];
  vi.stubGlobal("fetch", vi.fn(fakeFetch));
  process.env.BILLING_MODE = "stripe";
  process.env.STRIPE_SECRET_KEY = "sk_test_fake";
  process.env.STRIPE_WEBHOOK_SECRET = SECRET;
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.BILLING_MODE;
  delete process.env.STRIPE_SECRET_KEY;
  delete process.env.STRIPE_WEBHOOK_SECRET;
});
afterAll(() => prisma.$disconnect());

describe("Stripe : signature du webhook", () => {
  it("accepte une signature valide et refuse une fausse, une ancienne ou un autre secret", () => {
    const body = '{"id":"evt_1"}';
    const t = now();
    const sig = createHmac("sha256", SECRET).update(`${t}.${body}`).digest("hex");
    expect(verifyStripeSignature(body, `t=${t},v1=${sig}`, SECRET)).toBe(true);
    expect(verifyStripeSignature(body, `t=${t},v1=${sig}`, `whsec_old, ${SECRET}`)).toBe(true);
    expect(verifyStripeSignature(body + " ", `t=${t},v1=${sig}`, SECRET)).toBe(false);
    expect(verifyStripeSignature(body, `t=${t},v1=${sig}`, "whsec_autre")).toBe(false);
    expect(verifyStripeSignature(body, `t=${t - 600},v1=${createHmac("sha256", SECRET).update(`${t - 600}.${body}`).digest("hex")}`, SECRET)).toBe(false);
    expect(verifyStripeSignature(body, null, SECRET)).toBe(false);
  });

  it("le point d'entrée refuse un appel non signé (400)", async () => {
    const res = await webhook(new Request("https://upclose.world/api/billing/webhook", { method: "POST", body: "{}" }));
    expect(res.status).toBe(400);
  });
});

describe("Stripe : abonnement de bout en bout", () => {
  it("Checkout : le montant vient du serveur, l'offre s'active par le webhook signé", async () => {
    const u = await makeUser("Payeur");
    const { url } = await startCheckout(u, "https://upclose.world", { plan: "black", interval: "month", amount: 1 });
    expect(url).toMatch(/^https:\/\/checkout\.stripe\.com\//);
    const session = [...fake.sessions.values()][0];
    expect(session.amount).toBe(2499);
    expect(fake.products.has("upclose_black")).toBe(true);
    const sub = payCheckout(session.id as string);

    const evt = JSON.stringify({ id: "evt_a", type: "checkout.session.completed", data: { object: { mode: "subscription", subscription: sub.id } } });
    const res = await webhook(signed(evt));
    expect(res.status).toBe(200);
    const b = await getBilling(await fresh(u));
    expect(b.tier).toBe("black");
    expect(b.source).toBe("stripe");
    expect(b.canManage).toBe(true);

    // Rejoué : traité une seule fois.
    const again = await (await webhook(signed(evt))).json();
    expect(again.duplicate).toBe(true);
  });

  it("le retour de Checkout active aussi l'offre, seulement pour le bon compte", async () => {
    const u = await makeUser("Payeur");
    const other = await makeUser("Autre");
    await startCheckout(u, "https://upclose.world", { plan: "plus" });
    const session = [...fake.sessions.values()][0];
    payCheckout(session.id as string);
    await expect(confirmCheckout(other, session.id as string)).rejects.toBeInstanceOf(AppError);
    expect(await confirmCheckout(u, session.id as string)).toEqual({ premium: true });
    expect((await getBilling(await fresh(u))).tier).toBe("plus");
  });

  it("passage d'Upclose+ à Black sur le même abonnement, puis résiliation et fin par webhook", async () => {
    const u = await makeUser("Payeur");
    await startCheckout(u, "https://upclose.world", { plan: "plus" });
    const sub = payCheckout([...fake.sessions.values()][0].id as string);
    await handleStripeEvent({ id: "evt_1", type: "customer.subscription.created", data: { object: { id: sub.id } } });
    const plus = await fresh(u);
    expect((await getBilling(plus)).tier).toBe("plus");

    const r = await startCheckout(plus, "https://upclose.world", { plan: "black" });
    expect(r.url).toBe("/premium/merci?change=1&offre=black");
    expect(fake.subs.size).toBe(1);
    expect(sub.items.data[0].price.unit_amount).toBe(2499);
    expect((await getBilling(await fresh(u))).tier).toBe("black");

    await cancelPremium(await fresh(u));
    expect(sub.cancel_at_period_end).toBe(true);
    expect((await getBilling(await fresh(u))).cancelAt).not.toBeNull();

    sub.status = "canceled";
    await handleStripeEvent({ id: "evt_2", type: "customer.subscription.deleted", data: { object: { id: sub.id } } });
    expect((await getBilling(await fresh(u))).tier).toBe("free");
  });

  it("échec de paiement au renouvellement : 3 jours de grâce puis retour au gratuit", async () => {
    const u = await makeUser("Payeur");
    await startCheckout(u, "https://upclose.world", { plan: "plus" });
    const sub = payCheckout([...fake.sessions.values()][0].id as string);
    sub.status = "past_due";
    await handleStripeEvent({ id: "evt_f1", type: "invoice.payment_failed", data: { object: { parent: { subscription_details: { subscription: sub.id } } } } });
    const until = (await prisma.user.findUniqueOrThrow({ where: { id: u.id } })).premiumUntil!;
    expect(until.getTime()).toBeGreaterThan(Date.now());
    expect(until.getTime()).toBeLessThanOrEqual(Date.now() + 3 * 86400_000 + 5000);

    sub.items.data[0].current_period_start = now() - 4 * 86400;
    await handleStripeEvent({ id: "evt_f2", type: "invoice.payment_failed", data: { object: { subscription: sub.id } } });
    expect((await getBilling(await fresh(u))).tier).toBe("free");
  });

  it("un compte déjà abonné ne peut pas ouvrir un second abonnement", async () => {
    const u = await makeUser("Payeur");
    await startCheckout(u, "https://upclose.world", { plan: "plus" });
    payCheckout([...fake.sessions.values()][0].id as string);
    await confirmCheckout(u, [...fake.sessions.values()][0].id as string);
    await expect(startCheckout(await fresh(u), "https://upclose.world", { plan: "plus" })).rejects.toSatisfy((e: unknown) => e instanceof AppError && e.code === "CONFLICT");
    expect(fake.sessions.size).toBe(1);
  });

  it("clé de test en production : seuls les comptes de recette peuvent acheter", async () => {
    const env = process.env as Record<string, string | undefined>;
    const prev = env.NODE_ENV;
    env.NODE_ENV = "production";
    try {
      const u = await makeUser("Visiteur");
      await expect(startCheckout(u, "https://upclose.world", { plan: "plus" })).rejects.toSatisfy((e: unknown) => e instanceof AppError && e.code === "FORBIDDEN");
      expect((await getBilling(u)).canBuy).toBe(false);
      const admin = await makeUser("Admin", { role: "ADMIN" });
      expect((await startCheckout(admin, "https://upclose.world", { plan: "plus" })).url).toMatch(/^https:\/\/checkout/);
    } finally {
      env.NODE_ENV = prev;
    }
  });
});
