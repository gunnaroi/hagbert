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

The home page groups twelve Icelandic indicators. The four comparisons use the current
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
