# ShopperIQ Audit

A free audit tool for online stores by Encircle Technologies. Enter a store's address and it visits a small sample of public pages, scores the store in five areas, shows the evidence, and suggests what to improve. Visitors can download a PDF or send an enquiry. No paid services or API keys are needed.

## Install

You need Node.js 22 or later.

```bash
npm install
```

```bash
cp .env.example .env
```

```bash
npm run setup
```

`setup` generates the database client, creates the SQLite database, and downloads Chromium (the browser the scanner uses).

## Run

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the app for development at http://localhost:3000 |
| `npm run build`, then `npm start` | Builds and runs the production version |
| `npm run share` | Starts the production version and prints a temporary public link |
| `npm run accuracy` | Compares results with hand-checked answers. See [accuracy/README.md](accuracy/README.md) |
| `npm test` | Runs the automated tests |
| `npm run typecheck`, `npm run lint` | Checks the code |
| `npm run db:studio` | Opens a local database viewer. **This is where you read leads** (`Lead` table) |

**To run an audit:** open the app, enter a public store address and select *Start Free Audit*. Most take one to two minutes. The report opens by itself and stays in *Scan history* for that browser.

For step-by-step commands, including sharing the app with a link, see [START-GUIDE.md](START-GUIDE.md).

## Settings

All settings are in `.env`, with notes in `.env.example`. Before going live, set:

- `APP_URL`: your public address. It is used in PDF links and for secure cookies.
- `BOT_NAME` and `BOT_INFO_URL`: how the scanner introduces itself to the stores it visits.
- `TRUST_PROXY=true`: only if your own proxy overwrites `X-Forwarded-For`. Until then, all visitors share one hourly limit.

Run `npm run build` again after changing `APP_URL` or `COMPANY_URL`, because the landing page is built in advance.

**Local AI (optional).** Install [Ollama](https://ollama.com), download a model, and set `OLLAMA_ENABLED=true` and `OLLAMA_MODEL`. It rewrites the summary and advice in plain language. If it is off, slow or unavailable, built-in wording is used.

## How scoring works

All weights and thresholds are in `src/config/scoring.ts`.

| Area | Share |
| --- | --- |
| Product Discovery | 20% |
| Product Recommendations | 25% |
| AI Shopping Assistant | 20% |
| Product Data Readiness | 20% |
| Personalization Opportunities | 15% |

Each of the 32 checks ends in one of three ways:

- **Detected**: confirmed on a page, with a score from 0 to 100.
- **Not Detected**: the right kind of page was opened in a real browser and nothing was found, or too few products met the standard.
- **Requires Access**: could not be verified. It has no score and does not affect the total. It lowers **coverage** instead, which is shown separately.

## Folder structure

```
prisma/                 Database schema and migrations
src/config/             Scoring weights, module text, service list
src/app/                Pages: landing, scan, report, details, contact, history
src/app/api/            Start audit, progress, PDF, leads
src/components/         Reusable interface parts
src/pdf/                PDF layout
src/lib/net/            SSRF protection, safe fetching, browser filter proxy
src/lib/scanner/        Browser control, crawl flow, platform and product extraction
src/lib/audit/          Checks, wording, store types, scoring engine, audit runner
src/lib/ai/             Ollama and built-in wording
tests/                  Security, scoring and extraction tests
```

## Safety

- Only public http(s) addresses on ports 80 and 443 are allowed. Every connection, including redirects and everything the browser loads, has its resolved IP address checked at the moment it connects, which also blocks DNS rebinding.
- robots.txt is followed for pages **and** for the background requests those pages make. Crawl delays are honoured.
- The scanner never adds to a cart, submits a search, logs in, or works around bot protection.
- Scan history is tied to an anonymous cookie. Anyone who has a report's full link can open it.

## Known limitations

- Detection uses known page patterns, tool names and **English** wording. Unusual designs and other languages will produce missed features, so review a report before sending it to a client.
- Shopify limits how many visits one internet connection can make. After many audits close together, results can be incomplete or refused for a while.
- Stores with strong bot protection refuse the scan. The app says so and stops.
- Results come from a small sample, seen as a first-time visitor from the server's location.
- Suggestions in a filled cart always show as Requires Access, because nothing is added to carts.
- Stores in a subfolder (`site.com/shop`) are scanned from the site's homepage.
- The PDF prints Latin letters, ₹ and Hindi. Other scripts, such as Arabic or Chinese, print as "?".
- Local AI text is checked for invented numbers and sales promises, but a small model can still phrase things loosely.
- Audits run inside the app's own process. A restart interrupts them, and the app is designed for one server. It suits a VPS or container with a persistent disk, not serverless hosting.
- Leads are stored but not emailed, and there is no admin login.

## Ideas for later

1. Email alerts or a CRM connection for new leads, with a private admin page.
2. PostgreSQL and a job queue, to run on several servers.
3. Wording patterns for other languages.
4. Repeat audits that show progress over time.
5. An owner-approved deep scan through the Shopify or WooCommerce API, to settle the Requires Access checks.
6. A data retention rule for leads and old reports.
