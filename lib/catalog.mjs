// What the company is: shops, coffees, menu, suppliers and people. All of it is
// invented; only cities and coffee regions are real places.
import { day, parts, ymd } from './dates.mjs';

export const REGIONS = [
  { id: 1, name: 'Texas', dc: 'HOU', states: ['TX'], share: 22 }, { id: 2, name: 'Southeast', dc: 'EWR', states: ['FL', 'GA', 'NC', 'TN'], share: 22 },
  { id: 3, name: 'Northeast', dc: 'EWR', states: ['NY', 'NJ', 'MA', 'DC', 'PA', 'CT'], share: 24 }, { id: 4, name: 'Midwest', dc: 'EWR', states: ['IL', 'MN', 'OH', 'MI', 'WI'], share: 12 },
  { id: 5, name: 'West', dc: 'HOU', states: ['CA', 'WA', 'OR', 'CO', 'AZ', 'NV'], share: 20 },
];
export const STATE_NAMES = { TX: 'Texas', FL: 'Florida', GA: 'Georgia', NC: 'North Carolina', TN: 'Tennessee', NY: 'New York', NJ: 'New Jersey', MA: 'Massachusetts', DC: 'District of Columbia', PA: 'Pennsylvania', CT: 'Connecticut', IL: 'Illinois', MN: 'Minnesota', OH: 'Ohio', MI: 'Michigan', WI: 'Wisconsin', CA: 'California', WA: 'Washington', OR: 'Oregon', CO: 'Colorado', AZ: 'Arizona', NV: 'Nevada' };
export const DCS = [{ code: 'HOU', name: 'Houston Roastery', city: 'Houston', port: 'Houston', days: 19 }, { code: 'EWR', name: 'Newark Roastery', city: 'Newark', port: 'Newark', days: 25 }];

// name, code, old register code, city, state, zip, region, zone, format, seats, opened, closed, size, tax, wage, yearly rent, price zone, day of the new POS
const ET = 'America/New_York', CT = 'America/Chicago', PT = 'America/Los_Angeles';
export const SHOPS = [
  ['Austin South Congress', 'AUS-01', '001', 'Austin', 'TX', '78704', 1, CT, 'flagship', 85, '2015-10-15', null, 1.55, 0.0825, 14.6, 172000, 'A', '2024-03-05'],
  ['Houston Heights', 'HOU-01', '002', 'Houston', 'TX', '77008', 1, CT, 'cafe', 50, '2016-06-04', null, 1.05, 0.0825, 13.9, 98000, 'A', '2024-03-05'],
  ['Dallas Bishop Arts', 'DAL-01', '003', 'Dallas', 'TX', '75208', 1, CT, 'cafe', 46, '2017-04-22', null, 0.98, 0.0825, 14.0, 94000, 'A', '2024-03-12'],
  ['Miami Wynwood', 'MIA-01', '004', 'Miami', 'FL', '33127', 2, ET, 'flagship', 80, '2017-11-03', null, 1.45, 0.07, 14.8, 188000, 'B', '2024-03-26'],
  ['San Antonio Pearl', 'SAT-01', '005', 'San Antonio', 'TX', '78215', 1, CT, 'cafe', 44, '2018-03-10', null, 0.88, 0.0825, 13.4, 82000, 'A', '2024-03-12'],
  ['Los Angeles Silver Lake', 'LAX-01', '006', 'Los Angeles', 'CA', '90026', 5, PT, 'flagship', 75, '2018-09-29', null, 1.4, 0.095, 18.3, 196000, 'B', '2024-04-09'],
  ['Orlando Lake Eola', 'ORL-01', '007', 'Orlando', 'FL', '32801', 2, ET, 'cafe', 42, '2019-02-16', null, 0.86, 0.065, 14.0, 80000, 'A', '2024-03-26'],
  ['New York Chelsea', 'NYC-01', '008', 'New York', 'NY', '10011', 3, ET, 'flagship', 70, '2019-05-11', null, 1.6, 0.0888, 18.6, 268000, 'B', '2024-04-23'],
  ['Atlanta Midtown', 'ATL-01', '009', 'Atlanta', 'GA', '30309', 2, ET, 'cafe', 48, '2019-08-24', null, 0.98, 0.089, 14.1, 92000, 'A', '2024-03-26'],
  ['Chicago West Loop', 'CHI-01', '010', 'Chicago', 'IL', '60607', 4, CT, 'cafe', 52, '2020-02-08', null, 1.1, 0.1075, 17.2, 118000, 'A', '2024-04-30'],
  ['Brooklyn Williamsburg', 'NYC-02', '011', 'New York', 'NY', '11211', 3, ET, 'cafe', 38, '2020-09-12', null, 1.15, 0.0888, 18.4, 164000, 'B', '2024-04-23'],
  ['San Diego North Park', 'SAN-01', '012', 'San Diego', 'CA', '92104', 5, PT, 'cafe', 40, '2021-03-20', null, 0.88, 0.0775, 18.0, 102000, 'B', '2024-04-09'],
  ['Charlotte South End', 'CLT-01', '013', 'Charlotte', 'NC', '28203', 2, ET, 'cafe', 40, '2021-05-08', null, 0.84, 0.0725, 14.0, 78000, 'A', '2024-05-07'],
  ['Boston Back Bay', 'BOS-01', '014', 'Boston', 'MA', '02116', 3, ET, 'cafe', 44, '2021-09-18', null, 1.02, 0.07, 17.8, 148000, 'B', '2024-04-30'],
  ['Portland Pearl District', 'PDX-01', '015', 'Portland', 'OR', '97209', 5, PT, 'kiosk', 14, '2021-10-02', '2025-06-29', 0.52, 0, 17.2, 66000, 'A', '2024-05-07'],
  ['Phoenix Roosevelt Row', 'PHX-01', '016', 'Phoenix', 'AZ', '85004', 5, 'America/Phoenix', 'cafe', 38, '2022-02-12', null, 0.8, 0.086, 15.9, 76000, 'A', '2024-05-07'],
  ['Nashville Gulch', 'BNA-01', '017', 'Nashville', 'TN', '37203', 2, CT, 'cafe', 42, '2022-04-09', null, 0.92, 0.0975, 14.3, 90000, 'A', '2024-05-14'],
  ['Washington Union Market', 'DCA-01', '018', 'Washington', 'DC', '20002', 3, ET, 'kiosk', 12, '2022-10-01', null, 0.72, 0.1, 18.2, 88000, 'B', '2024-05-14'],
  ['Minneapolis North Loop', 'MSP-01', null, 'Minneapolis', 'MN', '55401', 4, CT, 'cafe', 40, '2024-09-14', null, 0.86, 0.0903, 16.4, 84000, 'A', '2024-09-14'],
  ['Denver RiNo', 'DEN-01', null, 'Denver', 'CO', '80205', 5, 'America/Denver', 'cafe', 44, '2025-04-12', null, 0.95, 0.0881, 18.6, 99000, 'A', '2025-04-12'],
  ['Seattle Capitol Hill', 'SEA-01', null, 'Seattle', 'WA', '98122', 5, PT, 'cafe', 42, '2026-05-09', null, 0.98, 0.1035, 20.4, 112000, 'B', '2026-05-09'],
  ['Philadelphia Fishtown', 'PHL-01', null, 'Philadelphia', 'PA', '19125', 3, ET, 'cafe', 44, '2027-04-10', null, 0.98, 0.08, 16.0, 96000, 'A', '2027-04-10'],
  ['Raleigh Warehouse District', 'RDU-01', null, 'Raleigh', 'NC', '27601', 2, ET, 'cafe', 42, '2028-03-11', null, 0.9, 0.0725, 15.0, 84000, 'A', '2028-03-11'],
].map(([name, code, old, city, state, zip, region, zone, format, seats, opened, closed, size, tax, wage, rent, prices, pos], i) => ({
  id: i + 1, name, code, old, city, state, zip, region, zone, format, seats, opened: day(opened), closed: closed ? day(closed) : null, size, tax, wage, rent, prices, pos: day(pos), dc: REGIONS[region - 1].dc,
}));

// `shops` by code; `web` and `office` are parts of the full size
export const EDITIONS = {
  full: { shops: SHOPS.map((s) => s.code), web: 1, office: 1 },
  small: { shops: ['AUS-01', 'MIA-01', 'NYC-01', 'CHI-01', 'PDX-01', 'DEN-01'], web: 0.35, office: 0.35, without: ['Head of Coffee', 'Marketing Director', 'People Manager', 'Software Engineer', 'Customer Care Lead', 'Regional Manager', 'Roastery Manager'] },
};

/** Days on which the way of working changed. */
export const TURNS = {
  scheduling: day('2024-02-05'), loyalty: day('2024-06-03'), erp: day('2025-01-01'), analytics: day('2023-07-01'), helpdesk: day('2025-03-03'), summaryFix: day('2025-02-10'),
  kilos: day('2025-01-01'), newCrm: day('2024-05-18'), coldFoam: day('2023-05-08'), protein: day('2025-09-22'), menuCut: day('2025-01-20'), nps: day('2025-02-01'), carrierNames: day('2024-09-01'),
};

// ─── Coffee ───
export const FARMS = [
  ['Cloud Forest Farm', 'Tarrazu', 1850, 14, 'washed', 2015, 87.5], ['La Cruz Family Farm', 'Tarrazu', 1700, 9, 'honey', 2016, 86.5], ['Saint Mark Micromill', 'Tarrazu', 1900, 6, 'washed', 2019, 88.2],
  ['Hummingbird Hill', 'West Valley', 1600, 11, 'honey', 2016, 86.8], ['Naranjo Ridge Estate', 'West Valley', 1500, 22, 'washed', 2017, 85.4], ['Red Honey Micromill', 'West Valley', 1650, 5, 'natural', 2021, 87.1],
  ['Volcano View Estate', 'Central Valley', 1350, 88, 'washed', 2015, 83.8], ['Poas Slope Cooperative', 'Central Valley', 1300, 140, 'washed', 2015, 83.1], ['Heredia Heritage Farm', 'Central Valley', 1450, 36, 'honey', 2018, 84.6],
  ['Three Rivers Estate', 'Tres Rios', 1500, 26, 'washed', 2016, 85.9], ['Irazu Foothills Farm', 'Tres Rios', 1550, 13, 'washed', 2020, 86.0],
  ['Quetzal Valley Cooperative', 'Brunca', 1200, 110, 'washed', 2017, 82.4], ['Southern Star Farm', 'Brunca', 1150, 34, 'natural', 2019, 83.5],
].map(([name, area, altitude, hectares, process, since, score], i) => ({ id: i + 1, name, area, altitude, hectares, process, since, score }));
/** What a farm is paid above the market, US dollars for a kilogram. */
export const AREAS = { Tarrazu: 3.9, 'West Valley': 3.3, 'Central Valley': 1.6, 'Tres Rios': 3.4, Brunca: 1.2 };
export const ROAST_YIELD = 0.845;
// key, name, area, roast, demand online, price of a 12 oz bag in 2023, in cents
export const COFFEES = [
  ['espresso', 'Casa Espresso', 'Central Valley', 'medium-dark', 15, 1695, 'ESP'], ['house', 'Morning House', 'Central Valley', 'medium', 17, 1595, 'HSE'], ['coldbrew', 'Cold Brew Roast', 'Brunca', 'medium-dark', 9, 1595, 'CBR'],
  ['tarrazu', 'Tarrazu Reserve', 'Tarrazu', 'light', 14, 2195, 'TAR'], ['honey', 'West Valley Honey', 'West Valley', 'light', 11, 2095, 'WVH'], ['rios', 'Three Rivers Classic', 'Tres Rios', 'medium', 10, 1995, 'TRC'],
  ['volcano', 'Volcano Dark', 'Brunca', 'dark', 9, 1650, 'VOL'], ['decaf', 'Quiet Night Decaf', 'Central Valley', 'medium', 6, 1795, 'DEC'],
].map(([key, name, area, roast, demand, price, code], i) => ({ id: i + 1, key, name, area, roast, demand, price, code }));

// ─── Things that are bought ───
// key, code, description, group, unit, cost in dollars for a unit (2023), supplier id, fresh (goes straight to the shops)
export const SUPPLIERS = [
  ['Hill Country Dairy', 'US', 'USD', 1, 15], ['Prairie Oat Company', 'US', 'USD', 6, 30], ['Cedar Paper Goods', 'US', 'USD', 10, 30], ['Golden Crust Bakery', 'US', 'USD', 1, 15], ['Sweet Valley Pantry', 'US', 'USD', 8, 30],
  ['Sarchi Artisans', 'CR', 'CRC', 34, 45], ['Pacific Cacao Growers', 'CR', 'CRC', 27, 45], ['Lombardy Brew Equipment', 'IT', 'EUR', 38, 45], ['Summit Outfitters', 'US', 'USD', 16, 30], ['Bluebird Protein Foods', 'US', 'USD', 9, 30],
].map(([name, country, currency, lead, terms], i) => ({ id: i + 1, name, country, currency, lead, terms }));
export const ITEMS = [
  ['milk', 'DRY-001', 'Whole milk', 'Dairy', 'ml', 0.00135, 1, true], ['oat', 'DRY-004', 'Oat milk barista', 'Dairy', 'ml', 0.00265, 2], ['cup', 'PKG-010', 'Cup, lid, sleeve', 'Packaging', 'ea', 0.24, 3], ['bag', 'PKG-021', 'Coffee bag w/ valve', 'Packaging', 'ea', 0.46, 3],
  ['foodpack', 'PKG-030', 'Food wrap and napkins', 'Packaging', 'ea', 0.11, 3], ['mailer', 'PKG-040', 'Shipping box', 'Packaging', 'ea', 0.82, 3], ['syrup', 'PAN-002', 'Vanilla syrup', 'Pantry', 'ml', 0.0085, 5], ['caramel', 'PAN-003', 'Milk caramel sauce', 'Pantry', 'g', 0.0112, 5],
  ['spice', 'PAN-007', 'Pumpkin spice mix', 'Pantry', 'g', 0.021, 5], ['cacao', 'PAN-009', 'Costa Rican cacao', 'Pantry', 'g', 0.0158, 7], ['tea', 'PAN-011', 'Hibiscus tea', 'Pantry', 'g', 0.034, 5], ['matcha', 'PAN-014', 'Matcha powder', 'Pantry', 'g', 0.115, 5],
  ['foam', 'DRY-008', 'Cold foam base', 'Dairy', 'ml', 0.0052, 1, true], ['protein', 'PAN-020', 'Protein foam powder', 'Pantry', 'g', 0.0235, 10],
].map(([key, code, name, group, unit, cost, supplier, fresh]) => ({ key, code, name, group, unit, cost: Math.round(cost * 1.15 * 1e5) / 1e5, supplier, fresh: !!fresh }));

// ─── Menu ───
const EVEN = Array(12).fill(1);
const HOT = [1.25, 1.2, 1.1, 1, 0.88, 0.76, 0.7, 0.72, 0.9, 1.08, 1.2, 1.27];
const COLD = [0.55, 0.6, 0.78, 1, 1.25, 1.5, 1.62, 1.55, 1.25, 0.95, 0.68, 0.56];
const FALL = [0, 0, 0, 0, 0, 0, 0, 0.5, 1.5, 1.7, 1.2, 0];
const HOLIDAY = [0.6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1.4, 1.9];
const GIFTS = [0.7, 0.8, 0.8, 0.85, 1.05, 0.95, 0.8, 0.8, 0.85, 1, 1.7, 2.3];

/** Each: key, kind (drink, food, retail), names, sizes, cents in 2023, weights in shops and online, season, recipe. */
export const PRODUCTS = [];
let plu = 1100;
const add = (p) => PRODUCTS.push({ id: PRODUCTS.length + 1, web: 0, season: EVEN, from: -Infinity, to: Infinity, size: null, ...p, plu: p.noPlu ? null : (plu += 1 + (PRODUCTS.length % 3)), menuId: p.shop ? 20011 + PRODUCTS.length * 7 : null });
const COFFEE_KEYS = new Set(COFFEES.map((c) => c.key));
const SIZES = [['S', 'SM', '12 oz', 1, 0, 3], ['M', 'MD', '16 oz', 1.3, 55, 5], ['L', 'LG', '20 oz', 1.6, 100, 2.4]];
function drink(code, name, short, category, cents, weight, season, needs, when = {}) {
  for (const [size, oldSize, ounces, factor, more, share] of SIZES) {
    const recipe = Object.entries(needs).map(([k, q]) => [k, COFFEE_KEYS.has(k) ? (size === 'L' ? q * 1.4 : q) : Math.round(q * factor)]);
    add({ kind: 'drink', sku: `BEV-${code}-${size}`, name, short: `${short} ${oldSize}`, size, ounces, category, cents: cents + more, shop: weight * share, season, recipe: [...recipe, ['cup', 1]], coffee: Object.keys(needs).some((k) => COFFEE_KEYS.has(k)), ...when });
  }
}
const cut = { to: TURNS.menuCut };
drink('DRP', 'House Drip', 'DRIP COFFEE', 'Hot Coffee', 310, 1.8, HOT, { house: 21 });
drink('PRV', 'Tarrazu Pour Over', 'POUROVER TARZ', 'Hot Coffee', 475, 0.4, HOT, { tarrazu: 23 });
drink('CCL', 'Cafe con Leche', 'CAFE C LECHE', 'Hot Coffee', 450, 1.1, HOT, { espresso: 18, milk: 190 });
drink('LAT', 'Latte', 'LATTE', 'Hot Coffee', 480, 1.7, HOT, { espresso: 18, milk: 260 });
drink('CAP', 'Cappuccino', 'CAPPUCCINO', 'Hot Coffee', 460, 0.9, HOT, { espresso: 18, milk: 180 });
drink('AMR', 'Americano', 'AMERICANO', 'Hot Coffee', 365, 0.7, HOT, { espresso: 18 });
drink('MCL', 'Milk Caramel Latte', 'CARAMEL LATTE', 'Hot Coffee', 555, 0.8, HOT, { espresso: 18, milk: 240, caramel: 28 });
drink('FLW', 'Flat White', 'FLAT WHITE', 'Hot Coffee', 480, 0.35, HOT, { espresso: 20, milk: 170 }, cut);
drink('PSL', 'Pumpkin Spice Latte', 'PUMPKIN LATTE', 'Seasonal', 585, 1.0, FALL, { espresso: 18, milk: 240, spice: 15 });
drink('HCM', 'Holiday Cacao Mocha', 'HOLIDAY MOCHA', 'Seasonal', 610, 0.8, HOLIDAY, { espresso: 18, cacao: 22, milk: 210 });
drink('CBR', 'Cold Brew', 'COLD BREW', 'Cold Coffee', 435, 1.2, COLD, { coldbrew: 27 });
drink('ILT', 'Iced Latte', 'ICED LATTE', 'Cold Coffee', 510, 1.2, COLD, { espresso: 18, milk: 210 });
drink('IVL', 'Iced Oat Vanilla Latte', 'ICED OAT VAN', 'Cold Coffee', 610, 0.8, COLD, { espresso: 18, oat: 210, syrup: 22 });
drink('CCB', 'Coconut Coast Cold Brew', 'COCONUT CB', 'Cold Coffee', 560, 0.6, COLD, { coldbrew: 27, oat: 60, syrup: 16 }, { from: day('2024-05-14'), noPlu: true });
drink('PCB', 'Protein Cold Brew', 'PROTEIN CB', 'Cold Coffee', 640, 0.7, COLD, { coldbrew: 27, protein: 24, foam: 60 }, { from: TURNS.protein, noPlu: true });
drink('HIB', 'Hibiscus Iced Tea', 'HIBISCUS TEA', 'Tea & Cacao', 385, 0.4, COLD, { tea: 8, syrup: 12 });
drink('MAT', 'Iced Matcha Latte', 'MATCHA', 'Tea & Cacao', 595, 0.55, COLD, { matcha: 4, milk: 230 }, { from: day('2024-06-11'), noPlu: true });
drink('CHO', 'Costa Rican Hot Chocolate', 'HOT CHOCOLATE', 'Tea & Cacao', 460, 0.4, HOT, { cacao: 30, milk: 240 });
drink('CHM', 'Chamomile Tea', 'CHAMOMILE', 'Tea & Cacao', 345, 0.15, HOT, { tea: 5 }, cut);

/** A thing sold as it is bought: it is its own item. */
function bought(key, sku, name, short, kind, category, cents, cost, supplier, shop, web, season, when = {}) {
  ITEMS.push({ key, code: sku, name, group: kind === 'food' ? 'Food' : 'Merchandise', unit: 'ea', cost, supplier, fresh: kind === 'food' });
  add({ kind, sku, name, short, category, cents, shop, web, season: season ?? EVEN, recipe: [[key, 1], ...(kind === 'food' ? [['foodpack', 1]] : [])], ...when });
}
bought('croissant', 'FOD-101', 'Butter Croissant', 'CROISSANT', 'food', 'Bakery', 385, 1.42, 4, 6);
bought('banana', 'FOD-102', 'Banana Bread', 'BANANA BRD', 'food', 'Bakery', 410, 1.38, 4, 5);
bought('guava', 'FOD-103', 'Guava and Cheese Pastry', 'GUAVA PSTRY', 'food', 'Bakery', 440, 1.6, 4, 5);
bought('tresleches', 'FOD-104', 'Three Milks Cake', '3 MILKS CAKE', 'food', 'Bakery', 580, 2.35, 4, 2.6);
bought('cookie', 'FOD-105', 'Coffee Chocolate Cookie', 'COOKIE', 'food', 'Bakery', 315, 1.05, 4, 5);
bought('muffin', 'FOD-106', 'Coconut Pineapple Muffin', 'MUFFIN', 'food', 'Bakery', 410, 1.45, 4, 2.4, 0, null, cut);
bought('pinto', 'FOD-201', 'Rice and Beans Breakfast Bowl', 'BRKFST BOWL', 'food', 'Kitchen', 875, 3.7, 4, 3.4);
bought('empanada', 'FOD-202', 'Black Bean Empanada', 'EMPANADA BEAN', 'food', 'Kitchen', 510, 1.95, 4, 4);
bought('chicken', 'FOD-203', 'Chicken Empanada', 'EMPANADA CHKN', 'food', 'Kitchen', 560, 2.25, 4, 3.6);
bought('sandwich', 'FOD-204', 'Turkey and Avocado Sandwich', 'TURKEY SAND', 'food', 'Kitchen', 975, 4.5, 4, 2.6);
bought('eggbites', 'FOD-205', 'Protein Egg Bites', 'EGG BITES', 'food', 'Kitchen', 595, 2.4, 4, 4, 0, null, { from: day('2025-02-18'), noPlu: true });
bought('chips', 'FOD-301', 'Plantain Chips', 'PLNTN CHIPS', 'food', 'Snacks', 340, 1.15, 5, 2.2);
for (const c of COFFEES) {
  add({ kind: 'bag', sku: `COF-${c.code}-12`, name: `${c.name} 12 oz`, short: `${c.code} BAG 12OZ`, category: 'Whole Bean', cents: c.price, shop: c.demand * 0.1, web: c.demand, season: GIFTS.map((x) => (x + 2) / 3), recipe: [[c.key, 340], ['bag', 1]], coffee: c.key });
  add({ kind: 'bag', sku: `COF-${c.code}-2LB`, name: `${c.name} 2 lb`, short: `${c.code} BAG 2LB`, category: 'Whole Bean', cents: Math.round((c.price * 2.35) / 100) * 100 - 5, shop: c.demand * 0.012, web: c.demand * 0.34, recipe: [[c.key, 907], ['bag', 1]], coffee: c.key });
}
const gear = (key, sku, name, short, cents, cost, supplier, shop, web, season = GIFTS, when = {}) => bought(key, sku, name, short, 'merch', sku < 'MER-2' ? 'Brewing Gear' : 'Merch', cents, cost, supplier, shop, web, season, when);
gear('stand', 'MER-101', 'Wooden Pour-Over Stand', 'POUROVER STND', 4800, 17.5, 6, 0.3, 4);
gear('filter', 'MER-102', 'Cloth Coffee Filters (3)', 'CLOTH FILTER', 1200, 3.4, 6, 0.4, 7, EVEN);
gear('press', 'MER-103', 'French Press', 'FRENCH PRESS', 3900, 15.2, 8, 0.2, 3.5);
gear('grinder', 'MER-104', 'Hand Coffee Grinder', 'HAND GRINDER', 6900, 30, 8, 0.1, 2.6);
gear('kettle', 'MER-105', 'Gooseneck Kettle', 'KETTLE', 8900, 43, 8, 0.06, 1.6);
gear('scale', 'MER-106', 'Brewing Scale', 'SCALE', 4500, 19, 8, 0.05, 1.8, GIFTS, { from: day('2024-09-03'), noPlu: true });
gear('oxcart', 'MER-201', 'Painted Oxcart Mug', 'OXCART MUG', 1900, 5.9, 6, 1.1, 5);
gear('volcanomug', 'MER-202', 'Volcano Glaze Mug', 'VOLCANO MUG', 2200, 6.8, 6, 0.8, 4);
gear('tumbler', 'MER-203', 'Travel Tumbler', 'TUMBLER', 2800, 9.6, 9, 0.9, 3);
gear('coldcup', 'MER-204', 'Reusable Cold Cup', 'COLD CUP', 1800, 5.1, 9, 1.2, 2.4, COLD);
gear('tote', 'MER-205', 'Coffee Sack Tote Bag', 'TOTE', 2400, 7.6, 6, 0.4, 1.6, GIFTS, { from: day('2025-03-04'), noPlu: true });
gear('bars', 'MER-206', 'Cacao Bar', 'CACAO BAR', 750, 2.5, 7, 2.6, 4);
gear('giftbox', 'MER-207', 'Costa Rica Gift Box', 'GIFT BOX', 6500, 27.5, 6, 0.2, 2.4, [0.3, 0.5, 0.4, 0.4, 0.9, 0.7, 0.4, 0.4, 0.7, 1, 2.6, 4]);

/** Extras on a drink. `cold`: only on cold drinks. */
export const MODIFIERS = [
  { id: 1, code: 'OAT', name: 'Oat milk', short: 'ADD OAT MILK', plu: 1901, cents: 75, weight: 9, recipe: [['oat', 220]] }, { id: 2, code: 'SHOT', name: 'Extra shot', short: 'ADD SHOT', plu: 1902, cents: 95, weight: 6, recipe: [['espresso', 9]] },
  { id: 3, code: 'VAN', name: 'Vanilla syrup', short: 'ADD VANILLA', plu: 1903, cents: 65, weight: 6, recipe: [['syrup', 15]] }, { id: 4, code: 'CAR', name: 'Caramel', short: 'ADD CARAMEL', plu: 1904, cents: 65, weight: 4, recipe: [['caramel', 15]] },
  { id: 5, code: 'CFOAM', name: 'Cold foam', short: 'ADD COLD FOAM', plu: 1905, cents: 110, weight: 9, cold: true, from: TURNS.coldFoam, recipe: [['foam', 60]] }, { id: 6, code: 'PFOAM', name: 'Protein cold foam', short: null, plu: null, cents: 150, weight: 8, cold: true, from: TURNS.protein, recipe: [['foam', 60], ['protein', 18]] },
];

const byKey = new Map(ITEMS.map((x) => [x.key, x]));
export const itemOf = (key) => byKey.get(key);

// ─── Prices ───
const STEPS = [[-Infinity, 1], [day('2024-02-13'), 1.045], [day('2025-02-11'), 1.05], [day('2025-09-16'), 1.04], [day('2026-02-10'), 1.02]];
/** Days of a price rise up to a year, each with the factor since 2023. After 2026 there is one each February. */
export function priceSteps(year) {
  let factor = 1;
  const steps = STEPS.map(([from, by]) => [from, (factor *= by)]);
  for (let y = 2027; y <= year; y += 1) steps.push([ymd(y, 2, 9 + (y % 5)), (factor *= 1.026)]);
  return steps;
}
export const ZONE_FACTOR = { A: 1, B: 1.07 };
export const rounded = (cents, factor) => Math.round((cents * factor) / 5) * 5;

// ─── Promotions: name, code, first and last day of the year, discount, kinds of product, more demand, where
export const PROMOTIONS = [
  ['New Harvest Weeks', 'HARVEST', [3, 10], [3, 24], 0.15, ['bag'], 1.1, 'both'], ['Cold Brew Summer', 'COLDBREW', [6, 10], [6, 30], 0.15, ['drink'], 1.07, 'shop'],
  ['Costa Rica Independence Week', 'PURAVIDA', [9, 12], [9, 18], 0.2, ['bag', 'merch'], 1.12, 'both'], ['Coffee Day', 'COFFEEDAY', [9, 29], [10, 1], 0.25, ['drink', 'bag'], 1.25, 'both'],
  ['Black Week', 'BLACKWEEK', [11, 20], [11, 30], 0.25, ['bag', 'merch'], 1.5, 'web'], ['Holiday Gifts', 'GIFTS', [12, 8], [12, 20], 0.1, ['merch'], 1.15, 'both'],
].map(([name, code, from, to, rate, kinds, lift, where], i) => ({ i, name, code, from, to, rate, kinds, lift, where }));
export function promotionOn(n) {
  const { year } = parts(n);
  return PROMOTIONS.filter((p) => n >= ymd(year, ...p.from) && n <= ymd(year, ...p.to));
}

export const PLATFORMS = [
  { name: 'Paid Search', tag: 'PaidSearch', source: 'search', medium: 'cpc', perDay: 330, click: 1.15, views: 26, share: 9 }, { name: 'Paid Social', tag: 'PaidSocial', source: 'social', medium: 'paid_social', perDay: 410, click: 0.78, views: 95, share: 9 },
  { name: 'Email', tag: 'Email', source: 'newsletter', medium: 'email', perDay: 45, click: 0.12, views: 20, share: 11 }, { name: 'Affiliates', tag: 'Affiliate', source: 'partners', medium: 'affiliate', perDay: 95, click: 0.9, views: 38, share: 3 },
  { name: 'Podcasts', tag: 'Podcast', source: 'podcast', medium: 'audio', perDay: 130, click: 2.2, views: 160, share: 2 },
];
export const CARRIERS = [{ name: 'Rapid Parcel', old: 'RAPID', days: [2, 4], cost: 7.4 }, { name: 'Union Ground', old: 'Union Grnd', days: [3, 6], cost: 5.9 }, { name: 'Express Couriers', old: 'EXPRESS CO', days: [1, 3], cost: 11.2 }];

// ─── People ───
export const FIRST_NAMES = 'Maria Jose Lucia Carlos Sofia Javier Valentina Diego Camila Andres Isabella Miguel Daniela Fernando Gabriela Ricardo Paula Alejandro Elena Roberto Mariana Luis Carmen Mateo Natalia Emilio Ximena Raul Adriana Sebastian Teresa Tomas Beatriz Hugo Rosa Ivan Clara Pablo Veronica Joaquin Ana Jorge Laura Manuel Silvia Oscar Patricia Rafael Julia Santiago Monica Esteban Alicia Rodrigo Marta Felipe Renata Gustavo Irene Leonardo Alma Marco Lorena Ignacio'.split(' ');
export const LAST_NAMES = 'Lopez Garcia Castillo Rodriguez Morales Hernandez Vargas Jimenez Ramirez Torres Mendoza Flores Rojas Navarro Delgado Salazar Ortega Fuentes Aguilar Campos Herrera Medina Solano Quesada Paredes Cordero Villalobos Escobar Pena Montoya Zamora Ibarra Lara Cabrera Espinoza Arias Guzman Sandoval Cervantes Padilla Rios Duran Valverde Chaves Mora Brenes Acosta Benitez Correa Dominguez Estrada Figueroa Gallegos Ibanez Leiva Maldonado Nunez Ochoa Pacheco Rosales Serrano Trejo Urena Vega'.split(' ');
// title, department, yearly pay in 2023, years in the job, places: [work location, how many]
export const OFFICE = [
  ['Roastery Manager', 'Roasting & Distribution', 79000, 6, [['Houston Roastery', 1], ['Newark Roastery', 1]]], ['Roaster', 'Roasting & Distribution', 53000, 4, [['Houston Roastery', 2], ['Newark Roastery', 2]]],
  ['Warehouse Associate', 'Roasting & Distribution', 39500, 1.8, [['Houston Roastery', 4], ['Newark Roastery', 4]]], ['Head of Coffee', 'Coffee', 118000, 9, [['San Jose Sourcing Office', 1]]], ['Green Coffee Buyer', 'Coffee', 62000, 6, [['San Jose Sourcing Office', 1]]],
  ['Quality Taster', 'Coffee', 46000, 5, [['San Jose Sourcing Office', 1], ['Houston Roastery', 1]]], ['Customer Care Lead', 'Customer Care', 62000, 4, [['Austin HQ', 1]]], ['Care Agent', 'Customer Care', 41000, 1.7, [['Austin HQ', 4]]],
  ['Marketing Director', 'Marketing', 124000, 3.5, [['Austin HQ', 1]]], ['Marketing Specialist', 'Marketing', 63000, 2.4, [['Austin HQ', 3]]], ['Regional Manager', 'Shops', 92000, 5, [['Austin HQ', 2], ['New York Chelsea', 1]]],
  ['Finance Manager', 'Finance', 104000, 5, [['Austin HQ', 1]]], ['Accountant', 'Finance', 66000, 3, [['Austin HQ', 2]]], ['People Manager', 'People', 88000, 5, [['Austin HQ', 1]]], ['Recruiter', 'People', 61000, 2, [['Austin HQ', 1]]],
  ['Software Engineer', 'Technology', 128000, 3, [['Austin HQ', 2]]], ['Data Analyst', 'Technology', 86000, 2.4, [['Austin HQ', 1]]], ['Chief Executive Officer', 'Leadership', 190000, 60, [['Austin HQ', 1]]],
].map(([title, department, pay, years, places]) => ({ title, department, pay, years, places }));
export const LEADERS = [['Chief Financial Officer', 'Finance', 178000, day('2024-08-12')], ['VP Supply Chain', 'Supply Chain', 152000, day('2024-03-04')]];

// ─── Accounts: number since 2025, name, type, code in the old books, name in the old books
export const ACCOUNTS = [
  [1000, 'Cash and Bank', 'asset', '100', 'Bank'], [1050, 'Card Processor Clearing', 'asset', '100', 'Bank'], [1200, 'Inventory', 'asset', '120', 'Stock'], [1500, 'Equipment and Buildout', 'asset', '150', 'Fixed assets'], [1590, 'Accumulated Depreciation', 'asset', '150', 'Fixed assets'],
  [2000, 'Accounts Payable', 'liability', '200', 'Payables'], [2100, 'Tips Payable', 'liability', '210', 'Other payables'], [2200, 'Sales Tax Payable', 'liability', '210', 'Other payables'], [3000, 'Owner Equity', 'equity', '300', 'Equity'],
  [4000, 'Shop Sales', 'revenue', '400', 'Sales'], [4050, 'Delivery App Sales', 'revenue', '400', 'Sales'], [4100, 'Online Sales', 'revenue', '410', 'Web sales'], [4150, 'Shipping Income', 'revenue', '410', 'Web sales'], [4800, 'Discounts and Rewards', 'contra_revenue', '400', 'Sales'], [4900, 'Online Refunds', 'contra_revenue', '410', 'Web sales'],
  [5000, 'Ingredients and Packaging', 'expense', '500', 'COGS'], [5050, 'Merchandise Cost', 'expense', '500', 'COGS'], [5100, 'Waste and Stock Differences', 'expense', '500', 'COGS'], [5200, 'Import Tariffs', 'expense', '500', 'COGS'],
  [6000, 'Shop Wages', 'expense', '600', 'Payroll'], [6050, 'Payroll Taxes and Benefits', 'expense', '600', 'Payroll'], [6100, 'Rent', 'expense', '610', 'Rent'], [6150, 'Utilities', 'expense', '620', 'Store expenses'], [6200, 'Repairs and Maintenance', 'expense', '620', 'Store expenses'],
  [6250, 'Card and Delivery Fees', 'expense', '620', 'Store expenses'], [6300, 'Parcel Freight', 'expense', '630', 'Shipping'], [6400, 'Marketing', 'expense', '640', 'Marketing'], [7000, 'Office Salaries', 'expense', '600', 'Payroll'], [7100, 'Software and Professional Fees', 'expense', '700', 'General'],
  [7200, 'Opening and Closing Costs', 'expense', '700', 'General'], [7500, 'Depreciation', 'expense', '750', 'Depreciation'],
].map(([number, name, type, old, oldName]) => ({ number, name, type, old, oldName }));
