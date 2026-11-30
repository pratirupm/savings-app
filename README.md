# Bachat

**Live:** https://pratirupm.github.io/savings-app/

A private, local-first monthly money tracker. Save first, then spend what is left.

- **IndexedDB** for local storage, with JSON backup/import and CSV export
- Monthly plan with needs / wants / savings split
- Safe-to-spend reserves savings and upcoming scheduled bills
- Manual “Recurring” templates; nothing ever posts automatically
- Savings goals with opening balances and tagged contributions
- Installable, offline PWA
- No account, server, analytics, or third-party requests

## Stack

React 19 + TypeScript + Vite + Tailwind v4 + shadcn/ui, Zustand, Zod, idb, vite-plugin-pwa. Tests with Vitest. Deployed to GitHub Pages.

## Local development

Requires Node 24+.

```bash
npm install
npm run dev
```

## Checks

```bash
npm test
npm run typecheck
npm run build
npm run test:e2e   # requires Playwright Chromium; run against a production preview
```

## End-to-end smoke tests

```bash
npm run build
npm run test:e2e
```

## Production preview

```bash
npm run build
npm run preview
```

Service workers only run in a production build. To test the GitHub Pages subpath locally:

```bash
VITE_BASE_PATH=/savings-app/ npm run build
npm run preview
# open http://localhost:4173/savings-app/
```

## Backups

Data lives in this browser’s IndexedDB. It is not encrypted and can be evicted by the browser. Download a JSON backup from Settings regularly. Snapshots are browser-only recovery aids, not backups.

## Deployment

The GitHub Actions workflow builds and deploys `dist` to Pages. The Pages source must be set to **GitHub Actions** once in the repository settings.

`VITE_BASE_PATH` is derived from `actions/configure-pages`; it is not hardcoded, so project sites, user sites, and custom domains work.

## Known limitations

- Dark-only in v1.
- Recurring items are reviewed manually; nothing posts automatically.
- Import replaces all data (with a pre-import snapshot); there is no merge mode yet.
- Receipt attachments are deferred to v1.1. The IndexedDB schema and backup version are ready for them.
- GitHub Pages cannot send custom HTTP headers. A meta CSP is injected, but clickjacking protection via `frame-ancestors` is not enforceable from a meta tag.
- Project Pages share the `github.io` origin with other sites on the same account; accepted for this personal deployment.

## Scope

v1 intentionally does not include receipt attachments, auto-posting, merge import, light theme, bank sync, multiple accounts, card transfers, or CSV import. The IndexedDB schema and backup version leave room for receipt attachments later.
