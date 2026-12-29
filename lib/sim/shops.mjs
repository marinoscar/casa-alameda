// What the coffee shops sell, ticket by ticket. This is most of the data, so it writes
// its lines directly and does no work that is not needed.
import { MODIFIERS, PRODUCTS, TURNS, ZONE_FACTOR, priceSteps, promotionOn, rounded } from '../catalog.mjs';
import { DAY, START, clockText, hoursBehind, isoDay, isoTime, parts } from '../dates.mjs';
import { during } from '../events.mjs';
import { disruptionOf, holidayOf } from '../world.mjs';

//                 6    7    8     9     10   11   12   13   14   15   16   17   18  19
const WEEKDAY = [4.6, 11.4, 15.2, 12.6, 9.2, 7.2, 7.4, 7.0, 6.2, 6.0, 4.9, 3.7, 2.4, 1.7];
const WEEKEND = [1.2, 4.6, 9.8, 14.4, 15.2, 12.4, 9.4, 7.8, 6.6, 5.8, 4.8, 3.6, 2.4, 1.6];
export const HOURS = { flagship: [6, 20], cafe: [6, 18], kiosk: [7, 16] };
const SEASON = [0.93, 0.95, 0.98, 1.0, 1.02, 1.01, 0.99, 0.99, 1.02, 1.05, 1.03, 1.03];
const DAYS = [0.93, 0.95, 0.99, 1.0, 1.02, 1.08, 1.05]; // Sunday first
const TREND = [[2023, 0.97], [2023.9, 1.01], [2024.5, 0.985], [2025.1, 0.97], [2025.7, 0.99], [2026.3, 1.03], [2027, 1.06]];
export function trend(n) {
  const { year, month } = parts(n);
  const t = year + (month - 1) / 12;
  if (t >= 2027) return 1.06 * 1.013 ** (t - 2027);
  let i = 1;
  while (TREND[i][0] < t) i += 1;
  const [a, x] = TREND[i - 1];
  const [b, y] = TREND[i];
  return x + ((y - x) * (t - a)) / (b - a);
}
const LOW = ['Waited way too long', 'Long line and only two people working', 'My drink was wrong', 'Tasted burnt', 'Cold food', 'They forgot my order ahead', 'Tables were dirty', 'too slow in the morning'];
const HIGH = ['Best cafe con leche in town', 'Love this place!', 'Friendly team', 'Great coffee', 'The guava pastry is amazing', 'fast and friendly', 'My favorite spot', 'Pura vida!'];
const drinks = PRODUCTS.filter((p) => p.shop && p.kind === 'drink');
const foods = PRODUCTS.filter((p) => p.shop && p.kind === 'food');
const retail = PRODUCTS.filter((p) => p.shop && (p.kind === 'bag' || p.kind === 'merch'));
const isCold = (p) => p.category === 'Cold Coffee' || p.sku.startsWith('BEV-MAT') || p.sku.startsWith('BEV-HIB');
for (const p of PRODUCTS) { p.cold = p.kind === 'drink' && isCold(p); p.milky = p.kind === 'drink' && p.category !== 'Tea & Cacao' && !/DRP|AMR|PRV/.test(p.sku); p.espresso = p.kind === 'drink' && p.recipe.some(([k]) => k === 'espresso'); }

function totals(list, weightOf) {
  let sum = 0;
  const out = new Float64Array(list.length);
  for (let i = 0; i < list.length; i += 1) { sum += weightOf(list[i]); out[i] = sum; }
  return out;
}

export class ShopSales {
  constructor(ctx) {
    this.ctx = ctx;
    this.ticket = 5000000;
    this.item = 9000000;
    this.row = 0;
    this.feedback = 0;
    this.summary = new Map();
  }

  day(n) {
    const { ctx } = this;
    const date = parts(n);
    const month = date.month - 1;
    const years = date.year - 2023 + month / 12;
    const promos = promotionOn(n).filter((p) => p.where !== 'web');
    const factor = priceSteps(date.year).filter(([from]) => from <= n).at(-1)[1];
    const events = ctx.events(date.year);
    const season = SEASON[month] + ((SEASON[(month + 1) % 12] - SEASON[month]) * date.date) / 31;
    const holiday = holidayOf(n);
    const mods = MODIFIERS.filter((m) => !(m.from > n));
    for (const shop of ctx.shops) if (n >= shop.opened && !(n > shop.closed && shop.closed)) this.shopDay({ n, shop, date, month, years, promos, factor, events, season, holiday, mods });
    this.training(n);
  }

  shopDay({ n, shop, date, month, years, promos, factor, events, season, holiday, mods }) {
    const { ctx } = this;
    const r = ctx.random(`shop ${shop.id} ${n}`);
    const weather = shop.weather(n);
    const stop = disruptionOf(shop.city, n);
    const age = n - shop.opened;
    const warm = weather.high;
    const weekend = date.weekday === 0 || date.weekday === 6;
    const machine = events.machine.shop === shop.id && during(events.machine, n);
    let expected = 352 * shop.size * trend(n) * season * DAYS[date.weekday] * (shop.format === 'kiosk' && weekend ? 0.85 : 1);
    expected *= age < 300 ? 0.62 + 0.38 * Math.min(1, age / 240) + 0.3 * Math.exp(-age / 9) : 1;
    expected *= weather.sky === 'snow' ? 0.72 : weather.sky === 'heavy rain' ? 0.86 : weather.sky === 'rain' ? 0.94 : 1;
    if (warm < 20) expected *= 0.88;
    expected *= holiday === 'Christmas Day' ? 0 : holiday === 'Thanksgiving' ? 0.45 : holiday === "New Year's Day" ? 0.7 : holiday ? 0.95 : 1;
    if (stop) expected *= stop.left;
    if (machine) expected *= 0.82;
    for (const p of promos) expected *= p.lift;
    if (shop.closed && n > shop.closed - 120) expected *= 0.88;
    if (ctx.shops.some((s) => s.city === shop.city && s !== shop && n >= s.opened && n - s.opened < 200)) expected *= 0.95;
    const wanted = expected * Math.exp(r.normal(0, 0.055));
    this.log(n, shop, weather, stop, machine, r, wanted === 0);
    if (wanted === 0) return;

    const hours = HOURS[shop.format];
    const { ratio, staff } = ctx.people.roster(shop, n, wanted, hours);
    const demand = wanted * (1 - 0.42 * Math.max(0, Math.min(0.75, ratio - 1.12)));
    const joins = r.count(demand * (0.0138 + 0.05 * Math.exp(-age / 70)));
    for (let i = 0; i < joins; i += 1) ctx.customers.join(n, shop, r);
    const member = Math.min(0.62, n < TURNS.loyalty ? 0.4 + years * 0.035 : 0.5 + (years - 1.4) * 0.042) * (age < 200 ? 0.4 + 0.6 * (age / 200) : 1);

    const old = n < shop.pos;
    const zone = old ? 'A' : shop.prices;
    const priced = factor * ZONE_FACTOR[zone];
    const outOf = ctx.coffee.out[shop.dc];
    const missing = ctx.supply.out[shop.dc];
    const coldness = 1 + years * 0.055;
    const tilt = Math.max(-0.5, Math.min(0.55, (warm - 66) * 0.008));
    const open = (p) => p.from <= n && n < p.to && !(old && !p.plu) && !p.recipe.some(([k]) => outOf.has(k) || missing.has(k));
    const drinkTotals = totals(drinks, (p) => (open(p) ? p.shop * p.season[month] * (p.cold ? (1 + tilt) * coldness : 1 - tilt * 0.8) * (machine && p.espresso ? 0.12 : 1) * (p.name === 'Protein Cold Brew' ? Math.min(1.5, 0.6 + (n - p.from) / 200) : 1) : 0));
    const foodTotals = totals(foods, (p) => (open(p) ? p.shop : 0));
    const retailTotals = totals(retail, (p) => (open(p) ? p.shop * p.season[month] : 0));
    const hotMods = mods.filter((m) => !m.cold && !(old && !m.plu));
    const coldMods = mods.filter((m) => !(old && !m.plu));
    const hotModTotals = totals(hotMods, (m) => m.weight);
    const coldModTotals = totals(coldMods, (m) => m.weight);
    const rateOf = {};
    for (const p of promos) for (const kind of p.kinds) rateOf[kind] = Math.max(rateOf[kind] ?? 0, p.rate);
    const code = promos[0]?.code;

    const curve = weekend ? WEEKEND : WEEKDAY;
    let whole = 0;
    for (let h = hours[0]; h < hours[1]; h += 1) whole += curve[h - 6];
    const behind = hoursBehind(shop.zone, n);
    const midnight = n * DAY + behind * 3600;
    const usual = demand / (hours[1] - hours[0]);
    const burnt = ctx.coffee.burnt(shop.dc, n);
    const units = ctx.units[shop.dc];
    const modUnits = ctx.modUnits[shop.dc];
    const costs = ctx.unitCost[shop.dc];
    const modCosts = ctx.modCost[shop.dc];
    const mobile = Math.min(0.42, 0.17 + years * 0.055);
    const delivery = Math.min(0.09, 0.045 + years * 0.011);
    const text = isoDay(n);
    const keepOld = old && ctx.out.wants('sales.register_sales', n);
    const keepNew = !old && ctx.out.wants('sales.tickets', n);
    const twice = old && ctx.edition.shops.indexOf(shop.code) % 3 === 0 && date.year === 2023 && month >= 5 && month <= 7; // The upload was sent again now and then
    const lost = shop.pos === n && shop.code === 'CHI-01'; // Half a day that never reached the new system
    const sum = { tickets: 0, gross: 0, discount: 0, tax: 0, tips: 0, card: 0, cash: 0, apps: 0, appGross: 0, cost: 0, goods: 0, members: 0, day: [0, 0], net: [0, 0], fresh: ctx.fresh.get(shop.id) };
    const rowsOld = [];
    const rowsNew = [];
    const rowsItems = [];
    let receipt = shop.receipt;

    for (let h = hours[0]; h < hours[1]; h += 1) {
      const k = r.count((demand * curve[h - 6]) / whole);
      const load = Math.max(0, k / usual - 0.9);
      const moments = [];
      for (let i = 0; i < k; i += 1) moments.push(Math.floor(r.next() * 3600));
      moments.sort((a, b) => a - b);
      for (let i = 0; i < k; i += 1) {
        const local = h * 3600 + moments[i];
        const at = midnight + local;
        const happened = at <= ctx.asOf;
        const c = r.next();
        const channel = c < delivery ? 'delivery' : c < delivery + mobile ? 'order_ahead' : 'in_store';
        const chance = channel === 'delivery' ? 0 : channel === 'order_ahead' ? Math.min(0.97, member * 1.6) : Math.max(0.1, (member - mobile * Math.min(0.97, member * 1.6)) / (1 - delivery - mobile));
        const person = r.next() < chance ? ctx.customers.visitor(shop, n, r) : null;
        const lines = [];
        const pickDrink = () => {
          let j = -1;
          if (person && r.next() < 0.45) { j = Math.floor(person.fav * drinks.length); if (drinkTotals[j] === (j ? drinkTotals[j - 1] : 0)) j = -1; }
          return drinks[j < 0 ? r.index(drinkTotals) : j];
        };
        const main = r.next();
        if (main < 0.875) lines.push(pickDrink());
        const second = r.next();
        if (main < 0.875 && second < (weekend ? 0.29 : 0.2)) { lines.push(pickDrink()); if (second < 0.045) lines.push(pickDrink()); }
        if (main >= 0.875 ? main < 0.972 : r.next() < (h < 11 ? 0.36 : h < 14 ? 0.33 : 0.25)) { lines.push(foods[r.index(foodTotals)]); if (r.next() < 0.12) lines.push(foods[r.index(foodTotals)]); }
        if (main >= 0.972 || r.next() < 0.012 * (0.7 + 0.5 * (month > 9 ? 1.6 : 0.8))) lines.push(retail[r.index(retailTotals)]);

        let gross = 0;
        let off = 0;
        let cost = 0;
        let goods = 0;
        const made = [];
        for (const p of lines) {
          const same = made.length && made[made.length - 1].p === p ? made[made.length - 1] : null;
          const quantity = 1;
          const price = rounded(p.cents, priced);
          let extra = 0;
          let chosen = null;
          if (p.kind === 'drink' && (p.milky || p.cold)) {
            const m = r.next();
            if (m < 0.34) {
              const [list, sums] = p.cold ? [coldMods, coldModTotals] : [hotMods, hotModTotals];
              chosen = [list[r.index(sums)]];
              if (m < 0.06) { const more = list[r.index(sums)]; if (more !== chosen[0]) chosen.push(more); }
              for (const x of chosen) extra += rounded(x.cents, priced);
            }
          }
          const less = rateOf[p.kind] ? Math.round((price + extra) * rateOf[p.kind]) : 0;
          if (same && !chosen && !same.mods) { same.quantity += 1; same.off += less; } else made.push({ p, quantity, price, extra, mods: chosen, off: less });
          gross += price + extra;
          off += less;
        }
        const promo = off > 0 ? code : null;
        const s = r.next();
        const status = s < 0.006 ? 'voided' : s < 0.0092 ? 'refunded' : 'completed';
        const good = status === 'completed';
        let reward = 0;
        if (person && good && person.points >= 1200 && r.next() < 0.36) reward = Math.min(600, gross - off);
        // A reward lowers the first lines
        if (reward) { let left = reward; for (const x of made) { const part = Math.min(left, (x.price * x.quantity + x.extra) - x.off); x.off += part; left -= part; } off += reward; }
        const net = gross - off;
        const tax = Math.round(net * shop.tax);
        const pay = r.next();
        const payment = channel === 'delivery' ? 'delivery_app' : pay < 0.09 - years * 0.008 ? 'cash' : pay < (channel === 'order_ahead' ? 0.62 : 0.34) ? 'mobile_wallet' : pay > 0.975 ? 'gift_card' : 'card';
        const tip = payment !== 'cash' && channel !== 'delivery' && good && r.next() < 0.34 ? Math.round((net * r.whole(10, 20)) / 100) : 0;
        const wait = Math.round((channel === 'order_ahead' ? 235 : 128) * (1 + load * 0.75) * ratio ** 1.35 * (machine ? 1.45 : 1) * (0.62 + r.wait(0.38)) * (1 + 0.16 * (lines.length - 1)));
        const who = staff[Math.floor(r.next() * staff.length)];
        this.ticket += 1;
        const id = this.ticket;
        receipt += 1;

        if (good) {
          for (const x of made) {
            units[x.p.id] += x.quantity;
            const money = costs[x.p.id] * x.quantity;
            if (x.p.kind === 'merch' || x.p.kind === 'bag') goods += money; else cost += money;
            if (x.p.kind === 'food' && x.p.sku !== 'FOD-301') sum.fresh.bakery += money;
            else if (x.p.milky) sum.fresh.dairy += money * 0.3;
            if (x.mods) for (const m of x.mods) { modUnits[m.id] += 1; cost += modCosts[m.id]; }
          }
          sum.tickets += 1; sum.gross += gross; sum.discount += off; sum.tax += tax; sum.tips += tip; sum.cost += cost; sum.goods += goods;
          if (person) sum.members += 1;
          const total = net + tax + tip;
          if (payment === 'cash') sum.cash += total; else if (channel === 'delivery') { sum.apps += total; sum.appGross += gross; } else sum.card += total;
        }
        const late = local + behind * 3600 >= DAY ? 1 : 0;
        if (status !== 'refunded') { sum.day[late] += 1; sum.net[late] += net; }

        let earned = 0;
        if (person) {
          if (good) {
            earned = Math.floor(net / 10);
            ctx.customers.spend(person, net, date.year);
            if (reward) { person.points -= 1200; if (person.member) ctx.customers.reward(n, at, person, 'redeem', -1200, id); }
            person.points += earned;
            if (n >= TURNS.loyalty) person.lifetime += earned;
            if (!happened) { person.points -= earned; if (reward) person.points += 1200; person.lifetime -= n >= TURNS.loyalty ? earned : 0; }
          }
          if (happened) person.seen = n;
          if (person.member && r.next() < 0.016) this.rate(n, at, id, shop, wait, lines, burnt, r);
        }
        if (!happened) continue;
        if (keepOld) {
          const tender = payment === 'cash' ? 'CA' : payment === 'gift_card' ? 'GC' : payment === 'mobile_wallet' ? 'MP' : 'CC';
          const head = `${shop.old}\t${1 + (id % (shop.size > 1.3 ? 3 : 2))}\t${receipt}\t${clockText(n * DAY + local)}`;
          const type = status === 'voided' || status === 'refunded' ? 'V' : 'S';
          const tail = `${tender}\t${type}\t${who.number}\t${person?.card ?? '\\N'}`;
          const upload = (n - START) * 100 + shop.id;
          const again = twice && id % 41 === 0 ? 2 : 1;
          for (let copy = 0; copy < again; copy += 1) {
            let taxLeft = tax;
            for (let j = 0; j < made.length; j += 1) {
              const x = made[j];
              const parts2 = [[x.p.plu, x.quantity, x.price, x.off]];
              if (x.mods) for (const m of x.mods) parts2.push([m.plu, 1, rounded(m.cents, priced), 0]);
              // The discount of a line can be more than the price of the drink alone
              if (parts2.length > 1) { let rest = x.off; for (const y of parts2) { y[3] = Math.min(rest, y[1] * y[2]); rest -= y[3]; } }
              for (let q = 0; q < parts2.length; q += 1) {
                const [plu, qty, price, less] = parts2[q];
                const ext = qty * price - less;
                const last = j === made.length - 1 && q === parts2.length - 1;
                const t = last ? taxLeft : Math.min(taxLeft, Math.round(ext * shop.tax));
                taxLeft -= t;
                this.row += 1;
                rowsOld.push(`${this.row}\t${head}\t${plu}\t${qty}\t${(price / 100).toFixed(2)}\t${(less / 100).toFixed(2)}\t${(ext / 100).toFixed(2)}\t${(t / 100).toFixed(2)}\t${tail}\t${upload + copy * 700}`);
              }
            }
          }
        } else if (old) {
          for (const x of made) this.row += (1 + (x.mods?.length ?? 0)) * (twice && id % 41 === 0 ? 2 : 1);
        } else {
          if (keepNew && !(lost && local > 12.5 * 3600)) {
            const customer = !person || id % 37 === 0 ? '\\N' : person.twin && id % 5 === 0 ? person.twin.id : person.id;
            rowsNew.push(`${id}\t${shop.id}\t${text}\t${isoTime(at)}\t${channel}\t${customer}\t${who.no}\t${status}\t${gross}\t${off}\t${tax}\t${tip}\t${net + tax + tip}\t${payment}\t${promo ? (id % 9 === 0 ? promo.toLowerCase() : promo) : '\\N'}\t${person ? earned : '\\N'}\t${id % 53 === 0 ? '\\N' : wait}`);
            for (let j = 0; j < made.length; j += 1) {
              const x = made[j];
              rowsItems.push(`${this.item + j + 1}\t${id}\t${x.p.menuId}\t${x.quantity}\t${x.price}\t${x.extra}\t${x.off}\t${x.mods ? `[${x.mods.map((m) => `{"id": ${m.id}, "code": "${m.code}"}`).join(', ')}]` : '\\N'}`);
            }
          }
          this.item += made.length;
        }
      }
    }
    // The ids of a day do not depend on when the data were made
    if (!old) this.item = 9000000 + (this.ticket - 5000000) * 7;
    else this.row = (this.ticket - 5000000) * 9;
    if (rowsOld.length) ctx.out.line('sales.register_sales', rowsOld.join('\n'));
    if (rowsNew.length) { ctx.out.line('sales.tickets', rowsNew.join('\n')); ctx.out.line('sales.ticket_items', rowsItems.join('\n')); }
    shop.receipt = receipt > 99000 ? 0 : receipt;
    this.account(n, shop, sum);
  }

  rate(n, at, id, shop, wait, lines, burnt, r) {
    let stars = r.normal(4.75 - wait / 330, 0.75);
    if (burnt && lines.some((p) => p.recipe.some(([k]) => k === burnt))) stars -= 1.4;
    stars = Math.max(1, Math.min(5, Math.round(stars)));
    const said = r.next() < 0.3 ? (stars <= 2 ? (wait > 420 ? LOW[r.whole(0, 1)] : r.pick(LOW)) : stars >= 4 ? r.pick(HIGH) : 'ok') : null;
    const when = at + r.whole(600, 30000);
    this.feedback += 1;
    this.ctx.out.when(when <= this.ctx.asOf, 'customer.visit_feedback', n, [this.feedback, id, shop.id, isoTime(when), stars, said]);
  }

  /** The totals of a day go to the books, the bank and the nightly summary. */
  account(n, shop, sum) {
    const { ctx } = this;
    const { books, out } = ctx;
    const done = ctx.closed(n);
    const net = sum.gross - sum.discount;
    const cardFee = Math.round(sum.card * 0.0265);
    const appFee = Math.round(sum.appGross * 0.21);
    shop.tips += sum.tips;
    shop.week.cash += sum.cash;
    shop.week.apps += sum.apps;
    shop.week.appFee += appFee;
    shop.recent = shop.recent * 0.93 + sum.tickets * 0.07;
    books.sale(n, shop.cc, { gross: sum.gross - sum.appGross, apps: sum.appGross, discount: sum.discount, tax: sum.tax, tips: sum.tips, fees: cardFee + appFee, cost: Math.round(sum.cost), goods: Math.round(sum.goods) });
    ctx.truth.add(n, shop.code, sum.tickets, net, sum.discount, sum.members, shop.hours);
    shop.periodHours += shop.hours;
    shop.hours = 0;
    const next = this.summary.get(shop.id) ?? [0, 0];
    const wrong = n < TURNS.summaryFix; // The day changed at midnight in London
    const tickets = wrong ? next[0] + sum.day[0] : sum.tickets;
    const money = wrong ? next[1] + sum.net[0] : net;
    this.summary.set(shop.id, wrong ? [sum.day[1], sum.net[1]] : [0, 0]);
    if (!done) return;
    if (!(n % 211 === shop.id * 9)) out.row('sales.daily_summary', n, [isoDay(n), shop.code, tickets, (money / 100).toFixed(2), isoTime((n + 1) * DAY + 9 * 3600 + 412)]);
    const deposit = (source, gross, fees) => { ctx.deposit += 1; out.row('finance.bank_deposits', n, [ctx.deposit, isoDay(n + (source === 'card' ? 1 : 2)), shop.code, source, (gross / 100).toFixed(2), (fees / 100).toFixed(2), ((gross - fees) / 100).toFixed(2)]); };
    deposit('card', sum.card, cardFee);
    if (parts(n).weekday === 0) { deposit('cash', shop.week.cash, 0); deposit('delivery_apps', shop.week.apps, shop.week.appFee); shop.week = { cash: 0, apps: 0, appFee: 0 }; }
  }

  log(n, shop, weather, stop, machine, r, shut) {
    const skip = r.chance(0.04 + (shop.id % 5) * 0.05);
    const short = Math.round(r.normal(-1.5, 6) * 100) / 100;
    const note = stop ? stop.why : shut ? 'Closed for the holiday' : machine ? r.pick(['Espresso machine still down', 'waiting for the part', 'Drip and cold brew only']) : weather.sky === 'heavy rain' ? 'Slow, heavy rain' : r.chance(0.06) ? r.pick(['Busy morning', 'Out of guava pastries by 10', 'Event nearby, very busy', 'short staffed', 'Health inspection, all good', 'WiFi down 2 hours', 'New hire training']) : null;
    if (!skip && this.ctx.closed(n)) this.ctx.out.row('operations.daily_log', n, [shop.id, isoDay(n), weather.sky, weather.high, weather.inches.toFixed(2), shut ? null : short.toFixed(2), note]);
  }

  /** Tickets that the office rings up to train people, on a location that is not a shop. */
  training(n) {
    if (n < TURNS.newCrm - 60) return;
    const { ctx } = this;
    const r = ctx.random(`training ${n}`);
    const many = r.count(1.6);
    for (let i = 0; i < many; i += 1) {
      this.ticket += 1;
      const at = n * DAY + 16 * 3600 + r.whole(0, 25000);
      const p = drinks[r.whole(0, 8)];
      const total = p.cents * r.whole(1, 9);
      if (at > ctx.asOf || !ctx.out.wants('sales.tickets', n)) continue;
      ctx.out.row('sales.tickets', n, [this.ticket, 99, isoDay(n), isoTime(at), 'in_store', null, null, 'completed', total, 0, 0, 0, total, 'cash', null, null, null]);
      ctx.out.row('sales.ticket_items', n, [9000000 + (this.ticket - 5000000) * 7 - i, this.ticket, p.menuId, total / p.cents, p.cents, 0, 0, null]);
    }
    this.item = 9000000 + (this.ticket - 5000000) * 7;
  }
}
