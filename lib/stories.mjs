/**
 * Can each incident be found in the business tables alone? One question per effect: a
 * figure during the incident, the same figure just before it, and how far apart they must be.
 */
import { COFFEES, EDITIONS, REGIONS, SHOPS } from './catalog.mjs';
import { isoDay, parts } from './dates.mjs';
import { eventsOf } from './events.mjs';

const text = (v) => `'${String(v).replace(/'/g, "''")}'`;
const span = (column, from, to) => `${column} >= '${isoDay(from)}' AND ${column} < '${isoDay(to)}'`;
const ADS = { 'Paid Search': 'Search Ads', 'Paid Social': 'Social Ads' };

/** `up` or `down`: the least change, as a factor. Incidents that are not over yet are left out. */
export function storiesOf(year, edition, lastDay) {
  const shops = SHOPS.filter((s) => EDITIONS[edition].shops?.includes(s.code) ?? true);
  const { port, ads, roast, quits, machine, parcels } = eventsOf(year, shops);
  const story = (event, effect, change, figure, [start, end] = [0, 0], before = 45) => ({
    code: event.code, title: `${year} ${event.code}, ${event.subject}: ${effect}`, ...change, over: event.to + Math.max(end, 0) < lastDay,
    during: figure(event.from + start, event.to + end), usual: figure(event.from - before, event.from - 2),
  });
  const wait = (id) => (a, b) => `SELECT avg(wait_seconds) FROM sales.tickets WHERE location_id = ${id} AND channel = 'in_store' AND ${span('business_date', a, b)}`;
  const profile = COFFEES.find((c) => c.key === roast.coffee).code;
  const held = COFFEES.filter((c) => c.area === port.area).map((c) => `sku LIKE 'COF-${c.code}-%'`).join(' OR ');
  const states = REGIONS.find((x) => x.id === parcels.region).states.map(text).join(', ');
  const modern = parts(quits.from).year > 2023;
  return [
    // The two roasteries run out at different times, so it is the worst three weeks that count
    story(port, 'the coffee is hard to buy online', { down: 0.6 }, (a, b) => `SELECT min(three) FROM (SELECT d, avg(coalesce(sold, 0)) OVER (ORDER BY d ROWS 20 PRECEDING) AS three, row_number() OVER (ORDER BY d) AS n FROM generate_series('${isoDay(a)}'::date, '${isoDay(b)}'::date, '1 day') d LEFT JOIN (SELECT created_at::date AS day, sum(quantity) AS sold FROM sales.web_orders JOIN sales.web_order_items USING (order_id) WHERE (${held}) AND ${span('created_at', a, b)} GROUP BY 1) o ON day = d) x WHERE n > 20`, [20, 40]),
    story(ads, 'more spend', { up: 2 }, (a, b) => `SELECT avg(day) FROM (SELECT sum(spend) AS day FROM marketing.ad_spend WHERE platform = ${text(ADS[ads.platform] ?? ads.platform)} AND ${span('report_date', a, b)} GROUP BY report_date) x`, [1, 0]),
    story(roast, 'low cupping scores', { down: 0.95 }, (a, b) => `SELECT avg(score) FROM coffee.cuppings JOIN coffee.roast_batches USING (batch_id) WHERE dc_code = ${text(roast.dc)} AND profile = ${text(profile)} AND ${span('roasted_at', a, b)}`, [0, 0], 150),
    story(roast, 'bad reviews', { down: 0.85 }, (a, b) => `SELECT avg(rating) FROM customer.product_reviews WHERE sku LIKE 'COF-${profile}-%' AND ${span('posted_at', a, b)}`, [18, 25], 200),
    story(parcels, 'late parcels', { up: 3 }, (a, b) => `SELECT avg((delivered_at::date > promised_on)::int) FROM supply.parcels WHERE left(carrier, 3) ILIKE ${text(parcels.carrier.slice(0, 3))} AND ship_state IN (${states}) AND ${span('shipped_at', a, b)}`, [3, -2], 90),
    story(quits, 'baristas leave', { up: 3 }, (a, b) => `SELECT (count(*) + 0.3) / ${b - a} FROM people.employees WHERE location = ${text(quits.subject)} AND ${span('termination_date', a, b)}`, [0, -25], 120),
    ...(modern ? [story(quits, 'long waits', { up: 1.35 }, wait(quits.shop), [14, -5])] : []),
    ...(isoDay(machine.from) > '2024-08-01' ? [story(machine, 'long waits', { up: 1.12 }, wait(machine.shop), [1, 0], 30)] : []),
  ].filter((s) => s.over);
}
