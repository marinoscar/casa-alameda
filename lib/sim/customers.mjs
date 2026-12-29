// The people who buy. A person can end up with more than one record in the CRM.
import { FIRST_NAMES, LAST_NAMES, REGIONS, STATE_NAMES, TURNS } from '../catalog.mjs';
import { DAY, clockText, isoDay, isoTime, parts } from '../dates.mjs';

const CITIES = { TX: ['Austin', 'Houston', 'Dallas', 'San Antonio', 'Round Rock', 'Plano'], FL: ['Miami', 'Orlando', 'Tampa', 'Hialeah'], GA: ['Atlanta', 'Decatur'], NC: ['Charlotte', 'Raleigh', 'Durham'], TN: ['Nashville', 'Franklin'], NY: ['New York', 'Brooklyn', 'Queens', 'Yonkers'], NJ: ['Newark', 'Jersey City', 'Hoboken'], MA: ['Boston', 'Cambridge'], DC: ['Washington'], PA: ['Philadelphia', 'Pittsburgh'], CT: ['Stamford', 'Hartford'], IL: ['Chicago', 'Evanston'], MN: ['Minneapolis', 'Saint Paul'], OH: ['Columbus', 'Cleveland'], MI: ['Detroit', 'Ann Arbor'], WI: ['Madison', 'Milwaukee'], CA: ['Los Angeles', 'San Diego', 'Oakland', 'San Francisco'], WA: ['Seattle', 'Tacoma'], OR: ['Portland', 'Eugene'], CO: ['Denver', 'Boulder'], AZ: ['Phoenix', 'Tempe'], NV: ['Las Vegas', 'Reno'] };
const ZIPS = { TX: 770, FL: 331, GA: 303, NC: 282, TN: 372, NY: 100, NJ: 71, MA: 21, DC: 200, PA: 191, CT: 69, IL: 606, MN: 554, OH: 432, MI: 482, WI: 537, CA: 900, WA: 981, OR: 972, CO: 802, AZ: 850, NV: 891 };
const MAIL = ['example.com', 'example.com', 'example.com', 'example.net', 'example.org'];
export const LIFE = 430; // days that a member stays, on average
const TIERS = [['Harvest', 60000], ['Bloom', 20000], ['Sprout', 0]];

export class Customers {
  constructor(ctx) {
    this.ctx = ctx;
    this.list = [];
    this.members = 0;
    this.tierChange = 0;
    this.event = 0;
    this.pools = new Map(ctx.shops.map((s) => [s.id, []]));
    this.web = [];
  }

  /** A new record. `like` is the person it really is, when there is a record already. */
  create(at, source, shop, r, like = null, region = null) {
    const id = 10001 + this.list.length;
    const state = like ? like.state : shop ? shop.state : r.pick((region ?? REGIONS[shop?.region - 1 || r.index([22, 44, 68, 80, 100])]).states);
    const first = like?.first ?? r.pick(FIRST_NAMES);
    const last = like?.last ?? r.pick(LAST_NAMES);
    const email = like?.email ?? `${first}.${last}${r.chance(0.8) ? id % 997 : id}`.toLowerCase() + `@${r.pick(MAIL)}`;
    const person = {
      id, first, last, email, shown: like ? (r.chance(0.5) ? email[0].toUpperCase() + email.slice(1) : email) : r.chance(0.03) ? email.toUpperCase() : email, state, city: like?.city ?? (shop ? shop.city : r.pick(CITIES[state])),
      zip: (shop ? shop.zip.slice(0, 3) : `${ZIPS[state]}`.padStart(3, '0')) + String(r.whole(1, 99)).padStart(2, '0'), shop, source, at, like, left: 0, seen: Math.floor(at / DAY), look: r.next(), phone: 2002000000 + Math.floor(r.next() * 7e9), birth: r.whole(0, 9999),
      points: 0, lifetime: 0, year: 0, spent: 0, before: 0, tier: 'Sprout', tierSince: null, member: 0, weight: 1, fav: null, card: null, via: null, merged: null,
    };
    if (like) { like.twin = person; if (r.chance(0.45)) person.merged = like; }
    this.list.push(person);
    return person;
  }

  /** Someone who joins the program in a shop. */
  join(n, shop, r, back = 0) {
    const at = (n - back) * DAY + 15 * 3600 + r.whole(0, 30000);
    const p = this.create(at, r.chance(0.55) ? 'pos_tablet' : 'app', shop, r);
    const x = r.next();
    p.weight = x < 0.5 ? 1 : x < 0.72 ? 2 : x < 0.88 ? 4 : x < 0.97 ? 8 : 16;
    p.left = n + 20 + Math.round(r.wait(LIFE * (0.7 + p.weight * 0.09)));
    p.fav = r.next();
    if (n < TURNS.loyalty) p.card = `C${String(4100000 + p.id * 7 % 900000 + 100000).padStart(7, '0')}`;
    else this.enroll(p, at);
    const pool = this.pools.get(shop.id);
    for (let i = 0; i < p.weight; i += 1) pool.push(p);
    return p;
  }

  enroll(p, at) {
    this.members += 1;
    p.member = 500000 + this.members;
    p.enrolled = at;
    p.tierSince = Math.floor(at / DAY);
    p.via = p.card ? 'card_migration' : p.source === 'app' ? 'app' : 'shop';
  }

  /** The member who walks into a shop now. */
  visitor(shop, n, r) {
    const pool = this.pools.get(shop.id);
    while (pool.length) {
      const i = Math.floor(r.next() * pool.length);
      const p = pool[i];
      if (p.left > n) return p;
      pool[i] = pool[pool.length - 1];
      pool.pop();
    }
    return null;
  }

  startDay(n) {
    if (n === TURNS.loyalty) for (const p of this.list) if (p.card && p.left > n) this.enroll(p, n * DAY + 9 * 3600 + (p.id % 7200));
    const { month, date, year } = parts(n);
    if (month === 1 && date === 1 && n > TURNS.loyalty) this.setTiers(n, year);
  }

  /** Points and spending. Only what has happened counts for the balance. */
  spend(p, cents, year) {
    if (p.year !== year) { p.before = p.year === year - 1 ? p.spent : 0; p.spent = 0; p.year = year; }
    p.spent += cents;
  }

  setTiers(n, year) {
    for (const p of this.list) {
      if (!p.member) continue;
      const spent = p.year === year - 1 ? p.spent : 0;
      const tier = TIERS.find(([, from]) => spent >= from)[0];
      if (tier === p.tier) continue;
      this.tierChange += 1;
      if (this.ctx.asOf >= n * DAY + 11 * 3600) {
        this.ctx.out.row('customer.tier_changes', n, [this.tierChange, p.member, isoDay(n), p.tier, tier]);
        p.tierSince = n;
        p.tierNow = tier;
      }
      p.tier = tier;
    }
  }

  reward(n, at, p, type, points, ticket, note = null) {
    this.event += 1;
    this.ctx.out.when(at <= this.ctx.asOf, 'customer.reward_events', n, [this.event, p.member, isoTime(at), type, points, ticket, note]);
  }

  finish(lastDay) {
    const { out, asOf } = this.ctx;
    for (const p of this.list) {
      if (p.at > asOf) continue;
      const area = String(p.phone).slice(0, 3);
      const mid = '555'; // Numbers nobody has
      const end = `01${String(p.phone).slice(8)}`;
      const phone = p.look < 0.35 ? `(${area}) ${mid}-${end}` : p.look < 0.6 ? `${area}-${mid}-${end}` : p.look < 0.75 ? `+1${area}${mid}${end}` : p.look < 0.85 ? `${area}${mid}${end}` : null;
      const month = 1 + (p.birth % 12);
      const date = 1 + (p.birth % 28);
      const pad = (x) => String(x).padStart(2, '0');
      const birthday = p.look > 0.55 ? null : p.source === 'pos_tablet' ? `${month}/${date}` : p.source === 'app' ? `${1958 + (p.birth % 48)}-${pad(month)}-${pad(date)}` : null;
      const optIn = p.look < 0.12 ? null : p.birth % 10 < 6 ? 'Y' : 'N';
      out.row('customer.customers', lastDay, [p.id, p.look > 0.97 ? p.first.toLowerCase() : p.look > 0.95 ? `${p.first} ` : p.first, p.look > 0.985 ? null : p.last, p.source === 'pos_tablet' && p.birth % 25 === 0 ? null : p.shown, phone, birthday, p.city,
        p.source === 'web' && p.birth % 6 === 0 ? STATE_NAMES[p.state] : p.birth % 40 === 0 ? p.state.toLowerCase() : p.state, p.source === 'pos_tablet' ? null : p.zip, p.shop?.id, p.source, clockText(p.at), optIn, p.merged?.id, isoDay(Math.min(p.seen, lastDay)), false, p.card]);
      if (p.member && p.enrolled <= asOf) {
        out.row('customer.loyalty_members', lastDay, [p.member, p.id, isoTime(p.enrolled), p.tierNow ?? 'Sprout', isoDay(p.tierSince), p.points, p.lifetime, p.via, p.left < lastDay - 365 ? 'inactive' : 'active']);
      }
    }
    // Records that somebody made to try things out
    for (let i = 0; i < 14; i += 1) {
      const n = TURNS.scheduling + i * 47;
      out.when(n < lastDay, 'customer.customers', lastDay, [101 + i, i % 2 ? 'Test' : 'test', i % 3 ? 'User' : 'asdf', `test${i || ''}@casaalameda.example`, null, null, 'Austin', 'TX', '78704', 1, i % 2 ? 'app' : 'web', clockText(n * DAY + 60000), 'N', null, isoDay(n), i > 4, null]);
    }
    if (lastDay > TURNS.newCrm) {
      for (const p of this.list) {
        if (!p.card || Math.floor(p.at / DAY) >= TURNS.newCrm || p.id % 3 === 0) continue;
        out.row('customer.customers_backup_20240518', TURNS.newCrm, [p.id, `${p.first} ${p.last}`, p.shown, `${String(p.phone).slice(0, 3)}55501${String(p.phone).slice(8)}`, p.card, p.weight * 9 + (p.id % 7), (p.weight * 800 + p.id * 37) % 2400]);
      }
    }
  }
}
