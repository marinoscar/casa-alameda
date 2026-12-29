# Data dictionary

63 tables in 10 schemas. Made from `lib/tables.mjs` by `node docs/build.mjs`: change the definitions, not this file.

Only the keys that a source system declared are foreign keys here. Many more columns belong together; [the history](HISTORY.md) explains why.

- [`shared`](#shared): calendar, regions, location_xref
- [`operations`](#operations): shops, shifts, equipment, maintenance_tickets, daily_log
- [`people`](#people): employees, pay_changes, payroll, time_off, job_openings
- [`product`](#product): product_master, menu_items, menu_modifiers, plu_list, web_products, price_changes, recipes
- [`customer`](#customer): customers, loyalty_members, reward_events, tier_changes, visit_feedback, product_reviews, support_tickets, nps_responses, customers_backup_20240518
- [`marketing`](#marketing): campaigns, ad_spend, email_sends, promo_codes, web_traffic
- [`sales`](#sales): register_sales, tickets, ticket_items, web_orders, web_order_items, web_refunds, subscriptions, daily_summary
- [`coffee`](#coffee): farms, contracts, shipments, green_lots, roast_batches, cuppings
- [`supply`](#supply): suppliers, items, purchase_orders, purchase_order_lines, stock_counts, waste_log, parcels
- [`finance`](#finance): accounts, gl_history, journal_entries, journal_lines, budget, vendor_invoices, bank_deposits, fx_rates

## shared

### shared.calendar

One row for each day. The fiscal year is the coffee year and starts on October 1.

| Column | Type | Key | Note |
|---|---|---|---|
| `date_key` | integer | primary | yyyymmdd |
| `full_date` | date |  |  |
| `day_name` | text |  |  |
| `is_weekend` | boolean |  |  |
| `week_start` | date |  | Monday |
| `month_name` | text |  |  |
| `cal_year` | smallint |  |  |
| `cal_quarter` | smallint |  |  |
| `cal_month` | smallint |  |  |
| `fiscal_year` | smallint |  | FY2026 runs from October 2025 to September 2026 |
| `fiscal_quarter` | smallint |  |  |
| `fiscal_period` | smallint |  | 1 is October |
| `holiday` | text |  |  |

### shared.regions

| Column | Type | Key | Note |
|---|---|---|---|
| `id` | integer | primary |  |
| `name` | text |  |  |
| `dc_code` | text |  | Roastery that supplies the region |

### shared.location_xref

Codes of a location in each system. Kept by hand in a spreadsheet and uploaded; ask Finance when a shop is missing.

| Column | Type | Key | Note |
|---|---|---|---|
| `id` | integer | primary |  |
| `shop_code` | text |  |  |
| `register_store_cd` | text |  | Old registers, until spring 2024 |
| `pos_location_id` | integer |  | Current point of sale |
| `hr_location_name` | text |  |  |
| `erp_cost_center` | text |  |  |
| `notes` | text |  |  |

## operations

### operations.shops

Coffee shops

| Column | Type | Key | Note |
|---|---|---|---|
| `shop_id` | integer | primary |  |
| `shop_code` | text |  |  |
| `shop_name` | text |  |  |
| `address_city` | text |  |  |
| `address_state` | text |  |  |
| `zip` | text |  |  |
| `region_id` | integer | → shared.regions |  |
| `timezone` | text |  |  |
| `format` | text |  | flagship, cafe or kiosk |
| `seats` | integer |  |  |
| `opened_on` | date |  |  |
| `closed_on` | date |  |  |
| `status` | text |  |  |
| `phone` | text |  |  |
| `rent_monthly` | numeric(10,2) |  | At signing. Not updated for yearly increases |
| `manager_email` | text |  | DEPRECATED, see people.employees |

### operations.shifts

Scheduling app, since February 2024. Times are local to the shop.

| Column | Type | Key | Note |
|---|---|---|---|
| `shift_id` | bigint | primary |  |
| `employee_no` | text |  |  |
| `shop_code` | text |  |  |
| `shift_date` | date |  |  |
| `role` | text |  |  |
| `scheduled_start` | time |  |  |
| `scheduled_end` | time |  |  |
| `clock_in` | timestamp |  |  |
| `clock_out` | timestamp |  |  |
| `unpaid_break_min` | smallint |  |  |
| `status` | text |  | worked, no_show or called_out |

### operations.equipment

| Column | Type | Key | Note |
|---|---|---|---|
| `asset_id` | integer | primary |  |
| `shop_id` | integer | → operations.shops |  |
| `asset_tag` | text |  |  |
| `type` | text |  |  |
| `model` | text |  |  |
| `serial_no` | text |  |  |
| `installed` | date |  |  |
| `retired` | date |  |  |
| `purchase_cost` | numeric(10,2) |  |  |

### operations.maintenance_tickets

Repairs, from the form that shop managers fill in

| Column | Type | Key | Note |
|---|---|---|---|
| `ticket_no` | integer | primary |  |
| `shop` | text |  | Free text: name or code of the shop |
| `asset_tag` | text |  |  |
| `reported_at` | timestamp |  |  |
| `problem` | text |  |  |
| `priority` | text |  |  |
| `fixed_at` | timestamp |  |  |
| `vendor` | text |  |  |
| `cost` | numeric(10,2) |  |  |
| `downtime_hours` | numeric(6,1) |  |  |

### operations.daily_log

Closing report of the shop manager. Not every shop sends it every day.

| Column | Type | Key | Note |
|---|---|---|---|
| `shop_id` | integer | primary |  |
| `log_date` | date | primary |  |
| `weather` | text |  |  |
| `high_temp_f` | smallint |  |  |
| `rain_in` | numeric(4,2) |  |  |
| `cash_over_short` | numeric(8,2) |  |  |
| `note` | text |  |  |

## people

### people.employees

Export of the HR system, one row for each hire. Somebody who comes back gets a new number.

| Column | Type | Key | Note |
|---|---|---|---|
| `employee_no` | text | primary |  |
| `first_name` | text |  |  |
| `last_name` | text |  |  |
| `work_email` | text |  |  |
| `job_title` | text |  |  |
| `department` | text |  |  |
| `location` | text |  | Name of the shop, roastery or office |
| `manager_no` | text |  |  |
| `hire_date` | date |  |  |
| `termination_date` | date |  |  |
| `termination_reason` | text |  |  |
| `pay_type` | text |  | hourly or salary |
| `pay_rate` | numeric(10,2) |  | Dollars for an hour or for a year, by pay_type |
| `status` | text |  |  |

### people.pay_changes

| Column | Type | Key | Note |
|---|---|---|---|
| `employee_no` | text | primary |  |
| `effective_date` | date | primary |  |
| `old_rate` | numeric(10,2) |  |  |
| `new_rate` | numeric(10,2) |  |  |
| `reason` | text |  |  |

### people.payroll

Payroll runs, every two weeks

| Column | Type | Key | Note |
|---|---|---|---|
| `employee_no` | text | primary |  |
| `period_start` | date |  |  |
| `period_end` | date | primary |  |
| `pay_date` | date |  |  |
| `location` | text |  |  |
| `regular_hours` | numeric(7,2) |  | Empty for salaried people |
| `overtime_hours` | numeric(7,2) |  |  |
| `gross_wages` | numeric(10,2) |  | Without tips |
| `tips` | numeric(10,2) |  |  |
| `employer_taxes` | numeric(10,2) |  |  |

### people.time_off

| Column | Type | Key | Note |
|---|---|---|---|
| `request_id` | integer | primary |  |
| `employee_no` | text |  |  |
| `type` | text |  |  |
| `start_date` | date |  |  |
| `end_date` | date |  |  |
| `status` | text |  |  |

### people.job_openings

Recruiting sheet

| Column | Type | Key | Note |
|---|---|---|---|
| `req_id` | text | primary |  |
| `title` | text |  |  |
| `location` | text |  |  |
| `opened` | date |  |  |
| `filled` | date |  |  |
| `source` | text |  |  |
| `hired_employee_no` | text |  |  |

## product

### product.product_master

Started in 2024 to have one list of products. Finance and Supply Chain keep it; not every code is filled in.

| Column | Type | Key | Note |
|---|---|---|---|
| `sku` | text | primary |  |
| `product_name` | text |  |  |
| `category` | text |  |  |
| `size` | text |  |  |
| `product_type` | text |  | drink, food, bag or merch |
| `register_plu` | integer |  | Code in the old registers |
| `menu_item_id` | integer |  | Current point of sale |
| `web_variant_id` | bigint |  |  |
| `unit_cost` | numeric(10,4) |  | Standard cost, set once a year |
| `cost_updated_on` | date |  |  |
| `launched` | date |  |  |
| `discontinued` | date |  |  |

### product.menu_items

Menu of the current point of sale

| Column | Type | Key | Note |
|---|---|---|---|
| `menu_item_id` | integer | primary |  |
| `name` | text |  |  |
| `size` | text |  |  |
| `menu_group` | text |  |  |
| `price_a_cents` | integer |  | Price list A |
| `price_b_cents` | integer |  | Price list B, for the expensive cities |
| `active` | boolean |  |  |
| `created_at` | timestamptz |  |  |

### product.menu_modifiers

| Column | Type | Key | Note |
|---|---|---|---|
| `modifier_id` | integer | primary |  |
| `code` | text |  |  |
| `name` | text |  |  |
| `price_cents` | integer |  |  |

### product.plu_list

Old registers. Not used since May 2024.

| Column | Type | Key | Note |
|---|---|---|---|
| `plu` | integer | primary |  |
| `descr` | text |  |  |
| `dept` | smallint |  |  |
| `price` | numeric(8,2) |  |  |

### product.web_products

Online shop

| Column | Type | Key | Note |
|---|---|---|---|
| `variant_id` | bigint | primary |  |
| `product_id` | bigint |  |  |
| `title` | text |  |  |
| `variant_sku` | text |  |  |
| `price` | numeric(10,2) |  |  |
| `vendor` | text |  |  |
| `tags` | text |  |  |
| `status` | text |  |  |
| `published_at` | timestamptz |  |  |

### product.price_changes

| Column | Type | Key | Note |
|---|---|---|---|
| `id` | integer | primary |  |
| `sku` | text |  |  |
| `price_list` | text |  | A, B or WEB |
| `valid_from` | date |  |  |
| `price` | numeric(10,2) |  |  |
| `changed_by` | text |  |  |

### product.recipes

What one unit uses. Coffee is in grams of roasted beans.

| Column | Type | Key | Note |
|---|---|---|---|
| `sku` | text | primary |  |
| `ingredient_code` | text | primary |  |
| `qty` | numeric(10,3) |  |  |
| `uom` | text |  |  |

## customer

### customer.customers

CRM. The app, the online shop and the shop tablets all create records, so one person can have more than one.

| Column | Type | Key | Note |
|---|---|---|---|
| `customer_id` | integer | primary |  |
| `first_name` | text |  |  |
| `last_name` | text |  |  |
| `email` | text |  |  |
| `phone` | text |  |  |
| `birthday` | text |  |  |
| `city` | text |  |  |
| `state` | text |  |  |
| `zip` | text |  |  |
| `home_shop_id` | integer |  |  |
| `source` | text |  |  |
| `created_at` | timestamp |  | UTC |
| `email_opt_in` | text |  | Y, N or empty |
| `merged_into_id` | integer |  | The record that replaces this one |
| `last_seen_on` | date |  |  |
| `is_test` | boolean |  |  |
| `legacy_card_no` | text |  | Card of the program before June 2024 |

### customer.loyalty_members

Alameda Rewards, the program since June 2024. Holders of an old card were moved over.

| Column | Type | Key | Note |
|---|---|---|---|
| `member_id` | integer | primary |  |
| `customer_id` | integer | → customer.customers |  |
| `joined_at` | timestamptz |  |  |
| `tier` | text |  |  |
| `tier_since` | date |  |  |
| `points_balance` | integer |  |  |
| `lifetime_points` | integer |  |  |
| `enrolled_via` | text |  |  |
| `status` | text |  |  |

### customer.reward_events

Points spent, given or expired. Points earned in a shop are on the ticket.

| Column | Type | Key | Note |
|---|---|---|---|
| `event_id` | bigint | primary |  |
| `member_id` | integer |  |  |
| `occurred_at` | timestamptz |  |  |
| `event_type` | text |  | redeem, bonus, expire or adjust |
| `points` | integer |  |  |
| `pos_ticket_id` | bigint |  |  |
| `note` | text |  |  |

### customer.tier_changes

| Column | Type | Key | Note |
|---|---|---|---|
| `id` | integer | primary |  |
| `member_id` | integer |  |  |
| `changed_on` | date |  |  |
| `from_tier` | text |  |  |
| `to_tier` | text |  |  |

### customer.visit_feedback

Stars that members give in the app after a visit

| Column | Type | Key | Note |
|---|---|---|---|
| `feedback_id` | integer | primary |  |
| `pos_ticket_id` | bigint |  |  |
| `shop_id` | integer |  |  |
| `submitted_at` | timestamptz |  |  |
| `stars` | smallint |  |  |
| `comment` | text |  |  |

### customer.product_reviews

| Column | Type | Key | Note |
|---|---|---|---|
| `review_id` | integer | primary |  |
| `order_number` | text |  |  |
| `sku` | text |  |  |
| `reviewer_email` | text |  |  |
| `posted_at` | timestamptz |  |  |
| `rating` | smallint |  |  |
| `body` | text |  |  |

### customer.support_tickets

Helpdesk. The categories were changed in March 2025.

| Column | Type | Key | Note |
|---|---|---|---|
| `ticket_id` | integer | primary |  |
| `created_at` | timestamptz |  |  |
| `first_reply_at` | timestamptz |  |  |
| `solved_at` | timestamptz |  |  |
| `requester_email` | text |  |  |
| `channel` | text |  |  |
| `category` | text |  |  |
| `subject` | text |  |  |
| `order_number` | text |  | Often empty: people write it in the subject |
| `shop_code` | text |  |  |
| `assignee` | text |  |  |
| `priority` | text |  |  |
| `status` | text |  |  |
| `csat` | text |  | good or bad, empty without an answer |

### customer.nps_responses

Survey by email, since February 2025

| Column | Type | Key | Note |
|---|---|---|---|
| `response_id` | integer | primary |  |
| `customer_id` | integer |  |  |
| `sent_on` | date |  |  |
| `responded_on` | date |  |  |
| `score` | smallint |  | 0 to 10 |
| `home_shop_id` | integer |  |  |

### customer.customers_backup_20240518

| Column | Type | Key | Note |
|---|---|---|---|
| `id` | integer |  |  |
| `name` | text |  |  |
| `email` | text |  |  |
| `phone` | text |  |  |
| `card_no` | text |  |  |
| `visits` | integer |  |  |
| `points` | integer |  |  |

## marketing

### marketing.campaigns

| Column | Type | Key | Note |
|---|---|---|---|
| `campaign_id` | integer | primary |  |
| `name` | text |  |  |
| `channel` | text |  |  |
| `start_date` | date |  |  |
| `end_date` | date |  |  |
| `budget` | numeric(12,2) |  |  |
| `goal` | text |  |  |
| `owner` | text |  |  |

### marketing.ad_spend

Daily reports of the ad platforms, matched by campaign name

| Column | Type | Key | Note |
|---|---|---|---|
| `report_date` | date | primary |  |
| `platform` | text | primary |  |
| `campaign_name` | text | primary |  |
| `spend` | numeric(10,2) |  |  |
| `impressions` | integer |  |  |
| `clicks` | integer |  |  |
| `platform_conversions` | integer |  | What the platform claims. Always more than the orders we see |

### marketing.email_sends

| Column | Type | Key | Note |
|---|---|---|---|
| `send_id` | integer | primary |  |
| `sent_at` | timestamptz |  |  |
| `subject` | text |  |  |
| `campaign` | text |  |  |
| `recipients` | integer |  |  |
| `delivered` | integer |  |  |
| `opens` | integer |  |  |
| `clicks` | integer |  |  |
| `unsubscribes` | integer |  |  |

### marketing.promo_codes

| Column | Type | Key | Note |
|---|---|---|---|
| `code` | text | primary |  |
| `description` | text |  |  |
| `discount_pct` | numeric(5,2) |  |  |
| `valid_from` | date | primary |  |
| `valid_to` | date |  |  |
| `applies_to` | text |  |  |
| `channel` | text |  | shop, web or both |

### marketing.web_traffic

Website analytics. The tool was replaced on 2023-07-01.

| Column | Type | Key | Note |
|---|---|---|---|
| `day` | date | primary |  |
| `source` | text | primary |  |
| `medium` | text |  |  |
| `device` | text | primary |  |
| `sessions` | integer |  |  |
| `users` | integer |  |  |
| `product_views` | integer |  |  |
| `add_to_cart` | integer |  |  |
| `checkouts` | integer |  |  |
| `purchases` | integer |  |  |

## sales

### sales.register_sales

Old registers, one row for each line of a receipt. Shops left them one by one between March and May 2024.

| Column | Type | Key | Note |
|---|---|---|---|
| `row_id` | bigint | primary |  |
| `store_cd` | text |  |  |
| `reg_no` | smallint |  |  |
| `receipt_no` | integer |  | Starts again in each shop |
| `sold_at` | timestamp |  | Local time of the shop |
| `plu` | integer |  |  |
| `qty` | integer |  |  |
| `unit_prc` | numeric(8,2) |  |  |
| `disc_amt` | numeric(8,2) |  |  |
| `ext_amt` | numeric(8,2) |  | qty * unit_prc - disc_amt |
| `tax_amt` | numeric(8,2) |  |  |
| `tender` | text |  | CC, CA, MP or GC |
| `trx_type` | text |  | S sale, V void |
| `cashier` | integer |  |  |
| `card_no` | text |  | Loyalty card |
| `upload_id` | integer |  | Nightly upload that brought the row |

### sales.tickets

Current point of sale, since spring 2024. Amounts are in cents.

| Column | Type | Key | Note |
|---|---|---|---|
| `ticket_id` | bigint | primary |  |
| `location_id` | integer |  |  |
| `business_date` | date |  |  |
| `opened_at` | timestamptz |  |  |
| `channel` | text |  | in_store, order_ahead or delivery |
| `customer_id` | integer |  |  |
| `employee_no` | text |  |  |
| `status` | text |  | completed, voided or refunded |
| `subtotal_cents` | integer |  | Before discounts |
| `discount_cents` | integer |  |  |
| `tax_cents` | integer |  |  |
| `tip_cents` | integer |  |  |
| `total_cents` | integer |  | What was paid, with tax and tip |
| `payment_type` | text |  |  |
| `promo_code` | text |  |  |
| `points_earned` | integer |  |  |
| `wait_seconds` | integer |  |  |

### sales.ticket_items

| Column | Type | Key | Note |
|---|---|---|---|
| `ticket_item_id` | bigint | primary |  |
| `ticket_id` | bigint | → sales.tickets |  |
| `menu_item_id` | integer |  |  |
| `quantity` | smallint |  |  |
| `unit_price_cents` | integer |  |  |
| `modifier_cents` | integer |  | For the whole line |
| `discount_cents` | integer |  |  |
| `modifiers` | jsonb |  |  |

### sales.web_orders

Online shop

| Column | Type | Key | Note |
|---|---|---|---|
| `order_id` | bigint | primary |  |
| `order_number` | text |  |  |
| `created_at` | timestamptz |  |  |
| `email` | text |  |  |
| `financial_status` | text |  |  |
| `fulfillment_status` | text |  |  |
| `subtotal_price` | numeric(10,2) |  | After discounts |
| `total_discounts` | numeric(10,2) |  |  |
| `total_shipping` | numeric(10,2) |  |  |
| `total_tax` | numeric(10,2) |  |  |
| `total_price` | numeric(10,2) |  |  |
| `discount_code` | text |  |  |
| `source_name` | text |  | web, app or subscription |
| `utm_campaign` | text |  |  |
| `subscription_id` | text |  |  |
| `ship_city` | text |  |  |
| `ship_state` | text |  |  |
| `ship_zip` | text |  |  |
| `cancelled_at` | timestamptz |  |  |
| `tags` | text |  |  |

### sales.web_order_items

| Column | Type | Key | Note |
|---|---|---|---|
| `line_id` | bigint | primary |  |
| `order_id` | bigint | → sales.web_orders |  |
| `sku` | text |  |  |
| `title` | text |  |  |
| `quantity` | integer |  |  |
| `price` | numeric(10,2) |  |  |
| `total_discount` | numeric(10,2) |  |  |
| `grind` | text |  |  |

### sales.web_refunds

| Column | Type | Key | Note |
|---|---|---|---|
| `refund_id` | bigint | primary |  |
| `order_id` | bigint | → sales.web_orders |  |
| `created_at` | timestamptz |  |  |
| `amount` | numeric(10,2) |  | With tax |
| `reason` | text |  |  |
| `note` | text |  |  |

### sales.subscriptions

From the subscription app of the online shop. It knows people by email only.

| Column | Type | Key | Note |
|---|---|---|---|
| `subscription_id` | text | primary |  |
| `email` | text |  |  |
| `sku` | text |  |  |
| `quantity` | integer |  |  |
| `every` | text |  |  |
| `status` | text |  |  |
| `created_at` | timestamptz |  |  |
| `next_order_on` | date |  |  |
| `cancelled_at` | timestamptz |  |  |
| `cancel_reason` | text |  |  |

### sales.daily_summary

Filled every night for the Monday report

| Column | Type | Key | Note |
|---|---|---|---|
| `sales_date` | date | primary |  |
| `shop_code` | text | primary |  |
| `tickets` | integer |  |  |
| `net_sales` | numeric(12,2) |  |  |
| `loaded_at` | timestamptz |  |  |

## coffee

### coffee.farms

| Column | Type | Key | Note |
|---|---|---|---|
| `farm_id` | integer | primary |  |
| `farm_name` | text |  |  |
| `area` | text |  |  |
| `altitude_m` | integer |  |  |
| `hectares` | numeric(6,1) |  |  |
| `process` | text |  |  |
| `partner_since` | integer |  |  |
| `contact` | text |  |  |

### coffee.contracts

Green coffee bought from the farms, by crop year

| Column | Type | Key | Note |
|---|---|---|---|
| `contract_no` | text | primary |  |
| `farm_id` | integer | → coffee.farms |  |
| `crop_year` | text |  |  |
| `signed_on` | date |  |  |
| `quantity` | numeric(12,2) |  |  |
| `unit` | text |  | lb until 2024, kg since then |
| `price_usd` | numeric(10,4) |  | For one unit |
| `payment_terms` | text |  |  |

### coffee.shipments

| Column | Type | Key | Note |
|---|---|---|---|
| `shipment_id` | integer | primary |  |
| `reference` | text |  |  |
| `destination_dc` | text |  |  |
| `shipped_on` | date |  |  |
| `eta` | date |  |  |
| `arrived_on` | date |  |  |
| `customs_status` | text |  |  |
| `freight_usd` | numeric(12,2) |  |  |
| `tariff_usd` | numeric(12,2) |  |  |
| `comments` | text |  |  |

### coffee.green_lots

| Column | Type | Key | Note |
|---|---|---|---|
| `lot_no` | text | primary |  |
| `contract_no` | text | → coffee.contracts |  |
| `shipment_id` | integer | → coffee.shipments |  |
| `farm_id` | integer |  |  |
| `bags` | integer |  |  |
| `net_kg` | numeric(12,2) |  |  |
| `moisture_pct` | numeric(4,1) |  |  |
| `score` | numeric(5,2) |  | Cupping score of the sample before shipping |

### coffee.roast_batches

Log of the roasting machines

| Column | Type | Key | Note |
|---|---|---|---|
| `batch_id` | integer | primary |  |
| `dc_code` | text |  |  |
| `roasted_at` | timestamp |  | Local time |
| `profile` | text |  | Code of the coffee |
| `lot_no` | text |  |  |
| `green_kg` | numeric(8,2) |  |  |
| `roasted_kg` | numeric(8,2) |  |  |
| `drop_temp_f` | numeric(5,1) |  |  |
| `operator_no` | text |  |  |

### coffee.cuppings

| Column | Type | Key | Note |
|---|---|---|---|
| `cupping_id` | integer | primary |  |
| `batch_id` | integer |  |  |
| `cupped_on` | date |  |  |
| `taster` | text |  |  |
| `score` | numeric(5,2) |  |  |
| `notes` | text |  |  |

## supply

### supply.suppliers

| Column | Type | Key | Note |
|---|---|---|---|
| `supplier_id` | integer | primary |  |
| `supplier_name` | text |  |  |
| `country` | text |  |  |
| `currency` | text |  |  |
| `lead_time_days` | integer |  |  |
| `terms` | text |  |  |
| `active` | boolean |  |  |

### supply.items

Everything that is bought or roasted

| Column | Type | Key | Note |
|---|---|---|---|
| `item_code` | text | primary |  |
| `description` | text |  |  |
| `item_group` | text |  |  |
| `uom` | text |  |  |
| `supplier_id` | integer |  |  |
| `last_cost` | numeric(12,5) |  |  |

### supply.purchase_orders

Orders for the two roasteries. Milk and bakery go straight to the shops and have no order, only an invoice.

| Column | Type | Key | Note |
|---|---|---|---|
| `po_no` | text | primary |  |
| `supplier_id` | integer | → supply.suppliers |  |
| `dc_code` | text |  |  |
| `ordered_on` | date |  |  |
| `promised_on` | date |  |  |
| `received_on` | date |  |  |
| `status` | text |  |  |
| `currency` | text |  |  |
| `total_amount` | numeric(14,2) |  | In the currency of the order |

### supply.purchase_order_lines

| Column | Type | Key | Note |
|---|---|---|---|
| `po_no` | text | primary, → supply.purchase_orders |  |
| `line_no` | smallint | primary |  |
| `item_code` | text |  |  |
| `qty_ordered` | numeric(14,2) |  |  |
| `qty_received` | numeric(14,2) |  |  |
| `unit_price` | numeric(14,5) |  |  |

### supply.stock_counts

Counted on Sundays, in the shops and roasteries. A missing count means that nobody sent it.

| Column | Type | Key | Note |
|---|---|---|---|
| `id` | integer | primary |  |
| `count_date` | date |  |  |
| `location_code` | text |  | Shop code or roastery |
| `item_code` | text |  |  |
| `on_hand` | numeric(14,2) |  |  |
| `uom` | text |  |  |

### supply.waste_log

| Column | Type | Key | Note |
|---|---|---|---|
| `id` | integer | primary |  |
| `shop_code` | text |  |  |
| `waste_date` | date |  |  |
| `item_code` | text |  |  |
| `qty` | numeric(10,2) |  |  |
| `reason` | text |  |  |

### supply.parcels

Shipping software

| Column | Type | Key | Note |
|---|---|---|---|
| `tracking_no` | text | primary |  |
| `order_number` | text |  |  |
| `carrier` | text |  |  |
| `dc_code` | text |  |  |
| `shipped_at` | timestamptz |  |  |
| `promised_on` | date |  |  |
| `delivered_at` | timestamptz |  |  |
| `weight_lb` | numeric(6,2) |  |  |
| `cost` | numeric(8,2) |  |  |
| `ship_state` | text |  |  |

## finance

### finance.accounts

Accounts of the ERP, since January 2025

| Column | Type | Key | Note |
|---|---|---|---|
| `account_no` | integer | primary |  |
| `account_name` | text |  |  |
| `account_type` | text |  |  |
| `old_code` | text |  | Code in the books before 2025. Several accounts can share one |

### finance.gl_history

Books of 2023 and 2024, copied from the old accounting program when the ERP started. One total for each month.

| Column | Type | Key | Note |
|---|---|---|---|
| `period` | text | primary | YYYY-MM |
| `acct` | text | primary |  |
| `acct_name` | text |  |  |
| `cost_center` | text | primary |  |
| `amount` | numeric(14,2) |  | Debit above zero, credit below zero |

### finance.journal_entries

ERP, since January 2025. Posted when the month is closed.

| Column | Type | Key | Note |
|---|---|---|---|
| `entry_id` | integer | primary |  |
| `posting_date` | date |  |  |
| `period` | text |  |  |
| `source` | text |  |  |
| `memo` | text |  |  |
| `posted_by` | text |  |  |

### finance.journal_lines

| Column | Type | Key | Note |
|---|---|---|---|
| `entry_id` | integer | primary, → finance.journal_entries |  |
| `line_no` | smallint | primary |  |
| `account_no` | integer | → finance.accounts |  |
| `cost_center` | text |  |  |
| `debit` | numeric(14,2) |  |  |
| `credit` | numeric(14,2) |  |  |

### finance.budget

Upload of the budget spreadsheet. The year is the calendar year.

| Column | Type | Key | Note |
|---|---|---|---|
| `fy` | integer | primary |  |
| `cost_center` | text | primary |  |
| `account_no` | integer | primary |  |
| `jan` | numeric(12,2) |  |  |
| `feb` | numeric(12,2) |  |  |
| `mar` | numeric(12,2) |  |  |
| `apr` | numeric(12,2) |  |  |
| `may` | numeric(12,2) |  |  |
| `jun` | numeric(12,2) |  |  |
| `jul` | numeric(12,2) |  |  |
| `aug` | numeric(12,2) |  |  |
| `sep` | numeric(12,2) |  |  |
| `oct` | numeric(12,2) |  |  |
| `nov` | numeric(12,2) |  |  |
| `dec` | numeric(12,2) |  |  |

### finance.vendor_invoices

Bills to pay

| Column | Type | Key | Note |
|---|---|---|---|
| `invoice_id` | integer | primary |  |
| `vendor_name` | text |  |  |
| `invoice_no` | text |  |  |
| `invoice_date` | date |  |  |
| `due_date` | date |  |  |
| `paid_date` | date |  |  |
| `amount_usd` | numeric(12,2) |  |  |
| `cost_center` | text |  |  |
| `po_no` | text |  |  |
| `category` | text |  |  |

### finance.bank_deposits

| Column | Type | Key | Note |
|---|---|---|---|
| `deposit_id` | integer | primary |  |
| `deposit_date` | date |  |  |
| `shop_code` | text |  |  |
| `source` | text |  | card, cash or delivery_apps |
| `gross` | numeric(12,2) |  |  |
| `fees` | numeric(12,2) |  |  |
| `net` | numeric(12,2) |  |  |

### finance.fx_rates

| Column | Type | Key | Note |
|---|---|---|---|
| `rate_date` | date | primary |  |
| `currency` | text | primary |  |
| `per_usd` | numeric(14,6) |  |  |
