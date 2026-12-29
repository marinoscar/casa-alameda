<p align="center">
  <img src="brand/banner.svg" alt="Casa Alameda: a fictional coffee company with realistic data that always runs up to today." width="100%">
</p>

Casa Alameda is an invented US chain of Costa Rican coffee shops, built as a realistic PostgreSQL data set. It covers a whole company, from the farm that grows the coffee to the ledger that records the sale. Use it for demos, analytics, data modelling and testing questions that cross business areas.

> **Status: in progress.** This repository holds the brand and the design of the company so far. The data and the tools below are not here yet.

## The company

| | |
|---|---|
| **Name** | Casa Alameda Coffee Company |
| **Home** | Austin, Texas. Founded in 2015 |
| **Shops** | 21 opened across the US, 20 open today: Austin, Miami, New York, Chicago, Los Angeles and more |
| **Online shop** | Coffee bags, merchandise and coffee subscriptions, shipped across the US |
| **Roasteries** | Houston and Newark |
| **Coffee** | Bought from 13 farms in five regions of Costa Rica |
| **Loyalty program** | Alameda Rewards, with three tiers: Sprout, Bloom and Harvest |

An *alameda* is a walk lined with trees. The company, its people and its figures are invented. Only the names of places are real.

## Nine data domains

A domain is a business area with one owner and its own decisions.

![The nine data domains around the painted wheel: customer, marketing, sales, product, coffee, supply, operations, people and finance.](brand/domains.svg)

| Domain | What it will hold |
|---|---|
| `customer` | Customers, loyalty tiers and points, ratings, support tickets, surveys |
| `marketing` | Channels, campaigns, daily spend, promotions, site traffic |
| `sales` | Shop tickets, online orders, subscriptions, refunds |
| `product` | Menu, coffee bags, merchandise, prices, recipes |
| `coffee` | Farms, lots, ocean shipments, roast batches, quality scores |
| `supply` | Suppliers, purchase orders, stock, parcels, carriers |
| `operations` | Shops, shifts, equipment, breakdowns |
| `people` | Employees, jobs, pay, absences, turnover |
| `finance` | Ledger, budgets, exchange rates |

A small `shared` schema holds the calendar and the regions.

## What the data set is designed to do

- **Stay current.** Data runs up to the moment of the last refresh. Each day is simulated on its real date, so weekdays, holidays and seasons are right, and a refresh leaves closed days as they were.
- **Add up.** The ledger matches sales, stock and payroll.
- **Connect.** A one-star review leads to the order, the roast batch, the coffee lot and the farm.
- **Raise real questions.** Things go wrong every year, with a cause in one domain and effects in others. The answers are kept apart from the business data.
- **Look like real systems.** Each table names the system it would come from, such as the CRM, the ERP or the point of sale.

The target is three years of history and about 1.5 million shop tickets.

## Roadmap

- [x] Company, domains and brand
- [ ] Tables of the nine domains
- [ ] Simulator that writes the data day by day
- [ ] Commands to load, refresh and check the data
- [ ] Daily refresh with Docker
- [ ] Automated tests

## Brand

The logo is the painted wheel of the Costa Rican oxcart, which carried coffee to port. Its nine petals are the nine domains. Files, colors and rules are in [`brand/`](brand/README.md).

## License

[MIT](LICENSE)
