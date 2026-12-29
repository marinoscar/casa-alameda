// Things that go wrong: one of each kind every year, on days that move, each
// with a cause in one domain and effects in others. This is the answer key.
import { CARRIERS, COFFEES, DCS, PLATFORMS, REGIONS } from './catalog.mjs';
import { ymd } from './dates.mjs';
import { Random } from './random.mjs';

const turn = (list, year) => list[(((year - 2023) % list.length) + list.length) % list.length];
const cache = new Map();

/** `shops` are the ones of the edition. */
export function eventsOf(year, shops) {
  const key = `${year} ${shops.length}`;
  if (cache.has(key)) return cache.get(key);
  const r = new Random(`events ${year}`);
  const span = (month, date, length, spread = 18) => { const from = ymd(year, month, date) + r.whole(-spread, spread); return { from, to: from + length + r.whole(-6, 6) }; };
  const settled = shops.filter((s) => s.opened < ymd(year - 1, 1, 1) && (!s.closed || s.closed > ymd(year + 1, 1, 1)));
  const area = turn(['Tres Rios', 'Tarrazu', 'West Valley', 'Brunca'], year);
  const platform = turn([PLATFORMS[3], PLATFORMS[1], PLATFORMS[4], PLATFORMS[0]], year);
  const coffee = turn([COFFEES[6], COFFEES[3], COFFEES[4], COFFEES[5]], year);
  const roastery = turn([DCS[0], DCS[1]], year);
  const quits = turn(settled, year * 3 + 1);
  const broken = turn(settled, year * 3 + 2);
  const region = turn([REGIONS[2], REGIONS[4], REGIONS[1], REGIONS[0], REGIONS[3]], year);
  const carrier = turn([CARRIERS[1], CARRIERS[0], CARRIERS[1]], year);
  const names = COFFEES.filter((c) => c.area === area).map((c) => c.name).join(' and ');
  const events = {
    port: { code: 'port_delay', ...span(3, 20, 75), area, subject: `${area} coffee`, cause: `Green coffee from ${area} is held for inspection at the port and gets to the roasteries 80 to 100 days late.`, effects: `coffee: late shipments; supply: no stock of ${names}; sales: ${names} missing in the shops and online for some weeks` },
    ads: { code: 'wasted_ads', ...span(5, 20, 40), platform: platform.name, subject: platform.name, cause: `The daily budget of ${platform.name} was raised about three times and nobody noticed that it brought no more orders.`, effects: 'marketing: spend up, clicks up, orders flat; finance: marketing over budget' },
    roast: { code: 'burnt_roast', ...span(7, 15, 38), coffee: coffee.key, dc: roastery.code, subject: `${coffee.name} from ${roastery.name}`, cause: `A bad temperature probe burns the batches of ${coffee.name} at ${roastery.name}.`, effects: 'coffee: low cupping scores; customer: reviews of 1 and 2 stars, product complaints; sales: refunds for taste, cancelled subscriptions' },
    quits: { code: 'staff_exodus', ...span(9, 12, 55), shop: quits?.id, subject: quits?.name ?? '', cause: `A new manager at ${quits?.name} loses most of the baristas in three weeks.`, effects: 'people: resignations; operations: few people on shift, no-shows; sales: long waits and about a fifth fewer tickets; customer: low visit ratings' },
    machine: { code: 'machine_down', ...span(4, 25, 16, 60), shop: broken?.id, subject: broken?.name ?? '', cause: `The main espresso machine at ${broken?.name} breaks, and the part is on back order.`, effects: 'operations: an expensive repair ticket; sales: fewer espresso drinks and longer waits, drip and cold brew hold up' },
    parcels: { code: 'slow_carrier', ...span(11, 22, 30, 8), region: region.id, carrier: carrier.name, subject: `${carrier.name} in ${region.name === "Texas" ? "" : "the "}${region.name}`, cause: `${carrier.name} has a sorting backlog and needs 5 to 9 more days for ${region.name === "Texas" ? "" : "the "}${region.name}.`, effects: 'supply: late parcels; customer: delivery complaints, bad CSAT; sales: refunds for late delivery' },
  };
  cache.set(key, events);
  return events;
}
export const during = (event, n) => n >= event.from && n <= event.to;
