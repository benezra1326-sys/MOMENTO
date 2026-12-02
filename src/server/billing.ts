import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { requireActive, type Viewer } from "@/lib/auth";
import { enforceAvailabilityLimit } from "./availability";
import { isPlanId, isPremium, plans, premiumPlan, tierOf, type Interval, type PlanId, type Tier } from "@/lib/premium";
import { z } from "zod";
import { createHmac, timingSafeEqual } from "node:crypto";
import { logSecurityEvent } from "./security";

/**
 * Le paiement simulé donne l'abonnement sans payer : en production il est réservé aux comptes de
 * recette (administrateurs, comptes « recette_… », adresses listées dans BILLING_TEST_EMAILS).
 * SIMULATED_BILLING_OPEN=true le rouvre à tout le monde (déconseillé).
 */
export async function canSimulatePayment(viewer: Pick<Viewer, "id" | "role">): Promise<boolean> {
  if (process.env.NODE_ENV !== "production" || process.env.SIMULATED_BILLING_OPEN === "true") return true;
  if (viewer.role === "ADMIN" || viewer.id.startsWith("recette_")) return true;
  const allowed = (process.env.BILLING_TEST_EMAILS ?? "").split(",").map((e) => e.trim().toLowerCase()).filter(Boolean);
  if (!allowed.length) return false;
  const u = await prisma.user.findUnique({ where: { id: viewer.id }, select: { email: true } });
  return !!u?.email && allowed.includes(u.email.toLowerCase());
}

async function assertCanSimulate(viewer: Viewer) {
  if (await canSimulatePayment(viewer)) return;
  await logSecurityEvent("payment_simulation_denied", { userId: viewer.id });
  throw new AppError("FORBIDDEN", "L'abonnement Upclose+ ouvre bientôt.");
}

/**
 * Paiement Upclose+, trois modes explicites (variable BILLING_MODE) :
 * - « stripe » : Stripe Checkout (clé sk_test_… en test, sk_live_… en réel). Sans clé, les ventes sont fermées.
 * - « simulated » : boutons « Simuler un succès / un refus », aucun débit. Pour la recette.
 * - « off » (défaut en production si rien n'est configuré) : ventes fermées.
 * Jamais de bascule automatique vers le simulateur en production.
 */
export type BillingMode = "stripe" | "simulated" | "off";

export function billingMode(): BillingMode {
  const m = process.env.BILLING_MODE;
  if (m === "stripe") return process.env.STRIPE_SECRET_KEY ? "stripe" : "off";
  if (m === "simulated") return "simulated";
  if (m === "off") return "off";
  if (process.env.STRIPE_SECRET_KEY) return "stripe";
  return process.env.NODE_ENV === "production" ? "off" : "simulated";
}

export function stripeConfigured() {
  return billingMode() === "stripe";
}

/** Destination de retour après l'achat : un chemin interne uniquement. */
export function safeReturn(raw: unknown): string | null {
  return typeof raw === "string" && /^\/(?!\/)[A-Za-z0-9\-_/]*$/.test(raw) && raw.length < 200 ? raw : null;
}

export function stripeIsTestMode() {
  return (process.env.STRIPE_SECRET_KEY ?? "").startsWith("sk_test_");
}

export type StripeObj = Record<string, unknown> & { id: string };

function flatten(obj: Record<string, unknown>, prefix = "", out: [string, string][] = []) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === "object") flatten(v as Record<string, unknown>, key, out);
    else out.push([key, String(v)]);
  }
  return out;
}

/** Appel brut à l'API Stripe : renvoie le statut HTTP, ne jette pas sur une erreur Stripe. */
async function stripeCall(method: "GET" | "POST" | "DELETE", path: string, params?: Record<string, unknown>) {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) throw new AppError("INTERNAL", "Paiement non configuré.");
  const body = params ? new URLSearchParams(flatten(params)).toString() : undefined;
  const url = `https://api.stripe.com/v1${path}${method === "GET" && body ? `?${body}` : ""}`;
  const res = await fetch(url, {
    method,
    headers: { authorization: `Bearer ${key}`, ...(method === "POST" ? { "content-type": "application/x-www-form-urlencoded" } : {}) },
    body: method === "POST" ? body : undefined,
    cache: "no-store",
  });
  const json = (await res.json().catch(() => null)) as (StripeObj & { error?: { message?: string; code?: string } }) | null;
  return { status: res.status, ok: res.ok && !!json, json };
}

export async function stripe(method: "GET" | "POST" | "DELETE", path: string, params?: Record<string, unknown>, failMessage = "Le paiement n'a pas pu démarrer. Réessaie dans un instant."): Promise<StripeObj> {
  const r = await stripeCall(method, path, params);
  if (!r.ok || !r.json) {
    console.warn(`[billing] Stripe ${method} ${path.split("/").slice(0, 2).join("/")} ${r.status}: ${r.json?.error?.message ?? "réponse illisible"}`);
    throw new AppError("INTERNAL", failMessage);
  }
  return r.json;
}

/**
 * Produit Stripe de chaque offre, à identifiant fixe (upclose_plus, upclose_black), créé au premier achat.
 * Le montant n'y est pas stocké : il vient toujours de `plans` côté serveur, jamais du navigateur.
 */
const productCache = new Map<PlanId, string>();
async function ensureProduct(plan: PlanId): Promise<string> {
  const id = `upclose_${plan}`;
  if (productCache.has(plan)) return id;
  const got = await stripeCall("GET", `/products/${id}`);
  if (!got.ok) await stripe("POST", "/products", { id, name: plans[plan].name });
  productCache.set(plan, id);
  return id;
}

async function priceData(plan: PlanId, interval: Interval) {
  return { currency: "eur", unit_amount: plans[plan][interval], recurring: { interval }, product: await ensureProduct(plan) };
}

type SubItem = { id: string; current_period_end?: number; current_period_start?: number; price?: { unit_amount?: number; currency?: string; product?: string | { id: string }; recurring?: { interval?: string } } };
function subItem(sub: StripeObj): SubItem | undefined {
  return (sub.items as { data?: SubItem[] } | undefined)?.data?.[0];
}

function periodEnd(sub: StripeObj): Date {
  const ts = (sub.current_period_end as number | undefined) ?? subItem(sub)?.current_period_end;
  return ts ? new Date(ts * 1000) : new Date(Date.now() + 31 * 86400_000);
}

/** Paiement de renouvellement refusé : Stripe réessaie quelques jours, on garde l'accès 3 jours après l'échéance. */
const PAST_DUE_GRACE_MS = 3 * 86400_000;

/**
 * Applique l'état réel d'un abonnement Stripe au membre. L'offre est celle du produit Stripe facturé
 * (upclose_plus / upclose_black, créés par le serveur), à défaut les métadonnées posées par le serveur.
 * Un changement de prix plus tard ne coupe pas les abonnés existants : ils gardent leur tarif.
 */
export async function applySubscription(userId: string, sub: StripeObj) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { stripeSubscriptionId: true, premiumUntil: true, premiumPlan: true } });
  if (!user) return;
  const status = sub.status as string;
  const meta = (sub.metadata as Record<string, string> | undefined) ?? {};
  const item = subItem(sub);
  const product = item?.price?.product;
  const productPlan = typeof product === "string" ? product.replace(/^upclose_/, "") : null;
  const plan: PlanId | null = isPlanId(productPlan) ? productPlan : isPlanId(meta.plan) ? meta.plan : null;
  const interval: Interval = (item?.price?.recurring?.interval ?? meta.interval) === "year" ? "year" : "month";
  const valid = !!plan && (!item?.price || item.price.currency === "eur");
  // Un ancien abonnement (remplacé) qui se termine ne doit pas couper le nouveau.
  if (user.stripeSubscriptionId && user.stripeSubscriptionId !== sub.id && status !== "active" && status !== "trialing") return;
  const end = periodEnd(sub);
  let until: Date | null = null;
  if ((status === "active" || status === "trialing") && valid) until = end;
  else if (status === "past_due" && valid) {
    const startTs = (sub.current_period_start as number | undefined) ?? subItem(sub)?.current_period_start;
    const graceEnd = (startTs ? startTs * 1000 : Date.now()) + PAST_DUE_GRACE_MS;
    until = graceEnd > Date.now() ? new Date(Math.min(end.getTime(), graceEnd)) : null;
  }
  const wasPremium = isPremium(user);
  await prisma.user.update({
    where: { id: userId },
    data: {
      stripeSubscriptionId: sub.id,
      stripeCustomerId: typeof sub.customer === "string" ? sub.customer : undefined,
      premiumSource: "stripe",
      ...(plan ? { premiumPlan: plan, premiumInterval: interval } : {}),
      premiumUntil: until,
      premiumCancelAt: until && sub.cancel_at_period_end ? end : null,
    },
  });
  // Fin de l'abonnement : les dispos en trop passent en brouillon (jamais supprimées).
  if (wasPremium && !until) await enforceAvailabilityLimit(userId, "free");
}

/** Renouvellement Stripe : si la date est passée, on relit l'abonnement (filet de sécurité en plus du webhook). */
export async function refreshPremium<V extends Pick<Viewer, "id" | "premiumUntil">>(viewer: V): Promise<boolean> {
  if (isPremium(viewer)) return true;
  if (!stripeConfigured()) return false;
  const u = await prisma.user.findUnique({ where: { id: viewer.id }, select: { stripeSubscriptionId: true, premiumSource: true } });
  if (!u?.stripeSubscriptionId || u.premiumSource !== "stripe") return false;
  try {
    const sub = await stripe("GET", `/subscriptions/${u.stripeSubscriptionId}`);
    await applySubscription(viewer.id, sub);
    const after = await prisma.user.findUnique({ where: { id: viewer.id }, select: { premiumUntil: true } });
    return isPremium(after);
  } catch {
    return false;
  }
}

/** Offre réelle du membre (après relecture Stripe si besoin). */
export async function currentTier(viewer: Pick<Viewer, "id" | "premiumUntil" | "premiumPlan">): Promise<Tier> {
  if (isPremium(viewer)) return tierOf(viewer);
  if (!(await refreshPremium(viewer))) return "free";
  const u = await prisma.user.findUnique({ where: { id: viewer.id }, select: { premiumUntil: true, premiumPlan: true } });
  return tierOf(u);
}

export async function getBilling(viewerIn: Viewer | null) {
  const viewer = requireActive(viewerIn);
  await refreshPremium(viewer);
  const u = await prisma.user.findUniqueOrThrow({ where: { id: viewer.id }, select: { premiumUntil: true, premiumSource: true, premiumCancelAt: true, premiumPlan: true, premiumInterval: true, stripeCustomerId: true } });
  return {
    premium: isPremium(u),
    tier: tierOf(u),
    interval: (u.premiumInterval ?? "month") as Interval,
    until: u.premiumUntil?.toISOString() ?? null,
    source: u.premiumSource,
    cancelAt: u.premiumCancelAt?.toISOString() ?? null,
    provider: billingMode() === "stripe" ? (stripeIsTestMode() ? "stripe-test" : "stripe") : billingMode(),
    /** Ce membre peut acheter (en test Stripe ou simulé en production : comptes de recette seulement). */
    canBuy: billingMode() !== "off" && (billingMode() === "stripe" && !stripeIsTestMode() ? true : await canSimulatePayment(viewer)),
    /** Espace Stripe (carte, factures) disponible pour ce membre. */
    canManage: billingMode() === "stripe" && !!u.stripeCustomerId,
  };
}

const checkoutSchema = z.object({
  plan: z.enum(["plus", "black"]).default("plus"),
  interval: z.enum(["month", "year"]).default("month"),
  returnTo: z.string().optional(),
});

export async function startCheckout(viewerIn: Viewer | null, origin: string, raw?: unknown) {
  const viewer = requireActive(viewerIn);
  const mode = billingMode();
  if (mode === "off") throw new AppError("FORBIDDEN", "L'abonnement Upclose+ ouvre bientôt.");
  const input = checkoutSchema.parse(raw ?? {});
  const retour = safeReturn(input.returnTo);
  const plan = input.plan;
  const interval = input.interval;
  const back = retour ? `&retour=${encodeURIComponent(retour)}` : "";
  // Paiement réel : jamais pour un compte d'exemple. Le paiement simulé (recette) reste ouvert à tous les comptes.
  if (viewer.isDemo && mode !== "simulated") throw new AppError("FORBIDDEN", "Les comptes d'exemple ne peuvent pas s'abonner.");
  const tier = await currentTier(viewer);
  if (mode === "simulated") {
    if (tier === plan) throw new AppError("CONFLICT", `Tu es déjà membre ${plans[plan].name}.`);
    await assertCanSimulate(viewer);
    const q = new URLSearchParams({ offre: plan, periode: interval, ...(retour ? { retour } : {}) });
    return { url: `/premium/paiement-test?${q}` };
  }
  // Clé Stripe de test en production : seuls les comptes de recette peuvent tester, les autres voient « bientôt ».
  if (stripeIsTestMode()) await assertCanSimulate(viewer);
  if (tier !== "free") {
    // Déjà abonné via Stripe : on modifie l'abonnement existant (jamais un second abonnement).
    await changePlan(viewer, { plan, interval });
    const q = new URLSearchParams({ change: "1", offre: plan, ...(retour ? { retour } : {}) });
    return { url: `/premium/merci?${q}` };
  }
  const u = await prisma.user.findUniqueOrThrow({ where: { id: viewer.id }, select: { email: true, stripeCustomerId: true } });
  const session = await stripe("POST", "/checkout/sessions", {
    mode: "subscription",
    locale: "fr",
    client_reference_id: viewer.id,
    ...(u.stripeCustomerId ? { customer: u.stripeCustomerId } : u.email ? { customer_email: u.email } : {}),
    line_items: { 0: { quantity: 1, price_data: await priceData(plan, interval) } },
    metadata: { userId: viewer.id, plan, interval },
    subscription_data: { metadata: { userId: viewer.id, plan, interval } },
    success_url: `${origin}/premium/merci?session_id={CHECKOUT_SESSION_ID}&offre=${plan}${back}`,
    cancel_url: `${origin}/premium${retour ? `?retour=${encodeURIComponent(retour)}` : ""}`,
  });
  return { url: session.url as string };
}

async function activeStripeSubscription(viewer: Viewer) {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: viewer.id }, select: { premiumSource: true, stripeSubscriptionId: true } });
  if (u.premiumSource !== "stripe" || !u.stripeSubscriptionId || !stripeConfigured()) {
    throw new AppError("CONFLICT", "Aucun abonnement en cours à modifier.");
  }
  const sub = await stripe("GET", `/subscriptions/${u.stripeSubscriptionId}`);
  if (!["active", "trialing", "past_due"].includes(sub.status as string)) throw new AppError("CONFLICT", "Aucun abonnement en cours à modifier.");
  return sub;
}

/**
 * Changement d'offre ou de période sur l'abonnement Stripe en cours (Upclose+ ↔ Black, mensuel ↔ annuel).
 * La différence est calculée au prorata par Stripe et facturée tout de suite ; si la carte est refusée,
 * rien ne change. Le montant vient toujours de `plans` côté serveur.
 */
export async function changePlan(viewer: Viewer, input: { plan: PlanId; interval: Interval }) {
  const sub = await activeStripeSubscription(viewer);
  const meta = (sub.metadata as Record<string, string> | undefined) ?? {};
  const item = subItem(sub);
  if (!item) throw new AppError("INTERNAL", "Abonnement illisible. Réessaie dans un instant.");
  if (meta.plan === input.plan && (meta.interval ?? "month") === input.interval && !sub.cancel_at_period_end) {
    throw new AppError("CONFLICT", `Tu es déjà membre ${plans[input.plan].name}.`);
  }
  const updated = await stripe(
    "POST",
    `/subscriptions/${sub.id}`,
    {
      items: { 0: { id: item.id, price_data: await priceData(input.plan, input.interval) } },
      proration_behavior: "always_invoice",
      payment_behavior: "error_if_incomplete",
      cancel_at_period_end: "false",
      metadata: { userId: viewer.id, plan: input.plan, interval: input.interval },
    },
    "Le changement d'offre n'a pas pu être payé. Vérifie ta carte dans « Gérer mon paiement », puis réessaie.",
  );
  await applySubscription(viewer.id, updated);
  return { plan: input.plan, interval: input.interval };
}

/** Annule une résiliation programmée : l'abonnement continue normalement. */
export async function resumePremium(viewerIn: Viewer | null) {
  const viewer = requireActive(viewerIn);
  const sub = await activeStripeSubscription(viewer);
  const updated = await stripe("POST", `/subscriptions/${sub.id}`, { cancel_at_period_end: "false" });
  await applySubscription(viewer.id, updated);
  return { resumed: true };
}

/** Espace client Stripe : carte bancaire, factures, résiliation. */
export async function openBillingPortal(viewerIn: Viewer | null, origin: string) {
  const viewer = requireActive(viewerIn);
  if (!stripeConfigured()) throw new AppError("CONFLICT", "Aucun paiement à gérer.");
  const u = await prisma.user.findUniqueOrThrow({ where: { id: viewer.id }, select: { stripeCustomerId: true } });
  if (!u.stripeCustomerId) throw new AppError("CONFLICT", "Aucun paiement à gérer.");
  const portal = await stripe("POST", "/billing_portal/sessions", {
    customer: u.stripeCustomerId,
    return_url: `${origin}/premium`,
    locale: "fr",
    ...(process.env.STRIPE_PORTAL_CONFIG ? { configuration: process.env.STRIPE_PORTAL_CONFIG } : {}),
  });
  return { url: portal.url as string };
}

/** Retour de Stripe Checkout : on vérifie la session auprès de Stripe avant d'activer l'offre. */
export async function confirmCheckout(viewerIn: Viewer | null, sessionId: string) {
  const viewer = requireActive(viewerIn);
  if (!stripeConfigured() || !/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return { premium: false };
  const s = await stripe("GET", `/checkout/sessions/${sessionId}`, { expand: { 0: "subscription" } });
  if (s.client_reference_id !== viewer.id) throw new AppError("FORBIDDEN", "Ce paiement ne correspond pas à ton compte.");
  const sub = s.subscription as StripeObj | null;
  if (s.status !== "complete" || !sub || typeof sub !== "object") return { premium: false };
  await applySubscription(viewer.id, sub);
  const after = await prisma.user.findUnique({ where: { id: viewer.id }, select: { premiumUntil: true } });
  return { premium: isPremium(after) };
}

/* ───────────── Webhook Stripe ───────────── */

/**
 * Vérifie la signature Stripe (en-tête Stripe-Signature, HMAC-SHA256 du corps brut) et la fraîcheur
 * de l'horodatage (5 min). Plusieurs secrets séparés par des virgules sont acceptés (rotation).
 */
export function verifyStripeSignature(payload: string, header: string | null, secrets: string, now = Date.now(), toleranceSec = 300): boolean {
  if (!header || !secrets) return false;
  const parts = header.split(",").map((p) => p.trim().split("="));
  const t = Number(parts.find(([k]) => k === "t")?.[1]);
  const sigs = parts.filter(([k]) => k === "v1").map(([, v]) => v ?? "");
  if (!Number.isFinite(t) || !sigs.length || Math.abs(now / 1000 - t) > toleranceSec) return false;
  for (const secret of secrets.split(",").map((s) => s.trim()).filter(Boolean)) {
    const expected = Buffer.from(createHmac("sha256", secret).update(`${t}.${payload}`).digest("hex"));
    for (const sig of sigs) {
      const given = Buffer.from(sig);
      if (given.length === expected.length && timingSafeEqual(given, expected)) return true;
    }
  }
  return false;
}

async function userForSubscription(sub: StripeObj): Promise<string | null> {
  const metaUser = (sub.metadata as Record<string, string> | undefined)?.userId;
  if (metaUser) {
    const u = await prisma.user.findUnique({ where: { id: metaUser }, select: { id: true } });
    if (u) return u.id;
  }
  const bySub = await prisma.user.findUnique({ where: { stripeSubscriptionId: sub.id }, select: { id: true } });
  if (bySub) return bySub.id;
  if (typeof sub.customer === "string") {
    const byCustomer = await prisma.user.findUnique({ where: { stripeCustomerId: sub.customer }, select: { id: true } });
    if (byCustomer) return byCustomer.id;
  }
  return null;
}

function invoiceSubscriptionId(inv: Record<string, unknown>): string | null {
  if (typeof inv.subscription === "string") return inv.subscription;
  const parent = inv.parent as { subscription_details?: { subscription?: string } } | undefined;
  return parent?.subscription_details?.subscription ?? null;
}

/**
 * Traite un événement Stripe déjà authentifié. On relit toujours l'abonnement auprès de Stripe :
 * l'ordre d'arrivée des événements n'a donc pas d'importance. Chaque événement n'est traité qu'une fois.
 */
export async function handleStripeEvent(event: { id: string; type: string; data?: { object?: Record<string, unknown> } }) {
  const done = await prisma.auditEvent.findFirst({ where: { targetType: "stripe:event", targetId: event.id }, select: { id: true } });
  if (done) return { duplicate: true };
  const obj = event.data?.object ?? {};
  let subId: string | null = null;
  if (event.type === "checkout.session.completed" && obj.mode === "subscription") subId = typeof obj.subscription === "string" ? obj.subscription : null;
  else if (event.type.startsWith("customer.subscription.")) subId = typeof obj.id === "string" ? obj.id : null;
  else if (event.type === "invoice.paid" || event.type === "invoice.payment_failed" || event.type === "invoice.payment_succeeded") subId = invoiceSubscriptionId(obj);
  let userId: string | null = null;
  if (subId) {
    const sub = await stripe("GET", `/subscriptions/${subId}`);
    userId = await userForSubscription(sub);
    if (userId) await applySubscription(userId, sub);
    else console.warn(`[billing] webhook ${event.type}: aucun membre pour ${subId}`);
  }
  await prisma.auditEvent.create({ data: { actorId: userId ?? "system", action: `stripe.${event.type}`, targetType: "stripe:event", targetId: event.id } });
  return { handled: !!subId, userId };
}

const simulateSchema = z.object({
  outcome: z.enum(["success", "failure"]),
  plan: z.enum(["plus", "black"]).default("plus"),
  interval: z.enum(["month", "year"]).default("month"),
});

/** Paiement simulé (mode « simulated » uniquement) : aucun débit, succès ou refus au choix. */
export async function simulatePayment(viewerIn: Viewer | null, raw: unknown) {
  const viewer = requireActive(viewerIn);
  if (billingMode() !== "simulated") throw new AppError("FORBIDDEN", "Le paiement simulé n'est pas disponible.");
  await assertCanSimulate(viewer);
  const { outcome, plan, interval } = simulateSchema.parse(raw ?? {});
  if (outcome === "failure") throw new AppError("VALIDATION", "Paiement refusé (simulation). Ton offre ne change pas, tu peux réessayer.");
  if ((await currentTier(viewer)) === plan) return { premium: true, plan, until: viewer.premiumUntil?.toISOString() ?? null };
  const until = new Date(Date.now() + (interval === "year" ? 365 : 30) * 86400_000);
  await prisma.user.update({
    where: { id: viewer.id },
    data: { premiumUntil: until, premiumSource: "test", premiumPlan: plan, premiumInterval: interval, premiumCancelAt: null },
  });
  return { premium: true, plan, until: until.toISOString() };
}

/** Suppression de compte : l'abonnement Stripe est arrêté tout de suite, plus aucun prélèvement. */
export async function endBillingForDeletedAccount(userId: string) {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { stripeSubscriptionId: true, premiumSource: true } });
  if (u?.stripeSubscriptionId && u.premiumSource === "stripe" && process.env.STRIPE_SECRET_KEY) {
    await stripe("DELETE", `/subscriptions/${u.stripeSubscriptionId}`);
  }
  await prisma.user.update({ where: { id: userId }, data: { premiumUntil: null, premiumCancelAt: null, premiumSource: null, premiumPlan: null } });
}

/** Résiliation : Stripe garde l'accès jusqu'à la fin du mois payé ; un paiement de test s'arrête tout de suite. */
export async function cancelPremium(viewerIn: Viewer | null) {
  const viewer = requireActive(viewerIn);
  const u = await prisma.user.findUniqueOrThrow({ where: { id: viewer.id }, select: { premiumSource: true, stripeSubscriptionId: true, premiumUntil: true } });
  if (u.premiumSource === "stripe" && u.stripeSubscriptionId && stripeConfigured()) {
    const sub = await stripe("POST", `/subscriptions/${u.stripeSubscriptionId}`, { cancel_at_period_end: "true" });
    await applySubscription(viewer.id, sub);
    return { cancelAt: periodEnd(sub).toISOString(), immediate: false };
  }
  await prisma.user.update({ where: { id: viewer.id }, data: { premiumUntil: null, premiumCancelAt: null, premiumSource: null, premiumPlan: null } });
  // Dispos en trop : gardées en brouillon (jamais supprimées), le membre choisit ensuite laquelle reste active.
  const drafted = await enforceAvailabilityLimit(viewer.id, "free");
  return { cancelAt: new Date().toISOString(), immediate: true, drafted };
}

export async function requirePremium(viewer: Viewer, message: string) {
  if (await refreshPremium(viewer)) return;
  throw new AppError("PREMIUM_REQUIRED", message);
}

export async function requireTier(viewer: Viewer, need: PlanId, message: string): Promise<Tier> {
  const tier = await currentTier(viewer);
  if (tier === "black" || tier === need) return tier;
  throw new AppError("PREMIUM_REQUIRED", message);
}

/** Boost : un Moment à venir est « Mis en avant » dans le feed de sa ville pendant 24 h (un seul à la fois, quota mensuel). */
export async function boostMoment(viewerIn: Viewer | null, momentId: string) {
  const viewer = requireActive(viewerIn);
  const tier = await requireTier(viewer, "plus", "Le boost fait partie d'Upclose+ et d'Upclose Black.");
  const m = await prisma.moment.findUnique({ where: { id: momentId }, select: { hostId: true, status: true, startsAt: true } });
  if (!m) throw new AppError("NOT_FOUND", "Moment introuvable.");
  if (m.hostId !== viewer.id) throw new AppError("FORBIDDEN", "Seul l'hôte peut booster ce Moment.");
  const now = new Date();
  if (m.status !== "PUBLISHED" || m.startsAt < now) throw new AppError("CONFLICT", "Seul un Moment publié et à venir peut être boosté.");
  const other = await prisma.moment.findFirst({ where: { hostId: viewer.id, id: { not: momentId }, boostedUntil: { gt: now } }, select: { title: true } });
  if (other) throw new AppError("CONFLICT", `« ${other.title} » est déjà boosté. Un seul boost à la fois.`);
  const quota = plans[tier as PlanId].boostsPerMonth;
  const used = await prisma.auditEvent.count({ where: { actorId: viewer.id, action: "moment.boost", createdAt: { gt: new Date(now.getTime() - 30 * 86400_000) } } });
  if (used >= quota) {
    throw new AppError(
      tier === "black" ? "RATE_LIMITED" : "PREMIUM_REQUIRED",
      tier === "black" ? `Tu as utilisé tes ${quota} boosts des 30 derniers jours.` : "Tu as utilisé ton boost du mois. Upclose Black en donne 4 par mois.",
    );
  }
  const until = new Date(Math.min(now.getTime() + premiumPlan.boostHours * 3600_000, m.startsAt.getTime()));
  await prisma.moment.update({ where: { id: momentId }, data: { boostedUntil: until } });
  await prisma.auditEvent.create({ data: { actorId: viewer.id, action: "moment.boost", targetType: "moment", targetId: momentId } });
  return { boostedUntil: until.toISOString() };
}
