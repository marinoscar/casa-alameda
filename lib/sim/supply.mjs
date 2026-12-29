// Everything else that is bought: orders, stock, waste, repairs.
import { COFFEES, DCS, ITEMS, PRODUCTS, SUPPLIERS } from '../catalog.mjs';
import { DAY, START, clockText, isoDay, parts } from '../dates.mjs';
import { during } from '../events.mjs';
import { perDollar } from '../world.mjs';
import { greenCode, roastedCode } from './coffee.mjs';

const MACHINES = [['Espresso machine', 'Linea 3G', 17800, 3], ['Grinder', 'Mythic 75', 2900, 5], ['Refrigerator', 'CoolLine 49', 3600, 7], ['Batch brewer', 'Axiom Twin', 2100, 5], ['Ice maker', 'IceKing 300', 4100, 5], ['Oven', 'Rapid One', 6900, 6], ['Cold brew tap', 'NitroPro', 1900, 4]];
const TROUBLE = { 'Espresso machine': ['group head leaking', 'no pressure', 'steam wand broken'], Grinder: ['burrs worn', 'motor stops'], Refrigerator: ['not cold enough', 'door seal torn'], 'Batch brewer': ['leaks', 'does not heat'], 'Ice maker': ['no ice', 'makes noise'], Oven: ['error E04', 'does not heat'], 'Cold brew tap': ['drips', 'gas empty / regulator'] };
const FIXERS = ['Metro Equipment Service', 'Barista Repair Co', 'CoolTech', 'in house'];
export const inflation = (n) => 1.03 ** ((n - START) / 365);

export class Supply {
  constructor(ctx) {
    this.ctx = ctx;
    this.out = { HOU: new Set(), EWR: new Set() };
    this.stock = {};
    this.orders = []; this.po = 0; this.count = 0; this.waste = 0; this.repair = 0;
    const r = ctx.random('supply');
    this.dry = ITEMS.filter((i) => !i.fresh);
    this.product = new Map(PRODUCTS.map((p) => [p.sku, p]));
    for (const dc of DCS) {
      this.stock[dc.code] = new Map(this.dry.map((i) => {
        const kind = this.product.get(i.code)?.kind;
        const use = (kind === 'merch' ? 2.2 : { cup: 4200, foodpack: 1500, oat: 160000, syrup: 21000, caramel: 11000, cacao: 9000, bag: 240, mailer: 90 }[i.key] ?? (kind ? 90 : 3000)) * ctx.scale;
        return [i.key, { item: i, use, floor: use * 0.25, qty: use * r.between(40, 60), coming: 0 }];
      }));
    }
    this.assets = [];
    for (const shop of ctx.shops) this.equip(shop);
  }

  equip(shop) {
    const r = this.ctx.random(`equipment ${shop.id}`);
    for (const [type, model, cost, life] of MACHINES) {
      const many = type === 'Grinder' || (type === 'Espresso machine' && shop.size > 1.3) ? 2 : 1;
      for (let i = 0; i < many; i += 1) this.assets.push({ id: this.assets.length + 1, shop, type, model, tag: `${shop.code.slice(0, 3)}-${type.slice(0, 2).toUpperCase()}${i + 1}`, serial: `SN${r.whole(100000, 999999)}`, installed: shop.opened - r.whole(4, 20), cost: cost * r.between(0.95, 1.1), life });
    }
  }

  day(n) {
    const { ctx } = this;
    const r = ctx.random(`supply ${n}`);
    const { weekday, year } = parts(n);
    for (const o of this.orders) {
      if (o.received !== n) continue;
      for (const l of o.lines) { const s = this.stock[o.dc].get(l.item.key); s.qty += l.got; s.coming -= l.qty; }
      ctx.books.add(n, 'purchases', 1200, `R-${o.dc}`, o.usd, 2000);
      ctx.invoice(n + r.whole(-2, 6), o.supplier.name, `INV-${o.supplier.id}${o.po}`, o.supplier.terms, o.usd, `R-${o.dc}`, `PO-${o.po}`, 'Goods');
    }
    this.orders = this.orders.filter((o) => { if (o.received >= n) return true; this.write(o); return false; });
    for (const { code } of DCS) {
      const out = this.out[code];
      out.clear();
      for (const [key, s] of this.stock[code]) {
        const used = ctx.used2[code].get(key) ?? 0;
        s.qty -= used;
        if (n > START) s.use = Math.max(s.floor, s.use * 0.95 + used * 0.05);
        ctx.used2[code].set(key, 0);
        if (s.qty <= 0) { s.qty = 0; if (s.item.group === 'Merchandise') out.add(key); }
      }
      if (weekday === (code === 'HOU' ? 1 : 2)) this.order(n, code, r);
    }
    if (weekday === 0 && n > START) this.countStock(n, r);
    for (const shop of ctx.shops) if (n >= shop.opened && !(shop.closed && n > shop.closed)) this.shopDay(n, shop, r, ctx.events(year).machine);
  }

  order(n, code, r) {
    const { ctx } = this;
    for (const supplier of SUPPLIERS) {
      const lines = [];
      for (const s of this.stock[code].values()) {
        if (s.item.supplier !== supplier.id) continue;
        const product = this.product.get(s.item.code);
        if (product && (product.from > n + supplier.lead + 7 || product.to < n + 20)) continue;
        const gifts = product?.kind === 'merch' && [8, 9, 10].includes(parts(n).month) ? 1.9 : 1;
        if (s.qty + s.coming > s.use * gifts * (supplier.lead * 1.25 + 14)) continue;
        const pack = s.item.unit === 'ea' ? (s.item.key === 'cup' || s.item.key === 'foodpack' ? 500 : product?.kind === 'merch' ? 12 : 100) : 1000;
        const qty = Math.ceil((s.use * gifts * (supplier.lead + 45) - s.qty - s.coming) / pack) * pack;
        if (qty > 0) lines.push({ item: s.item, qty, got: r.chance(0.04) ? Math.floor((qty * r.between(0.8, 0.97)) / pack) * pack : qty });
      }
      if (!lines.length) continue;
      this.po += 1;
      const rate = supplier.currency === 'USD' ? 1 : perDollar[supplier.currency](n);
      const late = supplier.id === 6 ? r.wait(6) : supplier.id === 3 ? r.wait(3) : r.wait(1.6);
      const o = { po: 10000 + this.po, supplier, dc: code, on: n, promised: n + supplier.lead, received: n + supplier.lead - 1 + Math.round(late), lines, rate, usd: 0, total: 0 };
      for (const l of lines) {
        this.stock[code].get(l.item.key).coming += l.qty;
        l.usd = l.item.cost * inflation(n) * (supplier.currency === 'CRC' ? 508 / rate : 1) * r.between(0.985, 1.015);
        l.price = Math.round(l.usd * rate * 1e5) / 1e5;
        o.usd += Math.round(l.got * l.usd * 100);
        o.total += l.got * l.price;
      }
      this.orders.push(o);
    }
  }

  write(o) {
    const { ctx } = this;
    if (o.on > ctx.lastDay) return;
    const here = o.received <= ctx.lastDay;
    ctx.out.row('supply.purchase_orders', o.on, [`PO-${o.po}`, o.supplier.id, o.dc, isoDay(o.on), isoDay(o.promised), here ? isoDay(o.received) : null, here ? (o.on < START + 520 ? 'closed' : 'received') : 'open', o.supplier.currency, o.total.toFixed(2)]);
    o.lines.forEach((l, i) => ctx.out.row('supply.purchase_order_lines', o.on, [`PO-${o.po}`, i + 1, l.item.code, l.qty.toFixed(2), here ? l.got.toFixed(2) : null, l.price.toFixed(5)]));
  }

  countStock(n, r) {
    const { ctx } = this;
    const row = (place, item, qty, unit) => { this.count += 1; if (ctx.closed(n)) ctx.out.row('supply.stock_counts', n, [this.count, isoDay(n), place, item, qty.toFixed(2), unit]); };
    for (const { code } of DCS) {
      for (const s of this.stock[code].values()) row(code, s.item.code, Math.round(s.qty * r.between(0.99, 1.008)), s.item.unit);
      const place = ctx.coffee.dc[code];
      for (const c of COFFEES) row(code, roastedCode(c), place.roasted[c.key].grams / 1000, 'kg');
      for (const [area, a] of Object.entries(place.areas)) row(code, greenCode(area), a.lots.reduce((sum, l) => sum + l.left, 0), 'kg');
    }
    for (const shop of ctx.shops) {
      if (n < shop.opened + 7 || (shop.closed && n > shop.closed)) continue;
      const missing = r.chance(0.06 + (shop.id % 4) * 0.05);
      for (const [key, perTicket] of [['cup', 1.12], ['oat', 42], ['syrup', 5.4], ['caramel', 3.2], ['milk', 130], ['foodpack', 0.4]]) {
        const item = ITEMS.find((i) => i.key === key);
        const qty = shop.recent * perTicket * r.between(2.5, 8);
        const liters = item.unit === 'ml' && shop.id % 3 === 0;
        if (!missing) row(shop.code, item.code, liters ? qty / 1000 : Math.round(qty), liters ? 'L' : item.unit);
      }
      if (!missing) row(shop.code, roastedCode(COFFEES[0]), shop.recent * 0.0145 * r.between(4, 10), 'kg');
    }
  }

  shopDay(n, shop, r, event) {
    const { ctx } = this;
    const foods = ITEMS.filter((i) => i.fresh && i.group === 'Food');
    const many = r.count(2.2 + shop.size);
    let lost = 0;
    for (let i = 0; i < many; i += 1) {
      const item = r.chance(0.8) ? r.pick(foods) : ITEMS[0];
      const product = this.product.get(item.code);
      if (product && (product.from > n || product.to <= n)) continue;
      const qty = item.key === 'milk' ? r.whole(1, 5) * 946 : r.whole(1, 6);
      this.waste += 1;
      lost += qty * item.cost * inflation(n);
      ctx.out.when(!r.chance(0.12) && ctx.closed(n), 'supply.waste_log', n, [this.waste, shop.code, isoDay(n), item.code, qty.toFixed(2), item.key === 'milk' ? 'expired' : r.pick(['end of day', 'end of day', 'damaged', 'expired', 'made wrong'])]);
    }
    ctx.books.add(n, 'waste', 5100, shop.cc, Math.round(lost * 100) + Math.round(shop.recent * 7), 1200);

    const broken = event.shop === shop.id && event.from === n;
    if (!broken && !r.chance(0.027)) return;
    const mine = this.assets.filter((a) => a.shop === shop);
    const asset = broken ? mine[0] : r.pick(mine);
    this.repair += 1;
    const from = n * DAY + r.whole(6, 17) * 3600 + r.whole(0, 3599);
    const down = broken ? (event.to - event.from) * 24 : r.wait(asset.type === 'Espresso machine' ? 14 : 30);
    const cost = broken ? r.between(3800, 5400) : r.chance(0.2) ? 0 : 90 + r.wait(260);
    const fixed = from + down * 3600;
    const done = fixed <= ctx.asOf;
    const vendor = broken ? FIXERS[1] : cost ? r.pick(FIXERS.slice(0, 3)) : FIXERS[3];
    const x = r.next();
    ctx.out.when(from <= ctx.asOf, 'operations.maintenance_tickets', n, [this.repair, x < 0.4 ? shop.code : x < 0.8 ? shop.name : x < 0.9 ? shop.name.split(' ').slice(-2).join(' ') : shop.name.toUpperCase(), r.chance(0.7) ? asset.tag : null, clockText(from), broken ? 'main espresso machine dead, boiler. part on back order' : `${asset.type.toLowerCase()}: ${r.pick(TROUBLE[asset.type])}`, broken ? 'urgent' : r.pick(['high', 'normal', 'normal', 'low', null]), done ? clockText(fixed) : null, vendor, done ? cost.toFixed(2) : null, done ? down.toFixed(1) : null]);
    if (cost) {
      const paid = Math.floor(fixed / DAY);
      ctx.later(paid, () => { ctx.books.add(paid, 'repairs', 6200, shop.cc, Math.round(cost * 100), 2000); ctx.invoice(paid + 3, vendor, `${this.repair}-${shop.id}`, 30, Math.round(cost * 100), shop.cc, null, 'Repairs'); });
    }
  }

  finish(lastDay) {
    const { out } = this.ctx;
    for (const o of this.orders) this.write(o);
    for (const a of this.assets) {
      let installed = a.installed;
      if (installed > lastDay) continue;
      out.row('operations.equipment', lastDay, [a.id, a.shop.id, a.tag, a.type, a.model, a.id % 9 === 0 ? null : a.serial, isoDay(installed), a.shop.closed && a.shop.closed <= lastDay ? isoDay(a.shop.closed) : null, a.id % 11 === 0 ? null : a.cost.toFixed(2)]);
    }
  }
}
