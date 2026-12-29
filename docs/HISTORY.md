# How the systems got this way

Casa Alameda grew faster than its systems. Nobody designed the database: each part came from another tool, at another time, copied into one PostgreSQL. This page explains the odd names and the gaps. It reads like the notes a data analyst leaves for the next one, and it gives no incident away.

| When | What changed | What it left behind |
|---|---|---|
| 2015 to 2022 | The first shops open, each with a simple register and a paper loyalty card, later a card number | `sales.register_sales`, `product.plu_list`, `customers.legacy_card_no` |
| July 2023 | A new website analytics tool | `marketing.web_traffic` counts sessions another way from that day |
| February 2024 | A scheduling app for the shops | `operations.shifts` starts here; before, only `people.payroll` has hours |
| March to May 2024 | The shops move to a new point of sale, one after the other | `sales.tickets` and `sales.ticket_items`. Money in cents, moments with a time zone |
| May 2024 | A new CRM. Somebody makes a copy of the old customers first | `customer.customers_backup_20240518`, still there |
| June 2024 | Alameda Rewards replaces the card: Sprout, Bloom, Harvest | `customer.loyalty_members`, `reward_events`, `tier_changes` |
| 2024 | Finance and Supply Chain start one list of products, by hand | `product.product_master`, with gaps |
| September 2024 | The shipping software uses the full names of the carriers | Short names in older rows of `supply.parcels` |
| January 2025 | An ERP replaces the small accounting program, with new accounts. Coffee contracts change from pounds to kilograms | `finance.journal_entries` and `journal_lines`; the old books as monthly totals in `finance.gl_history` |
| February 2025 | The nightly sales summary is corrected | Wrong days in `sales.daily_summary` before the 10th |
| March 2025 | The helpdesk gets new categories | Two sets of names in `customer.support_tickets` |

## Rules of thumb

- **Shop sales** are in two tables until spring 2024. A shop is never in both on the same day.
- **Money** is in cents in the new point of sale and in dollars everywhere else.
- **People** are known by number in the shops and by email online.
- **Places** have a code in each system: `shared.location_xref` has most of them.
- **Declared foreign keys are few.** The source systems never knew each other.
