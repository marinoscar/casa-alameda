// Lists that hardly change: the calendar, shops, products, prices, suppliers.
import { AREAS, COFFEES, ITEMS, MODIFIERS, PRODUCTS, REGIONS, SUPPLIERS, TURNS, ZONE_FACTOR, itemOf, priceSteps, rounded } from '../catalog.mjs';
import { DAY, START, day, isoDay, isoTime, parts, ymd } from '../dates.mjs';
import { holidayOf } from '../world.mjs';
import { greenCode, roastedCode } from './coffee.mjs';
import { inflation } from './supply.mjs';

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const money = (cents) => (cents / 100).toFixed(2);

export function writeLists(ctx) {
  const { out, lastDay } = ctx;
  const row = (name, values, n = lastDay) => out.row(name, n, values);
  const { year } = parts(lastDay);
  for (let n = START; n <= ymd(year, 12, 31); n += 1) {
    const p = parts(n);
    const fiscal = p.month >= 10 ? p.year + 1 : p.year;
    const period = ((p.month + 2) % 12) + 1;
    row('shared.calendar', [p.year * 10000 + p.month * 100 + p.date, isoDay(n), DAY_NAMES[p.weekday], p.weekday % 6 === 0, isoDay(n - ((p.weekday + 6) % 7)), MONTHS[p.month - 1], p.year, Math.ceil(p.month / 3), p.month, fiscal, Math.ceil(period / 3), period, holidayOf(n)]);
  }
  for (const g of REGIONS) row('shared.regions', [g.id, g.name, g.dc]);
  let i = 0;
  const known = ctx.shops.filter((s) => s.opened <= lastDay + 45);
  for (const s of known) {
    // The newest shop is always missing until somebody remembers
    if (lastDay - s.opened < 400 && s === known.at(-1) && s.opened > START) continue;
    row('shared.location_xref', [(i += 1), s.code, s.old, s.id, s.name, s.cc, s.closed && s.closed <= lastDay ? `closed ${isoDay(s.closed)}` : null]);
  }
  row('shared.location_xref', [(i += 1), 'WEB', null, null, null, 'W-900', 'online shop']);
  row('shared.location_xref', [(i += 1), null, null, 99, null, null, 'HQ TRAINING, do not count']);
  row('shared.location_xref', [(i += 1), 'HOU', null, null, 'Houston Roastery', 'R-HOU', null]);
  row('shared.location_xref', [(i += 1), 'EWR', null, null, 'Newark Roastery', 'R-EWR', null]);
  for (const s of known) {
    const shut = s.closed && s.closed <= lastDay;
    const phone = `(${({ TX: 512, FL: 305, CA: 213, NY: 212, IL: 312, GA: 404 })[s.state] ?? 800}) 555-01${String(s.id).padStart(2, '0')}`;
    row('operations.shops', [s.id, s.code, s.name, s.city === 'New York' ? 'NYC' : s.city, s.state, s.zip, s.region, s.zone, s.format, s.seats, isoDay(s.opened), shut ? isoDay(s.closed) : null, shut ? 'closed' : s.opened > lastDay ? 'coming soon' : 'open', phone, money((s.rent * 100) / 12), s.opened < TURNS.erp ? `manager.${s.code.toLowerCase().replace('-', '')}@casaalameda.example` : null]);
  }

  const factorAt = (n) => priceSteps(parts(n).year).filter(([from]) => from <= n).at(-1)[1];
  const today = factorAt(lastDay);
  const costDay = ymd(year, 1, 15) <= lastDay ? ymd(year, 1, 15) : ymd(year - 1, 1, 15);
  let change = 0;
  for (const p of PRODUCTS) {
    if (p.from > lastDay) continue;
    const gone = p.to <= lastDay;
    const old = p.id % 13 === 0 && p.kind !== 'drink';
    if (lastDay >= TURNS.newCrm && !(p.from > lastDay - 60)) {
      row('product.product_master', [p.sku, p.name, p.id % 17 === 0 ? p.category.toUpperCase() : p.category, p.size, p.kind, p.plu, old ? null : p.menuId, p.web ? 390000000 + p.id * 41 : null, (ctx.costAt(p, costDay) / 100).toFixed(4), isoDay(costDay), p.from > START ? isoDay(p.from) : null, gone ? isoDay(p.to) : null]);
    }
    if (p.shop && !(p.to <= day('2024-03-01')) && lastDay >= day('2024-02-20')) row('product.menu_items', [p.menuId, p.name, p.ounces ?? null, p.kind === 'merch' || p.kind === 'bag' ? 'Retail' : p.category, rounded(p.cents, today), rounded(p.cents, today * ZONE_FACTOR.B), !gone, isoTime(Math.max(day('2024-02-20'), p.from - 4) * DAY + 61200)]);
    if (p.shop && p.plu && p.from < TURNS.newCrm) row('product.plu_list', [p.plu, p.short, { drink: 1, food: 2, bag: 3, merch: 4 }[p.kind], money(rounded(p.cents, factorAt(day('2024-03-01'))))], day('2024-03-01'));
    if (p.web) row('product.web_products', [390000000 + p.id * 41, 81000000 + (p.kind === 'bag' ? Math.floor(p.id / 2) : p.id) * 97, p.name, p.sku, money(rounded(p.cents, today)), 'Casa Alameda', [p.category, p.kind === 'bag' ? 'coffee' : 'gifts', p.id % 5 === 0 ? 'bestseller' : null].filter(Boolean).join(', '), gone ? 'archived' : 'active', isoTime(Math.max(day('2021-06-01'), p.from) * DAY + 54000)]);
    for (const [from, factor] of priceSteps(year)) {
      const start = Math.max(from, START, p.from);
      const next = priceSteps(year).find(([d]) => d > from)?.[0] ?? Infinity;
      if (start > lastDay || next <= p.from || start >= p.to || (next <= START)) continue;
      for (const list of [...(p.shop ? ['A', ...(start >= day('2024-02-13') ? ['B'] : [])] : []), ...(p.web ? ['WEB'] : [])]) {
        change += 1;
        row('product.price_changes', [p.id * 1000 + (Math.max(0, priceSteps(year).findIndex(([d]) => d === from)) * 3) + 'A B WEB'.split(' ').indexOf(list), p.sku, list, isoDay(start), money(rounded(p.cents, factor * (list === 'B' ? ZONE_FACTOR.B : 1))), start < TURNS.erp ? 'import' : 'finance']);
      }
    }
    for (const [k, q] of p.recipe) {
      const coffee = COFFEES.find((c) => c.key === k);
      const item = coffee ? null : itemOf(k);
      const ounces = item?.unit === 'ml' && p.id % 4 === 0;
      row('product.recipes', [p.sku, coffee ? roastedCode(coffee) : item.code, (ounces ? q / 29.5735 : q).toFixed(3), coffee ? 'g' : ounces ? 'oz' : item.unit]);
    }
  }
  for (const m of MODIFIERS) if (lastDay >= day('2024-02-20') && !(m.from > lastDay)) row('product.menu_modifiers', [m.id, m.code, m.name, rounded(m.cents, today)]);
  for (const m of MODIFIERS) if (m.plu && !(m.from > lastDay)) row('product.plu_list', [m.plu, m.short, 9, money(rounded(m.cents, factorAt(day('2024-03-01'))))], day('2024-03-01'));

  for (const s of SUPPLIERS) row('supply.suppliers', [s.id, s.name, { US: 'United States', CR: 'Costa Rica', IT: 'Italy' }[s.country], s.currency, s.lead, `Net ${s.terms}`, true]);
  row('supply.suppliers', [31, 'CEDAR PAPER GOODS INC', 'USA', 'USD', 10, 'Net 30', false]);
  row('supply.suppliers', [32, 'Golden Crust', 'US', 'USD', null, null, true]);
  for (const x of ITEMS) {
    const p = PRODUCTS.find((q) => q.sku === x.code);
    if (p && p.from > lastDay + 40) continue;
    row('supply.items', [x.code, x.name, x.group, x.unit, x.supplier, (x.cost * inflation(lastDay)).toFixed(5)]);
  }
  for (const c of COFFEES) row('supply.items', [roastedCode(c), `${c.name} roasted`, 'Roasted coffee', 'kg', null, null]);
  for (const area of Object.keys(AREAS)) row('supply.items', [greenCode(area), `Green coffee ${area}`, 'Green coffee', 'kg', null, null]);
}
