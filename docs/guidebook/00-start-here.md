# Guidebook: start here

## What this is

The site (name lives only in `site.config.yaml`) is a free, nightly-updated dashboard of the
Icelandic economy built from official open data, inspired by econvitals.org. The repo layout,
hard rules and commands are in `AGENTS.md`; read it first.

## Where we are

Phases: 0 foundations → 1 data spine + home → 2 topic pages → 3 briefings + newsletter →
4 originals and tools → 5 go public.

- **Phase 0 is done**: repo layout, registry schema, three seed series (headline CPI, CPI less
  housing, policy rate), PxWeb + Central Bank XML clients, nightly harvest workflow, CI, Pages deploy.
- **Phase 1 (current)**: pin exact PxWeb leaf tables/codes and XML series IDs, add the remaining
  core series (national accounts, labour force survey, wages, retail, housing, FX, yields,
  fiscal, external), fill the release calendars. Tracked in `registry/backlog.yaml`.

## Conventions

- Series CSVs are tidy: `date, period, value` (period is the raw publisher code, e.g.
  `2026M10`; date is the period start in ISO).
- `data/status.json` is the health page: ok / stale per series, never deleted.
- Iceland is UTC year-round; the nightly harvest runs 05:17 UTC, after the morning releases.
- UI language is Icelandic first (`site.language: is`), English secondary; titles in series
  yaml carry both.
- Inflation reference line on charts: the Seðlabanki target from `site.config.yaml`
  (`conventions.inflation_target`, 2.5% CPI yoy).

## Runbook

- Nightly: `harvest.yml` → `python -m pipelines.run --fetch auto` → commit `data/` → `deploy.yml`.
- Manually: `make update SOURCE=<id>`; `make check` before any PR.
- Broken source: the run marks the series stale; file a `scraper-broken` issue; never edit
  `data/series/` by hand to "fix" it.
- New series: `registry/series/_template.yaml` + provider `fetch(spec)` + offline test +
  `verified_against` before it goes live.

## Harvest checks

- Each series ID must match its YAML filename. A mismatch stops the run before fetching.
- GET requests and read-only PxWeb POST queries use a six-hour cache keyed by method,
  URL and parameters. HTTP 429 triggers one retry after the specified delay in seconds
  (default 10). The client skips the retry for delays over 60 seconds or nonnumeric headers.
- Each replacement CSV must include every previously published period. Revisions are allowed.
  Invalid Central Bank dates and nonnumeric CPI observations fail validation.
- The home page links only to series with published rows. A failed update keeps the previous
  table visible with a warning. The reporting script comments on open issues for stale series
  and closes them on recovery.
- Scheduled jobs use the workflow on the default branch and check out code from main.
  Keep harvest.yml in sync on both branches while they differ. A failed series fails the run,
  but reporting, committing valid updates and dispatching deploy after a push still run.
  Dispatch requires Actions write permission.

## Deployment

Cloudflare Pages uses the two repository secrets listed in deploy.yml. GitHub Pages is
optional and independent. To enable it, choose Settings → Pages → Build and deployment →
Source → GitHub Actions. Building directly from the branch runs Jekyll on Astro templates
and fails. The workflow reads the Pages URL, builds Astro with its path prefix, and uploads
only site/dist. Test locally with PAGES_URL=https://example.org/project/ make build.

## Dashboard and source series

The home page groups twelve Icelandic indicators. Each badge subtracts the earlier
rate from the latest rate before rounding to percentage points. The compact % suffix on the home page denotes this difference, as explained in the legend and tooltip. For annual
growth rates this shows the change in growth. For example, growth rising from 2%
to 3% gives +1 percentage point. Green means higher, red means lower and a rounded
zero is neutral. These colors indicate direction only.

- **Milli ára (Y/Y)** defaults to the same month, quarter or calendar date one year earlier.
- **Frá áramótum (YTD)** compares with December, Q4 or December 31 of the previous
  year, relative to each series' latest observation.
- A missing comparison gives a dash. For daily policy rates use the last rate in
  effect on or before the cutoff, including over holidays and weekends.

The inflation pace tables select shared raw index periods. Each horizon needs its
own exact lag, so shorter comparisons can appear before a full year is available.
The build clears generated CSVs before copying eligible downloads to avoid keeping
files after download permissions change.

The four question comparisons use the current
and preceding observations and appear only for healthy series with matching periods.
The three-year thumbnail charts use individual scales. The interactive comparison
uses one percentage axis, dates each period at its start and draws policy rates as steps.

- THJ01601 supplies year-on-year volume changes for GDP, consumption, fixed investment,
  exports and imports. Use measure 2 directly. Verify against the ratio of measure 1
  to the same quarter one year earlier.
- VIN00002 supplies seasonally adjusted unemployment and participation rates for the
  total population group. LAU04000 and LAU04800 supply wage and real wage indices.
- The site builder retains raw data and adds annual percentage changes for monthly
  indices marked yoy. Match the exact calendar month a year earlier. Do not substitute
  a different month for missing data. CSV links refer to original series and require
  permission in the registry. Run make build before checking the site.

## Calendar, peers, public finances and analysis

- The nightly job also runs the release calendar. Refresh alone with
  `make update SOURCE=calendar`. The official Hagstofa table supplies tentative and
  confirmed dates. A missing or expired table fails the refresh, retains the last
  snapshot and marks release_calendar stale. The MPC dates in
  registry/calendar/sedlabanki.yaml are a manually checked annual schedule. Recheck
  after announcements and add the next year when the bank publishes it.
- Eurostat supplies annual Nordic and EU series from 2010 where available. For each
  measure, compare only years with values for all six areas. Select the current HICP
  classification (ECOICOP 2), total population aged 15–74 for unemployment, and real
  GDP growth from chain-linked volumes. Preserve the flag column and leave gaps.
- The fiscal page separates central and general government. Annual percentages of GDP
  come from THJ05211 and THJ05111. Quarterly central government balance is from
  THJ05811 and is compared with the same quarter a year earlier.
- Central Bank FLV par yields use indexed and nominal ten-year columns. Preserve
  missing tenors and show no CSV download while redistribution is unverified.
  The change in the spread equals nominal minus real yield changes from the last
  shared trading day of the previous year. The question changes with the direction
  of the move. Inflation uses three-month compounded annual growth and the target
  in site.config.yaml. Do not infer an output gap from demand growth alone.

## Topic pages and tools

- The four overview pages use the same registry as the detail pages. Grouped
  PxWeb calls share an identical cached POST. Check batch membership and filter
  by the returned dimension code before validating each individual time series.
- Growth uses non-seasonally adjusted volume changes (THJ01601 measure 2).
  Contributions (measure 8) are percentage points and have their own chart
  selection. Report the gap between headline GDP and the six contributions as
  a residual. Historical differences may be larger than rounding.
- Price and wage tables match exact calendar lags. Annualize an n-month index
  ratio by raising it to 12/n. Do not infer missing months or annualize a
  series that is already a rate. The home plot uses quarterly GDP and the
  arithmetic mean of the three monthly year-on-year CPI rates for that quarter.
  Four labeled regions split at zero growth and the configured inflation target.
  The orange dot marks the selected quarter. Optional blue dots show up to seven
  prior observations. Labels identify quarters (3F means Q3). Selecting a label
  or dot changes the end of the window. The optional dotted trail only connects
  consecutive quarters. Both views use the same scale.
- The contraction explorer groups consecutive quarters with strictly negative
  GDP growth year over year. Missing quarters break runs. This descriptive rule
  does not date recessions. Both panels scale bars to the largest contraction
  across all runs. Inflation uses the same three-month average as the home plot.
- FLV par yields use the 3, 5 and 10 year columns. Use only dates in both
  nominal and indexed series within the chosen window. CSV export remains off.
  The purchasing power calculator uses headline CPI. The trend tool extends
  geometric growth between two observations and does not produce a forecast.
- Each chart supports a shareable URL and local PNG export. Run make check,
  node --test site/tests/*.test.mjs and make build before publishing.
