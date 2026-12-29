// The online shop: orders, subscriptions, parcels, refunds, reviews, and the helpdesk.
import { CARRIERS, PRODUCTS, REGIONS, STATE_NAMES, TURNS, priceSteps, promotionOn, rounded } from '../catalog.mjs';
import { DAY, START, isoDay, isoTime, parts } from '../dates.mjs';
import { during } from '../events.mjs';
import { totalsOf } from '../random.mjs';

const LEVEL = [[2023, 1.12], [2024, 0.98], [2025, 0.9], [2025.8, 0.95], [2026.5, 1.06], [2027, 1.1]];
const SEASON = [0.95, 0.95, 0.98, 0.95, 1.0, 0.92, 0.85, 0.88, 0.95, 1.02, 1.3, 1.5];
const products = PRODUCTS.filter((p) => p.web);
const GRIND = ['Whole bean', 'Whole bean', 'Whole bean', 'Drip', 'Espresso', 'French press', 'whole bean'];
const OLD_TOPICS = { delivery: 'Shipping', product: 'Product issue', shop: 'Store', loyalty: 'Rewards / card', subscription: 'Subscription', other: 'General' };
const NEW_TOPICS = { delivery: 'order_delivery', product: 'product_quality', shop: 'shop_experience', loyalty: 'rewards', subscription: 'subscription', other: 'other' };
const SUBJECTS = { delivery: ['Where is my order {o}?', 'Late package {o}', 'Order {o} never arrived'], product: ['Coffee tastes burnt', 'Problem with order {o}', 'Bag arrived open {o}', 'Stale coffee?'], shop: ['Rude service', 'Waited 20 minutes', 'Charged twice', 'Lost item in the shop'], loyalty: ['Points missing', "Can't log in to the app", 'My reward did not work'], subscription: ['Cancel my subscription', 'Change my delivery date', 'Skip next order'], other: ['Do you ship to Canada?', 'Gluten free options?', 'Job application', 'Wholesale question'] };

export class Web {
  constructor(ctx) {
    this.ctx = ctx;
    this.order = 0; this.line = 0; this.refund = 0; this.parcel = 0; this.review = 0; this.support = 0; this.sub = 0; this.nps = 0;
    this.pool = [];
    this.subs = [];
    this.agents = ctx.people.all.filter((p) => p.title === 'Care Agent');
    this.regions = totalsOf(REGIONS.map((x) => x.share));
    const r = ctx.random('web');
    for (let i = 0; i < 2600 * ctx.edition.web; i += 1) this.shopper(START, r, r.whole(30, 900));
    for (let i = 0; i < 1250 * ctx.edition.web; i += 1) this.subscribe(START - r.whole(1, 420), START, r);
  }

  shopper(n, r, back = 0) {
    const { ctx } = this;
    const pools = ctx.shops.map((s) => ctx.customers.pools.get(s.id));
    let like = null;
    if (r.chance(0.17)) { const p = r.pick(pools); like = p.length ? r.pick(p) : null; if (like?.twin || like?.at > (n - back) * DAY) like = null; }
    const region = REGIONS[r.index(this.regions)];
    const p = ctx.customers.create((n - back) * DAY + r.whole(50000, 86000), 'web', null, r, like, region);
    p.stay = n + Math.round(r.wait(330));
    this.pool.push(p);
    return p;
  }

  subscribe(n, today, r) {
    const bags = products.filter((p) => p.kind === 'bag');
    const p = bags[r.index(totalsOf(bags.map((x) => x.web)))];
    this.sub += 1;
    const days = r.pick([14, 28, 28, 28, 42]);
    const s = { id: `sub_${(this.sub * 7919 + 100003).toString(36)}`, at: n * DAY + r.whole(50000, 86000), person: this.pool.length && r.chance(0.6) ? r.pick(this.pool) : this.shopper(today, r, today - n), product: p, quantity: r.chance(0.2) ? 2 : 1, days, next: today + r.whole(1, days), end: null, why: null };
    s.leave = today + Math.round(r.wait(r.chance(0.3) ? 90 : 640)) + 10;
    this.subs.push(s);
    return s;
  }

  day(n) {
    const { ctx } = this;
    const r = ctx.random(`web ${n}`);
    const { year, month, date, weekday } = parts(n);
    const t = year + (month - 1) / 12;
    let i = 1;
    while (i < LEVEL.length - 1 && LEVEL[i][0] < t) i += 1;
    const [a, x] = LEVEL[i - 1];
    const [b, y] = LEVEL[i];
    const promos = promotionOn(n).filter((p) => p.where !== 'shop');
    const level = (t > 2027 ? 1.1 : x + ((y - x) * (t - a)) / (b - a)) * SEASON[month - 1] * [1.06, 1.12, 1.05, 1, 0.97, 0.88, 0.92][weekday] * promos.reduce((m, p) => m * p.lift, 1);
    const factor = priceSteps(year).filter(([from]) => from <= n).at(-1)[1];
    const region = (state) => REGIONS.find((q) => q.states.includes(state));
    const base = (code) => totalsOf(products.map((p) => (p.from <= n && n < p.to && !p.recipe.some(([k]) => ctx.coffee.out[code].has(k) || ctx.supply.out[code].has(k)) ? p.web * p.season[month - 1] : 0)));
    const sums = { HOU: base('HOU'), EWR: base('EWR') };
    const day = { n, r, region, promos, factor, events: ctx.events(year), previous: ctx.events(year - 1), sums };

    for (let k = r.count(2.9 * ctx.edition.web * level); k > 0; k -= 1) this.subscribe(n, n, r);
    const many = r.count(118 * ctx.edition.web * level);
    for (let k = 0; k < many; k += 1) {
      const person = r.chance(0.5) ? this.regular(n, r) : this.shopper(n, r);
      const code = region(person.state).dc;
      const lines = [];
      for (let q = r.chance(0.42) ? (r.chance(0.35) ? 3 : 2) : 1; q > 0; q -= 1) { const p = products[r.index(sums[code])]; if (!lines.some((l) => l.p === p)) lines.push({ p, quantity: p.kind === 'bag' ? (r.chance(0.3) ? 2 : 1) : r.chance(0.12) ? 2 : 1 }); }
      this.sell(day, person, lines, null);
    }
    this.subs = this.subs.filter((s) => {
      if (s.leave <= n || s.end) { s.end ??= n; s.why ??= r.pick(['too much coffee', 'too much coffee', 'price', 'Price too high', 'moving', 'trying other brands', null]); this.writeSub(s, n); return false; }
      if (s.next > n) return true;
      s.next = n + s.days;
      const code = region(s.person.state).dc;
      if (s.product.recipe.some(([k]) => ctx.coffee.out[code].has(k))) { s.next = n + 7; if (r.chance(0.12)) { s.leave = n + 1; s.why = 'out of stock again'; } return true; }
      const bad = this.sell(day, s.person, [{ p: s.product, quantity: s.quantity }], s);
      if (bad && r.chance(bad === 'taste' ? 0.3 : 0.16)) { s.leave = n + r.whole(5, 20); s.why = bad === 'taste' ? 'taste' : 'delivery'; }
      return true;
    });
    this.care(day);
    if (n >= TURNS.nps && date === 12 && [2, 5, 8, 11].includes(month)) this.survey(n, r);
  }

  regular(n, r) {
    while (this.pool.length > 20) {
      const i = Math.floor(r.next() * this.pool.length);
      const p = this.pool[i];
      if (p.stay > n) return p;
      this.pool[i] = this.pool.at(-1);
      this.pool.pop();
    }
    return this.shopper(n, r);
  }

  /** Writes an order with all that follows from it. Returns what went wrong, if anything. */
  sell({ n, r, region, promos, factor, events, previous }, person, wanted, sub) {
    const { ctx } = this;
    const { out, asOf } = ctx;
    const at = n * DAY + (sub ? 9 * 3600 + r.whole(0, 1800) : Math.min(86399, Math.max(0, Math.round(r.normal(64000, 17000)))));
    const place = region(person.state);
    const code = place.dc;
    this.order += 1;
    const id = 4400000000 + this.order * 3;
    const number = `#CA${100000 + this.order}`;
    const cancelled = r.chance(0.017);
    const promo = sub ? null : promos[0];
    let gross = 0;
    let off = 0;
    let cost = 0;
    let goods = 0;
    let grams = 180;
    const lines = [];
    for (const { p, quantity } of wanted) {
      this.line += 1;
      const price = rounded(p.cents, factor);
      const rate = sub ? 0.1 : promo?.kinds.includes(p.kind) ? promo.rate : 0;
      const less = Math.round(price * quantity * rate);
      lines.push({ id: 88000000 + this.line, p, quantity, price, less });
      gross += price * quantity;
      off += less;
      if (!cancelled) { ctx.units[code][p.id] += quantity; goods += ctx.unitCost[code][p.id] * quantity; }
      grams += quantity * (p.kind === 'bag' ? (p.sku.endsWith('12') ? 370 : 950) : 420);
    }
    const net = gross - off;
    const shipping = net >= 4500 ? 0 : n < TURNS.erp ? 595 : 695;
    const tax = Math.round(net * (['OR'].includes(person.state) ? 0 : 0.043));
    const campaign = sub ? null : ctx.marketing.sourceOf(n, r);
    // Parcel
    const ready = Math.floor(at / DAY) + (r.chance(0.7) ? 1 : 2);
    let ships = ready + (parts(ready).weekday === 0 ? 1 : parts(ready).weekday === 6 ? 2 : 0);
    const carrier = CARRIERS[r.index([40, 80, 100])];
    const slow = [events.parcels, previous.parcels].find((e) => during(e, ships) && e.region === place.id && e.carrier === carrier.name);
    let transit = r.whole(...carrier.days);
    if (r.chance(0.035)) transit += r.whole(3, 8);
    if (slow && r.chance(0.86)) transit += r.whole(5, 9);
    const shipped = ships * DAY + r.whole(15, 22) * 3600 + r.whole(0, 3599);
    const delivered = (ships + transit) * DAY + r.whole(14, 25) * 3600 + r.whole(0, 3599);
    const promised = ships + carrier.days[1];
    const late = Math.floor(delivered / DAY) - promised;
    const lost = !slow && r.chance(0.003);
    const freight = Math.round((carrier.cost * (0.82 + grams / 2400) * 1.035 ** ((n - START) / 365)) * 100);
    // What the buyer thinks
    const burnt = lines.find((l) => l.p.coffee && l.p.coffee === ctx.coffee.burnt(code, n));
    const reason = cancelled ? null : burnt && r.chance(0.24) ? 'taste' : late > 2 && r.chance(0.2) ? 'late' : lost ? 'lost' : r.chance(0.014) ? r.pick(['damaged', 'wrong item', 'changed mind', 'taste']) : null;
    const refundAt = reason ? delivered + r.whole(1, 9) * DAY + r.whole(0, 40000) : null;
    const whole = reason === 'late' ? r.chance(0.5) : true;
    const back = reason ? Math.round((whole ? net + tax : (net + tax) * 0.3)) : 0;
    const status = cancelled ? 'cancelled' : lost || delivered > asOf ? (shipped > asOf ? null : 'fulfilled') : 'fulfilled';
    {
      const financial = cancelled ? 'voided' : refundAt && refundAt <= asOf ? (whole ? 'refunded' : 'partially_refunded') : 'paid';
      const tag = promo && off ? promo.code : null;
      out.when(at <= asOf, 'sales.web_orders', n, [id, number, isoTime(at), r.chance(0.04) ? person.email.toUpperCase() : person.email, financial, status === 'cancelled' ? null : status, (net / 100).toFixed(2), (off / 100).toFixed(2), (shipping / 100).toFixed(2), (tax / 100).toFixed(2), ((net + shipping + tax) / 100).toFixed(2), sub ? null : tag, sub ? 'subscription' : r.chance(0.28 + (parts(n).year - 2023) * 0.05) ? 'app' : 'web', campaign, sub?.id, person.city, r.chance(0.06) ? STATE_NAMES[person.state] : person.state, person.zip, cancelled && at + 9000 <= asOf ? isoTime(at + 9000) : null, sub ? 'subscription' : person.seen < n - 1 ? 'returning' : null]);
      for (const l of lines) out.when(at <= asOf, 'sales.web_order_items', n, [l.id, id, l.p.sku, l.p.name, l.quantity, (l.price / 100).toFixed(2), (l.less / 100).toFixed(2), l.p.kind === 'bag' ? GRIND[(l.id * 7) % GRIND.length] : null]);
    }
    if (cancelled) return null;
    ctx.books.web(n, { net, gross, off, shipping, tax, goods: Math.round(goods), fee: Math.round((net + shipping + tax) * 0.029 + 30) });
    ctx.truth.add(n, 'WEB', 1, net, off, 0, 0);
    ctx.webDay.orders += 1;
    if (at <= asOf) person.seen = n;
    ctx.used2[code].set('mailer', (ctx.used2[code].get('mailer') ?? 0) + 1);
    this.parcel += 1;
    ctx.later(ships, () => ctx.books.add(ships, 'parcels', 6300, 'W-900', freight, 2000));
    ctx.freight.set(carrier.name, (ctx.freight.get(carrier.name) ?? 0) + freight);
    {
      out.when(shipped <= asOf, 'supply.parcels', n, [`${carrier.name[0]}${carrier.name.split(' ')[1][0]}${7000000000 + this.parcel * 13}`, r.chance(0.5) ? number : number.slice(1), n < TURNS.carrierNames && r.chance(0.6) ? carrier.old : carrier.name, code, isoTime(shipped), isoDay(promised), delivered <= asOf && !lost ? isoTime(delivered) : null, (grams / 453.6).toFixed(2), (freight / 100).toFixed(2), person.state]);
    }
    if (reason) {
      this.refund += 1;
      const on = Math.floor(refundAt / DAY);
      ctx.later(on, () => ctx.books.add(on, 'web refunds', 4900, 'W-900', back - (whole ? tax : 0), 2200, whole ? tax : 0, 1050));
      out.when(refundAt <= asOf, 'sales.web_refunds', n, [7700000 + this.refund, id, isoTime(refundAt), (back / 100).toFixed(2), reason === 'taste' ? r.pick(['taste', 'quality', 'Customer did not like it']) : reason === 'late' ? r.pick(['late delivery', 'Shipping delay']) : reason, burnt && reason === 'taste' ? r.pick(['burnt', 'says it tastes burnt', null]) : null]);
    }
    if (reason || (late > 1 && r.chance(0.22)) || r.chance(0.01)) this.ticket(n, r, person, reason === 'taste' || reason === 'damaged' || reason === 'wrong item' ? 'product' : late > 1 || lost ? 'delivery' : sub ? 'subscription' : 'other', (late > 1 ? promised * DAY + r.whole(40000, 170000) : delivered + r.whole(4000, 200000)), number, null, late);
    if (r.chance(burnt ? 0.16 : 0.06)) {
      const l = burnt ?? lines[0];
      this.review += 1;
      const unhappy = r.chance(0.07);
      const stars = Math.max(1, Math.min(5, Math.round(r.normal(burnt ? 1.9 : unhappy ? 1.7 : 4.6 - Math.max(0, late) * 0.12, 0.75))));
      const when = delivered + r.whole(1, 20) * DAY;
      out.when(when <= asOf, 'customer.product_reviews', n, [this.review, number, l.p.sku, person.email, isoTime(when), stars, burnt && stars < 3 ? r.pick(['Tastes burnt. Not like the last bag.', 'Bitter and ashy', 'What happened to this coffee?']) : r.chance(0.5) ? null : stars > 3 ? r.pick(['Delicious', 'Smells amazing', 'My new favorite', 'Great gift', 'Fresh and smooth']) : r.pick(['Not for me', 'Too expensive for what it is', late > 0 ? 'Arrived late' : 'Not as strong as I hoped'])]);
    }
    return reason ?? (late > 3 ? 'late' : null);
  }

  ticket(n, r, person, topic, at, number, shop, trouble = 0) {
    const { ctx } = this;
    this.support += 1;
    const agents = ctx.people.all.filter((p) => p.title === 'Care Agent' && p.end > n && p.hired <= n);
    const busy = [11, 0].includes(parts(n).month % 12) ? 1.8 : 1;
    const first = at + r.wait(5 * 3600 * busy) + 300;
    const solved = first + r.wait(26 * 3600 * busy) + 600;
    const agent = agents.length ? r.pick(agents) : null;
    const done = solved <= ctx.asOf;
    const mood = r.chance(0.34) ? (r.chance(0.92 - (solved - at) / 86400 * 0.09 - Math.max(0, trouble) * 0.035) ? 'good' : 'bad') : null;
    const known = number && r.chance(0.45);
    const closed = r.chance(0.8) ? 'closed' : 'solved';
    ctx.out.when(at <= ctx.asOf, 'customer.support_tickets', n, [30000 + this.support, isoTime(at), first <= ctx.asOf ? isoTime(first) : null, done ? isoTime(solved) : null, r.chance(0.05) ? null : person.email, r.pick(['email', 'email', 'email', 'chat', 'phone']), r.chance(0.04) ? null : Math.floor(at / DAY) < TURNS.helpdesk ? OLD_TOPICS[topic] : NEW_TOPICS[topic], r.pick(SUBJECTS[topic]).replace('{o}', number ?? '').trim(), known ? number : null, shop?.code, agent ? `${agent.first} ${agent.last}` : null, r.pick(['normal', 'normal', 'low', 'high', 'urgent']), done ? closed : first <= ctx.asOf ? 'pending' : 'open', done ? mood : null]);
  }

  /** People who write about a coffee shop or the program. */
  care({ n, r }) {
    const { ctx } = this;
    for (const shop of ctx.shops) {
      if (n < shop.opened || (shop.closed && n > shop.closed)) continue;
      const team = ctx.people.shops.get(shop.id);
      const short = Math.max(0, 1 - team.crew.length / team.target);
      for (let k = r.count(0.1 * shop.size * (1 + short * 4)); k > 0; k -= 1) {
        const p = ctx.customers.visitor(shop, n, r);
        if (p) this.ticket(n, r, p, r.chance(0.62) ? 'shop' : r.chance(0.7) ? 'loyalty' : 'other', n * DAY + r.whole(48000, 100000), null, r.chance(0.7) ? shop : null, short * 4);
      }
    }
  }

  survey(n, r) {
    const { ctx } = this;
    const people = ctx.customers.list;
    const sent = Math.round(2600 * ctx.scale);
    for (let i = 0; i < sent; i += 1) {
      const p = people[Math.floor(r.next() * people.length)];
      if (p.seen < n - 200 || p.merged) continue;
      this.nps += 1;
      const answers = r.chance(0.19);
      const on = n + r.whole(0, 9);
      const score = Math.max(0, Math.min(10, Math.round(r.normal(8.4 + (n - TURNS.nps) / 2500, 1.9))));
      if (ctx.closed(n)) ctx.out.row('customer.nps_responses', n, [this.nps, p.id, isoDay(n), answers && ctx.closed(on) ? isoDay(on) : null, answers && ctx.closed(on) ? score : null, p.shop?.id]);
    }
  }

  writeSub(s, n) {
    const { ctx } = this;
    if (s.at > ctx.asOf) return;
    const over = s.end && s.end * DAY + 50000 <= ctx.asOf;
    const every = s.at < TURNS.erp * DAY ? { 14: '2 weeks', 28: '4 weeks', 42: '6 weeks' }[s.days] : `${s.days} days`;
    ctx.out.row('sales.subscriptions', n, [s.id, s.person.email, s.product.sku, s.quantity, every, over ? 'cancelled' : 'active', isoTime(s.at), over ? null : isoDay(s.next), over ? isoTime(s.end * DAY + 50000) : null, over ? s.why : null]);
  }
  finish(lastDay) { for (const s of this.subs) this.writeSub(s, lastDay); }
}
