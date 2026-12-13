# Bookstore Codebase Analysis

**Audit date:** December 13, 2026  
**Scope:** Current workspace source, tests, SQL migrations, GitHub Actions workflows, deployment configuration, and the production-verification evidence recorded in `README.md`. This is a static engineering assessment plus the local lint/build/test evidence stated below; it is not a penetration test, WCAG conformance audit, load test, or certification of every production integration.

## Executive Assessment

The repository is a feature-rich Next.js bookstore prototype with a coherent server-first application shape. It includes a real catalog and account experience, authenticated cart and wishlist operations, a Stripe PaymentIntent checkout, webhook-driven order state transitions, database-enforced discount reservations, and a daily production reconciliation job. Its most important strengths are the use of server-owned checkout data, action-level identity checks, PostgreSQL transaction/RLS boundaries, idempotent webhook processing, broad component/domain tests, and CI workflows that now exercise lint, build, migrations, and local-database integrations.

The application is not yet a low-risk general-purpose retail service. Commerce crosses the Supabase/PostgreSQL and Stripe transaction boundary and still depends on daily reconciliation for selected failures. Reconciliation is bounded to 50 records per category per run and Vercel does not retry failed Cron invocations. There is no configured automated alerting, browser end-to-end suite, comprehensive accessibility audit, or full production operational runbook. The checked-in CSP still permits `'unsafe-inline'` and `'unsafe-eval'`; rate limiting and audit metadata trust Vercel's `x-real-ip`; and the generic security-audit logger uses best-effort asynchronous delivery rather than the development console's durable outbox.

### Executive priorities

1. **Operational resilience:** Add an actionable alert path for reconciliation failures and measure backlog/oldest-record age. Consider shorter reconciliation intervals or a queue/event-driven recovery path if order volume grows.
2. **Security hardening:** Evaluate a nonce/hash CSP compatible with Next.js, MUI, hCaptcha, and Stripe; keep service-role client imports server-only; runtime-validate RPC and third-party payloads; and document/monitor the trusted proxy assumption.
3. **Customer-flow confidence:** Add browser-level checkout/auth/privacy tests against isolated test services and define a repeatable test-mode webhook runbook. Do not treat unit mocks as proof of production delivery.
4. **Accessibility and performance:** Complete keyboard/screen-reader review, add automated accessibility checks on representative flows, and refresh comparable Lighthouse measurements.
5. **Maintainability:** Reduce casts around generated Supabase/RPC types and make retries, audit-delivery guarantees, and cross-system recovery states explicit.

## 1. Architecture and Features

### Current design

The application uses the Next.js App Router and React Server Components for route-level reads, with client components for interactive behavior. `app/` owns route composition and API handlers; `components/` contains reusable interface elements; `data/` contains schemas, actions, services, repositories, and mappers; `providers/` and `hooks/` own browser state and interaction behavior; `utils/` centralizes database clients, error handling, rate limiting, network metadata, security logging, and seed operations.

The root layout composes a shared shell through `components/layout/RootLayoutContent.tsx` and `components/layout/SessionProviderWrapper.tsx`. `providers/Providers.tsx` installs filtering, sorting, user, cart, consent, notification, and analytics providers. The app supports catalog discovery, filtering/search, book detail and related books, reviews, Supabase email/password auth, profile/onboarding/privacy controls, cart, wishlists and bearer-link sharing, order history/cancellation, and checkout.

Checkout is comparatively well separated. `data/checkout/CheckoutAction.ts` is the action boundary; `data/checkout/services/CheckoutService.ts` and `CheckoutServiceUtils.ts` orchestrate server-side reads and payment/order recovery; repository modules own Supabase access; `CheckoutStripeServer.ts` owns Stripe server operations; `/api/webhooks/stripe` verifies Stripe signatures and invokes `handle_stripe_webhook_transaction`; and `/api/cron/reconcile` recovers stale orders and unmatched webhook events. Database migrations provide transactional order/payment changes and discount reservation logic.

### Strengths

- Server components load important route data without making every route a client-rendered application.
- Checkout derives its items from the authenticated user's persisted cart, reloads current book prices/stock on the server, and uses a database RPC for order creation. Client-supplied prices are not authoritative.
- Stripe's signature-verified webhook and database RPC separate external event verification from atomic order-state updates. Event IDs support idempotency/replay, and migrations address retryable payment failures, duplicate sales-count updates, unmatched events, and discount limits.
- The data layer has recognizable action/service/repository/mapper boundaries. Zod schemas are used at multiple mutation boundaries.
- SQL migrations are checked in and CI starts local Supabase and resets the database to prove they apply cleanly.
- Development seed/reset tools are restricted to development mode, validate an exact configured Supabase origin for destructive operations, and have dedicated integration coverage.
- `README.md` documents the completed deployment-readiness work, including production migration/RLS checks and a confirmed unattended Cron invocation.

### Bottlenecks and recommendations

- The architectural layers are conventions rather than enforced module boundaries. Some service/helper modules combine orchestration, querying, and recovery; checkout helper size is the clearest example. Keep extraction behavior-driven and avoid splitting already coherent flows merely for symmetry.
- `database.types.ts` provides compile-time schemas but does not validate JSON returned by RPCs or third-party services. Several call sites cast through `unknown`, including checkout/order RPCs and route-loaded relational results. Define typed RPC result contracts and parse data at untrusted boundaries.
- The root HTML metadata in `app/layout.tsx` remains generic (`Next.js` / `Generated by Next.js`), which is inconsistent with the application branding and weakens document metadata/SEO.
- The checked-in `next.config.ts` permits remote images only from `placehold.co`. Confirm that this exactly matches real catalog image hosting; otherwise images may bypass optimization or fail to load when switched to `next/image`.
- Public and account routes mix server-rendered information with client interactivity as intended, but current data-cache/revalidation policy and query budgets are not documented. Record cache policy explicitly before introducing caching for user-specific data.
- The project is a monolithic web application; no explicit boundary exists for admin operations, background work, or service-level independent scaling. This is acceptable at current scope, but operational load should determine if extraction is warranted.

## 2. State Management and Server Actions

### Data flow

Route-level server reads pass initial account/cart data through `SessionProviderWrapper` into `providers/Providers.tsx`. Browser providers hold interactive state. User and cart state use reducers (`providers/user/UserReducer.ts`, `providers/cart/CartReducer.ts`) and separate state/action contexts to limit consumer updates. Supabase Realtime listeners refresh state after database changes. UI mutations call `'use server'` actions in `data/`; actions generally authenticate, validate, rate-limit, call domain services/repositories, and revalidate affected paths.

The route proxy in `proxy.ts` uses `utils/db/middleware.ts` to refresh Supabase session cookies and redirect unauthenticated requests on selected account/checkout paths. It is not the authorization boundary: exported server actions and data queries must continue to verify the current user and row ownership independently.

### Strengths

- Authenticated initial state is server-seeded, reducing client hydration flashes.
- Reducer-based transitions make cart/user state changes inspectable and testable.
- Separate state and action contexts can avoid broad component subscriptions.
- Server actions usually validate inputs and resolve the actor from Supabase auth rather than trusting a client-supplied identity. Examples include `data/orders/OrderCancelAction.ts`, `data/books/reviews/ReviewAction.ts`, `data/user/profile/PrivacySettingsAction.ts`, and `data/user/wishlist/sharing/WishlistShareAction.ts`.
- Rate-limit checks can apply both IP and authenticated-user identifiers, and use fail-closed behavior for sensitive mutations.
- Checkout has a purpose-built recovery path for an ambiguous database result after PaymentIntent creation.

### Findings and recommendations

- Realtime updates and optimistic/client reducer changes can race with server revalidation or with one another. Add explicit event coalescing and stale-response protection if production traffic shows duplicate reads or visual regressions.
- Provider composition is broad and global. Keep feature state scoped when possible; avoid expanding the root provider tree for unrelated features.
- `utils/network/retry.ts` retries by matching a few substrings in error messages, uses deterministic exponential delays without jitter, and does not classify HTTP status/operation idempotency. Replace this with a small explicit retry policy for known transient, safe-to-repeat operations; do not retry mutations without a database/Stripe idempotency guarantee.
- The `proxy.ts` matcher protects only a subset of private routes. This is acceptable only because pages/actions perform their own authorization. Keep authorization checks adjacent to each privileged operation and test direct Server Action invocation, not only page redirects.
- Some mutation actions return sanitized error strings to clients, while others log and return generic errors. Standardize a typed result/error model that preserves request-safe client messages and useful structured server diagnostics without exposing database internals.
- Consent persistence in `providers/ConsentProvider.tsx` updates local browser state and issues a background Server Action whose rejection is ignored. This avoids disrupting the UI, but makes synchronization failures invisible. Make the cookie the explicit local source of truth and expose/log remote preference persistence failure if account synchronization is required.

## 3. Utility and Reusability

### Existing practices

- `utils/db/safeSupabaseQuery.ts` converts Supabase query errors and thrown failures into a discriminated result and sanitizes messages.
- `utils/network/rateLimiter.ts` builds lazy Upstash-backed sliding-window limiters, hashes identifiers before sending them to Redis, and supports multiple identifiers.
- `utils/network/getAppClientIp.ts` accepts only a syntactically valid `x-real-ip` value; application rate-limited paths fail in production if it is absent.
- `utils/security/securityAuditLogger.ts` redacts sensitive metadata keys and records IP/user-agent/timestamp context.
- `utils/security/devToolsAuditOutbox.ts` implements a separate durable outbox for development-console audit events.
- Zod schemas in `data/schemas/` are shared across input validation boundaries.

### Risks and recommendations

- `safeSupabaseQuery` is useful for query error normalization but can obscure the distinction between absent data and a query that is expected to return no row; use explicit optional-result types where `null` is valid.
- Generated types are sometimes bypassed with `as unknown as` (for example `data/checkout/services/CheckoutServiceUtils.ts`, `data/orders/OrderCancelAction.ts`, and user/cart repositories). Prefer generated database function definitions or narrow runtime parsers over unchecked assertions.
- `withRetry` identifies transient failures by text rather than typed errors/status codes. It does not add jitter, cancellation, or telemetry. Keep this helper narrow and configure retries per operation.
- Generic security events and the development-tools outbox have different durability contracts. `recordSecurityAuditLog` schedules best-effort delivery through `next/server.after` when available and otherwise starts asynchronous delivery; it can log a failure but does not persist-and-retry every failed event. Do not describe the DevTools outbox as durable delivery for all application audit events.
- `sanitizeMetadata` redacts keys by substring and recursively handles nested objects; review its handling of arrays and values with potentially sensitive fields as the audit schema evolves.
- `getAppClientIp` trusts the platform-provided `x-real-ip` header under a Vercel deployment assumption. Continue to prevent direct-origin access and re-evaluate the trusted-header contract before introducing another proxy/CDN.

## 4. Testing Strategy

### Current evidence

The project uses Jest 30, jsdom, and React Testing Library. `__tests__/` contains app/route, component, data/action/service/repository/schema, provider/reducer, hook, and utility tests. `jest.config.ts` excludes `__tests__/integration/` from the default suite and configures V8 coverage collection only for selected source paths. Configured global minimums are 99% branches, 95% functions, and 90% statements/lines; they are thresholds, not a guarantee of application-wide coverage.

Eleven opt-in database integration suites exercise user-owned-write RLS, privacy settings, RPC grants, discount redemption, checkout/webhook recovery, and generated development data. They validate that the configured URL is a local loopback Supabase API and clean up test fixtures. GitHub Actions has separate pull-request workflows for Jest, ESLint, production build, migration reset, and local Supabase integration suites. Integration CI covers ownership RLS, privacy, RPC permissions, discount redemption, checkout/webhook recovery, and DevTools generators.

Recent verification recorded for this audit: `npm run lint` passed and `npm run build` passed with TypeScript and route generation. The December 13 full Jest run (`npm test -- --runInBand`) did not complete: it remained active for more than 14 minutes and was stopped without a test or coverage summary. It emitted repeated `TypeError: (0, _headers.headers) is not a function` diagnostics when the filtering provider called `getAppClientIp` under JSDOM. Isolate that test-boundary issue and rerun the suite before claiming a current full-suite pass or coverage percentage. The last completed full-run counts in README are historical (November 20, 2026).

### Strengths

- Business logic and UI components have broad unit/component coverage, and the database-sensitive boundaries have opt-in integration suites.
- CI validates migration application from a local database reset instead of trusting SQL review alone.
- Integration helper URL checks prevent accidental execution against a remote Supabase host.
- Focused tests cover security-sensitive paths including row ownership, privacy visibility, RPC permissions, webhook replay, and discount concurrency.
- Build and lint are independent PR workflows, so type/build regressions and lint regressions fail separately from unit tests.

### Gaps and recommendations

- No full browser E2E suite is configured. Add a small Playwright suite for sign-in/onboarding, catalog-to-cart, test-mode checkout, order viewing/cancellation, consent, and privacy sharing.
- Mocks dominate unit-level Supabase/Stripe interactions. Keep contract-level tests for error/status mapping and add provider-backed test-mode scenarios for the highest-risk commerce flow.
- The configured coverage scope omits integration tests and much of `utils/`; do not present its percentages as total codebase coverage. Publish the exact include/exclude policy next to every reported percentage.
- Jest setup currently produces `TypeError: (0, _headers.headers) is not a function` diagnostics when the filtering provider reaches `getAppClientIp` in some JSDOM tests. The provider catches the failed request, so this is a test boundary/mock issue rather than proof of a production request failure; mock Server Actions/network context explicitly and eliminate noisy console errors.
- CI uses Node.js 25. Keep local Node/npm versions aligned with the lockfile and CI; consider pinning the supported engine in `package.json` and/or `.nvmrc` for contributors.
- No automated axe suite or accessibility CI check is configured. Add tests only to representative, high-value journeys and retain manual keyboard/screen-reader verification.

## 5. Security

### Existing controls

- Supabase SSR/browser/admin clients are separated. `utils/db/admin.ts` provides a service-role client that bypasses RLS; it must remain on server-only execution paths and never be serialized to the client.
- Most sensitive actions resolve the authenticated user with `supabase.auth.getUser()` and use that identity in predicates or domain checks.
- `proxy.ts` redirects unauthenticated users on selected private pages, while action-level authorization supplies the necessary independent boundary.
- `20261208162500_enforce_authenticated_row_ownership.sql` adds owner-constrained insert policies for `users`, `shopping_carts`, `shopping_cart_items`, `book_reviews`, and `wishlist`. Production application and read-only catalog verification are documented in README; the local RLS integration suite tests both allowed and denied writes.
- `20261021160000_restrict_commerce_rpc_execution.sql` restricts order/webhook transaction RPCs to service role. Other migrations enforce privacy controls, discount reservation, webhook replay, order-state transitions, and dev-tools write boundaries.
- Stripe webhook processing validates the `stripe-signature` against `STRIPE_WEBHOOK_SECRET` before it invokes the database RPC.
- `next.config.ts` sets HSTS, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, and a CSP. It disables the powered-by header and enables compression.
- `utils/network/rateLimiter.ts` uses shared Upstash Redis limits and fails closed by default when its security dependency is unavailable.
- `/dev-tools` and its exported actions have development-mode guards; destructive writes also require an exact configured Supabase-origin match.
- Cron handlers require `Authorization: Bearer <CRON_SECRET>`.

### High-priority findings

1. **CSP allows inline/eval execution.** `next.config.ts` includes `'unsafe-inline'` and `'unsafe-eval'` in `script-src`, plus inline styles. This reduces CSP's ability to mitigate script injection. Assess Next.js nonce support and compatibility with MUI, hCaptcha, Stripe, and Vercel Analytics; introduce a tested nonce/hash policy rather than removing directives blindly.
2. **Trusted client IP is platform-specific.** `getAppClientIp.ts` reads only a valid `x-real-ip`. This is reasonable for the documented Vercel deployment and the user confirmed the generated `vercel.app` hostname is the only production host. It is not a generic trust chain: do not permit direct-origin access or switch proxy/CDN without revalidating header overwrite behavior.
3. **Generic security audit delivery is best effort.** `securityAuditLogger.ts` may defer the database insert with `after()` or start it asynchronously. Failures are logged but not durably retried. The DevTools-specific outbox is a separate development-only mechanism; it is not a general audit-delivery guarantee. Decide whether production security events require a durable queue and alerting.
4. **Service-role capability is broad.** Admin clients bypass RLS. Keep imports server-only, minimize call sites, and review each new admin query for actor authorization and target validation. Do not rely on page-level guards for Server Actions.
5. **Runtime payload checks are inconsistent.** Several RPC/relational results use casts without runtime parsing. Database types do not guarantee runtime shape after schema drift or JSON RPC changes.
6. **Reconciliation has a bounded and unalerted recovery window.** `/api/cron/reconcile` processes at most 50 stale pending orders and 50 unmatched events per run. It is scheduled daily at 03:17 UTC; confirmed scheduled execution proves invocation, not completeness under backlog. Vercel Cron does not retry failed invocations and automated alerts were explicitly deferred. Add alerting and backlog/age metrics before relying on this for a higher-volume business.
7. **Development and production surfaces must remain distinct.** DevTools uses service-role access and can reset data. Runtime guards and exact origin checks reduce risk but do not protect against misconfiguration of the intended database URL; keep the local/development project disposable and confirm the configured target before destructive actions.

### Privacy model and data exposure

Profile, review, and wishlist visibility are distinct user preferences. Username-addressed public routes may reveal enabled fields even if the profile itself is private. A private wishlist token is a bearer credential: anyone possessing the active token can access the shared wishlist until it is rotated/revoked. Address, phone, date of birth, and other private profile data must not be included in public view models. Preserve this exposure contract at both route and SQL/RLS/RPC boundaries; do not infer privacy from UI hiding alone.

### Additional security recommendations

- Add a documented production secret inventory, rotation procedure, and pre-deploy validation without checking real secrets into the repository.
- Add dependency/security scanning and secret scanning to CI. `npm run secure-check` exists, but it is not one of the checked-in pull-request workflows.
- Add structured correlation IDs to checkout, webhook, and reconciliation events while avoiding sensitive payment/profile data in logs.
- Test unauthorized direct action calls, foreign-row access, stale/replayed webhook events, and invalid cron authorization at route/action boundaries.
- Confirm production Supabase migration versions and relevant policies/grants after future releases; local integration success alone is not evidence that production is aligned.

## 6. Usability and Accessibility

### Strengths

- The interface has a shared layout, route-level loading/skeleton states, explicit empty/error states, form validation feedback, and responsive styling.
- Search supports bounded suggestions and keyboard interaction.
- Checkout divides shipping, payment, discount, and order-summary concerns into distinct components.
- DevTools received focused keyboard, naming, live-region, reduced-motion, contrast, and narrow-screen work. README records manual checks at 320, 375, 768, and 1280 CSS pixels and the corresponding fixes. This is useful focused evidence, not a whole-application accessibility audit.

### Gaps and recommendations

- No complete WCAG 2.2 AA audit, axe CI suite, or complete screen-reader/browser matrix is recorded. Run keyboard-only and assistive-technology reviews on the critical journeys.
- Check accessible names and state for icon-only controls, modals/drawers, cart and wishlist actions, form errors, async status, and search results. Verify focus return/containment and visible focus.
- Validate contrast, text zoom, 320px reflow, touch-target size, reduced motion, and checkout error recovery across the whole storefront rather than only DevTools.
- The checked-in Lighthouse artifacts are historical environment-sensitive snapshots (recorded scores include mobile performance 71 and accessibility 90); they are not current measurements or WCAG evidence. Regenerate reports against a production build on a repeatable environment.
- Replace generic root metadata in `app/layout.tsx` with bookstore title/description and page-appropriate metadata.
- Re-test consent-banner persistence and preference controls across signed-in/signed-out sessions. `ConsentProvider` suppresses remote preference-save rejection, so the UX should clearly define whether local browser persistence or account synchronization is authoritative.

## 7. Scalability and Maintainability

### Positive foundations

- PostgreSQL transactions and RPCs keep order/payment transitions and discount reservations near the data they protect.
- Rate limiting uses a shared Redis service rather than per-process memory.
- Supabase RLS provides a database-level ownership boundary for user-owned data.
- Checkout and webhook recovery use idempotency and reconciliation concepts instead of assuming distributed transactions.
- The codebase has generated database types, schema validation, lint, build, unit, local integration, and migration workflows.

### Current constraints

- Daily reconciliation is bounded to 50 records of each type, while database backlog age and throughput are not represented in a documented operational dashboard. A backlog can outgrow the per-run batch size.
- Realtime refreshes can cause read amplification as subscriptions/users scale. There is no recorded load test or query budget.
- Stripe and Supabase cannot participate in one atomic transaction. Recovery logic reduces failure impact but requires observability, idempotency, and an operator response path.
- Retry classification by string fragments can retry an operation whose failure category is unknown and does not add jitter under concurrent load.
- `database.types.ts` plus unchecked casts allow schema/runtime drift to surface late rather than at a validated boundary.
- There is no dedicated production administration/RBAC workflow; DevTools is explicitly development-only.
- Automated dependency/security checks, browser E2E, full a11y checks, and operational alerting are not part of the current CI gates.
- Lighthouse artifacts and coverage statistics are snapshots whose environment and file-selection scope must be stated when cited.

### Priority recommendations

#### P0 — Before general customer commerce

- Define supportable tax, shipping, refund/cancellation, inventory-reservation, and fulfillment behavior; test each against a disposable database and Stripe test account.
- Configure and verify alerting for failed/partial reconciliation, webhook processing, and persistent audit-write failures. Track backlog count and oldest pending age.
- Confirm the effective production origin/proxy path and enforce the single trusted-IP assumption at the platform boundary.
- Harden CSP with a compatibility-tested nonce/hash design and keep service-role code inaccessible from client bundles.
- Write and test an operator runbook for stuck orders, Stripe retries, webhook replay, Cron failure, database migration rollback/forward-fix, and the retained production test order.

#### P1 — Delivery confidence and customer journeys

- Add Playwright tests for authentication/onboarding, product discovery, cart, Stripe test-mode checkout, order details/cancellation, and privacy/sharing.
- Add contract tests for RPC payloads and webhook/reconciliation responses. Runtime-parse external and JSON boundaries.
- Add failure-mode tests for provider timeouts, missing trusted IP, Redis unavailable, webhook duplicates/out-of-order events, and reconciliation backlog.
- Add automated axe checks and a manual keyboard/screen-reader assessment for critical flows.
- Refresh Lighthouse reports using a repeatable production build and establish a mobile performance baseline.

#### P2 — Maintainability and experience

- Replace generic metadata, document cache/revalidation policy, and track query/realtime read volume.
- Replace string-matching retries with explicit transient error classification, bounded jitter, cancellation, and idempotency requirements.
- Reduce unsafe type assertions through generated RPC types and runtime validators.
- Pin/document supported Node/npm versions and add dependency/secret scanning to pull-request CI.
- Revisit architecture boundaries only when measured query, deployment, or team ownership needs justify them.

## 8. Tooling and Setup

The project is an npm-managed Next.js/TypeScript application. `package.json` defines `npm run dev`, `npm run build`, `npm run start`, `npm run lint`, `npm test`, `npm run test:watch`, local Supabase integration commands, Lighthouse scripts, and Supabase database utilities. Install from the committed lockfile with `npm ci`; copy the placeholder-only `.env.example` to `.env.local` and provide local/development service credentials. Never use production credentials for integration tests or seed/reset tools.

Pull-request CI currently runs five workflow categories: Jest unit/component tests; ESLint; production build/type verification; local migration reset; and local Supabase integration suites. The migration workflow runs `supabase db reset`. Integration workflows start Supabase locally and execute ownership RLS, privacy, RPC permission, discount redemption, checkout/webhook recovery, and DevTools generator suites. These workflows are PR checks against `master`; they do not include a full browser E2E test or automated accessibility check.

See `README.md` for current environment variable names, exact local setup steps, Supabase commands, production verification evidence, and operational limitations.

## 9. Conclusion

The current codebase is a credible full-stack bookstore prototype with meaningful database- and payment-integrity work. Its architecture is understandable, the critical checkout path is server-owned, and CI has grown beyond unit tests to include lint, build, migration application, and local-database integration. PR 3 deployment-readiness work is complete and has production evidence; it should not be described as pending.

The main gap is now less about missing basic controls and more about operational assurance: alerting and backlog visibility for recovery jobs, auditable production event delivery, realistic browser-level customer-flow tests, complete accessibility review, and security hardening of CSP and runtime data boundaries. These are the highest-value next steps before positioning the application as a broadly operated production store.
