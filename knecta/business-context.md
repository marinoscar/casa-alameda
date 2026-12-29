# Casa Alameda Coffee Company: business context

Casa Alameda is a US chain of Costa Rican coffee shops, founded in Austin in 2015. It sells drinks, food and coffee bags in its shops, and coffee, merchandise and subscriptions online. It buys green coffee from farms in five regions of Costa Rica, ships it to Houston and Newark, and roasts it in its own roasteries there.

## Words we use

- **Net sales**: after discounts and rewards, without sales tax, tips and shipping. When people say "sales" or "revenue", they mean this.
- **Ticket**: one completed purchase in a shop. Voided and refunded tickets do not count.
- **Channel**: in the shop, ordered ahead in the app, or by a delivery app.
- **Member**: a customer in Alameda Rewards. Tiers from low to high: Sprout, Bloom, Harvest.
- **Same-store sales**: only shops that were open in both whole periods.
- **Wait**: from the order until the drink is ready. The goal is four minutes.
- **Green coffee**: raw beans. **Yield**: roasted weight divided by green weight, usually about 84.5%.
- **Cupping score**: quality from 0 to 100. From 80 it is specialty coffee.
- **HOU and EWR**: the roasteries in Houston and Newark. They also supply the shops and ship online orders.
- **Fiscal year**: the coffee year in the calendar table, October to September. Budgets and the books use the calendar year.

## Where the figures are

- Shop sales are in the old registers until each shop moved to the new point of sale between March and May 2024, and in `tickets` since then. `shop_sales_daily` puts both together: use it for sales over time.
- The books are in `gl_history` for 2023 and 2024 and in the ERP journal since January 2025. `profit_and_loss_monthly` puts both together.
- Tickets are in cents. Everything else is in dollars.
- Location 99 is a training register. Emails at casaalameda.example in the customer table are tests.
- The CRM can have two records for one person. The online shop knows people by email only.
- `platform_conversions` in the ad reports is what the platforms claim. Real orders are in `web_orders`, by `utm_campaign`.
- Coffee contracts are in pounds until 2024 and in kilograms since.
