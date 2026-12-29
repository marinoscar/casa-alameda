# Casa Alameda in Knecta

What you need to ask questions about Casa Alameda in Knecta.

| File | What it is |
|---|---|
| `business-context.md` | The words and rules of the company, for the generation context of a semantic model |
| `build-model.mjs` | Writes a ready-made semantic model: 64 datasets, 57 relationships and 15 metrics |
| `questions.yaml` | 43 business questions with the SQL that answers them. Many are relative to today |
| `import-queries.mjs` | Adds the questions to an ontology as verified queries |

Two datasets of the model are made from a query. `shop_sales_daily` and `profit_and_loss_monthly` each join an old and a new system, as a careful analyst would.

## 1. Load the data with a read-only login

```bash
createdb casa_alameda
psql -d casa_alameda -c "CREATE ROLE casa_reader LOGIN PASSWORD '<choose one>'"
node casa-alameda.mjs load --database casa_alameda --reader casa_reader
```

`casa_reader` can read the business and not `sample_meta`, which holds the answers. **Connect Knecta with this login**, never with the owner. The Docker setup makes it for you.

## 2. Create the connection

In Knecta, **Connections > New connection**: PostgreSQL, database `casa_alameda`, user `casa_reader`.

## 3. Get a semantic model: two ways

**Ready-made.** No LLM is used:

```bash
node knecta/build-model.mjs --out casa-alameda-model.json
```

Create a semantic model from this file and choose the connection. Use `--database <name>` when your database has another name.

**Let Knecta write it.** This tests Knecta itself and spends tokens. Choose the tables and paste `business-context.md` as the context. Leave out `customers_backup_20240518`, or keep it and see whether the model notices.

## 4. Create the ontology and add the questions

The questions use the two datasets made from a query, so they need the ready-made model. Knecta needs embeddings to save a verified query.

```bash
export KNECTA_URL=https://knecta.example.com KNECTA_PAT=pat_...
node knecta/import-queries.mjs --ontology <id> --dry-run
node knecta/import-queries.mjs --ontology <id>
```

## 5. Ask something hard

Without a look at [the answer key](../docs/ANSWER-KEY.md):

- Which shop had a bad autumn this year, and why?
- Did our advertising pay off this summer?
- Why did a coffee get bad reviews in August?
- Why did orders arrive late before Christmas?
- Are we more profitable than two years ago, and what changed?
