// The world around the company. The turns are real (coffee prices, the colon, tariffs,
// storms); the exact values are approximations made for these data, not quotations.
import { START, day, monthOf, parts, ymd } from './dates.mjs';
import { Random } from './random.mjs';

/** Value at a day from yearly quarter points; after the last one it wanders near it. */
function curve(name, points, drift) {
  const known = points.map(([iso, value]) => [day(iso), value]);
  const [lastDay, lastValue] = known.at(-1);
  const later = [lastValue];
  const random = new Random(`world ${name}`);
  return (n) => {
    if (n <= known[0][0]) return known[0][1];
    if (n >= lastDay) {
      const month = Math.floor((n - lastDay) / 30);
      while (later.length <= month + 1) later.push(Math.max(lastValue * 0.6, Math.min(lastValue * 1.6, later.at(-1) * (1 + random.normal(0, drift)) * 0.92 + lastValue * 0.08)));
      const f = (n - lastDay) / 30 - month;
      return later[month] * (1 - f) + later[month + 1] * f;
    }
    let i = 1;
    while (known[i][0] < n) i += 1;
    const [a, x] = known[i - 1];
    const [b, y] = known[i];
    return x + ((y - x) * (n - a)) / (b - a);
  };
}

/** Arabica on the world market, US dollars for a kilogram: cheap, a record, and part of the way back. */
export const arabica = curve('arabica', [
  ['2023-01-01', 4.7], ['2023-04-01', 5.0], ['2023-10-01', 4.1], ['2024-01-01', 4.6], ['2024-04-15', 5.3], ['2024-07-01', 5.7], ['2024-10-01', 6.3], ['2024-12-01', 7.2],
  ['2025-02-15', 9.0], ['2025-05-01', 8.7], ['2025-07-10', 7.3], ['2025-09-15', 8.8], ['2025-11-15', 9.1], ['2026-01-15', 8.0], ['2026-02-15', 7.2], ['2026-06-15', 6.8], ['2026-08-01', 7.9], ['2026-11-15', 7.1],
], 0.04);
const colon = curve('colon', [['2023-01-01', 583], ['2023-07-01', 542], ['2024-01-01', 517], ['2024-07-01', 526], ['2025-01-01', 508], ['2025-10-01', 503], ['2026-02-01', 487], ['2026-07-01', 456], ['2026-12-01', 444]], 0.012);
const euro = curve('euro', [['2023-01-01', 0.94], ['2023-07-01', 0.91], ['2024-01-01', 0.913], ['2025-01-15', 0.968], ['2025-07-01', 0.853], ['2026-06-01', 0.86]], 0.012);
export const perDollar = { CRC: (n) => colon(n) * (1 + 0.004 * Math.sin(n * 1.7)), EUR: (n) => euro(n) * (1 + 0.003 * Math.sin(n * 2.1)) };

/** United States tariff on coffee from Costa Rica. */
export const TARIFFS = [[day('2025-04-05'), 0.1], [day('2025-08-07'), 0.15], [day('2025-11-13'), 0]];
export function coffeeTariff(n) {
  let rate = 0;
  for (const [from, value] of TARIFFS) if (n >= from) rate = value;
  return rate;
}

const nth = (year, month, weekday, which) => { const first = ymd(year, month, 1); return first + ((weekday - parts(first).weekday + 7) % 7) + 7 * (which - 1); };
const holidays = new Map();
/** Name of the public holiday, or undefined. */
export function holidayOf(n) {
  const { year } = parts(n);
  if (!holidays.has(year)) {
    const may = ymd(year, 5, 31);
    holidays.set(year, new Map([
      [ymd(year, 1, 1), "New Year's Day"], [nth(year, 1, 1, 3), 'Martin Luther King Jr. Day'], [nth(year, 2, 1, 3), "Presidents' Day"], [may - ((parts(may).weekday + 6) % 7), 'Memorial Day'],
      [ymd(year, 7, 4), 'Independence Day'], [nth(year, 9, 1, 1), 'Labor Day'], [nth(year, 11, 4, 4), 'Thanksgiving'], [ymd(year, 12, 25), 'Christmas Day'],
    ]));
  }
  return holidays.get(year).get(n);
}

// Usual daily high in Fahrenheit by month, and the share of days with rain or snow
const CLIMATE = {
  Austin: [62, 66, 73, 80, 87, 93, 97, 98, 91, 82, 71, 63, 0.2], Houston: [63, 67, 74, 80, 87, 92, 95, 96, 91, 83, 72, 64, 0.28], Dallas: [57, 61, 69, 77, 84, 92, 96, 97, 89, 79, 67, 58, 0.21], 'San Antonio': [63, 67, 74, 81, 87, 93, 96, 97, 91, 82, 71, 64, 0.2],
  Miami: [76, 78, 80, 83, 87, 89, 91, 91, 89, 86, 82, 78, 0.37], Orlando: [72, 75, 79, 84, 89, 91, 92, 92, 90, 85, 79, 74, 0.32], Atlanta: [54, 58, 66, 74, 81, 87, 90, 89, 83, 74, 64, 55, 0.31], Charlotte: [52, 56, 64, 73, 80, 87, 90, 88, 82, 73, 63, 54, 0.3], Nashville: [49, 54, 63, 72, 80, 87, 91, 90, 84, 73, 61, 52, 0.32],
  'New York': [40, 43, 51, 62, 72, 80, 86, 84, 76, 65, 54, 45, 0.33], Boston: [37, 40, 47, 57, 68, 77, 83, 81, 73, 62, 52, 43, 0.34], Washington: [45, 49, 57, 68, 76, 85, 89, 87, 80, 69, 58, 49, 0.31], Chicago: [33, 37, 48, 60, 71, 81, 85, 83, 76, 63, 49, 37, 0.33], Minneapolis: [24, 29, 42, 58, 70, 80, 84, 81, 73, 58, 41, 28, 0.3],
  Philadelphia: [41, 44, 53, 64, 74, 83, 87, 85, 78, 67, 55, 45, 0.32], Raleigh: [51, 55, 63, 72, 79, 86, 90, 88, 82, 73, 63, 54, 0.3],
  'Los Angeles': [68, 69, 70, 73, 74, 78, 83, 85, 83, 79, 73, 68, 0.09], 'San Diego': [66, 66, 67, 69, 70, 72, 76, 78, 77, 75, 71, 66, 0.1], Phoenix: [68, 72, 79, 87, 96, 105, 107, 105, 100, 89, 76, 67, 0.08], Portland: [48, 52, 57, 62, 69, 74, 82, 83, 77, 64, 53, 47, 0.42], Denver: [45, 47, 55, 62, 71, 83, 89, 87, 79, 66, 53, 45, 0.23], Seattle: [48, 51, 55, 60, 67, 72, 79, 79, 73, 61, 52, 47, 0.41],
};
/** The weather of a city, one day after the other from the start. */
export function weatherOf(city) {
  const climate = CLIMATE[city];
  const random = new Random(`weather ${city}`);
  let warmth = 0;
  const days = [];
  return (n) => {
    while (days.length <= n - START) {
      const { month, date } = parts(START + days.length);
      const next = climate[date < 15 ? (month + 10) % 12 : month % 12];
      const usual = climate[month - 1] + ((next - climate[month - 1]) * Math.abs(date - 15)) / 31;
      warmth = warmth * 0.7 + random.normal(0, 4.5);
      const wet = random.chance(climate[12]);
      const high = Math.round(usual + warmth - (wet ? 4 : 0));
      const inches = wet ? Math.round(random.wait(0.35) * 100) / 100 + 0.01 : 0;
      days.push({ high, inches, sky: !wet ? (random.chance(0.6) ? 'clear' : 'cloudy') : high < 34 ? 'snow' : inches > 1 ? 'heavy rain' : 'rain' });
    }
    return days[n - START];
  };
}

/** Days on which something in a city kept people at home: share of the usual sales, 0 is closed. */
export const DISRUPTIONS = [
  { city: 'Houston', from: day('2024-07-08'), to: day('2024-07-10'), left: 0, why: 'Hurricane Beryl: closed, no power' },
  { city: 'Houston', from: day('2024-07-11'), to: day('2024-07-14'), left: 0.55, why: 'After Hurricane Beryl' },
  { city: 'Orlando', from: day('2024-10-09'), to: day('2024-10-10'), left: 0, why: 'Hurricane Milton: closed' },
  { city: 'Los Angeles', from: day('2025-01-08'), to: day('2025-01-15'), left: 0.6, why: 'Wildfires and smoke' },
  { city: 'Atlanta', from: day('2025-01-10'), to: day('2025-01-11'), left: 0.35, why: 'Snow storm' },
];
export const disruptionOf = (city, n) => DISRUPTIONS.find((x) => x.city === city && n >= x.from && n <= x.to);

export { monthOf };
