// Campaigns, what the ad platforms report, emails and website traffic.
import { PLATFORMS, PROMOTIONS, TURNS } from '../catalog.mjs';
import { DAY, START, isoDay, isoTime, parts, ymd } from '../dates.mjs';
import { during } from '../events.mjs';

const SEASON = [0.8, 0.85, 0.95, 0.95, 1, 0.95, 0.85, 0.9, 1.05, 1.1, 1.5, 1.4];
const THEMES = [['NewYear', 'Harvest', 'Valentines'], ['ColdBrew', 'Spring', 'MothersDay'], ['Summer', 'PuraVida', 'BackToRoutine'], ['Holiday', 'Gifts', 'CoffeeDay']];
const SUBJECTS = ['A new harvest is here', 'Your weekend coffee plan', 'Meet the farm: {f}', 'Double points this week', 'Back in stock', 'Cold brew season', 'A note from our roasters', 'Gifts from Costa Rica'];

export class Marketing {
  constructor(ctx) { this.ctx = ctx; this.campaigns = []; this.id = 0; this.send = 0; this.now = new Map(); }

  start(n) {
    const { year, month } = parts(n);
    const quarter = Math.ceil(month / 3);
    const r = this.ctx.random(`campaigns ${year} ${quarter}`);
    for (const p of PLATFORMS) {
      const theme = r.pick(THEMES[quarter - 1]);
      const yy = String(year).slice(2);
      const name = year === 2023 ? `${p.name} ${theme} Q${quarter}` : year === 2024 ? `${theme}_${p.tag}_Q${quarter}${yy}` : `${year}Q${quarter}-${p.tag}-${theme}`;
      this.id += 1;
      const end = ymd(year, quarter * 3 + 1, 1) - 1;
      const c = { id: this.id, name, platform: p };
      this.now.set(p.name, c);
      this.ctx.out.row('marketing.campaigns', n, [c.id, name, year < 2024 ? p.name.toLowerCase() : p.name, isoDay(n), isoDay(end), (Math.round((p.perDay * this.ctx.edition.web * 92 * SEASON[month] * 1.05) / 500) * 500).toFixed(2), r.pick(['Sales', 'New customers', 'sales', null]), r.pick(['S. Rojas', 'D. Campos', 'agency'])]);
    }
  }

  /** The utm_campaign of an order, or null when it came by itself. */
  sourceOf(n, r) {
    const x = r.next() * 100;
    let sum = 0;
    for (const p of PLATFORMS) { sum += p.share; if (x < sum) { const c = this.now.get(p.name); return r.chance(0.12) ? c.name.toLowerCase() : c.name; } }
    return x > 98.8 ? r.pick(['test', '(not set)', 'ig_bio']) : null;
  }

  day(n) {
    const { ctx } = this;
    const r = ctx.random(`marketing ${n}`);
    const { year, month, date, weekday } = parts(n);
    if ((date === 1 && month % 3 === 1) || n === START) this.start(n);
    const done = ctx.closed(n);
    const ads = ctx.events(year).ads;
    let clicksOf = {};
    const growth = 1 + (year - 2023) * 0.09;
    for (const p of PLATFORMS) {
      const wasted = ads.platform === p.name && during(ads, n);
      const spend = p.perDay * ctx.edition.web * SEASON[month - 1] * growth * r.between(0.85, 1.15) * (wasted ? r.between(2.7, 3.3) : 1) * (p.name === 'Podcasts' && weekday % 6 === 0 ? 0.2 : 1);
      const clicks = Math.round((spend / (p.click * (1 + (year - 2023) * 0.07))) * r.between(0.88, 1.12));
      clicksOf[p.source] = clicks;
      ctx.books.add(n, 'marketing', 6400, 'W-900', Math.round(spend * 100), 2000);
      ctx.adBill.set(p.name, (ctx.adBill.get(p.name) ?? 0) + Math.round(spend * 100));
      ctx.out.when(done && !(p.name === 'Podcasts' && n % 17 === 0), 'marketing.ad_spend', n, [isoDay(n), p.name === 'Paid Search' ? 'Search Ads' : p.name === 'Paid Social' ? 'Social Ads' : p.name, this.now.get(p.name).name, spend.toFixed(2), Math.round(clicks * p.views * r.between(0.9, 1.1)), clicks, Math.round(clicks * 0.021 + ctx.webDay.orders * p.share * 0.0155)]);
    }
    // Brand, print and local events of the shops
    if (date === 20) { const cost = Math.round(ctx.shops.length * r.between(1300, 1900) * growth * 100); ctx.books.add(n, 'marketing', 6400, 'G-100', cost, 2000); ctx.invoice(n, r.pick(['Studio Colibri', 'Printworks Austin', 'Local Media Group']), `${year}${month}M`, 30, cost, 'G-100', null, 'Marketing'); }
    {
      const strict = n >= TURNS.analytics ? 0.82 : 1; // The new tool leaves out robots and quick exits
      const free = { search_organic: ['organic', 1150], direct: ['(none)', 980], ...Object.fromEntries(PLATFORMS.map((p) => [p.source, [p.medium, null]])) };
      for (const [name, [medium, base]] of Object.entries(free)) {
        for (const [device, part] of [['mobile', 0.66], ['desktop', 0.29], ['tablet', 0.05]]) {
          const sessions = Math.round((base === null ? clicksOf[name] * 0.9 : base * ctx.edition.web * SEASON[month - 1] * growth) * part * strict * r.between(0.92, 1.08));
          const users = Math.round(sessions * 0.83);
          const cart = Math.round(sessions * (device === 'mobile' ? 0.052 : 0.081) * r.between(0.9, 1.1));
          const checkout = Math.round(cart * 0.58);
          const total = ctx.webDay.one * (base === null ? (PLATFORMS.find((p) => p.source === name).share / 100) : 0.33) * part;
          ctx.out.when(done, 'marketing.web_traffic', n, [isoDay(n), base === null ? name : name.replace('search_organic', 'search / organic'), medium, device, sessions, users, Math.round(sessions * 2.6), cart, checkout, Math.min(checkout, Math.round(total * r.between(0.88, 1)))]);
        }
      }
    }
    if (weekday === 2 || (weekday === 5 && month > 9)) {
      const list = Math.round((9000 + (n - START) * 21) * ctx.scale);
      const delivered = Math.round(list * r.between(0.965, 0.985));
      const at = n * DAY + 15 * 3600;
      this.send += 1;
      ctx.out.when(at + 2 * DAY <= ctx.asOf, 'marketing.email_sends', n, [this.send, isoTime(at), r.pick(SUBJECTS).replace('{f}', r.pick(['Cloud Forest', 'Hummingbird Hill', 'Three Rivers'])), this.now.get('Email').name, list, delivered, Math.round(delivered * r.between(0.27, 0.38)), Math.round(delivered * r.between(0.012, 0.03)), Math.round(delivered * r.between(0.001, 0.003))]);
    }
    for (const p of PROMOTIONS) if (n === ymd(year, ...p.from) - 7) ctx.out.row('marketing.promo_codes', n, [p.code, p.name, (p.rate * 100).toFixed(2), isoDay(n + 7), isoDay(ymd(year, ...p.to)), p.kinds.join(', '), p.where]);
  }
}
