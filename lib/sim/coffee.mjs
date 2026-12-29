// Green coffee from the farms, the ships, the roasting and the tasting.
import { AREAS, COFFEES, DCS, FARMS, ROAST_YIELD, TURNS } from '../catalog.mjs';
import { DAY, START, clockText, isoDay, parts } from '../dates.mjs';
import { during } from '../events.mjs';
import { arabica, coffeeTariff } from '../world.mjs';

const AREA_CODE = { Tarrazu: 'TAR', 'West Valley': 'WVA', 'Central Valley': 'CVA', 'Tres Rios': 'TRI', Brunca: 'BRU' };
export const greenCode = (area) => `GRN-${AREA_CODE[area]}`;
export const roastedCode = (coffee) => `RST-${coffee.code}`;
const LB = 2.20462;
const GOOD = ['Milk chocolate, orange', 'Honey, red apple', 'Panela, almond', 'Citrus, floral', 'Caramel, clean finish', 'Balanced, brown sugar', 'Cherry, cocoa nibs'];

export class Coffee {
  constructor(ctx) {
    this.ctx = ctx;
    this.lot = 0; this.shipment = 0; this.batch = 0; this.cupping = 0; this.contract = 0;
    this.out = {}; this.dc = {}; this.moving = [];
    const r = ctx.random('coffee');
    const size = ctx.scale;
    for (const dc of DCS) {
      const areas = {};
      for (const [area] of Object.entries(AREAS)) areas[area] = { lots: [], use: this.guess(dc, area) * size };
      const roasted = {};
      for (const c of COFFEES) roasted[c.key] = { grams: this.start(dc, c) * size * 11, use: this.start(dc, c) * size, cost: 0.0092 };
      this.dc[dc.code] = { dc, areas, roasted };
      this.out[dc.code] = new Set();
      // What was in the warehouse on the first day
      for (const area of Object.keys(AREAS)) this.ship(START - 110, dc, area, areas[area].use * 135, r, START - 60);
    }
  }
  /** Grams of roasted coffee for a day at the start, before the real use is known. */
  start(dc, c) { return ({ espresso: 34000, house: 21000, coldbrew: 14000, tarrazu: 9000, honey: 4500, rios: 4500, volcano: 3500, decaf: 2600 })[c.key]; }
  guess(dc, area) { return COFFEES.filter((c) => c.area === area).reduce((sum, c) => sum + this.start(dc, c), 0) / 1000 / ROAST_YIELD; }

  /** Kilograms of one area for one roastery, from one or two farms. */
  ship(n, dc, area, kilos, r, arrives = null, group = null) {
    const { ctx } = this;
    const farms = FARMS.filter((f) => f.area === area);
    const first = r.whole(0, farms.length - 1);
    const picked = kilos > 1500 * ctx.scale + 300 && farms.length > 1 ? [[farms[first], 0.62], [farms[(first + 1) % farms.length], 0.38]] : [[farms[first], 1]];
    let boat = group;
    if (!boat) {
      this.shipment += 1;
      const leaves = n + r.whole(26, 44);
      const eta = arrives ?? leaves + dc.days + 6;
      const port = arrives ? null : ctx.events(parts(eta).year).port;
      const held = port && port.area === area && eta >= port.from - 20 && eta <= port.to + 15;
      const arrived = arrives ?? (held ? eta + r.whole(80, 100) : eta + Math.round(Math.max(-3, r.normal(1.5, 3.5))));
      boat = { id: this.shipment, dc, leaves: arrives ? arrives - 26 : leaves, eta, arrived, held, lots: [], kilos: 0, value: 0, freight: r.between(0.3, 0.42) };
      this.moving.push(boat);
    }
    for (const [farm, part] of picked) {
      const bags = Math.max(2, Math.round((kilos * part) / 69));
      const kg = bags * 69;
      const season = (() => { const { year, month } = parts(n); return month >= 10 ? year : year - 1; })();
      const price = arabica(n) + AREAS[area] * r.between(0.9, 1.1) + (farm.score - 85) * 0.12;
      this.lot += 1; this.contract += 1;
      const lot = { no: `${AREA_CODE[area]}-${String(season).slice(2)}${String(season + 1).slice(2)}-${String(this.lot).padStart(4, '0')}`, farm, kg, left: kg, price, score: Math.round((farm.score + r.normal(0, 0.8)) * 4) / 4, boat };
      const inPounds = n < TURNS.kilos;
      if (n <= ctx.lastDay) {
        lot.contract = `GC-${parts(n).year}-${String(this.contract).padStart(4, '0')}`;
        ctx.out.row('coffee.contracts', n, [lot.contract, farm.id, n % 2 ? `${season}/${String(season + 1).slice(2)}` : `${season}-${season + 1}`, isoDay(n), (inPounds ? kg * LB : kg).toFixed(2), inPounds ? 'lb' : 'kg', (inPounds ? price / LB : price).toFixed(4), farm.name.includes('Cooperative') ? '30% advance, rest on arrival' : 'On shipment']);
      }
      boat.lots.push({ lot, bags, moisture: r.between(10.4, 11.9), area });
      boat.kilos += kg;
      boat.value += kg * price;
    }
    return boat;
  }

  /** What was used yesterday, what arrives, and the coffee that has to be roasted. */
  day(n) {
    const { ctx } = this;
    const r = ctx.random(`coffee ${n}`);
    const { weekday, date, year, month } = parts(n);
    for (const boat of this.moving) {
      if (boat.arrived !== n && !(boat.arrived < n && n === START)) continue;
      const tariff = coffeeTariff(n) * boat.value;
      const freight = boat.freight * boat.kilos;
      boat.tariff = tariff;
      for (const { lot, area } of boat.lots) { lot.cost = lot.price + boat.freight; this.dc[boat.dc.code].areas[area].lots.push(lot); }
      if (boat.arrived >= START) ctx.books.add(n, 'green coffee', 1200, `R-${boat.dc.code}`, Math.round((boat.value + freight) * 100), 5200, Math.round(tariff * 100), 2000);
    }
    const port = ctx.events(year).port;
    const roastEvent = ctx.events(year).roast;
    for (const [code, place] of Object.entries(this.dc)) {
      const out = this.out[code];
      const missing = new Set(out);
      out.clear();
      for (const c of COFFEES) {
        const s = place.roasted[c.key];
        const used = ctx.used[code].get(c.key) ?? 0;
        s.grams = Math.max(0, s.grams - used);
        // What nobody could buy says nothing about how much people want
        if (n > START && !missing.has(c.key)) s.use = s.use * 0.93 + used * 0.07;
        if (weekday > 0 && weekday < 6 && s.grams < s.use * 8) this.roast(n, code, place, c, s, roastEvent, r);
        if (s.grams < s.use * 0.8 && c.key !== 'espresso') out.add(c.key);
      }
      if (date !== (code === 'HOU' ? 6 : 13)) continue;
      // Once a month: enough for the time until the next ships, without counting what is on the way
      let boat = null;
      for (const area of Object.keys(AREAS)) {
        const a = place.areas[area];
        const daily = Math.max(COFFEES.filter((c) => c.area === area).reduce((sum, c) => sum + place.roasted[c.key].use, 0) / 1000 / ROAST_YIELD, 0.5);
        const stock = a.lots.reduce((sum, l) => sum + l.left, 0);
        const coming = this.moving.reduce((sum, b) => sum + (b.dc.code === code && b.arrived > n ? b.lots.reduce((x, l) => x + (l.area === area ? l.lot.kg : 0), 0) : 0), 0);
        const wanted = daily * (138 + (month > 1 && month < 7 ? 8 : 0)) - stock - coming;
        if (wanted < 120) continue;
        const alone = port.area === area && n + 70 > port.from - 30 && n + 50 < port.to + 30;
        const made = this.ship(n, place.dc, area, wanted, r, null, alone ? null : boat);
        if (!alone) boat = made;
      }
    }
    for (const c of ctx.used.HOU.keys()) ctx.used.HOU.set(c, 0);
    for (const c of ctx.used.EWR.keys()) ctx.used.EWR.set(c, 0);
    this.moving = this.moving.filter((b) => { if (b.arrived <= n - 1 || b.done) { this.write(b); return false; } return true; });
  }

  roast(n, code, place, c, s, event, r) {
    const { ctx } = this;
    const lots = place.areas[c.area].lots;
    let need = (s.use * 14 - s.grams) / 1000 / ROAST_YIELD;
    const team = ctx.people.all.filter((p) => p.title === 'Roaster' && p.place === place.dc.name && p.end > n && p.hired <= n);
    let hour = 7 + r.whole(0, 5) + COFFEES.indexOf(c) / 10;
    while (need > 3) {
      while (lots.length && lots[0].left < 5) lots.shift();
      if (!lots.length) return;
      const lot = lots[0];
      const green = Math.min(60, lot.left, Math.max(12, need));
      const burnt = event.dc === code && event.coffee === c.key && during(event, n);
      const loss = burnt ? r.between(0.19, 0.23) : 1 - ROAST_YIELD + r.normal(0, 0.006);
      const made = Math.round(green * (1 - loss) * 100) / 100;
      lot.left -= green;
      need -= green;
      const grams = made * 1000;
      const cost = (green * lot.cost) / grams + 0.0006;
      s.cost = (s.cost * s.grams + cost * grams) / (s.grams + grams);
      s.grams += grams;
      this.batch += 1;
      hour += 0.35;
      const temp = { light: 402, medium: 415, 'medium-dark': 428, dark: 441 }[c.roast] + r.normal(0, 2);
      ctx.out.when(ctx.closed(n), 'coffee.roast_batches', n, [this.batch, code, clockText(n * DAY + Math.min(hour, 20) * 3600), c.code, r.chance(0.02) ? null : lot.no, green.toFixed(2), made.toFixed(2), (burnt ? temp + 14 : temp).toFixed(1), team.length ? r.pick(team).no : null]);
      const tasters = r.chance(0.55) || burnt ? r.whole(1, 2) : 0;
      for (let i = 0; i < tasters; i += 1) {
        this.cupping += 1;
        const score = lot.score - (c.key === 'decaf' ? 1.5 : 0) - (c.roast === 'dark' ? 1 : 0) - (burnt ? 7 : 0) + r.normal(0, 0.7);
        const on = n + r.whole(1, 3);
        ctx.out.when(ctx.closed(on), 'coffee.cuppings', n, [this.cupping, this.batch, isoDay(on), r.pick(['L. Quesada', 'L. Quesada', 'M. Solano', 'visiting taster']), (Math.round(score * 4) / 4).toFixed(2), burnt ? r.pick(['Ashy, bitter', 'Smoky, flat', 'Burnt?? check the probe']) : r.chance(0.6) ? r.pick(GOOD) : null]);
      }
    }
  }

  /** The coffee that tastes burnt in a shop on a day, some time after it was roasted. */
  burnt(code, n) {
    const e = this.ctx.events(parts(n).year).roast;
    return e.dc === code && n >= e.from + 7 && n <= e.to + 16 ? e.coffee : null;
  }

  write(b) {
    const { ctx } = this;
    const last = ctx.lastDay;
    if (b.done || Math.min(b.leaves, b.arrived) > last) { b.done = true; return; }
    b.done = true;
    const here = b.arrived <= last;
    ctx.out.row('coffee.shipments', b.leaves, [b.id, `CR-${b.dc.code}-${String(b.id).padStart(4, '0')}`, b.dc.code === 'HOU' || b.id % 3 ? b.dc.code : 'Newark', isoDay(b.leaves), isoDay(b.eta), here ? isoDay(b.arrived) : null, here ? 'released' : b.eta < last ? (b.held ? 'held for inspection' : 'in customs') : 'in transit',
      (b.freight * b.kilos).toFixed(2), here ? ((b.tariff ?? 0)).toFixed(2) : null, b.held ? 'Port hold, waiting for the inspection' : null]);
    for (const { lot, bags, moisture, area } of b.lots) ctx.out.row('coffee.green_lots', b.leaves, [lot.no, lot.contract, b.id, lot.farm.id, bags, lot.kg.toFixed(2), moisture.toFixed(1), lot.score.toFixed(2)]);
  }

  finish() {
    for (const b of this.moving) this.write(b);
    for (const f of FARMS) this.ctx.out.row('coffee.farms', this.ctx.lastDay, [f.id, f.name, f.area, f.altitude, f.hectares.toFixed(1), f.id === 4 ? 'Honey' : f.process, f.since, f.id % 4 ? `info@${f.name.toLowerCase().replace(/[^a-z]/g, '')}.example` : null]);
  }
}
