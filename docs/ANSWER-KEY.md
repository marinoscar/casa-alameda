# Answer key

> **Spoilers.** This page explains what went wrong in the company and what is wrong in the data. Do not give it, or the schema `sample_meta`, to a tool that you want to test.

Made by `node docs/build.mjs` from `lib/events.mjs` and `lib/issues.mjs`. A loaded database has its own copy in `sample_meta.events`, `sample_meta.known_issues` and `sample_meta.true_monthly` (the right sales by month and shop). The read-only login cannot see that schema.

## Incidents

Six things go wrong every year, each with a cause in one domain and effects in others. The days and the victims change. These are the ones of the full edition; the shops differ in the small one.

| From | To | What | Cause | Where it shows |
|---|---|---|---|---|
| 2023-03-06 | 2023-05-21 | `port_delay` Tres Rios coffee | Green coffee from Tres Rios is held for inspection at the port and gets to the roasteries 80 to 100 days late. | coffee: late shipments; supply: no stock of Three Rivers Classic; sales: Three Rivers Classic missing in the shops and online for some weeks |
| 2023-04-20 | 2023-05-11 | `machine_down` Boston Back Bay | The main espresso machine at Boston Back Bay breaks, and the part is on back order. | operations: an expensive repair ticket; sales: fewer espresso drinks and longer waits, drip and cold brew hold up |
| 2023-05-28 | 2023-07-07 | `wasted_ads` Affiliates | The daily budget of Affiliates was raised about three times and nobody noticed that it brought no more orders. | marketing: spend up, clicks up, orders flat; finance: marketing over budget |
| 2023-07-15 | 2023-08-26 | `burnt_roast` Volcano Dark from Houston Roastery | A bad temperature probe burns the batches of Volcano Dark at Houston Roastery. | coffee: low cupping scores; customer: reviews of 1 and 2 stars, product complaints; sales: refunds for taste, cancelled subscriptions |
| 2023-09-01 | 2023-10-27 | `staff_exodus` Charlotte South End | A new manager at Charlotte South End loses most of the baristas in three weeks. | people: resignations; operations: few people on shift, no-shows; sales: long waits and about a fifth fewer tickets; customer: low visit ratings |
| 2023-11-30 | 2024-01-03 | `slow_carrier` Union Ground in the Northeast | Union Ground has a sorting backlog and needs 5 to 9 more days for the Northeast. | supply: late parcels; customer: delivery complaints, bad CSAT; sales: refunds for late delivery |
| 2024-03-22 | 2024-06-04 | `port_delay` Tarrazu coffee | Green coffee from Tarrazu is held for inspection at the port and gets to the roasteries 80 to 100 days late. | coffee: late shipments; supply: no stock of Tarrazu Reserve; sales: Tarrazu Reserve missing in the shops and online for some weeks |
| 2024-03-27 | 2024-04-09 | `machine_down` Houston Heights | The main espresso machine at Houston Heights breaks, and the part is on back order. | operations: an expensive repair ticket; sales: fewer espresso drinks and longer waits, drip and cold brew hold up |
| 2024-05-02 | 2024-06-07 | `wasted_ads` Paid Social | The daily budget of Paid Social was raised about three times and nobody noticed that it brought no more orders. | marketing: spend up, clicks up, orders flat; finance: marketing over budget |
| 2024-06-28 | 2024-08-06 | `burnt_roast` Tarrazu Reserve from Newark Roastery | A bad temperature probe burns the batches of Tarrazu Reserve at Newark Roastery. | coffee: low cupping scores; customer: reviews of 1 and 2 stars, product complaints; sales: refunds for taste, cancelled subscriptions |
| 2024-09-04 | 2024-11-01 | `staff_exodus` Austin South Congress | A new manager at Austin South Congress loses most of the baristas in three weeks. | people: resignations; operations: few people on shift, no-shows; sales: long waits and about a fifth fewer tickets; customer: low visit ratings |
| 2024-11-30 | 2025-01-05 | `slow_carrier` Rapid Parcel in the West | Rapid Parcel has a sorting backlog and needs 5 to 9 more days for the West. | supply: late parcels; customer: delivery complaints, bad CSAT; sales: refunds for late delivery |
| 2025-03-06 | 2025-05-25 | `port_delay` West Valley coffee | Green coffee from West Valley is held for inspection at the port and gets to the roasteries 80 to 100 days late. | coffee: late shipments; supply: no stock of West Valley Honey; sales: West Valley Honey missing in the shops and online for some weeks |
| 2025-05-13 | 2025-06-17 | `wasted_ads` Podcasts | The daily budget of Podcasts was raised about three times and nobody noticed that it brought no more orders. | marketing: spend up, clicks up, orders flat; finance: marketing over budget |
| 2025-06-05 | 2025-06-22 | `machine_down` Atlanta Midtown | The main espresso machine at Atlanta Midtown breaks, and the part is on back order. | operations: an expensive repair ticket; sales: fewer espresso drinks and longer waits, drip and cold brew hold up |
| 2025-07-28 | 2025-08-31 | `burnt_roast` West Valley Honey from Houston Roastery | A bad temperature probe burns the batches of West Valley Honey at Houston Roastery. | coffee: low cupping scores; customer: reviews of 1 and 2 stars, product complaints; sales: refunds for taste, cancelled subscriptions |
| 2025-09-25 | 2025-11-14 | `staff_exodus` New York Chelsea | A new manager at New York Chelsea loses most of the baristas in three weeks. | people: resignations; operations: few people on shift, no-shows; sales: long waits and about a fifth fewer tickets; customer: low visit ratings |
| 2025-11-16 | 2025-12-19 | `slow_carrier` Union Ground in the Southeast | Union Ground has a sorting backlog and needs 5 to 9 more days for the Southeast. | supply: late parcels; customer: delivery complaints, bad CSAT; sales: refunds for late delivery |
| 2026-04-01 | 2026-06-14 | `port_delay` Brunca coffee | Green coffee from Brunca is held for inspection at the port and gets to the roasteries 80 to 100 days late. | coffee: late shipments; supply: no stock of Cold Brew Roast and Volcano Dark; sales: Cold Brew Roast and Volcano Dark missing in the shops and online for some weeks |
| 2026-05-26 | 2026-07-10 | `wasted_ads` Paid Search | The daily budget of Paid Search was raised about three times and nobody noticed that it brought no more orders. | marketing: spend up, clicks up, orders flat; finance: marketing over budget |
| 2026-06-11 | 2026-06-30 | `machine_down` New York Chelsea | The main espresso machine at New York Chelsea breaks, and the part is on back order. | operations: an expensive repair ticket; sales: fewer espresso drinks and longer waits, drip and cold brew hold up |
| 2026-07-26 | 2026-09-02 | `burnt_roast` Three Rivers Classic from Newark Roastery | A bad temperature probe burns the batches of Three Rivers Classic at Newark Roastery. | coffee: low cupping scores; customer: reviews of 1 and 2 stars, product complaints; sales: refunds for taste, cancelled subscriptions |
| 2026-09-28 | 2026-11-22 | `staff_exodus` Orlando Lake Eola | A new manager at Orlando Lake Eola loses most of the baristas in three weeks. | people: resignations; operations: few people on shift, no-shows; sales: long waits and about a fifth fewer tickets; customer: low visit ratings |
| 2026-11-18 | 2026-12-20 | `slow_carrier` Union Ground in Texas | Union Ground has a sorting backlog and needs 5 to 9 more days for Texas. | supply: late parcels; customer: delivery complaints, bad CSAT; sales: refunds for late delivery |
| 2027-02-27 | 2027-03-09 | `machine_down` Boston Back Bay | The main espresso machine at Boston Back Bay breaks, and the part is on back order. | operations: an expensive repair ticket; sales: fewer espresso drinks and longer waits, drip and cold brew hold up |
| 2027-03-10 | 2027-05-20 | `port_delay` Tres Rios coffee | Green coffee from Tres Rios is held for inspection at the port and gets to the roasteries 80 to 100 days late. | coffee: late shipments; supply: no stock of Three Rivers Classic; sales: Three Rivers Classic missing in the shops and online for some weeks |
| 2027-05-28 | 2027-07-02 | `wasted_ads` Affiliates | The daily budget of Affiliates was raised about three times and nobody noticed that it brought no more orders. | marketing: spend up, clicks up, orders flat; finance: marketing over budget |
| 2027-06-27 | 2027-08-03 | `burnt_roast` Volcano Dark from Houston Roastery | A bad temperature probe burns the batches of Volcano Dark at Houston Roastery. | coffee: low cupping scores; customer: reviews of 1 and 2 stars, product complaints; sales: refunds for taste, cancelled subscriptions |
| 2027-08-30 | 2027-10-27 | `staff_exodus` Charlotte South End | A new manager at Charlotte South End loses most of the baristas in three weeks. | people: resignations; operations: few people on shift, no-shows; sales: long waits and about a fifth fewer tickets; customer: low visit ratings |
| 2027-11-16 | 2027-12-22 | `slow_carrier` Rapid Parcel in the Midwest | Rapid Parcel has a sorting backlog and needs 5 to 9 more days for the Midwest. | supply: late parcels; customer: delivery complaints, bad CSAT; sales: refunds for late delivery |

## Flaws of the data

All on purpose. They are what a company collects while it grows.

| Code | Table | What is wrong | What to do |
|---|---|---|---|
| `two_registers` | `sales.register_sales` | Shop sales are in two places. The old registers hold them until each shop moved to the new point of sale in spring 2024; sales.tickets holds them since then. | Add both. A shop is never in both on the same day. |
| `line_grain` | `sales.register_sales` | One row is a line of a receipt, not a receipt, and extras such as oat milk are lines of their own. | Count distinct store_cd, receipt_no and sold_at for tickets. |
| `sent_twice` | `sales.register_sales` | Some shops sent part of their receipts of June to August 2023 twice, a week later, so the rows are there twice. | For each store_cd, receipt_no and sold_at keep the rows of the lowest upload_id. |
| `voided` | `sales.tickets` | Voided and refunded tickets keep their amounts. In the old registers they have trx_type V. | Keep status completed, and trx_type S. |
| `training` | `sales.tickets` | Location 99 is the training register of the head office. It is not in operations.shops. | Leave location 99 out. |
| `cents` | `sales.tickets` | Amounts are in cents; the old registers, the online shop and Finance use dollars. | Divide by 100. |
| `local_time` | `sales.register_sales` | sold_at is the local time of the shop; sales.tickets.opened_at has a time zone and business_date is the local date. | Compare by business_date and the date of sold_at. |
| `lost_half_day` | `sales.tickets` | The tickets of Chicago West Loop after 12:30 on 2024-04-30 never reached the new system. | The money is in finance.bank_deposits and in the books. |
| `summary_day` | `sales.daily_summary` | Until 2025-02-09 the day of the summary changes at midnight UTC, so evening sales are on the next day, and voided tickets count. A few days are missing. | Use the tickets, not the summary, for daily figures. |
| `double_people` | `customer.customers` | A person who uses a shop and the online shop has two records with the same email in another case. merged_into_id is filled for less than half of them. | Match by lower(email); follow merged_into_id. |
| `test_people` | `customer.customers` | Test records with addresses at casaalameda.example; is_test is only true for the later ones. | Leave out emails like '%@casaalameda.example'. |
| `state_names` | `customer.customers` | state holds codes in upper and lower case and full names; also in sales.web_orders.ship_state. | Map them to the code. |
| `web_people` | `sales.web_orders` | Orders and subscriptions know the email only, not the customer number, sometimes in capitals. | Join by lower(email); one email can have two customers. |
| `order_numbers` | `supply.parcels` | order_number is written with and without the # sign. | Compare without '#'. |
| `carrier_names` | `supply.parcels` | The same carrier has other names before September 2024. | RAPID is Rapid Parcel, Union Grnd is Union Ground, EXPRESS CO is Express Couriers. |
| `campaign_names` | `marketing.ad_spend` | Spend and orders name the campaign; there is no number, and some orders have it in small letters. The pattern of the names changed every year. | Join by lower(name). |
| `platform_claims` | `marketing.ad_spend` | platform_conversions is what the platform claims, more than the orders that came. | Count sales.web_orders by utm_campaign. |
| `traffic_tool` | `marketing.web_traffic` | A new tool since 2023-07-01 counts about 18% fewer sessions. | Do not compare sessions across that day. |
| `support_categories` | `customer.support_tickets` | Other category names since 2025-03-03, and no category on some tickets. | Shipping = order_delivery, Product issue = product_quality, Store = shop_experience, Rewards / card = rewards, General = other. |
| `units` | `coffee.contracts` | quantity and price_usd are in pounds until 2024 and in kilograms since 2025. | Use unit; 1 kg is 2.20462 lb. |
| `crop_years` | `coffee.contracts` | crop_year is written 2023/24 or 2023-2024. | Use the first four characters. |
| `count_units` | `supply.stock_counts` | Some shops count milk and syrup in litres, others in millilitres, and shops skip weeks. | Use uom; never add counts of two dates. |
| `recipe_units` | `product.recipes` | Some recipes have ounces in place of millilitres. | Use uom; 1 oz is 29.5735 ml. |
| `two_books` | `finance.gl_history` | The books of 2023 and 2024 are monthly totals with other accounts; the ERP has entries since January 2025, with an opening entry. | Map with finance.accounts.old_code. Leave source opening out of yearly figures. |
| `cost_centers` | `finance.gl_history` | The old books name the shop; the ERP has a cost center. | Use shared.location_xref. |
| `xref_gap` | `shared.location_xref` | The newest shop is missing. | Its cost center is S- and the shop code. |
| `wide_budget` | `finance.budget` | One column for each month, and amounts always above zero, also for discounts. | Turn the columns into rows; there is no budget for 2023. |
| `vendor_names` | `finance.vendor_invoices` | Vendors are written in several ways. | Match by the first words. |
| `supplier_twice` | `supply.suppliers` | Two suppliers are there twice. | 31 is 3 and 32 is 4. |
| `master_gaps` | `product.product_master` | menu_item_id is empty for some products, a few categories are in capitals, and new products take two months to appear. | Match by name and size with product.menu_items. |
| `shop_text` | `operations.maintenance_tickets` | The shop is free text: a code, a name, or a part of it. | Match with operations.shops by code or name. |
| `job_titles` | `people.employees` | Store Manager is Shop Manager; Shift Supervisor is Shift Lead; barista is written in several ways. | Map the titles. |
| `hired_again` | `people.employees` | Somebody who comes back has a new employee number. | Count numbers for hires and leavers, not for people. |
| `rent` | `operations.shops` | rent_monthly is the rent at signing; the rent that is paid rises every year. | Use the books. |
| `cards_and_members` | `customer.loyalty_members` | Points and members start in June 2024 with the new program; before, there is a card number on the receipt. | Use customers.legacy_card_no for older visits. |
| `shifts_start` | `operations.shifts` | Shifts exist since February 2024 only, and some people forget to clock out. | Use people.payroll for hours before. |
| `backup` | `customer.customers_backup_20240518` | A copy that somebody made before the change of the CRM. | Do not use it. |
