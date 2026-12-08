import { prisma } from "@/lib/db";
import { AppError } from "@/lib/errors";
import { requireActive, type Viewer } from "@/lib/auth";
import { enforceAvailabilityLimit } from "./availability";
import { isPlanId, isPremium, plans, premiumPlan, tierOf, type Interval, type PlanId, type Tier } from "@/lib/premium";
import { FOUNDER_SEATS_PER_CITY, isPriceBookId, priceBookFor, priceBooks, type PriceBook } from "@/lib/pricing";
import { z } from "zod";
import { logSecurityEvent } from "./security";
import { safePath } from "@/lib/safe-path";
import { convertRemaining, newPeriodEnd } from "@/lib/plan-change";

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
  return typeof raw === "string" && /^\/(?!\/)[A-Za-z0-9\-_/]*$/.test(raw) && raw.length < 200 ? safePath(raw) : null;
}

export function stripeIsTestMode() {
  return (process.env.STRIPE_SECRET_KEY ?? "").startsWith("sk_test_");
}

type StripeObj = Record<string, unknown> & { id: string };

function flatten(obj: Record<string, unknown>, prefix = "", out: [string, string][] = []) {
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined || v === null) continue;
    const key = prefix ? `${prefix}[${k}]` : k;
    if (typeof v === "object") flatten(v as Record<string, unknown>, key, out);
    else out.push([key, String(v)]);
  }
  return out;
}

async function stripe(method: "GET" | "POST" | "DELETE", path: string, params?: Record<string, unknown>): Promise<StripeObj> {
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
  const json = (await res.json().catch(() => null)) as (StripeObj & { error?: { message?: string } }) | null;
  if (!res.ok || !json) {
    console.warn(`[billing] Stripe ${res.status}: ${json?.error?.message ?? "réponse illisible"}`);
    throw new AppError("INTERNAL", "Le paiement n'a pas pu démarrer. Réessaie dans un instant.");
  }
  return json;
}

function periodEnd(sub: StripeObj): Date {
  const direct = sub.current_period_end as number | undefined;
  const item = (sub.items as { data?: { current_period_end?: number }[] } | undefined)?.data?.[0]?.current_period_end;
  const ts = direct ?? item;
  return ts ? new Date(ts * 1000) : new Date(Date.now() + 31 * 86400_000);
}

async function applySubscription(userId: string, sub: StripeObj) {
  const status = sub.status as string;
  const active = status === "active" || status === "trialing";
  const end = periodEnd(sub);
  await prisma.user.update({
    where: { id: userId },
    data: {
      stripeSubscriptionId: sub.id,
      stripeCustomerId: typeof sub.customer === "string" ? sub.customer : undefined,
      premiumSource: "stripe",
      ...(isPlanId((sub.metadata as Record<string, string> | undefined)?.plan) ? { premiumPlan: (sub.metadata as Record<string, string>).plan } : {}),
      ...((sub.metadata as Record<string, string> | undefined)?.interval ? { premiumInterval: (sub.metadata as Record<string, string>).interval } : {}),
      ...(isPriceBookId((sub.metadata as Record<string, string> | undefined)?.priceBook) ? { premiumPriceBook: (sub.metadata as Record<string, string>).priceBook } : {}),
      ...((sub.metadata as Record<string, string> | undefined)?.founder ? { premiumFounder: (sub.metadata as Record<string, string>).founder === "1" } : {}),
      premiumUntil: active ? end : null,
      premiumCancelAt: sub.cancel_at_period_end ? end : null,
    },
  });
}

/** Renouvellement Stripe : si la date est passée, on relit l'abonnement (pas besoin de webhook). */
export async function refreshPremium<V extends Pick<Viewer, "id" | "premiumUntil">>(viewer: V): Promise<boolean> {
  if (isPremium(viewer)) return true;
  if (!stripeConfigured()) return false;
  const u = await prisma.user.findUnique({ where: { id: viewer.id }, select: { stripeSubscriptionId: true, premiumSource: true } });
  if (!u?.stripeSubscriptionId || u.premiumSource !== "stripe") return false;
  try {
    const sub = await stripe("GET", `/subscriptions/${u.stripeSubscriptionId}`);
    await applySubscription(viewer.id, sub);
    return sub.status === "active" || sub.status === "trialing";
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
  const u = await prisma.user.findUniqueOrThrow({ where: { id: viewer.id }, select: { premiumUntil: true, premiumSource: true, premiumCancelAt: true, premiumPlan: true, premiumInterval: true, premiumFounder: true, premiumPriceBook: true, boostCredits: true } });
  return {
    premium: isPremium(u),
    tier: tierOf(u),
    interval: (u.premiumInterval ?? "month") as Interval,
    until: u.premiumUntil?.toISOString() ?? null,
    source: u.premiumSource,
    cancelAt: u.premiumCancelAt?.toISOString() ?? null,
    founder: isPremium(u) && u.premiumFounder,
    priceBook: isPremium(u) && isPriceBookId(u.premiumPriceBook) ? u.premiumPriceBook : null,
    boostCredits: u.boostCredits,
    provider: billingMode() === "stripe" ? (stripeIsTestMode() ? "stripe-test" : "stripe") : billingMode(),
  };
}

/** Crédit d'un changement d'offre (jours restants convertis), pour l'afficher avant de payer. */
export async function planChangeCredit(viewerId: string, plan: PlanId, interval: Interval, now = new Date()) {
  const u = await prisma.user.findUnique({ where: { id: viewerId }, select: { premiumUntil: true, premiumPlan: true, premiumInterval: true } });
  const tier = tierOf(u);
  if (!u || tier === "free" || tier === plan) return { remainingDays: 0, creditDays: 0, from: tier };
  const credit = convertRemaining(
    { plan: tier, interval: (u.premiumInterval === "year" ? "year" : "month") as Interval, until: u.premiumUntil },
    { plan, interval },
    now,
  );
  return { ...credit, from: tier };
}

const checkoutSchema = z.object({
  plan: z.enum(["plus", "black"]).default("plus"),
  interval: z.enum(["month", "year"]).default("month"),
  returnTo: z.string().optional(),
});

/**
 * Offre « Membre fondateur » : Upclose+ mensuel à prix réduit pour les 500 premiers abonnés de chaque ville,
 * garanti tant qu'ils restent abonnés. Une place reste prise même si le membre résilie ensuite.
 */
export async function founderSeatsLeft(city: string | null | undefined): Promise<number> {
  const c = (city ?? "").trim();
  if (!c) return 0;
  const taken = await prisma.user.count({ where: { premiumFounder: true, city: { equals: c, mode: "insensitive" } } });
  return Math.max(0, FOUNDER_SEATS_PER_CITY - taken);
}

/** Prix d'une offre pour ce membre : grille de son pays, prix fondateur s'il y a droit (Upclose+ mensuel). */
export async function offerPrice(viewer: Pick<Viewer, "id" | "city">, book: PriceBook, plan: PlanId, interval: Interval) {
  if (plan === "plus" && interval === "month") {
    const u = await prisma.user.findUnique({ where: { id: viewer.id }, select: { premiumFounder: true, premiumUntil: true } });
    // Un fondateur encore abonné garde son prix ; sinon il faut une place libre dans sa ville.
    if ((u?.premiumFounder && isPremium(u)) || (await founderSeatsLeft(viewer.city)) > 0) return { amount: book.founderMonth, founder: true };
  }
  return { amount: book[plan][interval], founder: false };
}

/** Grille utilisée pour un membre : celle de son abonnement en cours (la monnaie d'un abonnement ne change pas), sinon celle de son pays. */
async function bookFor(userId: string, country: string | null | undefined): Promise<PriceBook> {
  const u = await prisma.user.findUnique({ where: { id: userId }, select: { premiumPriceBook: true, premiumUntil: true } });
  if (u && isPremium(u) && isPriceBookId(u.premiumPriceBook)) return priceBooks[u.premiumPriceBook];
  return priceBookFor(country);
}

export async function startCheckout(viewerIn: Viewer | null, origin: string, raw?: unknown, country?: string | null) {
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
  if (tier === plan) throw new AppError("CONFLICT", `Tu es déjà membre ${plans[plan].name}.`);
  const book = await bookFor(viewer.id, country);
  const price = await offerPrice(viewer, book, plan, interval);
  if (mode === "simulated") {
    await assertCanSimulate(viewer);
    const credit = await planChangeCredit(viewer.id, plan, interval);
    const q = new URLSearchParams({
      offre: plan,
      periode: interval,
      grille: book.id,
      ...(price.founder ? { fondateur: "1" } : {}),
      ...(retour ? { retour } : {}),
      ...(credit.remainingDays > 0 ? { depuis: credit.from, reste: String(credit.remainingDays), credit: String(credit.creditDays) } : {}),
    });
    return { url: `/premium/paiement-test?${q}` };
  }
  if (tier !== "free") return changeStripePlan(viewer.id, plan, interval, retour, book, price);
  const u = await prisma.user.findUniqueOrThrow({ where: { id: viewer.id }, select: { email: true, stripeCustomerId: true } });
  const session = await stripe("POST", "/checkout/sessions", {
    mode: "subscription",
    locale: "auto",
    client_reference_id: viewer.id,
    ...(u.stripeCustomerId ? { customer: u.stripeCustomerId } : u.email ? { customer_email: u.email } : {}),
    line_items: {
      0: {
        quantity: 1,
        price_data: {
          currency: book.currency,
          unit_amount: price.amount,
          recurring: { interval },
          product_data: { name: price.founder ? `${plans[plan].name} · Membre fondateur` : plans[plan].name },
        },
      },
    },
    metadata: { userId: viewer.id, plan, interval, priceBook: book.id, founder: price.founder ? "1" : "0" },
    subscription_data: { metadata: { userId: viewer.id, plan, interval, priceBook: book.id, founder: price.founder ? "1" : "0" } },
    success_url: `${origin}/premium/merci?session_id={CHECKOUT_SESSION_ID}${back}`,
    cancel_url: `${origin}/premium${retour ? `?retour=${encodeURIComponent(retour)}` : ""}`,
  });
  return { url: session.url as string };
}

/**
 * Membre déjà abonné par Stripe qui change d'offre (Upclose+ ↔ Black, mois ↔ an) : on modifie
 * l'abonnement existant au lieu de refuser. Stripe calcule le prorata (crédit du temps non utilisé).
 */
async function changeStripePlan(userId: string, plan: PlanId, interval: Interval, retour: string | null, book: PriceBook, price: { amount: number; founder: boolean }) {
  const u = await prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { stripeSubscriptionId: true, premiumSource: true } });
  if (!u.stripeSubscriptionId || u.premiumSource !== "stripe") {
    throw new AppError("CONFLICT", "Ton offre actuelle n'a pas été payée en ligne : elle se termine d'abord, tu pourras ensuite choisir la nouvelle.");
  }
  const sub = await stripe("GET", `/subscriptions/${u.stripeSubscriptionId}`);
  const itemId = (sub.items as { data?: { id: string }[] } | undefined)?.data?.[0]?.id;
  if (!itemId) throw new AppError("INTERNAL", "Abonnement introuvable chez le prestataire de paiement.");
  const product = await stripe("POST", "/products", { name: plans[plan].name, metadata: { plan } });
  const updated = await stripe("POST", `/subscriptions/${u.stripeSubscriptionId}`, {
    items: { 0: { id: itemId, price_data: { currency: book.currency, unit_amount: price.amount, recurring: { interval }, product: product.id } } },
    proration_behavior: "create_prorations",
    cancel_at_period_end: "false",
    metadata: { userId, plan, interval, priceBook: book.id, founder: price.founder ? "1" : "0" },
  });
  await applySubscription(userId, updated);
  const q = new URLSearchParams({ offre: plan, change: "1", ...(retour ? { retour } : {}) });
  return { url: `/premium/merci?${q}` };
}

/** Retour de Stripe Checkout : on vérifie la session auprès de Stripe avant d'activer Upclose+. */
export async function confirmCheckout(viewerIn: Viewer | null, sessionId: string) {
  const viewer = requireActive(viewerIn);
  if (!stripeConfigured() || !/^cs_[A-Za-z0-9_]+$/.test(sessionId)) return { premium: false };
  const s = await stripe("GET", `/checkout/sessions/${sessionId}`, { expand: { 0: "subscription" } });
  if (s.client_reference_id !== viewer.id) throw new AppError("FORBIDDEN", "Ce paiement ne correspond pas à ton compte.");
  if ((s.metadata as Record<string, string> | undefined)?.kind === "boost") {
    if (s.status !== "complete" || s.payment_status !== "paid") return { premium: isPremium(viewer), boost: false };
    const credits = await creditBoost(viewer.id, s.id);
    return { premium: isPremium(viewer), boost: true, boostCredits: credits };
  }
  const sub = s.subscription as StripeObj | null;
  if (s.status !== "complete" || !sub || typeof sub !== "object") return { premium: false };
  await applySubscription(viewer.id, sub);
  return { premium: sub.status === "active" || sub.status === "trialing" };
}

const simulateSchema = z.object({
  outcome: z.enum(["success", "failure"]),
  plan: z.enum(["plus", "black"]).default("plus"),
  interval: z.enum(["month", "year"]).default("month"),
  priceBook: z.string().optional(),
});

/** Paiement simulé (mode « simulated » uniquement) : aucun débit, succès ou refus au choix. */
export async function simulatePayment(viewerIn: Viewer | null, raw: unknown) {
  const viewer = requireActive(viewerIn);
  if (billingMode() !== "simulated") throw new AppError("FORBIDDEN", "Le paiement simulé n'est pas disponible.");
  await assertCanSimulate(viewer);
  const { outcome, plan, interval, priceBook } = simulateSchema.parse(raw ?? {});
  if (outcome === "failure") throw new AppError("VALIDATION", "Paiement refusé (simulation). Ton offre ne change pas, tu peux réessayer.");
  if ((await currentTier(viewer)) === plan) return { premium: true, plan, until: viewer.premiumUntil?.toISOString() ?? null };
  // Changement d'offre : le temps restant déjà payé est converti, jamais perdu.
  const credit = await planChangeCredit(viewer.id, plan, interval);
  const until = newPeriodEnd({ interval }, credit.creditDays);
  const book = isPriceBookId(priceBook) ? priceBooks[priceBook] : await bookFor(viewer.id, null);
  const price = await offerPrice(viewer, book, plan, interval);
  await prisma.user.update({
    where: { id: viewer.id },
    data: { premiumUntil: until, premiumSource: "test", premiumPlan: plan, premiumInterval: interval, premiumCancelAt: null, premiumPriceBook: book.id, ...(price.founder ? { premiumFounder: true } : {}) },
  });
  return { premium: true, plan, until: until.toISOString(), creditDays: credit.creditDays, remainingDays: credit.remainingDays };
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

/**
 * Boost : un Moment à venir est « Mis en avant » dans le feed de sa ville pendant 24 h (un seul à la fois).
 * Upclose+ : 4 par 30 jours (un par semaine). Black : 30 (un par jour). En plus, ou sans abonnement,
 * un boost acheté à l'unité est utilisé quand le quota est épuisé.
 */
export async function boostMoment(viewerIn: Viewer | null, momentId: string) {
  const viewer = requireActive(viewerIn);
  const tier = await currentTier(viewer);
  const m = await prisma.moment.findUnique({ where: { id: momentId }, select: { hostId: true, status: true, startsAt: true } });
  if (!m) throw new AppError("NOT_FOUND", "Moment introuvable.");
  if (m.hostId !== viewer.id) throw new AppError("FORBIDDEN", "Seul l'hôte peut booster ce Moment.");
  const now = new Date();
  if (m.status !== "PUBLISHED" || m.startsAt < now) throw new AppError("CONFLICT", "Seul un Moment publié et à venir peut être boosté.");
  const quota = tier === "free" ? 0 : plans[tier].boostsPerMonth;
  // Vérifications et écriture dans une transaction qui verrouille le membre : deux boosts lancés en
  // même temps (double clic, deux onglets) ne peuvent pas passer tous les deux.
  const until = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${viewer.id} FOR UPDATE`;
    const self = await tx.moment.findUnique({ where: { id: momentId }, select: { boostedUntil: true } });
    if (self?.boostedUntil && self.boostedUntil > now) throw new AppError("CONFLICT", "Ce Moment est déjà boosté.");
    const other = await tx.moment.findFirst({ where: { hostId: viewer.id, id: { not: momentId }, boostedUntil: { gt: now } }, select: { title: true } });
    if (other) throw new AppError("CONFLICT", `« ${other.title} » est déjà boosté. Un seul boost à la fois.`);
    const used = quota > 0 ? await tx.auditEvent.count({ where: { actorId: viewer.id, action: "moment.boost", createdAt: { gt: new Date(now.getTime() - 30 * 86400_000) } } }) : 0;
    let action = "moment.boost";
    if (used >= quota) {
      const me = await tx.user.findUniqueOrThrow({ where: { id: viewer.id }, select: { boostCredits: true } });
      if (me.boostCredits <= 0) {
        if (tier === "black") throw new AppError("RATE_LIMITED", `Tu as utilisé tes ${quota} boosts des 30 derniers jours.`);
        throw new AppError(
          "PREMIUM_REQUIRED",
          tier === "plus"
            ? "Tu as utilisé tes boosts de la semaine. Achète un boost à l'unité, ou passe à Black pour un boost par jour."
            : "Achète un boost à l'unité, ou passe à Upclose+ pour un boost par semaine.",
        );
      }
      await tx.user.update({ where: { id: viewer.id }, data: { boostCredits: { decrement: 1 } } });
      action = "moment.boost.credit";
    }
    const end = new Date(Math.min(now.getTime() + premiumPlan.boostHours * 3600_000, m.startsAt.getTime()));
    await tx.moment.update({ where: { id: momentId }, data: { boostedUntil: end } });
    await tx.auditEvent.create({ data: { actorId: viewer.id, action, targetType: "moment", targetId: momentId } });
    return end;
  });
  return { boostedUntil: until.toISOString() };
}

/** Ajoute un boost acheté, une seule fois par paiement (le retour de Stripe peut arriver deux fois). */
async function creditBoost(userId: string, paymentRef: string): Promise<number> {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${userId} FOR UPDATE`;
    const done = await tx.auditEvent.findFirst({ where: { action: "boost.purchase", targetType: "payment", targetId: paymentRef }, select: { id: true } });
    if (!done) {
      await tx.auditEvent.create({ data: { actorId: userId, action: "boost.purchase", targetType: "payment", targetId: paymentRef } });
      await tx.user.update({ where: { id: userId }, data: { boostCredits: { increment: 1 } } });
    }
    return (await tx.user.findUniqueOrThrow({ where: { id: userId }, select: { boostCredits: true } })).boostCredits;
  });
}

const boostCheckoutSchema = z.object({ returnTo: z.string().optional() });

/** Achat d'un boost à l'unité (Stripe, paiement unique, ou paiement simulé en recette). Prix selon le pays. */
export async function startBoostCheckout(viewerIn: Viewer | null, origin: string, raw?: unknown, country?: string | null) {
  const viewer = requireActive(viewerIn);
  const mode = billingMode();
  if (mode === "off") throw new AppError("FORBIDDEN", "Les boosts à l'unité ouvrent bientôt.");
  if (viewer.isDemo && mode !== "simulated") throw new AppError("FORBIDDEN", "Les comptes d'exemple ne peuvent pas acheter.");
  const retour = safeReturn(boostCheckoutSchema.parse(raw ?? {}).returnTo);
  const book = await bookFor(viewer.id, country);
  if (mode === "simulated") {
    await assertCanSimulate(viewer);
    return { url: `/premium/paiement-test?${new URLSearchParams({ achat: "boost", grille: book.id, ...(retour ? { retour } : {}) })}` };
  }
  const u = await prisma.user.findUniqueOrThrow({ where: { id: viewer.id }, select: { email: true, stripeCustomerId: true } });
  const back = retour ? `&retour=${encodeURIComponent(retour)}` : "";
  const session = await stripe("POST", "/checkout/sessions", {
    mode: "payment",
    locale: "auto",
    client_reference_id: viewer.id,
    ...(u.stripeCustomerId ? { customer: u.stripeCustomerId } : u.email ? { customer_email: u.email } : {}),
    line_items: { 0: { quantity: 1, price_data: { currency: book.currency, unit_amount: book.boost, product_data: { name: "Boost Upclose · 24 h en tête du fil" } } } },
    metadata: { userId: viewer.id, kind: "boost", priceBook: book.id },
    success_url: `${origin}/premium/merci?session_id={CHECKOUT_SESSION_ID}&achat=boost${back}`,
    cancel_url: `${origin}/premium${retour ? `?retour=${encodeURIComponent(retour)}` : ""}`,
  });
  return { url: session.url as string };
}

/** Boost à l'unité en paiement simulé (recette) : aucun débit. */
export async function simulateBoostPayment(viewerIn: Viewer | null, raw: unknown) {
  const viewer = requireActive(viewerIn);
  if (billingMode() !== "simulated") throw new AppError("FORBIDDEN", "Le paiement simulé n'est pas disponible.");
  await assertCanSimulate(viewer);
  const { outcome } = z.object({ outcome: z.enum(["success", "failure"]) }).parse(raw ?? {});
  if (outcome === "failure") throw new AppError("VALIDATION", "Paiement refusé (simulation). Rien n'a été débité, tu peux réessayer.");
  return { boostCredits: await creditBoost(viewer.id, `test:${viewer.id}:${Date.now()}:${Math.random().toString(36).slice(2)}`) };
}
