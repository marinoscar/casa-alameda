// Runs the company day by day from January 2023 to the as-of moment. The same seed gives
// the same rows, however far it runs: what is random depends on the name of the day.
import { COFFEES, EDITIONS, MODIFIERS, PRODUCTS, SHOPS, TURNS, itemOf } from './catalog.mjs';
import { DAY, START, isoDay, isoTime, monthOf, monthStart, parts, ymd } from './dates.mjs';
import { eventsOf } from './events.mjs';
import { ISSUES } from './issues.mjs';
import { Random } from './random.mjs';
import { Books } from './sim/books.mjs';
import { Coffee } from './sim/coffee.mjs';
import { Customers } from './sim/customers.mjs';
import { writeLists } from './sim/lists.mjs';
import { Marketing } from './sim/marketing.mjs';
import { People } from './sim/people.mjs';
import { ShopSales } from './sim/shops.mjs';
import { Supply, inflation } from './sim/supply.mjs';
import { Web } from './sim/web.mjs';
import { DISRUPTIONS, perDollar, weatherOf } from './world.mjs';

const isCoffee = new Set(COFFEES.map((c) => c.key));

export function simulate({ seed, edition, asOf, out, progress = () => {} }) {
  const chosen = EDITIONS[edition];
  const shops = chosen.shops.map((code) => SHOPS.find((s) => s.code === code)).map((s) => ({ ...s, cc: `S-${s.code}`, weather: weatherOf(s.city), receipt: 20000 + s.id * 311, tips: 0, hours: 0, periodHours: 0, recent: 350 * s.size, week: { cash: 0, apps: 0, appFee: 0 } }));
  const scale = shops.filter((s) => !s.closed && s.opened <= ymd(2026, 1, 1)).reduce((sum, s) => sum + s.size, 0) / SHOPS.filter((s) => !s.closed && s.opened <= ymd(2026, 1, 1)).reduce((sum, s) => sum + s.size, 0);
  const waiting = new Map();
  const zeros = (n) => ({ HOU: new Float64Array(n + 1), EWR: new Float64Array(n + 1) });
  const truth = new Map();
  const ctx = {
    out, asOf, shops, scale, edition: chosen, lastDay: Math.floor((asOf - 8 * 3600) / DAY),
    random: (name) => new Random(`${seed} ${name}`),
    closed: (n) => asOf >= (n + 1) * DAY + 8 * 3600,
    events: (year) => eventsOf(year, shops),
    later: (n, work) => { if (!waiting.has(n)) waiting.set(n, []); waiting.get(n).push(work); },
    units: zeros(PRODUCTS.length), modUnits: zeros(MODIFIERS.length), unitCost: zeros(PRODUCTS.length), modCost: zeros(MODIFIERS.length),
    used: { HOU: new Map(), EWR: new Map() }, used2: { HOU: new Map(), EWR: new Map() },
    fresh: new Map(shops.map((s) => [s.id, { bakery: 0, dairy: 0 }])), adBill: new Map(), freight: new Map(), webDay: { orders: 0, one: 0 }, deposit: 0, bill: 0,
    invoice(n, vendor, no, terms, cents, center, po, category) {
      this.bill += 1;
      if (cents <= 0 || !this.closed(n)) return;
      const due = n + terms;
      const paid = due + ((this.bill * 7) % 9) - 4;
      const names = { 'Cedar Paper Goods': ['CEDAR PAPER', 'Cedar Paper Goods Inc.'], 'Golden Crust Bakery': ['Golden Crust', 'GOLDEN CRUST BAKERY'], 'Hill Country Dairy': ['Hill Country Dairy LLC'] }[vendor];
      this.out.row('finance.vendor_invoices', n, [this.bill, names && this.bill % 5 < names.length ? names[this.bill % 5] : vendor, no, isoDay(n), isoDay(due), this.closed(paid) ? isoDay(paid) : null, (cents / 100).toFixed(2), n < TURNS.erp && this.bill % 6 === 0 ? null : center, po, category]);
    },
    truth: { add(n, code, tickets, net, off, members, hours) {
      const key = `${monthOf(n)} ${code}`;
      const t = truth.get(key) ?? truth.set(key, [0, 0, 0, 0, 0]).get(key);
      t[0] += tickets; t[1] += net; t[2] += off; t[3] += members; t[4] += hours;
    } },
    /** Cents that one unit of a product costs on a day, with the coffee price of now. */
    costAt(p, n, code = 'HOU') { return p.recipe.reduce((sum, [k, q]) => sum + (isCoffee.has(k) ? ctx.coffee.dc[code].roasted[k].cost * q : itemOf(k).cost * inflation(n) * q), 0) * 100; },
  };
  ctx.books = new Books(ctx);
  ctx.people = new People(ctx);
  ctx.customers = new Customers(ctx);
  ctx.coffee = new Coffee(ctx);
  ctx.supply = new Supply(ctx);
  ctx.marketing = new Marketing(ctx);
  const first = ctx.random('members');
  for (const s of shops) if (s.opened < START) for (let i = Math.round(352 * s.size * 4.4); i > 0; i -= 1) ctx.customers.join(START, s, first, first.whole(1, Math.min(1400, START - s.opened)));
  ctx.web = new Web(ctx);
  const sales = new ShopSales(ctx);

  const end = Math.floor(asOf / DAY);
  let costMonth = -1;
  for (let n = START; n <= end; n += 1) {
    const { date, month, year, weekday } = parts(n);
    if (date === 1) progress(`${year}-${String(month).padStart(2, '0')}`);
    for (const work of waiting.get(n) ?? []) work();
    waiting.delete(n);
    ctx.customers.startDay(n);
    ctx.people.day(n);
    ctx.coffee.day(n);
    ctx.supply.day(n);
    if (costMonth !== Math.floor(n / 7)) {
      costMonth = Math.floor(n / 7);
      for (const code of ['HOU', 'EWR']) {
        for (const p of PRODUCTS) ctx.unitCost[code][p.id] = ctx.costAt(p, n, code);
        for (const m of MODIFIERS) ctx.modCost[code][m.id] = ctx.costAt(m, n, code);
      }
    }
    sales.day(n);
    ctx.webDay.orders = 0;
    ctx.marketing.day(n); // Campaigns first: an order names one
    ctx.web.day(n);
    ctx.webDay.one = ctx.webDay.orders;
    // From products to what they are made of
    for (const code of ['HOU', 'EWR']) {
      const take = (recipe, many) => { for (const [k, q] of recipe) { const map = isCoffee.has(k) ? ctx.used[code] : ctx.used2[code]; map.set(k, (map.get(k) ?? 0) + q * many); } };
      for (const p of PRODUCTS) { const u = ctx.units[code][p.id]; if (u) take(p.recipe, u); ctx.units[code][p.id] = 0; }
      for (const m of MODIFIERS) { const u = ctx.modUnits[code][m.id]; if (u) take(m.recipe, u); ctx.modUnits[code][m.id] = 0; }
    }
    ctx.people.payday(n);
    if (weekday === 0) {
      for (const s of shops) {
        const f = ctx.fresh.get(s.id);
        for (const [vendor, cents] of [['Golden Crust Bakery', f.bakery * 1.06], ['Hill Country Dairy', f.dairy * 1.04]]) if (cents > 100) { const c = Math.round(cents); ctx.books.add(n, 'purchases', 1200, s.cc, c, 2000); ctx.invoice(n + 1, vendor, `${vendor[0]}${s.id}-${n - START}`, 15, c, s.cc, null, 'Food and milk'); }
        ctx.fresh.set(s.id, { bakery: 0, dairy: 0 });
      }
    }
    for (const currency of ['CRC', 'EUR']) if (ctx.closed(n) && weekday > 0 && weekday < 6) out.row('finance.fx_rates', n, [isoDay(n), currency, perDollar[currency](n).toFixed(6)]);
    if (parts(n + 1).date === 1) ctx.books.close(n);
    if (month === 1 && date === 6) ctx.books.budget(n);
  }

  const { lastDay } = ctx;
  writeLists(ctx);
  ctx.books.finish(lastDay);
  ctx.people.finish(lastDay);
  ctx.customers.finish(lastDay);
  ctx.coffee.finish();
  ctx.supply.finish(lastDay);
  ctx.web.finish(lastDay);

  for (let y = 2023; y <= parts(lastDay).year; y += 1) for (const e of Object.values(ctx.events(y))) if (e.from <= lastDay) out.row('sample_meta.events', lastDay, [e.code, isoDay(e.from), isoDay(e.to), e.subject, e.cause, e.effects]);
  for (const d of DISRUPTIONS) if (d.from <= lastDay && shops.some((s) => s.city === d.city)) out.row('sample_meta.events', lastDay, ['bad_day', isoDay(d.from), isoDay(d.to), d.city, d.why, 'sales: few or no tickets; operations: note in the daily log']);
  for (const [code, name, issue, right, only] of ISSUES) if (!only || only <= lastDay) out.row('sample_meta.known_issues', lastDay, [code, name, issue, right]);
  // Only whole months, so that a figure here never moves
  for (const [key, [tickets, net, off, members, hours]] of truth) {
    const [m, code] = key.split(' ');
    if (ctx.closed(monthStart(Number(m) + 1) - 1)) out.row('sample_meta.true_monthly', lastDay, [isoDay(monthStart(Number(m))), code, tickets, (net / 100).toFixed(2), (off / 100).toFixed(2), code === 'WEB' ? null : members, code === 'WEB' ? null : hours.toFixed(2)]);
  }
  out.row('sample_meta.data_info', lastDay, ['casa-alameda', KIT_VERSION, seed, edition, isoDay(START), isoTime(asOf)]);
  return ctx;
}
/** Raise it when a change of the code changes any row: a refresh then refuses older data. */
export const KIT_VERSION = 1;
