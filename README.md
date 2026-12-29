<p align="center">
  <img src="brand/banner.svg" alt="Casa Alameda: a fictional coffee company with realistic data that always runs up to today." width="100%">
</p>

Casa Alameda is an invented US chain of Costa Rican coffee shops, built as a realistic PostgreSQL data set. It covers a whole company, from the farm that grows the coffee to the ledger that records the sale. Use it for demos, analytics, data modelling and testing questions that cross business areas.

- **Four years of history** that grows every day: January 2023 to now.
- **63 tables in nine business domains**, with 9.9 million shop tickets in the full edition.
- **Figures that add up**, from the ticket to the ledger.
- **The flaws of a real company**: two register systems, an ERP that came late, codes that do not match.
- **Things that go wrong**, with a cause in one domain and effects in others, for "why" questions.

## Start

You need Node 22 or later and the PostgreSQL client (`psql`). The commands below need no packages.

```bash
createdb casa_alameda
node casa-alameda.mjs load    --database casa_alameda   # small edition, less than a minute
node casa-alameda.mjs refresh --database casa_alameda   # run it every day
node casa-alameda.mjs check   --database casa_alameda   # is it current, and does it add up?
```

`psql` settings such as `PGHOST`, `PGUSER` and `PGPASSWORD` work as usual. `node casa-alameda.mjs help` lists all commands.

| Edition | Shops | Shop tickets | Size | Load |
|---|---|---|---|---|
| `small` (default) | 6 | 3.2 million | 1.2 GB | about 40 seconds |
| `full` | 21, of which 20 are open | 9.9 million | 3.7 GB | about 2 minutes |

Times are from a machine with 4 cores. Add `--edition full` to `load`; `refresh` keeps the edition.

### With Docker

```bash
cp .env.example .env      # set the two passwords
docker compose up -d
```

This starts PostgreSQL on port 5440, loads the data and refreshes them every night. The login `casa_reader` can only read, and does not see the answer key.

### Without Docker

Run the refresh every night with cron:

```
15 2 * * * cd /path/to/casa-alameda && PGDATABASE=casa_alameda node casa-alameda.mjs refresh
```

## Coming next: one tool in your terminal

> **Not built yet.** These are pictures of the approved mock. [Issue #1](https://github.com/marinoscar/casa-alameda/issues/1) has all screens and the plan. Until then, use the commands above.

One line will install it, and `casa-alameda` will open this menu:

<p align="center"><img src="docs/mocks/cli/menu.png" alt="The menu in the terminal: the painted wheel, the connected server and six entries" width="720"></p>

- **Deploy** to any PostgreSQL server you can reach, into a database with the name you choose. A name that is taken is refused, and other databases are never touched.
- **Doctor** says what is missing on your laptop or the server, and how to fix it.
- **Refresh** to today, by hand or every day. If your laptop was off for two weeks, the next refresh adds all fourteen days.
- **Back up and restore**, **update** and **remove**.
- Every screen has a command that does the same, for scripts.

| Deploy | Doctor |
|---|---|
| <img src="docs/mocks/cli/deploy-working.png" alt="A deploy at work: five steps and a progress bar"> | <img src="docs/mocks/cli/doctor.png" alt="Doctor with the checks of the laptop and the server"> |
| **Refresh** | **Update** |
| <img src="docs/mocks/cli/refresh.png" alt="A refresh that added twelve days"> | <img src="docs/mocks/cli/update.png" alt="An update that offers to rebuild the databases"> |

## How it stays current

Dates are never moved. Every day is simulated on its real date, with its weekday, weather and holidays, so a refresh only adds what happened since, and changes what was still open, such as a parcel on its way. **Refreshed data are the same as data loaded today**, row by row; a test checks it.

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

| Domain | What it holds |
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

## Not a perfect database

A real company does not have one. The tables look like copies from the tools that Casa Alameda used as it grew: [how the systems got this way](docs/HISTORY.md). Codes differ between systems, few foreign keys are declared, some records are there twice, and units change. Every flaw is on purpose and listed in the answer key, with the right way around it.

## Documentation

- [Data dictionary](docs/DATA-DICTIONARY.md): every table and column
- [History of the systems](docs/HISTORY.md): why the tables look like this
- [Baseline](docs/BASELINE.md): what the figures are based on, and what is assumed
- [Casa Alameda in Knecta](knecta/README.md): business context, semantic model and 43 questions with SQL
- [Answer key](docs/ANSWER-KEY.md): **spoilers.** What went wrong, and every flaw in the data

## Install the command

On Linux and macOS, with Node 22 or later. On Windows, use WSL.

```bash
curl -fsSL https://raw.githubusercontent.com/marinoscar/casa-alameda/main/install.sh | bash
casa-alameda
```

It goes into `~/.casa-alameda/app`, with a command in `~/.local/bin`, and needs no `sudo`. Run the first line again to update. Variables go before `bash`: `INSTALL_REF=<branch, tag or commit>` picks a version, and `INSTALL_UNINSTALL=1` removes the tool and keeps your servers and databases.

### Deploy a database

```bash
casa-alameda server add demo --host db.example.com --user casa_admin --save-password
casa-alameda deploy --database casa_alameda --edition small
casa-alameda doctor
```

Or choose **Deploy a new database** in the menu. You pick the name. The tool creates the database and a login that can only read, `<name>_reader`, loads the data and runs the checks. It needs PostgreSQL 13 or later and a user that may create databases and logins.

- **It never changes a database that is not Casa Alameda.** A name that is taken is refused.
- **All or nothing:** when something fails or you press ctrl-c, what the run made is removed again.
- The password of the login is shown once. In a script, set it in `CASA_READER_PASSWORD` and add `--yes`.
- A server that only takes local connections: add `--ssh user@host`. The tool then uses `ssh` with your own keys.
- `doctor` looks at your computer, the server and every Casa Alameda database on it, and names the fix for each problem.

### Keep it current

```bash
casa-alameda list                                          # what you have, and how old it is
casa-alameda refresh --all                                 # or --database <name>
casa-alameda schedule --database casa_alameda --daily 07:30
```

A schedule uses launchd on macOS, and systemd or cron on Linux. The time is that of your computer, and the password of the server must be saved. If the computer was off, the refresh happens when it is on again, except with cron. It does not matter how many days were missed: one refresh adds them all. When a scheduled refresh fails, the menu and `doctor` say so.

Your computer is often off? `schedule --database <name> --docker` prints the steps for a small container that refreshes every night, on a machine that is always on.

### Back up and restore

```bash
casa-alameda backup --database casa_alameda                       # into ~/casa-alameda/backups
casa-alameda restore <file> --database casa_alameda_restored      # always a new database
```

You can always rebuild the same data, so a backup is for what you changed yourself. The small edition gives a file of about 110 MB in 20 seconds. A file that was not written to its end never gets the name of a backup, and `pg_dump` must be at least as new as the server.

### Update, rebuild and remove

```bash
casa-alameda update                                # the newest version of the tool
casa-alameda rebuild --all                         # only when a new version changed the history
casa-alameda remove --database casa_alameda_old    # asks for the name first
```

Most updates change only the tool. When one changes the history of the company, your databases work as before but need a rebuild before the next refresh; the tool says so. A rebuild makes a new database beside the old one, checks it and swaps the names, with the same login and password. The old one is kept as `<name>_old`, with everything you changed yourself. If someone is connected, nothing is swapped, unless you add `--disconnect`.

## Use it from a program

```js
import { load, refresh, check, status } from 'casa-alameda';

const connection = { host: 'localhost', user: 'postgres', password: process.env.DB_PASSWORD, database: 'casa_alameda' };
await refresh(connection, { onProgress: ({ step, done, total }) => console.log(step, done, total) });
```

What a connection leaves out comes from the `PG*` variables. Every function takes a `signal` to stop it, and a stopped load or refresh changes nothing. The options are described in `lib/api.mjs`. The package is not on npm yet: install it from GitHub, with `npm install github:marinoscar/casa-alameda`.

## Development

Every change starts with an issue: see [AGENTS.md](AGENTS.md).

```bash
npm ci                            # the terminal UI uses Ink; the simulator uses no package
npm test                          # quick tests
CASA_TEST_DATABASE=1 npm test     # also loads databases of its own and compares them; about two minutes
node docs/build.mjs               # after a change to the tables, incidents or flaws
```

The data come from a seed: the same seed and moment always give the same rows. A change to the simulator changes the past, so raise `KIT_VERSION` in `lib/simulate.mjs`. `refresh` then asks for a new load.

## Brand

The logo is the painted wheel of the Costa Rican oxcart, which carried coffee to port. Its nine petals are the nine domains. Files, colors and rules are in [`brand/`](brand/README.md).

## License

[MIT](LICENSE)
