import { businessDay, zonedParts, zoneLabel } from '../time.js';
import { formatKes } from '../utils.js';

export const PLAN_KEYS = ['standard', 'premium'];

export const PLAN_LABELS = { standard: 'Standard', premium: 'Premium' };

export const planLabel = (planKey) => PLAN_LABELS[planKey] ?? planKey;

// A plan price for display: "Free" at zero, "" when it is not a number.
export function formatPrice(amount) {
  if (!Number.isFinite(amount)) return '';
  if (amount === 0) return 'Free';
  return formatKes(amount);
}

export const formatKesPerMonth = (amount) => (amount === 0 ? 'Free' : `${formatPrice(amount)} / month`);

export const getPlan = (category, planKey) => category?.plans?.[planKey] ?? null;

export const planPrice = (category, planKey) => getPlan(category, planKey)?.price ?? null;

export function upgradeCost(category) {
  const s = planPrice(category, 'standard');
  const p = planPrice(category, 'premium');
  if (s === null || p === null) return null;
  return p - s;
}

export function priceRange(categories) {
  const prices = categories.flatMap((c) => PLAN_KEYS.map((k) => planPrice(c, k))).filter((n) => n !== null);
  if (!prices.length) return null;
  return { min: Math.min(...prices), max: Math.max(...prices) };
}

export function summarizePlan(category, planKey) {
  const plan = getPlan(category, planKey);
  if (!plan) return null;
  return {
    categoryId: category.id,
    categoryName: category.name,
    planKey,
    label: planLabel(planKey),
    price: plan.price,
    priceText: formatPrice(plan.price),
    perMonthText: formatKesPerMonth(plan.price),
    itemsLimit: plan.limits.items,
    topBenefits: plan.topBenefits,
    badge: plan.badge,
  };
}

// ---- Public plan comparison -------------------------------------------------------------------------------------------

export const PLAN_FEATURE_GROUPS = ['Visibility', 'Catalog', 'Promotions', 'Tools', 'Support'];

const featureKey = (text) => text.replace(/\d+/g, '…');

// Lines up the Standard and Premium feature lists group by group. Two lines that differ only in their numbers
// ("Up to 7 photos" / "Up to 15 photos") become one row with a different text in each plan.
export function compareFeatureRows(standard, premium) {
  const rows = [];
  for (const group of PLAN_FEATURE_GROUPS) {
    const map = new Map();
    for (const text of standard?.features?.[group] ?? []) map.set(featureKey(text), { label: featureKey(text), standard: text });
    for (const text of premium?.features?.[group] ?? []) {
      const key = featureKey(text);
      map.set(key, { ...(map.get(key) ?? { label: key }), premium: text });
    }
    if (map.size) rows.push({ group, items: [...map.values()] });
  }
  return rows;
}

// Groups the business types by what they pay, cheapest first, so the public page can say "these types pay X and Y".
export function priceBands(categories) {
  const bands = new Map();
  for (const category of categories ?? []) {
    const standard = planPrice(category, 'standard');
    const premium = planPrice(category, 'premium');
    if (standard === null || premium === null) continue;
    const key = `${standard}:${premium}`;
    if (!bands.has(key)) bands.set(key, { key, standard, premium, categories: [] });
    bands.get(key).categories.push({ id: category.id, name: category.name });
  }
  return [...bands.values()].sort((a, b) => a.standard - b.standard || a.premium - b.premium);
}

export const DAY_MS = 86_400_000;
const isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v);
const nairobiDay = (d) => {
  const day = businessDay(d);
  if (!day) throw new RangeError(`Not an instant: ${String(d)}`);
  return day;
};
const toDay = (v) => (isDay(v) ? v : nairobiDay(v));
const fromDay = (day) => new Date(`${day}T00:00:00Z`);
const diffDays = (a, b) => Math.round((fromDay(a) - fromDay(b)) / DAY_MS);

function shiftMonths(day, n) {
  const [y, m, d] = day.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1 + n, 1));
  const last = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), Math.min(d, last)));
}

export const addCalendarMonth = (date) => shiftMonths(toDay(date), 1);

export const graceEndsAt = (paidUntil, graceDays = 1) => new Date(fromDay(toDay(paidUntil)).getTime() + graceDays * DAY_MS);

export function listingState(paidUntil, now = new Date(), graceDays = 1) {
  const today = toDay(now);
  const paid = toDay(paidUntil);
  if (today <= paid) return 'active';
  if (today <= graceEndsAt(paid, graceDays).toISOString().slice(0, 10)) return 'grace';
  return 'expired';
}

export function categoryChangeQuote({ oldPrice, newPrice, paidUntil, now = new Date() }) {
  const base = { appliesFromNextRenewal: true, newMonthlyPrice: newPrice };
  if (newPrice <= oldPrice) return { extraDueNow: 0, ...base };
  const end = toDay(paidUntil);
  const monthDays = diffDays(end, shiftMonths(end, -1).toISOString().slice(0, 10));
  const left = Math.min(monthDays, Math.max(0, diffDays(end, toDay(now))));
  return { extraDueNow: Math.ceil(((newPrice - oldPrice) * left) / monthDays), ...base };
}

/**
 * Renewing on the other plan moves the days still left in the current period to it at once: going up charges the prorated
 * difference for those days (switchDue), going down gives it back as credit (switchCredit). No days left, nothing either way.
 * Same rule and rounding as the database's plan_switch_quote (migration 0139).
 */
export function planSwitchQuote({ oldPrice, newPrice, paidUntil, now = new Date() }) {
  let left = 0;
  let due = 0;
  let back = 0;
  if (paidUntil && oldPrice != null && newPrice != null && newPrice !== oldPrice) {
    const end = toDay(paidUntil);
    const monthDays = diffDays(end, shiftMonths(end, -1).toISOString().slice(0, 10));
    left = Math.min(monthDays, Math.max(0, diffDays(end, toDay(now))));
    if (newPrice > oldPrice) due = Math.ceil(((newPrice - oldPrice) * left) / monthDays);
    else back = Math.floor(((oldPrice - newPrice) * left) / monthDays);
  }
  return { switchDue: due, switchCredit: back, daysLeft: left, oldMonthlyPrice: oldPrice, newMonthlyPrice: newPrice, appliesFromNextRenewal: false };
}

export const daysLeft = (paidUntil, now = new Date()) => (paidUntil ? diffDays(toDay(paidUntil), toDay(now)) : null);

// Whole months from day a to day b, counted like Postgres age(): 31 Jan to 28 Feb is 0 months, 31 Jan to 3 Mar is 1.
const wholeMonths = (a, b) => {
  const [ya, ma, da] = a.split('-').map(Number);
  const [yb, mb, db] = b.split('-').map(Number);
  return (yb - ya) * 12 + (mb - ma) - (db < da ? 1 : 0);
};

export const RENEW_MONTH_CHOICES = [1, 3, 6, 12];

/**
 * What a renewal paid now adds, by the same rule the server credits with (mpesa_settle_business) and asks
 * Safaricom for (mpesa_stk_prepare):
 *   * paid on the last paid day or within the grace days, the new months carry on from the old paid-until date (no day lost);
 *   * later than that, they start today;
 *   * nobody is paid more than `maxMonths` months ahead of today, so `allowed` can be less than 12, or 0.
 * `choices` are the month counts to offer: the usual ones that fit, plus the most that fits when it is not one of them.
 */
export function renewalPlan({ paidUntil = null, graceDays = 1, now = new Date(), maxMonths = 12, choices = RENEW_MONTH_CHOICES } = {}) {
  const today = toDay(now);
  const paid = paidUntil ? toDay(paidUntil) : null;
  const carriesOn = paid != null && today <= graceEndsAt(paid, graceDays).toISOString().slice(0, 10);
  const start = carriesOn ? paid : today;
  const cap = shiftMonths(today, maxMonths).toISOString().slice(0, 10);
  const allowed = Math.max(0, wholeMonths(start, cap));
  const offer = choices.filter((n) => n <= allowed);
  if (allowed > 1 && !offer.includes(allowed)) offer.push(allowed);
  return {
    start,
    startsToday: !carriesOn,
    allowed,
    maxMonths,
    choices: offer,
    until: (months) => shiftMonths(start, months).toISOString().slice(0, 10),
  };
}

export const dayOf = toDay;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function formatDay(value) {
  if (!value) return '';
  const [y, m, d] = toDay(value).split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/**
 * A payment or message time, drawn in the VIEWER's zone: "28 Feb 2026, 10:05 EAT" for someone in Nairobi,
 * "28 Feb 2026, 02:05 GMT-5" for someone in New York. (formatDay above is different: it names a business calendar day.)
 */
export function formatDateTime(value) {
  if (!value) return '';
  const p = zonedParts(value);
  if (!p) throw new RangeError(`Not an instant: ${String(value)}`);
  const two = (n) => String(n).padStart(2, '0');
  return `${p.day} ${MONTHS[p.month - 1]} ${p.year}, ${two(p.hour)}:${two(p.minute)} ${zoneLabel(value)}`;
}

export const MPESA_CODE_RE = /^[A-Z0-9]{10}$/;
export const normalizeMpesaCode = (value) => String(value ?? '').trim().toUpperCase();
export const isMpesaCode = (value) => MPESA_CODE_RE.test(normalizeMpesaCode(value));

export const PAYMENT_STATUS_LABELS = { submitted: 'Under confirmation', confirmed: 'Payment received', rejected: 'Not matched' };
export const PAYMENT_KIND_LABELS = { first: 'First payment', renewal: 'Renewal', upgrade: 'Upgrade to Premium', category_change: 'Category change' };

/**
 * The listing as the seller sees it. Suspended, paused and expired sellers still get this view:
 * Subscription, Notifications and question replies keep working in every status.
 */
export function subscriptionView(business, now = new Date()) {
  const paidUntil = business?.paidUntil ?? null;
  const graceDays = business?.graceDays ?? 1;
  const state = paidUntil ? listingState(paidUntil, now, graceDays) : 'none';
  return {
    state,
    graceDays,
    status: business?.status ?? null,
    paidUntilDay: paidUntil ? toDay(paidUntil) : null,
    graceEndsDay: paidUntil ? graceEndsAt(paidUntil, graceDays).toISOString().slice(0, 10) : null,
    daysLeft: daysLeft(paidUntil, now),
  };
}

/** One source for the banners; the route guards and the Subscription page both use it. */
export function billingBanners(business, now = new Date()) {
  const v = subscriptionView(business, now);
  const out = [];
  if (v.status === 'suspended') {
    out.push({ id: 'suspended', tone: 'danger', title: 'Your listing is suspended', text: 'Customers cannot see it. You can still renew, read your notifications and answer questions from EpicMKT.' });
  } else if (v.status === 'paused') {
    out.push({ id: 'paused', tone: 'info', title: 'Your listing is unlisted', text: 'It is paused and hidden from customers. You can resume it from your dashboard.' });
  }
  if (v.state === 'grace') {
    out.push({ id: 'grace', tone: 'warning', title: 'Your subscription has ended', text: `You are in your ${v.graceDays ?? 1} day${(v.graceDays ?? 1) === 1 ? '' : 's'} of grace, until ${formatDay(v.graceEndsDay)}. Renew now to stay visible.`, action: 'renew' });
  } else if (v.state === 'expired') {
    out.push({ id: 'expired', tone: 'danger', title: 'Your subscription has expired', text: `It ended on ${formatDay(v.paidUntilDay)}. Your listing is hidden until you renew.`, action: 'renew' });
  } else if (v.state === 'active' && v.daysLeft <= 7) {
    const when = v.daysLeft === 0 ? 'today' : v.daysLeft === 1 ? 'tomorrow' : `in ${v.daysLeft} days`;
    out.push({ id: 'expiring', tone: 'warning', title: `Your subscription ends ${when}`, text: `It is paid until ${formatDay(v.paidUntilDay)}. Renew early so your listing stays visible.`, action: 'renew' });
  } else if (v.state === 'none' && v.status === 'pending') {
    out.push({ id: 'first-payment', tone: 'info', title: 'Complete your first payment', text: 'Pay with M-Pesa to put your listing live.', action: 'pay' });
  }
  return out;
}

const fail = (code) => Object.assign(new Error(code), { code });

/**
 * What to pay, in each case. The database function seller_payment_instructions computes the same
 * answer on the server (a test keeps the two equal); the mock API and the unit tests use this one.
 *   first            account = the application's pay reference, amount = price at submission
 *   renewal          account = Seller ID, amount = the current plan price
 *   upgrade          account = Seller ID, amount = prorated difference (categoryChangeQuote)
 *   category_change  account = Seller ID, amount = prorated difference; a cheaper category costs nothing now
 */
export function buildPaymentInstructions({ business, application = null, priceOf, setting = null, purpose = null, targetPlan = null, category = null, now = new Date() }) {
  const state = business.paidUntil ? listingState(business.paidUntil, now, business.graceDays ?? 1) : 'none';
  const current = priceOf(business.categoryId, business.planKey);
  const kind = purpose ?? (!business.paidUntil && !business.hasConfirmedPayment ? 'first' : 'renewal');
  let amount;
  let account = business.sellerId;
  let planKey = business.planKey;
  let categoryId = business.categoryId;
  let quote = null;
  let switchKes = 0;

  if (kind === 'first') {
    amount = application?.priceAtSubmission ?? current;
    account = application?.referenceNo ?? business.sellerId;
  } else if (kind === 'renewal') {
    amount = current;
    // Renewing on the other plan (0139): the month is at that plan's price and the days left move to it now.
    if (targetPlan && targetPlan !== business.planKey) {
      if (!PLAN_KEYS.includes(targetPlan)) throw fail('invalid_plan');
      const next = priceOf(business.categoryId, targetPlan);
      if (next == null || next <= 0) throw fail('invalid_plan');
      quote = { ...planSwitchQuote({ oldPrice: current, newPrice: next, paidUntil: business.paidUntil, now }), fromPlan: business.planKey, toPlan: targetPlan };
      switchKes = quote.switchDue - quote.switchCredit;
      amount = next;
      planKey = targetPlan;
    }
  } else if (kind === 'upgrade') {
    if (business.planKey !== 'standard' || targetPlan !== 'premium') throw fail('invalid_upgrade');
    if (state !== 'active') throw fail('renew_first');
    const premium = priceOf(business.categoryId, 'premium');
    if (premium == null) throw fail('invalid_upgrade');
    quote = categoryChangeQuote({ oldPrice: current, newPrice: premium, paidUntil: business.paidUntil, now });
    amount = quote.extraDueNow;
    planKey = 'premium';
  } else if (kind === 'category_change') {
    const next = priceOf(category, business.planKey);
    if (next == null) throw fail('invalid_category');
    if (next > (current ?? 0) && state !== 'active') throw fail('renew_first');
    quote = categoryChangeQuote({ oldPrice: current ?? 0, newPrice: next, paidUntil: business.paidUntil, now });
    amount = quote.extraDueNow;
    categoryId = category;
  } else {
    throw fail('invalid_purpose');
  }

  const configured = !!(setting && String(setting.number ?? '').trim());
  return {
    purpose: kind,
    amount,
    account,
    planKey,
    categoryId,
    listingState: state,
    quote,
    switchKes,
    configured,
    method: configured ? setting.type ?? 'paybill' : null,
    number: configured ? String(setting.number).trim() : null,
    name: configured ? setting.name ?? null : null,
  };
}

/** What a receipt shows; the printable view renders exactly these fields. */
export function receiptModel({ payment, business, categoryName, issuer }) {
  return {
    receiptNo: payment.receiptNo,
    businessName: business.name,
    sellerId: business.sellerId,
    category: categoryName,
    plan: planLabel(payment.planKey ?? business.planKey),
    purpose: PAYMENT_KIND_LABELS[payment.kind] ?? payment.kind,
    amount: payment.amount,
    amountText: formatPrice(payment.amount),
    mpesaCode: payment.mpesaCode,
    paidAt: formatDateTime(payment.confirmedAt ?? payment.submittedAt ?? payment.createdAt),
    period: payment.periodStart && payment.periodEnd ? `${formatDay(payment.periodStart)} to ${formatDay(payment.periodEnd)}` : '',
    issuer,
  };
}
