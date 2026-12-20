# Universal Analytics Engine 1.0 — release checkpoint

Date: 2026-12-20. RKN website integration, with no new dependency or database migration.

## Baseline audit

- Daavah: `src/app/page-analytics.tsx` has two distinct layers: optional UUID-based browser/session events and a separate allowlisted `/api/public-totals` path that sends no visitor ID or cookie. The latter counts view/click/active actions, coarse referral category and device family before explicit acceptance unless declined, blocked by browser signals or disabled by configuration. The actual production feature flag, operational log handling and jurisdiction-specific basis are not verified by source inspection alone. Marketing tags are separately gated by affirmative consent.
- RKN website: `assets/customer-analytics.js` collects optional consented visits, views, taps and active seconds. Six public route tokens; no forms, arbitrary selectors or raw URLs. `api/visitor-event.js` calls the existing restricted PostgreSQL RPC. Existing admin `/api/visitors` calls superAdmin() and returns aggregate reporting; no raw IDs in the response. The existing retention function is not scheduled. Actual production database/runtime grants and scheduled retention require environment verification.
- Other repositories: Suplaykart-web has no purpose-specific website analytics files found in tree review; Elegus has local analytics utilities; Hajihaz has a portfolio analytics consent policy and browser tests. Do not append duplicate collectors or infer production status from a file name.

## Reusable adapter contract

Use `createEventPolicy({pages, targets, maxBytes})` on the first-party endpoint. Supply fixed per-project tokens; configure an existing project's isolated store/RPC (never share the RKN database or visitor IDs). The endpoint accepts only a consented, known-schema visit/view/tap/active_time record. It rejects unexpected fields, invalid IDs, raw route/target values, credential-bearing requests, browser privacy signals and cross-site requests. The per-instance burst guard is best effort; retain store-side guardrails and monitor abuse. For non-Node runtimes port this contract and its tests, not RKN's endpoint or session identifiers.

The RKN browser adapter uses first-party storage only after an explicit Allow analytics choice, except for the consent preference itself. No tracking occurs before opt-in, after withdrawal, or while the browser signals GPC/DNT. Re-check stored preference before every dispatch; remove browser IDs upon decline; do not attach cookies or referrers. No automatic consent popup; the visible privacy control opens an optional choice panel. Closing the panel does not imply consent.

## Rollout gates

1. Keep project-specific privacy notices and existing admin access boundaries intact. Review each actual public page, native app screen, and account surface independently.
2. Accurately label reports as consented activity; a browser UUID is not a person or an anonymous identity. Authorize any analytics data access per project and retain only what is needed.
3. Anonymous measurement outside opt-in is disabled by default for new deployments. Enable only after documented legal/policy basis and tests for all served jurisdictions, transparent notice and objection/withdrawal, no persistent identity, no raw URL/query or external sharing, minimized infrastructure logs, and a reviewed retention plan. Do not call product measurement strictly necessary merely because it is useful.
4. Essential service metrics (e.g. verified order completion, error counts) should be aggregated from existing authorized backend operational records with no new browser tracking. Report them separately from visitor analytics. No marketing tags before their applicable consent.
5. No cross-project visitor stitching, fingerprints, session replay, form or chat contents, private invitation identifiers, credentials, payment data or sensitive routes.
6. Before a release: complete unit, renderer, real browser (desktop/mobile), privacy signal, withdrawal, server boundary, admin auth/isolation and production smoke checks. Preserve existing SEO/canonical redirects, data, and user authentication. No new paid service.

## Checkpoint

RKN core and website adapter are implemented on a dedicated branch. Local Node test suite: 13 passing, including prior regression cases and new fail-closed behavior. Headless desktop Chrome and mobile WebKit navigation/withdrawal cases passed on the Mac. The expanded real-browser tap-category regression must be rerun before merge. Production, database status, cross-project adapters, and final acceptance are not yet verified. Do not merge or advertise this as deployed before the release gate passes.
