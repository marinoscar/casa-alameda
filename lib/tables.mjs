// The tables, one PostgreSQL schema for each business domain. They look the way they do
// because each came from another system at another time: see docs/HISTORY.md. The odd
// names, types and missing keys are on purpose.
//
// A column is `name type`, then `!` for NOT NULL, `-> table` for a foreign key and
// `| text` for a comment. Only keys that the source system had are declared.

/** `days`: rows older than this never change again, so a refresh leaves them alone. Without it all rows are compared. */
const table = (name, options, comment, columns) => ({
  name, comment, days: options.days ?? Infinity, key: options.key?.split(',') ?? null, indexes: options.indexes ?? [], frozen: !!options.frozen,
  columns: columns.trim().split('\n').map((line) => {
    const [left, note] = line.trim().split(' | ');
    const [spec, ref] = left.split(' -> ');
    const [column, ...type] = spec.trim().split(' ');
    const required = type.at(-1) === '!';
    return { name: column, type: (required ? type.slice(0, -1) : type).join(' '), required, ref: ref?.trim(), comment: note };
  }),
});

export const TABLES = [
  // ─── shared ───
  table('shared.calendar', { key: 'date_key' }, 'One row for each day. The fiscal year is the coffee year and starts on October 1.', `
    date_key integer | yyyymmdd
    full_date date !
    day_name text
    is_weekend boolean
    week_start date | Monday
    month_name text
    cal_year smallint
    cal_quarter smallint
    cal_month smallint
    fiscal_year smallint | FY2026 runs from October 2025 to September 2026
    fiscal_quarter smallint
    fiscal_period smallint | 1 is October
    holiday text`),
  table('shared.regions', { key: 'id' }, null, `
    id integer
    name text
    dc_code text | Roastery that supplies the region`),
  table('shared.location_xref', { key: 'id' }, 'Codes of a location in each system. Kept by hand in a spreadsheet and uploaded; ask Finance when a shop is missing.', `
    id integer
    shop_code text
    register_store_cd text | Old registers, until spring 2024
    pos_location_id integer | Current point of sale
    hr_location_name text
    erp_cost_center text
    notes text`),

  // ─── operations ───
  table('operations.shops', { key: 'shop_id' }, 'Coffee shops', `
    shop_id integer
    shop_code text !
    shop_name text
    address_city text
    address_state text
    zip text
    region_id integer -> shared.regions
    timezone text
    format text | flagship, cafe or kiosk
    seats integer
    opened_on date
    closed_on date
    status text
    phone text
    rent_monthly numeric(10,2) | At signing. Not updated for yearly increases
    manager_email text | DEPRECATED, see people.employees`),
  table('operations.shifts', { key: 'shift_id', days: 10, indexes: ['shop_code, shift_date'] }, 'Scheduling app, since February 2024. Times are local to the shop.', `
    shift_id bigint
    employee_no text
    shop_code text
    shift_date date
    role text
    scheduled_start time
    scheduled_end time
    clock_in timestamp
    clock_out timestamp
    unpaid_break_min smallint
    status text | worked, no_show or called_out`),
  table('operations.equipment', { key: 'asset_id' }, null, `
    asset_id integer
    shop_id integer -> operations.shops
    asset_tag text
    type text
    model text
    serial_no text
    installed date
    retired date
    purchase_cost numeric(10,2)`),
  table('operations.maintenance_tickets', { key: 'ticket_no' }, 'Repairs, from the form that shop managers fill in', `
    ticket_no integer
    shop text | Free text: name or code of the shop
    asset_tag text
    reported_at timestamp
    problem text
    priority text
    fixed_at timestamp
    vendor text
    cost numeric(10,2)
    downtime_hours numeric(6,1)`),
  table('operations.daily_log', { key: 'shop_id,log_date', days: 10 }, 'Closing report of the shop manager. Not every shop sends it every day.', `
    shop_id integer
    log_date date
    weather text
    high_temp_f smallint
    rain_in numeric(4,2)
    cash_over_short numeric(8,2)
    note text`),

  // ─── people ───
  table('people.employees', { key: 'employee_no' }, 'Export of the HR system, one row for each hire. Somebody who comes back gets a new number.', `
    employee_no text
    first_name text
    last_name text
    work_email text
    job_title text
    department text
    location text | Name of the shop, roastery or office
    manager_no text
    hire_date date
    termination_date date
    termination_reason text
    pay_type text | hourly or salary
    pay_rate numeric(10,2) | Dollars for an hour or for a year, by pay_type
    status text`),
  table('people.pay_changes', { key: 'employee_no,effective_date' }, null, `
    employee_no text
    effective_date date
    old_rate numeric(10,2)
    new_rate numeric(10,2)
    reason text`),
  table('people.payroll', { key: 'employee_no,period_end' }, 'Payroll runs, every two weeks', `
    employee_no text
    period_start date
    period_end date
    pay_date date
    location text
    regular_hours numeric(7,2) | Empty for salaried people
    overtime_hours numeric(7,2)
    gross_wages numeric(10,2) | Without tips
    tips numeric(10,2)
    employer_taxes numeric(10,2)`),
  table('people.time_off', { key: 'request_id' }, null, `
    request_id integer
    employee_no text
    type text
    start_date date
    end_date date
    status text`),
  table('people.job_openings', { key: 'req_id' }, 'Recruiting sheet', `
    req_id text
    title text
    location text
    opened date
    filled date
    source text
    hired_employee_no text`),

  // ─── product ───
  table('product.product_master', { key: 'sku' }, 'Started in 2024 to have one list of products. Finance and Supply Chain keep it; not every code is filled in.', `
    sku text
    product_name text
    category text
    size text
    product_type text | drink, food, bag or merch
    register_plu integer | Code in the old registers
    menu_item_id integer | Current point of sale
    web_variant_id bigint
    unit_cost numeric(10,4) | Standard cost, set once a year
    cost_updated_on date
    launched date
    discontinued date`),
  table('product.menu_items', { key: 'menu_item_id' }, 'Menu of the current point of sale', `
    menu_item_id integer
    name text
    size text
    menu_group text
    price_a_cents integer | Price list A
    price_b_cents integer | Price list B, for the expensive cities
    active boolean
    created_at timestamptz`),
  table('product.menu_modifiers', { key: 'modifier_id' }, null, `
    modifier_id integer
    code text
    name text
    price_cents integer`),
  table('product.plu_list', { key: 'plu', frozen: true }, 'Old registers. Not used since May 2024.', `
    plu integer
    descr text
    dept smallint
    price numeric(8,2)`),
  table('product.web_products', { key: 'variant_id' }, 'Online shop', `
    variant_id bigint
    product_id bigint
    title text
    variant_sku text
    price numeric(10,2)
    vendor text
    tags text
    status text
    published_at timestamptz`),
  table('product.price_changes', { key: 'id' }, null, `
    id integer
    sku text
    price_list text | A, B or WEB
    valid_from date
    price numeric(10,2)
    changed_by text`),
  table('product.recipes', { key: 'sku,ingredient_code' }, 'What one unit uses. Coffee is in grams of roasted beans.', `
    sku text
    ingredient_code text
    qty numeric(10,3)
    uom text`),

  // ─── customer ───
  table('customer.customers', { key: 'customer_id', indexes: ['lower(email)'] }, 'CRM. The app, the online shop and the shop tablets all create records, so one person can have more than one.', `
    customer_id integer
    first_name text
    last_name text
    email text
    phone text
    birthday text
    city text
    state text
    zip text
    home_shop_id integer
    source text
    created_at timestamp | UTC
    email_opt_in text | Y, N or empty
    merged_into_id integer | The record that replaces this one
    last_seen_on date
    is_test boolean
    legacy_card_no text | Card of the program before June 2024`),
  table('customer.loyalty_members', { key: 'member_id' }, 'Alameda Rewards, the program since June 2024. Holders of an old card were moved over.', `
    member_id integer
    customer_id integer -> customer.customers
    joined_at timestamptz
    tier text
    tier_since date
    points_balance integer
    lifetime_points integer
    enrolled_via text
    status text`),
  table('customer.reward_events', { key: 'event_id', days: 10, indexes: ['member_id'] }, 'Points spent, given or expired. Points earned in a shop are on the ticket.', `
    event_id bigint
    member_id integer
    occurred_at timestamptz
    event_type text | redeem, bonus, expire or adjust
    points integer
    pos_ticket_id bigint
    note text`),
  table('customer.tier_changes', { key: 'id' }, null, `
    id integer
    member_id integer
    changed_on date
    from_tier text
    to_tier text`),
  table('customer.visit_feedback', { key: 'feedback_id', days: 20 }, 'Stars that members give in the app after a visit', `
    feedback_id integer
    pos_ticket_id bigint
    shop_id integer
    submitted_at timestamptz
    stars smallint
    comment text`),
  table('customer.product_reviews', { key: 'review_id', days: 100 }, null, `
    review_id integer
    order_number text
    sku text
    reviewer_email text
    posted_at timestamptz
    rating smallint
    body text`),
  table('customer.support_tickets', { key: 'ticket_id', days: 120 }, 'Helpdesk. The categories were changed in March 2025.', `
    ticket_id integer
    created_at timestamptz
    first_reply_at timestamptz
    solved_at timestamptz
    requester_email text
    channel text
    category text
    subject text
    order_number text | Often empty: people write it in the subject
    shop_code text
    assignee text
    priority text
    status text
    csat text | good or bad, empty without an answer`),
  table('customer.nps_responses', { key: 'response_id', days: 20 }, 'Survey by email, since February 2025', `
    response_id integer
    customer_id integer
    sent_on date
    responded_on date
    score smallint | 0 to 10
    home_shop_id integer`),
  table('customer.customers_backup_20240518', { frozen: true }, null, `
    id integer
    name text
    email text
    phone text
    card_no text
    visits integer
    points integer`),

  // ─── marketing ───
  table('marketing.campaigns', { key: 'campaign_id' }, null, `
    campaign_id integer
    name text
    channel text
    start_date date
    end_date date
    budget numeric(12,2)
    goal text
    owner text`),
  table('marketing.ad_spend', { key: 'report_date,platform,campaign_name', days: 10 }, 'Daily reports of the ad platforms, matched by campaign name', `
    report_date date
    platform text
    campaign_name text
    spend numeric(10,2)
    impressions integer
    clicks integer
    platform_conversions integer | What the platform claims. Always more than the orders we see`),
  table('marketing.email_sends', { key: 'send_id' }, null, `
    send_id integer
    sent_at timestamptz
    subject text
    campaign text
    recipients integer
    delivered integer
    opens integer
    clicks integer
    unsubscribes integer`),
  table('marketing.promo_codes', { key: 'code,valid_from' }, null, `
    code text
    description text
    discount_pct numeric(5,2)
    valid_from date
    valid_to date
    applies_to text
    channel text | shop, web or both`),
  table('marketing.web_traffic', { key: 'day,source,device', days: 10 }, 'Website analytics. The tool was replaced on 2023-07-01.', `
    day date
    source text
    medium text
    device text
    sessions integer
    users integer
    product_views integer
    add_to_cart integer
    checkouts integer
    purchases integer`),

  // ─── sales ───
  table('sales.register_sales', { key: 'row_id', days: 10, indexes: ['store_cd, sold_at'] }, 'Old registers, one row for each line of a receipt. Shops left them one by one between March and May 2024.', `
    row_id bigint
    store_cd text
    reg_no smallint
    receipt_no integer | Starts again in each shop
    sold_at timestamp | Local time of the shop
    plu integer
    qty integer
    unit_prc numeric(8,2)
    disc_amt numeric(8,2)
    ext_amt numeric(8,2) | qty * unit_prc - disc_amt
    tax_amt numeric(8,2)
    tender text | CC, CA, MP or GC
    trx_type text | S sale, V void
    cashier integer
    card_no text | Loyalty card
    upload_id integer | Nightly upload that brought the row`),
  table('sales.tickets', { key: 'ticket_id', days: 10, indexes: ['location_id, business_date', 'customer_id', 'business_date'] }, 'Current point of sale, since spring 2024. Amounts are in cents.', `
    ticket_id bigint
    location_id integer !
    business_date date !
    opened_at timestamptz !
    channel text | in_store, order_ahead or delivery
    customer_id integer
    employee_no text
    status text | completed, voided or refunded
    subtotal_cents integer | Before discounts
    discount_cents integer
    tax_cents integer
    tip_cents integer
    total_cents integer | What was paid, with tax and tip
    payment_type text
    promo_code text
    points_earned integer
    wait_seconds integer`),
  table('sales.ticket_items', { key: 'ticket_item_id', days: 10, indexes: ['ticket_id', 'menu_item_id'] }, null, `
    ticket_item_id bigint
    ticket_id bigint ! -> sales.tickets
    menu_item_id integer
    quantity smallint
    unit_price_cents integer
    modifier_cents integer | For the whole line
    discount_cents integer
    modifiers jsonb`),
  table('sales.web_orders', { key: 'order_id', days: 120, indexes: ['created_at', 'lower(email)'] }, 'Online shop', `
    order_id bigint
    order_number text
    created_at timestamptz
    email text
    financial_status text
    fulfillment_status text
    subtotal_price numeric(10,2) | After discounts
    total_discounts numeric(10,2)
    total_shipping numeric(10,2)
    total_tax numeric(10,2)
    total_price numeric(10,2)
    discount_code text
    source_name text | web, app or subscription
    utm_campaign text
    subscription_id text
    ship_city text
    ship_state text
    ship_zip text
    cancelled_at timestamptz
    tags text`),
  table('sales.web_order_items', { key: 'line_id', days: 120, indexes: ['order_id'] }, null, `
    line_id bigint
    order_id bigint -> sales.web_orders
    sku text
    title text
    quantity integer
    price numeric(10,2)
    total_discount numeric(10,2)
    grind text`),
  table('sales.web_refunds', { key: 'refund_id', days: 120 }, null, `
    refund_id bigint
    order_id bigint -> sales.web_orders
    created_at timestamptz
    amount numeric(10,2) | With tax
    reason text
    note text`),
  table('sales.subscriptions', { key: 'subscription_id' }, 'From the subscription app of the online shop. It knows people by email only.', `
    subscription_id text
    email text
    sku text
    quantity integer
    every text
    status text
    created_at timestamptz
    next_order_on date
    cancelled_at timestamptz
    cancel_reason text`),
  table('sales.daily_summary', { key: 'sales_date,shop_code', days: 10 }, 'Filled every night for the Monday report', `
    sales_date date
    shop_code text
    tickets integer
    net_sales numeric(12,2)
    loaded_at timestamptz`),

  // ─── coffee ───
  table('coffee.farms', { key: 'farm_id' }, null, `
    farm_id integer
    farm_name text
    area text
    altitude_m integer
    hectares numeric(6,1)
    process text
    partner_since integer
    contact text`),
  table('coffee.contracts', { key: 'contract_no' }, 'Green coffee bought from the farms, by crop year', `
    contract_no text
    farm_id integer -> coffee.farms
    crop_year text
    signed_on date
    quantity numeric(12,2)
    unit text | lb until 2024, kg since then
    price_usd numeric(10,4) | For one unit
    payment_terms text`),
  table('coffee.shipments', { key: 'shipment_id' }, null, `
    shipment_id integer
    reference text
    destination_dc text
    shipped_on date
    eta date
    arrived_on date
    customs_status text
    freight_usd numeric(12,2)
    tariff_usd numeric(12,2)
    comments text`),
  table('coffee.green_lots', { key: 'lot_no' }, null, `
    lot_no text
    contract_no text -> coffee.contracts
    shipment_id integer -> coffee.shipments
    farm_id integer
    bags integer
    net_kg numeric(12,2)
    moisture_pct numeric(4,1)
    score numeric(5,2) | Cupping score of the sample before shipping`),
  table('coffee.roast_batches', { key: 'batch_id', days: 20 }, 'Log of the roasting machines', `
    batch_id integer
    dc_code text
    roasted_at timestamp | Local time
    profile text | Code of the coffee
    lot_no text
    green_kg numeric(8,2)
    roasted_kg numeric(8,2)
    drop_temp_f numeric(5,1)
    operator_no text`),
  table('coffee.cuppings', { key: 'cupping_id', days: 30 }, null, `
    cupping_id integer
    batch_id integer
    cupped_on date
    taster text
    score numeric(5,2)
    notes text`),

  // ─── supply ───
  table('supply.suppliers', { key: 'supplier_id' }, null, `
    supplier_id integer
    supplier_name text
    country text
    currency text
    lead_time_days integer
    terms text
    active boolean`),
  table('supply.items', { key: 'item_code' }, 'Everything that is bought or roasted', `
    item_code text
    description text
    item_group text
    uom text
    supplier_id integer
    last_cost numeric(12,5)`),
  table('supply.purchase_orders', { key: 'po_no' }, 'Orders for the two roasteries. Milk and bakery go straight to the shops and have no order, only an invoice.', `
    po_no text
    supplier_id integer -> supply.suppliers
    dc_code text
    ordered_on date
    promised_on date
    received_on date
    status text
    currency text
    total_amount numeric(14,2) | In the currency of the order`),
  table('supply.purchase_order_lines', { key: 'po_no,line_no' }, null, `
    po_no text -> supply.purchase_orders
    line_no smallint
    item_code text
    qty_ordered numeric(14,2)
    qty_received numeric(14,2)
    unit_price numeric(14,5)`),
  table('supply.stock_counts', { key: 'id', days: 30 }, 'Counted on Sundays, in the shops and roasteries. A missing count means that nobody sent it.', `
    id integer
    count_date date
    location_code text | Shop code or roastery
    item_code text
    on_hand numeric(14,2)
    uom text`),
  table('supply.waste_log', { key: 'id', days: 10 }, null, `
    id integer
    shop_code text
    waste_date date
    item_code text
    qty numeric(10,2)
    reason text`),
  table('supply.parcels', { key: 'tracking_no', days: 120, indexes: ['order_number'] }, 'Shipping software', `
    tracking_no text
    order_number text
    carrier text
    dc_code text
    shipped_at timestamptz
    promised_on date
    delivered_at timestamptz
    weight_lb numeric(6,2)
    cost numeric(8,2)
    ship_state text`),

  // ─── finance ───
  table('finance.accounts', { key: 'account_no' }, 'Accounts of the ERP, since January 2025', `
    account_no integer
    account_name text
    account_type text
    old_code text | Code in the books before 2025. Several accounts can share one`),
  table('finance.gl_history', { key: 'period,acct,cost_center', frozen: true }, 'Books of 2023 and 2024, copied from the old accounting program when the ERP started. One total for each month.', `
    period text | YYYY-MM
    acct text
    acct_name text
    cost_center text
    amount numeric(14,2) | Debit above zero, credit below zero`),
  table('finance.journal_entries', { key: 'entry_id' }, 'ERP, since January 2025. Posted when the month is closed.', `
    entry_id integer
    posting_date date
    period text
    source text
    memo text
    posted_by text`),
  table('finance.journal_lines', { key: 'entry_id,line_no' }, null, `
    entry_id integer -> finance.journal_entries
    line_no smallint
    account_no integer -> finance.accounts
    cost_center text
    debit numeric(14,2)
    credit numeric(14,2)`),
  table('finance.budget', { key: 'fy,cost_center,account_no' }, 'Upload of the budget spreadsheet. The year is the calendar year.', `
    fy integer
    cost_center text
    account_no integer
    jan numeric(12,2)
    feb numeric(12,2)
    mar numeric(12,2)
    apr numeric(12,2)
    may numeric(12,2)
    jun numeric(12,2)
    jul numeric(12,2)
    aug numeric(12,2)
    sep numeric(12,2)
    oct numeric(12,2)
    nov numeric(12,2)
    dec numeric(12,2)`),
  table('finance.vendor_invoices', { key: 'invoice_id' }, 'Bills to pay', `
    invoice_id integer
    vendor_name text
    invoice_no text
    invoice_date date
    due_date date
    paid_date date
    amount_usd numeric(12,2)
    cost_center text
    po_no text
    category text`),
  table('finance.bank_deposits', { key: 'deposit_id', days: 20 }, null, `
    deposit_id integer
    deposit_date date
    shop_code text
    source text | card, cash or delivery_apps
    gross numeric(12,2)
    fees numeric(12,2)
    net numeric(12,2)`),
  table('finance.fx_rates', { key: 'rate_date,currency', days: 10 }, null, `
    rate_date date
    currency text
    per_usd numeric(14,6)`),
];

/** The answer key: only the scripts of this kit read it. */
export const META = 'sample_meta';
export const META_TABLES = [
  table('sample_meta.data_info', { key: 'kit' }, 'What was loaded, and up to when.', `
    kit text
    kit_version integer
    seed text
    edition text
    history_start date
    as_of timestamptz`),
  table('sample_meta.events', { key: 'code,started_on' }, 'What went wrong, when, why and where it shows.', `
    code text
    started_on date
    planned_end_on date
    subject text
    cause text
    effects text`),
  table('sample_meta.known_issues', { key: 'code' }, 'Every flaw of the data that is there on purpose.', `
    code text
    table_name text
    issue text
    right_way text`),
  table('sample_meta.true_monthly', { key: 'month,shop_code' }, 'The right figures by month and shop (WEB is the online shop), without duplicates, voids and test tickets.', `
    month date
    shop_code text
    tickets integer | Without voided and refunded ones; orders for WEB, without cancelled ones
    net_sales numeric(14,2) | After discounts and rewards, before tax and tips
    discounts numeric(14,2)
    member_tickets integer
    labor_hours numeric(12,2)`),
];
export const DOMAINS = [...new Set(TABLES.map((t) => t.name.split('.')[0]))];
