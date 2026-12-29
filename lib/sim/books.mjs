// The books. Every amount is in cents, and every entry has two equal sides.
import { ACCOUNTS, SHOPS, TURNS } from '../catalog.mjs';
import { START, isoDay, monthOf, monthStart, parts } from '../dates.mjs';

const MEMO = { sales: 'Shop sales', 'cost of sales': 'Cost of sales', 'web sales': 'Online sales', 'web refunds': 'Online refunds', payroll: 'Payroll runs', purchases: 'Goods received', 'green coffee': 'Green coffee received', waste: 'Waste and stock differences', repairs: 'Repairs', parcels: 'Parcels', marketing: 'Marketing', rent: 'Rent', utilities: 'Utilities', software: 'Software and fees', depreciation: 'Depreciation', payments: 'Payments to suppliers', 'sales tax': 'Sales tax paid', tips: 'Tips paid out', openings: 'Opening or closing of a shop', settlement: 'Card settlements', opening: 'Opening balances' };
const ORDER = Object.keys(MEMO);
const BY = ACCOUNTS.reduce((m, a) => m.set(a.number, a), new Map());

export class Books {
  constructor(ctx) {
    this.ctx = ctx;
    this.months = new Map();
    this.balance = new Map(); // `${account} ${center}` since the start
    this.entry = 0;
    this.actual = new Map(); // month -> Map of `${account} ${center}`
    this.old = new Map();
    this.post(START, 'opening', [[1000, 'G-100', 2600000_00 * ctx.scale], [1500, 'G-100', 7400000_00 * ctx.scale], [1200, 'R-HOU', 420000_00 * ctx.scale], [1200, 'R-EWR', 420000_00 * ctx.scale]].map(([a, c, x]) => [a, c, Math.round(x)]));
  }
  post(n, source, lines) {
    const month = monthOf(n);
    if (!this.months.has(month)) this.months.set(month, new Map());
    const m = this.months.get(month);
    if (!m.has(source)) m.set(source, new Map());
    const entry = m.get(source);
    let rest = 0;
    const put = (account, center, cents) => { if (cents) entry.set(`${account} ${center}`, (entry.get(`${account} ${center}`) ?? 0) + cents); };
    for (const [account, center, cents] of lines) { put(account, center, cents); rest += cents; }
    if (source === 'opening') put(3000, 'G-100', -rest); else if (rest) throw new Error(`${source} does not balance: ${rest}`);
  }
  /** Debit one or two accounts of a cost center and credit another for the sum. */
  add(n, source, account, center, cents, second, more, credit) {
    if (credit === undefined) this.post(n, source, [[account, center, cents], [second, second < 3000 ? 'G-100' : center, -cents]]);
    else this.post(n, source, [[account, center, cents], [second, second === 2200 ? 'G-100' : center, more], [credit, 'G-100', -cents - more]]);
  }
  sale(n, center, s) {
    this.post(n, 'sales', [[1050, 'G-100', s.gross + s.apps - s.discount + s.tax + s.tips - s.fees], [6250, center, s.fees], [4000, center, -s.gross], [4050, center, -s.apps], [4800, center, s.discount], [2200, 'G-100', -s.tax], [2100, 'G-100', -s.tips]]);
    this.post(n, 'cost of sales', [[5000, center, s.cost], [5050, center, s.goods], [1200, 'G-100', -s.cost - s.goods]]);
  }
  web(n, s) {
    this.post(n, 'web sales', [[1050, 'G-100', s.net + s.shipping + s.tax - s.fee], [6250, 'W-900', s.fee], [4100, 'W-900', -s.gross], [4800, 'W-900', s.off], [4150, 'W-900', -s.shipping], [2200, 'G-100', -s.tax]]);
    this.post(n, 'cost of sales', [[5050, 'W-900', s.goods], [1200, 'G-100', -s.goods]]);
  }

  /** On the last day of a month. */
  close(n) {
    const { ctx } = this;
    const { year, month } = parts(n);
    const m = monthOf(n);
    const size = ctx.scale;
    const r = ctx.random(`books ${m}`);
    const up = 1.03 ** (year - 2023);
    for (const s of ctx.shops) {
      const first = s.opened - 60;
      if (n < first || (s.closed && n > s.closed + 31)) continue;
      const rent = Math.round((s.rent * 100 / 12) * up);
      this.add(n, 'rent', 6100, s.cc, rent, 1000);
      if (n < s.opened) { this.add(n, 'openings', 7200, s.cc, Math.round(r.between(38000, 60000) * 100), 2000); continue; }
      const power = Math.round((1150 + 1400 * s.size) * up * (month > 5 && month < 10 ? 1.25 : 1) * r.between(0.93, 1.07) * 100);
      this.add(n, 'utilities', 6150, s.cc, power, 2000);
      ctx.invoice(n + 3, 'City Utilities ' + s.city, `${s.code}${year}${month}`, 21, power, s.cc, null, 'Utilities');
      this.add(n, 'depreciation', 7500, s.cc, Math.round((4600 + 3400 * s.size) * 100), 1590);
      if (s.closed && monthOf(s.closed) === m) this.add(n, 'openings', 7200, s.cc, 6400000, 2000);
      if (monthOf(s.opened) === m && s.opened > START) this.post(n, 'openings', [[1500, 'G-100', 48000000], [1000, 'G-100', -48000000]]);
    }
    for (const c of ['R-HOU', 'R-EWR']) this.add(n, 'rent', 6100, c, Math.round(13500_00 * up * (0.25 + 0.75 * size)), 1000);
    this.add(n, 'rent', 6100, 'G-100', Math.round(9800_00 * up * (0.25 + 0.75 * size)), 1000);
    const software = Math.round((21000 + (n >= TURNS.scheduling ? 6500 : 0) + (n >= TURNS.erp ? 17500 : 0)) * up * r.between(0.94, 1.1) * (0.3 + 0.7 * size) * 100);
    this.add(n, 'software', 7100, 'G-100', software, 2000);
    ctx.invoice(n, 'Software (several)', `SW${year}${month}`, 30, software, 'G-100', null, 'Software');
    if (n > TURNS.erp - 200 && n < TURNS.erp + 60) this.add(n, 'software', 7100, 'G-100', Math.round(26000_00 * size), 2000); // Consultants for the ERP
    for (const [name, cents] of ctx.adBill) ctx.invoice(n + 2, name.startsWith('Paid') ? `${name} platform` : `${name} partners`, `ADS${year}${month}`, 15, cents, 'W-900', null, 'Marketing');
    ctx.adBill.clear();
    for (const [name, cents] of ctx.freight) ctx.invoice(n + 4, name, `F${year}${month}`, 30, cents, 'W-900', null, 'Freight');
    ctx.freight.clear();

    // What was still open is paid the month after
    const now = this.months.get(m);
    const sumOf = (account) => { let x = this.total(account); for (const e of now.values()) for (const [key, cents] of e) if (key.startsWith(`${account} `)) x += cents; return x; };
    const owed = -this.total(2000);
    if (owed > 0) this.add(n, 'payments', 2000, 'G-100', owed, 1000);
    const tax = -this.total(2200);
    if (tax > 0) this.add(n, 'sales tax', 2200, 'G-100', tax, 1000);
    const tips = -sumOf(2100);
    if (tips > 0) this.add(n, 'tips', 2100, 'G-100', tips, 1000);
    const cards = sumOf(1050) - Math.round(sumOf(1050) * 0.04);
    if (cards > 0) this.add(n, 'settlement', 1000, 'G-100', cards, 1050);

    const actual = new Map();
    for (const e of now.values()) for (const [key, cents] of e) { actual.set(key, (actual.get(key) ?? 0) + cents); this.balance.set(key, (this.balance.get(key) ?? 0) + cents); }
    this.actual.set(m, actual);
    this.write(m, now);
    this.months.delete(m);
  }
  total(account) { let x = 0; for (const [key, cents] of this.balance) if (key.startsWith(`${account} `)) x += cents; return x; }

  write(m, sources) {
    const { ctx } = this;
    const first = monthStart(m);
    const last = monthStart(m + 1) - 1;
    const posted = last + 6; // The books of a month are closed some days after it
    const { year, month } = parts(first);
    const period = `${year}-${String(month).padStart(2, '0')}`;
    if (first < TURNS.erp) {
      for (const e of sources.values()) for (const [key, cents] of e) {
        const [number, center] = key.split(' ');
        const a = BY.get(Number(number));
        const k = `${period}\t${a.old}\t${center}`;
        const row = this.old.get(k) ?? [period, a.old, a.oldName, center, 0];
        row[4] += cents;
        this.old.set(k, row);
      }
      if (first === monthStart(23) && ctx.closed(posted)) this.moveToErp(posted);
      return;
    }
    if (!ctx.closed(posted)) return;
    for (const source of ORDER) if (sources.has(source)) this.journal(first, last, period, source, sources.get(source));
  }
  journal(first, date, period, source, lines) {
    this.entry += 1;
    const { out } = this.ctx;
    out.row('finance.journal_entries', first, [this.entry, isoDay(date), period, source.replace(' ', '_'), `${MEMO[source]} ${period}`, source === 'payroll' ? 'payroll import' : source.includes('sales') ? 'pos import' : 'accounting']);
    let i = 0;
    for (const [key, cents] of [...lines].sort()) {
      if (!cents) continue;
      const [number, center] = key.split(' ');
      i += 1;
      out.row('finance.journal_lines', first, [this.entry, i, Number(number), center, cents > 0 ? (cents / 100).toFixed(2) : null, cents < 0 ? (-cents / 100).toFixed(2) : null]);
    }
  }
  /** The old program is copied and the ERP opens with its balances. */
  moveToErp(n) {
    const names = new Map(SHOPS.map((s) => [`S-${s.code}`, s.name]));
    for (const [period, acct, name, center, cents] of this.old.values()) if (cents) this.ctx.out.row('finance.gl_history', n, [period, acct, name, names.get(center) ?? { 'W-900': 'Web', 'G-100': 'Head office', 'R-HOU': 'Houston Roastery', 'R-EWR': 'Newark Roastery' }[center], (cents / 100).toFixed(2)]);
    const open = new Map();
    let result = 0;
    for (const [key, cents] of this.balance) if (Number(key.slice(0, 4)) < 3000) open.set(key, cents); else result += cents;
    open.set('3000 G-100', result);
    this.journal(TURNS.erp, TURNS.erp, '2025-01', 'opening', open);
  }

  /** Set in the first days of a year from the year before. */
  budget(n) {
    const { ctx } = this;
    const { year } = parts(n);
    const from = (year - 1 - 2023) * 12;
    if (from < 0) return;
    const keys = new Set();
    for (let i = 0; i < 12; i += 1) for (const key of this.actual.get(from + i)?.keys() ?? []) if (/^(4000|4050|4100|4800|5000|5050|6000|6100|6150|6200|6300|6400|7000|7100) /.test(key)) keys.add(key);
    for (const key of [...keys].sort()) {
      const [number, center] = key.split(' ');
      if (ctx.shops.some((s) => s.cc === center && s.closed && s.closed < n)) continue;
      const kind = BY.get(Number(number)).type;
      const months = Array.from({ length: 12 }, (_, i) => this.actual.get(from + i)?.get(key) ?? 0);
      const known = months.filter(Boolean);
      const mean = known.reduce((a, b) => a + b, 0) / known.length;
      const grow = kind === 'revenue' ? 1.09 : number === '6400' ? 1.05 : 1.045;
      if (ctx.closed(n)) ctx.out.row('finance.budget', n, [year, center, Number(number), ...months.map((x) => (Math.round((Math.abs(x || mean) * grow) / 10000) * 100).toFixed(2))]);
    }
  }
  finish(lastDay) { for (const a of ACCOUNTS) this.ctx.out.when(lastDay >= TURNS.erp, 'finance.accounts', lastDay, [a.number, a.name, a.type, a.old]); }
}
