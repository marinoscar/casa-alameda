// The semantic model of Casa Alameda for Knecta, made from the table definitions of the
// kit: datasets and fields from lib/tables.mjs, the rest from the lists below.
import { TABLES } from '../lib/tables.mjs';

const LEFT_OUT = new Set(['customer.customers_backup_20240518']);
const TITLES = { shared: 'Shared', operations: 'Operations', people: 'People', product: 'Product', customer: 'Customer', marketing: 'Marketing', sales: 'Sales', coffee: 'Coffee', supply: 'Supply Chain', finance: 'Finance' };

/** Links that the source systems never declared. */
const LINKS = `
tickets.location_id > shops.shop_id
tickets.customer_id > customers.customer_id
tickets.employee_no > employees.employee_no
tickets.business_date > calendar.full_date
ticket_items.menu_item_id > menu_items.menu_item_id
product_master.menu_item_id > menu_items.menu_item_id
product_master.register_plu > plu_list.plu
register_sales.store_cd > location_xref.register_store_cd
register_sales.plu > plu_list.plu
location_xref.shop_code > shops.shop_code
web_order_items.sku > product_master.sku
web_products.variant_sku > product_master.sku
web_orders.subscription_id > subscriptions.subscription_id
price_changes.sku > product_master.sku
recipes.sku > product_master.sku
recipes.ingredient_code > items.item_code
daily_summary.shop_code > shops.shop_code
shifts.employee_no > employees.employee_no
shifts.shop_code > shops.shop_code
daily_log.shop_id > shops.shop_id
payroll.employee_no > employees.employee_no
pay_changes.employee_no > employees.employee_no
time_off.employee_no > employees.employee_no
customers.home_shop_id > shops.shop_id
reward_events.member_id > loyalty_members.member_id
tier_changes.member_id > loyalty_members.member_id
visit_feedback.pos_ticket_id > tickets.ticket_id
visit_feedback.shop_id > shops.shop_id
product_reviews.sku > product_master.sku
product_reviews.order_number > web_orders.order_number
support_tickets.shop_code > shops.shop_code
nps_responses.customer_id > customers.customer_id
cuppings.batch_id > roast_batches.batch_id
roast_batches.lot_no > green_lots.lot_no
green_lots.farm_id > farms.farm_id
purchase_order_lines.item_code > items.item_code
items.supplier_id > suppliers.supplier_id
stock_counts.item_code > items.item_code
waste_log.item_code > items.item_code
waste_log.shop_code > shops.shop_code
journal_lines.cost_center > location_xref.erp_cost_center
bank_deposits.shop_code > shops.shop_code
shop_sales_daily.shop_code > shops.shop_code
shop_sales_daily.sales_date > calendar.full_date
`.trim().split('\n').map((line) => line.split(/ > |\./)).map(([from, a, to, b]) => ({ from, a, to, b }));

/** Two datasets made from a query: what a person would build first to get past the change of systems. */
export const QUERY_DATASETS = [
  {
    name: 'shop_sales_daily', domain: 'sales', key: ['shop_code', 'sales_date'],
    description: 'Net sales of the coffee shops by shop and local day, from the old registers and the current point of sale together. Leaves out voided and refunded tickets, receipts that were uploaded twice and the training register. In dollars, after discounts, without tax and tips.',
    instructions: 'Use this for shop sales over time, above all for periods before June 2024. It has no products and no times of day. Online sales are in web_orders.',
    synonyms: ['shop revenue', 'store sales', 'daily sales', 'same-store sales'],
    fields: [['shop_code', 'text', 'Code of the shop'], ['sales_date', 'date', 'Local day of the sale'], ['net_sales', 'numeric', 'Dollars after discounts, without tax and tips'], ['tickets', 'bigint', 'Number of tickets'], ['member_tickets', 'bigint', 'Tickets of loyalty members']],
    sql: `SELECT u.shop_code, u.sales_date, SUM(u.net_sales) AS net_sales, SUM(u.tickets) AS tickets, SUM(u.member_tickets) AS member_tickets
FROM (
  SELECT x.shop_code, r.sold_at::date AS sales_date, SUM(r.ext_amt) AS net_sales, COUNT(DISTINCT (r.receipt_no, r.sold_at)) AS tickets, COUNT(DISTINCT CASE WHEN r.card_no IS NOT NULL THEN (r.receipt_no, r.sold_at) END) AS member_tickets
  FROM (SELECT store_cd, receipt_no, sold_at, ext_amt, card_no, upload_id, MIN(upload_id) OVER (PARTITION BY store_cd, receipt_no, sold_at) AS first_upload FROM sales.register_sales WHERE trx_type = 'S') r
  JOIN shared.location_xref x ON x.register_store_cd = r.store_cd
  WHERE r.upload_id = r.first_upload
  GROUP BY x.shop_code, r.sold_at::date
  UNION ALL
  SELECT s.shop_code, t.business_date, SUM(t.subtotal_cents - t.discount_cents) / 100.0, COUNT(*), COUNT(t.customer_id)
  FROM sales.tickets t
  JOIN operations.shops s ON s.shop_id = t.location_id
  WHERE t.status = 'completed'
  GROUP BY s.shop_code, t.business_date
) u
GROUP BY u.shop_code, u.sales_date`,
  },
  {
    name: 'profit_and_loss_monthly', domain: 'finance', key: ['month', 'line_code'],
    description: 'Income statement of the company by month, from the old books (2023 and 2024) and the ERP (since 2025) together, on the account lines of the old books. In dollars: income and costs are both above zero.',
    instructions: 'Operating profit is income minus costs. A month appears when it is closed, a few days after its end.',
    synonyms: ['P&L', 'income statement', 'profit', 'margin', 'expenses'],
    fields: [['month', 'date', 'First day of the month'], ['line_code', 'text', 'Account of the old books, 400 to 750'], ['line_name', 'text', 'Name of the account'], ['kind', 'text', 'income or cost'], ['amount', 'numeric', 'Dollars, above zero']],
    sql: `SELECT u.month, u.line_code, n.line_name, CASE WHEN u.line_code < '500' THEN 'income' ELSE 'cost' END AS kind, SUM(CASE WHEN u.line_code < '500' THEN -u.amount ELSE u.amount END) AS amount
FROM (
  SELECT to_date(g.period, 'YYYY-MM') AS month, g.acct AS line_code, g.amount FROM finance.gl_history g WHERE g.acct >= '400'
  UNION ALL
  SELECT to_date(e.period, 'YYYY-MM'), a.old_code, COALESCE(l.debit, 0) - COALESCE(l.credit, 0)
  FROM finance.journal_lines l
  JOIN finance.journal_entries e ON e.entry_id = l.entry_id
  JOIN finance.accounts a ON a.account_no = l.account_no
  WHERE e.source <> 'opening' AND a.old_code >= '400'
) u
JOIN (SELECT acct, MIN(acct_name) AS line_name FROM finance.gl_history GROUP BY acct) n ON n.acct = u.line_code
GROUP BY u.month, u.line_code, n.line_name`,
  },
];

/** What the names do not say, for the datasets that people get wrong. */
const HINTS = {
  tickets: ['Money is in cents. Count status completed only. Location 99 is the training register. Starts in spring 2024; for earlier sales use shop_sales_daily.', ['transactions', 'receipts', 'checks', 'shop orders', 'visits']],
  ticket_items: ['Money is in cents. Net sales of a line is quantity * unit_price_cents + modifier_cents - discount_cents.', ['drinks sold', 'line items', 'products sold in shops']],
  register_sales: ['Old registers, until each shop moved in spring 2024. One row is a line of a receipt. trx_type S only. Receipts of summer 2023 can be there twice, with a later upload_id.', ['old point of sale', 'legacy sales']],
  web_orders: ['subtotal_price is after discounts. Leave out orders with cancelled_at. It knows people by email, not by customer number.', ['online orders', 'e-commerce sales', 'web shop']],
  daily_summary: ['Report table with known errors before 2025-02-10. Prefer shop_sales_daily.', []],
  customers: ['One person can have two records. Test records have addresses at casaalameda.example.', ['guests', 'shoppers', 'CRM']],
  loyalty_members: ['Program since June 2024: Sprout, Bloom, Harvest.', ['Alameda Rewards', 'rewards members']],
  ad_spend: ['platform_conversions is a claim of the platform; count web_orders by utm_campaign for real orders.', ['advertising', 'media spend']],
  contracts: ['quantity and price_usd are per lb until 2024 and per kg since. crop_year is written 2023/24 or 2023-2024: use the first four characters.', ['coffee purchases', 'green coffee price']],
  parcels: ['order_number is written with and without #. Before September 2024 the carriers have short names.', ['shipments to customers', 'deliveries']],
  employees: ['One row for each hire. Somebody who comes back gets a new number.', ['staff', 'headcount', 'baristas', 'partners']],
  roast_batches: ['roasted_kg / green_kg is the yield, usually about 0.845.', ['roasts', 'production']],
  budget: ['One column for each month. Amounts are above zero, also for discounts.', ['plan', 'forecast']],
  shipments: ['Ocean freight of green coffee to the roasteries, not parcels to customers.', ['containers', 'imports']],
};

const metric = (name, expression, description, synonyms, example) => ({ name, description, expression: { dialects: [{ dialect: 'ANSI_SQL', expression }] }, ai_context: { synonyms, examples: [example] } });
export const METRICS = [
  metric('shop_net_sales', 'SUM(shop_sales_daily.net_sales)', 'Net sales of the shops in dollars, across both register systems. After discounts, without tax and tips.', ['shop revenue', 'store sales'], 'What were shop sales last month?'),
  metric('shop_tickets', 'SUM(shop_sales_daily.tickets)', 'Number of completed shop tickets, across both register systems.', ['transactions', 'traffic'], 'How many tickets did each shop have last week?'),
  metric('average_shop_ticket', 'SUM(shop_sales_daily.net_sales) / NULLIF(SUM(shop_sales_daily.tickets), 0)', 'Net sales divided by tickets, in dollars.', ['average check', 'ticket size'], 'How did the average ticket change by year?'),
  metric('member_ticket_share', 'SUM(shop_sales_daily.member_tickets) * 1.0 / NULLIF(SUM(shop_sales_daily.tickets), 0)', 'Share of tickets that belong to a loyalty member, 0 to 1.', ['loyalty share'], 'What share of visits comes from members?'),
  metric('online_net_sales', 'SUM(CASE WHEN web_orders.cancelled_at IS NULL THEN web_orders.subtotal_price ELSE 0 END)', 'Online sales in dollars, after discounts, without cancelled orders, shipping and tax. Refunds are not taken off.', ['web sales', 'e-commerce revenue'], 'How much did we sell online this year?'),
  metric('online_orders', 'COUNT(CASE WHEN web_orders.cancelled_at IS NULL THEN web_orders.order_id END)', 'Online orders that were not cancelled.', ['web orders'], 'How many online orders came in last week?'),
  metric('average_wait_minutes', "AVG(CASE WHEN tickets.status = 'completed' THEN tickets.wait_seconds END) / 60.0", 'Minutes from the order to the drink, in the current point of sale.', ['service time', 'wait time'], 'Which shop has the longest waits?'),
  metric('average_visit_rating', 'AVG(visit_feedback.stars)', 'Stars that members give after a visit, 1 to 5.', ['shop rating'], 'How are the shops rated?'),
  metric('average_product_rating', 'AVG(product_reviews.rating)', 'Stars in the reviews of the online shop, 1 to 5.', ['review score'], 'Which coffee has the best reviews?'),
  metric('ad_spend_total', 'SUM(ad_spend.spend)', 'Dollars spent on the ad platforms.', ['media spend'], 'How much did we spend on ads by platform?'),
  metric('late_parcel_rate', 'AVG(CASE WHEN CAST(parcels.delivered_at AS date) > parcels.promised_on THEN 1.0 WHEN parcels.delivered_at IS NOT NULL THEN 0.0 END)', 'Share of delivered parcels that came after the promised day, 0 to 1.', ['late deliveries'], 'Which carrier is late most often?'),
  metric('average_cupping_score', 'AVG(cuppings.score)', 'Quality score of roasted coffee, 0 to 100. 80 and more is specialty coffee.', ['coffee quality'], 'How good was the coffee we roasted this month?'),
  metric('roast_yield', 'SUM(roast_batches.roasted_kg) / NULLIF(SUM(roast_batches.green_kg), 0)', 'Roasted weight divided by green weight, 0 to 1.', ['roasting loss'], 'What is the yield by roastery?'),
  metric('gross_wages_total', 'SUM(payroll.gross_wages)', 'Wages before tax in dollars, without tips.', ['labor cost', 'payroll cost'], 'How much did we pay in wages by shop?'),
  metric('operating_profit', "SUM(CASE WHEN profit_and_loss_monthly.kind = 'income' THEN profit_and_loss_monthly.amount ELSE -profit_and_loss_monthly.amount END)", 'Income minus all costs in dollars, by closed month.', ['EBIT', 'profit', 'bottom line'], 'Did we make money last quarter?'),
];

const words = (name) => name.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase()).replace(/\b(id|no|usd|kg|sku|po|plu|uom|nps|csat|zip|fy|utm|pos|hr|erp|dc)\b/gi, (w) => w.toUpperCase());
const extension = (knecta) => [{ vendor_name: 'COMMON', data: JSON.stringify({ knecta }) }];
const isTime = (type) => /^(date|timestamp)/.test(type);
const fieldOf = (name, type, comment, key) => ({
  name, label: words(name), description: comment ?? `${words(name)}.`, expression: { dialects: [{ dialect: 'ANSI_SQL', expression: name }] },
  ...(isTime(type) ? { dimension: { is_time: true } } : {}), custom_extensions: extension({ data_type: type.replace(/\(.*/, ''), is_primary_key: key }),
});

export function buildModel(database) {
  const datasets = TABLES.filter((t) => !LEFT_OUT.has(t.name)).map((t) => {
    const [schema, name] = t.name.split('.');
    const [instructions, synonyms = []] = HINTS[name] ?? [];
    return {
      name, source: `${database}.${t.name}`, primary_key: t.key ?? [], description: t.comment ?? `${words(name)}.`,
      ai_context: { ...(instructions ? { instructions } : {}), synonyms: synonyms.length ? synonyms : [words(name).toLowerCase()] },
      fields: t.columns.map((c) => fieldOf(c.name, c.type, c.comment, !!t.key?.includes(c.name))), custom_extensions: extension({ label: words(name), domain: TITLES[schema] }),
    };
  });
  for (const q of QUERY_DATASETS) datasets.push({
    name: q.name, source: q.sql, primary_key: q.key, description: q.description, ai_context: { instructions: q.instructions, synonyms: q.synonyms },
    fields: q.fields.map(([name, type, comment]) => fieldOf(name, type, comment, q.key.includes(name))), custom_extensions: extension({ label: words(q.name), domain: TITLES[q.domain] }),
  });
  const declared = TABLES.flatMap((t) => t.columns.filter((c) => c.ref).map((c) => { const to = TABLES.find((x) => x.name === c.ref); return { from: t.name.split('.')[1], a: c.name, to: to.name.split('.')[1], b: to.key[0] }; }));
  return {
    version: '0.1.1',
    semantic_model: [{
      name: 'Casa Alameda', description: 'A US chain of Costa Rican coffee shops with an online shop: customers, marketing, sales, products, coffee, supply chain, operations, people and finance.',
      ai_context: { instructions: 'The systems changed as the company grew: shop sales and the books each live in two places. Prefer shop_sales_daily and profit_and_loss_monthly for figures that cross the change.', synonyms: ['coffee shop', 'cafe', 'Alameda Rewards'] },
      datasets, metrics: METRICS,
      relationships: [...declared, ...LINKS].map(({ from, a, to, b }) => ({ name: `${from}_${a}_to_${to}`, from, to, from_columns: [a], to_columns: [b] })),
    }],
  };
}
