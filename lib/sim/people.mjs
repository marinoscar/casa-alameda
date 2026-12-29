// Who works where, their shifts, pay and turnover.
import { FIRST_NAMES, LAST_NAMES, LEADERS, OFFICE, TURNS } from '../catalog.mjs';
import { DAY, START, clockText, isoDay, parts } from '../dates.mjs';
import { during } from '../events.mjs';

const TITLES = { Barista: ['Barista', 'Barista', 'Barista', 'barista', 'Barista - PT'], 'Shift Lead': ['Shift Lead', 'Shift Lead', 'Shift Supervisor'], 'Shop Manager': ['Shop Manager', 'Store Manager'] };
const STAY = { Barista: 1.35, 'Shift Lead': 2.4, 'Shop Manager': 4 };
const LEFT = ['Resigned', 'Resigned', 'Resigned', 'Found another job', 'Back to school', 'Moved away', 'No call no show', 'Dismissed', 'voluntary'];
const clock = (hours) => `${String(Math.floor(hours)).padStart(2, '0')}:${String(Math.round((hours % 1) * 60)).padStart(2, '0')}`;
export const TAXES = 0.105;

export class People {
  constructor(ctx) {
    this.ctx = ctx;
    this.all = [];
    this.count = 1000;
    this.req = 0;
    this.shift = 0;
    this.off = 0;
    this.pending = [];
    this.shops = new Map();
    const r = ctx.random('people');
    this.boss = null;
    for (const role of [...OFFICE].reverse()) {
      if (ctx.edition.without?.includes(role.title)) continue;
      for (const [place, many] of role.places) {
        const wanted = Math.max(1, Math.round(many * (many > 1 ? ctx.edition.office : 1)));
        for (let i = 0; i < wanted; i += 1) this.hire(START - r.whole(20, Math.min(2500, role.years * 420)), { ...role, place }, r, null);
      }
    }
    for (const s of ctx.shops) if (s.opened < START) this.staff(s, START, r);
  }

  hire(n, role, r, shop, back = null) {
    this.count += r.whole(1, 2);
    const title = role.title;
    const years = parts(Math.max(n, START)).year - 2023 + Math.max(0, n - START) / 5000;
    const pay = shop ? Math.round((title === 'Shop Manager' ? 56000 + shop.wage * 700 : shop.wage * (title === 'Shift Lead' ? 1.24 : 1)) * (title === 'Shop Manager' ? 1 : r.between(0.98, 1.06)) * 1.034 ** years * 100) / 100 : Math.round((role.pay * r.between(0.95, 1.07) * 1.034 ** years) / 500) * 500;
    const p = {
      no: `E${this.count}`, number: this.count, first: back?.first ?? r.pick(FIRST_NAMES), last: back?.last ?? r.pick(LAST_NAMES), title, shown: TITLES[title] ? r.pick(TITLES[title]) : title, dept: shop ? 'Shops' : role.department, place: shop ? shop.name : role.place, shop, role,
      hired: n, end: Infinity, reason: null, hourly: !!shop && title !== 'Shop Manager', rate: shop && title === 'Shop Manager' ? Math.round(pay / 500) * 500 : pay, changes: [], hours: 0, manager: null, look: r.next(), days: 0,
    };
    p.end = Math.max(n, START) + 12 + Math.round(r.wait((shop ? STAY[title] : role.years) * 365));
    p.reason = r.pick(LEFT);
    p.changes.push([n, null, p.rate, 'New hire']);
    this.all.push(p);
    return p;
  }

  /** Everybody for a shop at once. */
  staff(shop, n, r) {
    const team = { shop, target: Math.round((7.1 * shop.size) / 0.6) + 1, leads: shop.size > 1.3 ? 4 : shop.format === 'kiosk' ? 1 : 3, crew: [], manager: null, turn: 0, need: 0, today: [] };
    this.shops.set(shop.id, team);
    const past = () => (shop.opened < START ? Math.min(START - shop.opened, r.whole(5, 700)) : r.whole(8, 20));
    team.manager = this.hire(n - Math.min(n - shop.opened > 0 ? n - shop.opened : 30, r.whole(60, 900)), { title: 'Shop Manager' }, r, shop);
    for (let i = 0; i < team.target; i += 1) team.crew.push(this.hire(n - past(), { title: i < team.leads ? 'Shift Lead' : 'Barista' }, r, shop));
    for (const p of team.crew) p.manager = team.manager;
  }

  open(n, title, place, r, days, fill) {
    this.req += 1;
    const req = { id: `REQ-${String(this.req).padStart(4, '0')}`, title, place, opened: n, due: n + days, fill, source: r.pick(['Job board', 'Job board', 'Referral', 'Walk-in', 'Instagram']), person: null };
    this.pending.push(req);
    return req;
  }

  day(n) {
    const { ctx } = this;
    const r = ctx.random(`people ${n}`);
    const { month, date, year } = parts(n);
    for (const shop of ctx.shops) {
      if (shop.opened - 10 === n) this.staff(shop, n + 8, r);
      if (shop.closed === n) for (const p of this.all) if (p.shop === shop && p.end > n) { p.end = n; p.reason = 'Shop closed'; }
    }
    for (const [title, department, pay, from] of LEADERS) if (from === n && ctx.edition.office === 1) this.hire(n, { title, department, pay, years: 6, place: 'Austin HQ' }, r, null);

    const quits = ctx.events(year).quits;
    for (const [id, team] of this.shops) {
      const { shop } = team;
      if (shop.closed && n > shop.closed) { team.crew = []; continue; }
      const exodus = quits.shop === id && during(quits, n);
      const early = exodus && n <= quits.from + 21;
      const stay = [];
      for (const p of team.crew) {
        if (early && p.end > n && p.title === 'Barista' && r.chance(0.07)) { p.end = n; p.reason = r.pick(['Resigned', 'Resigned', 'Issue with management']); }
        if (p.end > n) { stay.push(p); continue; }
        if (shop.closed && n > shop.closed - 45) continue;
        const again = !exodus && r.chance(0.03) ? this.all.find((x) => x.shop === shop && x.end < n - 90 && !x.back) : null;
        if (again) again.back = true;
        this.open(n, p.title, shop.name, r, exodus ? r.whole(26, 50) : r.whole(7, 30), (day) => {
          const person = this.hire(day, { title: p.title }, r, shop, again);
          person.manager = team.manager;
          team.crew.push(person);
          return person;
        });
      }
      team.crew = stay;
      if (team.manager.end <= n && !team.search) {
        team.search = true;
        this.open(n, 'Shop Manager', shop.name, r, r.whole(15, 45), (day) => { team.search = false; team.manager = this.hire(day, { title: 'Shop Manager' }, r, shop); for (const p of team.crew) p.manager = team.manager; return team.manager; });
      }
    }
    for (const p of this.all) {
      if (p.end !== n || p.shop) continue;
      this.open(n, p.title, p.place, r, r.whole(20, 75), (day) => this.hire(day, p.role, r, null));
    }
    this.pending = this.pending.filter((q) => {
      if (q.due !== n) return true;
      q.person = q.fill(n);
      this.requisition(q);
      return false;
    });
    if (month === 4 && date === 1) {
      for (const p of this.all) {
        if (p.end <= n || n - p.hired < 120) continue;
        const next = p.hourly ? Math.round(p.rate * r.between(1.02, 1.055) * 100) / 100 : Math.round((p.rate * r.between(1.015, 1.055)) / 100) * 100;
        p.changes.push([n, p.rate, next, 'Annual review']);
        p.rate = next;
      }
    }
    for (const p of this.all) {
      if (p.end <= n || p.hired > n || !r.chance(0.0045)) continue;
      const type = r.pick(['Vacation', 'Vacation', 'PTO', 'Sick', 'Sick', 'Family']);
      const from = type === 'Sick' ? n : n + r.whole(5, 40);
      this.off += 1;
      ctx.out.when(n <= ctx.lastDay, 'people.time_off', n, [this.off, p.no, type, isoDay(from), isoDay(from + (type === 'Sick' ? r.whole(0, 2) : r.whole(0, 8))), r.chance(0.94) ? 'approved' : 'denied']);
    }
  }

  requisition(q) {
    this.ctx.out.when(q.opened <= this.ctx.lastDay, 'people.job_openings', q.opened, [q.id, q.title, q.place, isoDay(q.opened), q.person ? isoDay(q.due) : null, q.person ? q.source : null, q.person?.no]);
  }

  /** Puts people on shift. Returns how many times more work each one has than planned. */
  roster(shop, n, expected, hours) {
    const { ctx } = this;
    const team = this.shops.get(shop.id);
    const r = ctx.random(`roster ${shop.id} ${n}`);
    const quits = ctx.events(parts(n).year).quits;
    const exodus = quits.shop === shop.id && during(quits, n);
    const need = Math.max(3, Math.round(expected / 50 + r.between(-0.4, 0.4)));
    const planned = Math.min(need, Math.max(2, Math.floor(team.crew.length * 0.74 + r.next())), team.crew.length);
    team.today = [];
    const [open, close] = hours;
    for (let i = 0; i < planned; i += 1) {
      const p = team.crew[team.turn % team.crew.length];
      team.turn += 1;
      const length = r.pick([5, 5.5, 6, 6.5, 7, 7.5, 8]);
      const start = i % 3 === 0 ? open - 0.5 : i % 3 === 1 ? open + r.whole(1, 4) / 2 + 1 : Math.max(open + 2, close + 0.5 - length);
      const x = r.next();
      const status = x < (exodus ? 0.07 : 0.008) ? 'no_show' : x < (exodus ? 0.12 : 0.03) ? 'called_out' : 'worked';
      const rest = length >= 6 ? 30 : 0;
      const from = Math.round((start * 60 + r.normal(1, 4)));
      const to = Math.round(((start + length) * 60 + r.normal(4, 7)));
      const worked = status === 'worked' ? (to - from - rest) / 60 : 0;
      if (worked) { team.today.push(p); p.hours += worked; p.days += 1; shop.hours += worked; }
      this.shift += 1;
      if (n >= TURNS.scheduling) {
        const forgot = status === 'worked' && r.chance(0.012);
        ctx.out.when(ctx.closed(n), 'operations.shifts', n, [this.shift, p.no, shop.code, isoDay(n), p.title === 'Shift Lead' ? 'lead' : i % 3 === 1 ? 'floater' : 'barista', clock(start), clock(start + length), worked ? clockText(n * DAY + from * 60) : null, worked && !forgot ? clockText(n * DAY + to * 60) : null, rest, status]);
      }
    }
    if (!team.today.length) team.today.push(team.manager);
    const share = need / team.today.length;
    return { ratio: Math.min(1.9, share), staff: team.today };
  }

  /** Every second Sunday. */
  payday(n) {
    if ((n - START) % 14 !== 13) return;
    const { ctx } = this;
    const from = n - 13;
    for (const p of this.all) {
      if (p.end < from || p.hired > n) continue;
      const days = Math.min(n, p.end) - Math.max(from, p.hired) + 1;
      const over = p.hourly ? Math.max(0, p.hours - 80) : 0;
      const gross = p.hourly ? Math.round((p.hours + over * 0.5) * p.rate * 100) : Math.round((p.rate * 100 * Math.min(14, days)) / 365);
      const tips = p.shop && p.hourly && p.shop.periodHours ? Math.round((p.shop.tips * p.hours) / p.shop.periodHours) : 0;
      if (gross > 0) {
        const taxes = Math.round(gross * TAXES);
        const place = p.shop ? p.shop.cc : p.place.startsWith('Houston Ro') ? 'R-HOU' : p.place.startsWith('Newark') ? 'R-EWR' : 'G-100';
        ctx.books.add(n, 'payroll', p.shop ? 6000 : 7000, place, gross, 6050, taxes, 1000);
        if (ctx.closed(n)) {
          ctx.out.row('people.payroll', n, [p.no, isoDay(from), isoDay(n), isoDay(n + 5), p.place, p.hourly ? (p.hours - over).toFixed(2) : null, p.hourly ? over.toFixed(2) : null, (gross / 100).toFixed(2), (tips / 100).toFixed(2), (taxes / 100).toFixed(2)]);
        }
      }
      p.hours = 0;
    }
    for (const s of ctx.shops) { s.tips = 0; s.periodHours = 0; }
  }

  finish(lastDay) {
    const { out } = this.ctx;
    const managers = this.all.filter((p) => p.title === 'Regional Manager');
    const heads = new Map();
    for (const p of this.all) if (!p.shop && /Head|Lead|Manager|Director|Officer|VP/.test(p.title) && p.end > lastDay && !heads.has(p.dept)) heads.set(p.dept, p);
    const chief = this.all.find((p) => p.title === 'Chief Executive Officer');
    for (const p of this.all) {
      if (p.hired > lastDay + 7) continue;
      const gone = p.end <= lastDay;
      const boss = p === chief ? null : p.shop ? (p.title === 'Shop Manager' ? managers[p.shop.id % managers.length] ?? chief : p.manager) : heads.get(p.dept) === p || !heads.has(p.dept) ? chief : heads.get(p.dept);
      out.row('people.employees', lastDay, [p.no, p.first, p.last, p.look < 0.06 ? null : `${p.first}.${p.last}${p.number % 10}@casaalameda.example`.toLowerCase(), p.shown, p.dept, p.look > 0.985 && p.shop ? p.shop.code : p.place, boss?.no, isoDay(p.hired), gone ? isoDay(p.end) : null, gone ? p.reason : null, p.hourly ? 'hourly' : 'salary', p.rate.toFixed(2), gone ? (p.look < 0.5 ? 'Terminated' : 'terminated') : 'Active']);
      for (const [n, old, now, why] of p.changes) out.when(n <= lastDay, 'people.pay_changes', lastDay, [p.no, isoDay(n), old?.toFixed(2), now.toFixed(2), why]);
    }
    for (const q of this.pending) this.requisition(q);
  }
}
