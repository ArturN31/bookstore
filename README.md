# Online Bookstore Engine

## Overview

### Application Overview

Books4You is a full-stack online bookstore prototype for readers who want to discover, compare, review, save, and purchase books. It combines a searchable catalog and book-detail pages with customer accounts, reviews, wishlists and share links, a shopping cart, and a Stripe card-checkout flow. Its business value is an end-to-end storefront foundation connecting product discovery and reader feedback to payment, order records, and customer order views.

This repository is an application project, not a claim that a fully operated retail service is production-ready. Running real commerce depends on verified Supabase schema/policies, secure production configuration, reliable Stripe webhook delivery and recovery, and the operational work listed in [Known Issues & Limitations](#known-issues--limitations).

## Project Status

**Status:** Feature-rich bookstore prototype with production deployment-readiness work verified. On December 13, 2026, ESLint and the Next.js production build/type check passed. The full Jest result for this documentation refresh is recorded in [Verification Snapshot](#verification-snapshot); local tests do not certify live payment or every production integration.
**Checkout recovery:** PR #145 is complete. PR 3's ownership-policy migration, trusted client-IP configuration, production hostname, and scheduled reconciliation are verified and documented in [Deployment Readiness (PR 3)](#deployment-readiness-pr-3). Automated cron alerting was explicitly deferred for this personal project. One paid test order remains in production; see [Checkout Boundary](#checkout-boundary) before repeating the test.
**Audit snapshot:** December 19, 2026. This documentation reflects the workspace and recorded production verification; no commit/branch identifier is asserted.

### Verification Snapshot

| Check | Result |
| :--- | :--- |
| Jest suites / tests / snapshots | December 19 full run: 256 / 256 suites, 2,012 / 2,012 tests, and 1 / 1 snapshot passed |
| Coverage | 100% statements, branches, functions, and lines across all files selected by `collectCoverageFrom` in `jest.config.ts`; global thresholds enforce 100% for each metric |
| ESLint | Passed on December 13, 2026 |
| Production build | Passed on December 13, 2026; TypeScript verification and route generation completed |
| Pull-request CI | Separate workflows run Jest, ESLint, production build, local migration reset, and local Supabase integration suites |
| Local Supabase integration | Ownership-RLS suite passed 2/2 during PR 3 verification; additional integration suites run in CI against local Supabase |
| Live Stripe / browser E2E verification | Production Stripe test-mode failure→retry→success was verified as described below; no general browser E2E suite is configured |

Coverage is limited to the source files selected by [jest.config.ts](jest.config.ts): app routes/pages except `app/layout.tsx` and CSS, components, data, providers, hooks, selected error/security utilities, and `safeSupabaseQuery`. It does not cover every repository source file, deployment/infrastructure code, or external-service behavior. Unit/component tests primarily mock Supabase, Stripe, and framework boundaries; passing tests do not establish live payment or database correctness. The December 19 Jest run completed successfully but still logged a JSDOM `TypeError: (0, _headers.headers) is not a function` diagnostic from the filtering-provider test path. Treat that as a test-environment diagnostic, not evidence of a production request failure.

### Lighthouse Benchmark

Checked-in report artifacts (`lighthouse-desktop.report.html` / `.json` and `lighthouse-mobile.report.html` / `.json`) record the following historical scores. They were not regenerated during the December 13, 2026 audit and are not current performance or accessibility evidence.

#### Desktop

| Metric | Recorded score |
| :--- | :---: |
| Performance | 99 |
| Accessibility | 90 |
| Best Practices | 96 |
| SEO | 100 |

#### Mobile

| Metric | Recorded score |
| :--- | :---: |
| Performance | 71 |
| Accessibility | 90 |
| Best Practices | 96 |
| SEO | 100 |

Lighthouse scores are environment-sensitive snapshots, not WCAG conformance evidence. The recorded mobile performance score warrants a fresh measurement. Use `npm run build:audit` to rebuild and generate reports.

## Technology Stack

### Application

- **Next.js 16 App Router** for server-rendered routes, Server Actions, route handlers, and the `proxy.ts` request hook.
- **React 19** for interactive components, reducer/context state, and transition-based UI.
- **TypeScript** with generated Supabase database declarations and the `@/*` project alias.
- **Tailwind CSS 4** and **Material UI 9** for responsive layout, controls, and feedback.

### Backend and Persistence

- **Supabase Auth** and `@supabase/ssr` for email/password authentication and cookie-aware clients.
- **Supabase JavaScript client / PostgreSQL** for catalog, customer, cart, wishlist, review, order, discount, and webhook-event data.
- **Supabase Realtime** for user/cart synchronization.
- **Stripe** and Stripe Elements for PaymentIntent-based card checkout and webhook processing.
- **Upstash Redis** for shared sliding-window rate limits.
- **hCaptcha** token integration on authentication forms; effective enforcement depends on matching Supabase Auth CAPTCHA configuration.

### Supporting Libraries

- **Zod 4** for runtime validation.
- **Jest 30**, **jsdom**, and **React Testing Library 16** for unit/component testing.
- **ESLint 9** for linting.
- **Faker 10** for development seed data.
- **Notistack**, `use-debounce`, `react-intersection-observer`, and Vercel Analytics for notifications, interaction behavior, and analytics.

## Tech Stack & Architecture

The application follows a server-first Next.js App Router design. Server routes load catalog and account data; interactive client components support search, filtering, cart, wishlist, review forms, and payment entry. Mutations generally pass from the UI through Server Actions into domain services and repositories. Supabase/PostgreSQL is the persistence layer and Stripe handles card payment.

```text
Next.js routes / UI
   ├── Server-rendered reads
   └── Client interactions + reducer/context state
          │ Server Actions / route handlers
          ▼
     Zod validation → domain services → repositories
          ├── Supabase Auth / PostgreSQL / Realtime
          └── Stripe PaymentIntents / signed webhooks
```

Key implementation areas:

- [app/](app/) — route segments, pages, checkout, webhook, and reconciliation handlers.
- [components/](components/) — shared layout, catalog, cart, forms, filters, and UI.
- [data/](data/) — domain schemas, actions, services, repositories, and mappers.
- [providers/](providers/) — user/cart reducers and catalog/filter state.
- [hooks/](hooks/) — search and interaction hooks.
- [utils/](utils/) — Supabase clients, error/network helpers, rate limiting, audit logging, and seed utilities.
- [supabase/migrations/](supabase/migrations/) — 14 SQL migrations for schema/RPC definitions, privacy and RPC permissions, atomic discount redemption, checkout/webhook recovery, DevTools safeguards, audit retention, and authenticated row ownership. Production deployment of the ownership correction is documented below.
- [database.types.ts](database.types.ts) — generated TypeScript declarations; this file complements but does not replace executable SQL migrations.

### Backend and Database Configuration Caveat

The repository contains 14 checked-in SQL migrations for the schema, privacy, commerce RPC permissions, discount reservation, checkout/webhook recovery, DevTools safeguards, audit retention, and authenticated row ownership. Production migration history was checked after PR 3 deployment and matched the checked-in migrations. On December 12, 2026, the ownership migration was applied to production; read-only catalog checks confirmed RLS is enabled on all 15 public tables and ownership predicates are present on the five corrected insert policies. The local ownership integration suite passed 2/2. See [Deployment Readiness (PR 3)](#deployment-readiness-pr-3) for the verification evidence and boundary between production metadata checks and disposable-database mutation tests.

## Implemented Features

### Catalog and Book Discovery

- Server-rendered homepage catalog and bestseller content.
- Book detail route at `/book/[slug]`, including metadata, price/stock information, reviews, and related-book content.
- Sorting, filtering, pagination, and explicit loading/error/empty states.
- Configured image optimization for AVIF/WebP.
- Relevant code: [app/page.tsx](app/page.tsx), [app/book/](app/book/), [data/books/](data/books/), [data/advancedFiltering/](data/advancedFiltering/).

### Search

- Debounced, case-insensitive partial title search.
- Keyboard navigation, bounded suggestions, loading/error feedback, and cancellation of obsolete requests.
- Relevant code: [components/layout/UserNavbar/SearchBar/](components/layout/UserNavbar/SearchBar/), [hooks/SearchBar/](hooks/SearchBar/).

### Reviews

- Paginated book reviews and ratings.
- Authenticated review submission with profile-completion requirements.
- User review management with edit/delete actions and ownership checks.
- Public review visibility follows user settings and database policy behavior.
- Relevant code: [app/book/[slug]/components/Reviews/](app/book/[slug]/components/Reviews/), [app/user/reviews/](app/user/reviews/), [data/books/reviews/](data/books/reviews/).

### Authentication and Onboarding

- Supabase email/password signup, sign-in, and password change.
- CAPTCHA token integration, runtime input validation, and security-audit events.
- Server-aware session loading and client auth-state synchronization.
- Profile onboarding for identity and customer details such as address, date of birth, phone, and username.
- Relevant code: [app/user/auth/](app/user/auth/), [app/user/profile/](app/user/profile/), [data/auth/](data/auth/), [data/user/onboarding/](data/user/onboarding/).

### User Profiles and Public Identity

- Private profile and address management.
- Public profile route at `/user/profile/public/[username]`.
- Separate profile, review, and wishlist visibility controls.
- See [Privacy Model and Data Exposure](#privacy-model-and-data-exposure) for what public routes expose and how bearer share links behave.
- Relevant code: [app/user/profile/](app/user/profile/), [data/user/profile/](data/user/profile/).

### Shopping Cart

- Authenticated cart creation and add/update/remove/clear operations.
- Quantity controls, summary/sidebar, optimistic feedback, and Supabase state refresh.
- Reducer/context-backed client state seeded from server data.
- Relevant code: [data/cart/](data/cart/), [providers/cart/](providers/cart/), [components/CartSidebar/](components/CartSidebar/), [components/CartForms/](components/CartForms/).

#### Checkout Boundary

Checkout at `/checkout` accepts shipping/address information, a discount selection, a shipping method, and card payment details. The server validates the payload, resolves the signed-in user, reads that user's cart, reloads product prices/availability, and creates the order through a database RPC. Stripe PaymentIntents are handled server-side; the webhook at `/api/webhooks/stripe` verifies signatures and invokes a database transaction for order/payment state. The cart is cleared in the successful-payment database flow rather than immediately when the order is first created.

The current checkout supports cards only, so PaymentIntents disable redirect-based payment methods with `automatic_payment_methods.allow_redirects: 'never'`. If redirect-based methods are added later, the confirmation flow must provide a `return_url` and handle redirects.

`/checkout/success`, `/user/orders`, and `/user/order/[orderId]` provide confirmation and order history/detail views. A cron reconciliation route handles stale pending orders and unmatched webhook events. Recovery coverage and the completed test-mode verification are recorded below. Live-mode payment behavior, business tax/shipping requirements, and broad commercial operations are not certified by test-mode verification.

**PR #145 checkout recovery completion (2026-12-07).** Local Supabase recovery integration tests passed; the 11 webhook-route Jest tests and 19 checkout-form hook tests passed. After merge, the seven then-pending production migrations were applied; a remote migration listing confirmed all 13 migration versions present at that time matched. The later ownership migration brought the checked-in total to 14 and was applied separately as part of PR 3. A production checkout in the UI's Stripe test mode failed with the insufficient-funds test card, remained retryable, and then succeeded when retried on the same PaymentIntent. The Stripe payment details showed both attempts, and the order page showed payment `PAID` with fulfillment `PENDING`. The Transactions list correctly showed only the PaymentIntent's final successful state. The production test order remains in the database with quantity one, and inventory reflects it; do not repeat this test or manually delete that order.

Discount dates, active status, minimum spend, and global/per-user usage limits are revalidated atomically when the order transaction attaches a discount. Reservations are released when pending orders fail or are cancelled. A local Supabase integration suite covers date/minimum checks, usage release, and concurrent global limits; it must be run separately. Remaining limitations include card-only payment UI, zero default tax, and UK postcode-based shipping. See [Known Issues & Limitations](#known-issues--limitations).

### Wishlist and Sharing

- Authenticated add/remove wishlist operations and a private wishlist page.
- Username-addressed public sharing and private token-addressed sharing.
- Visibility/share controls, token regeneration, and restricted/unavailable states.
- Private wishlist share tokens act as bearer links: anyone holding the active token can access the shared list.
- Relevant code: [app/user/wishlist/](app/user/wishlist/), [data/user/wishlist/](data/user/wishlist/).

### Navigation and Information Pages

- Shared header/footer, search, profile/auth actions, cart entry point, breadcrumbs, and responsive catalog controls.
- Privacy, return, shipping, and terms routes under `/infos/`.
- Relevant code: [components/layout/](components/layout/), [app/infos/](app/infos/).

### Development Console and Seed Data

- `/dev-tools` provides development seed/reset controls and tooling for local data inspection.
- Faker-based generators support books, users, reviews, carts, wishlists, orders, and discounts.
- These tools use service-role access to populate, extend, and reset the personal project's development database. The page and all exported server actions are restricted to development mode. Keep the local server private and use a development database, because reset operations are destructive.
- Relevant code: [app/dev-tools/](app/dev-tools/), [utils/db/dbSeed/](utils/db/dbSeed/).

## Architecture

### Server-First Rendering with Interactive Islands

Catalog and route-level reads generally stay on the server. Client components provide browser interaction for search, filtering, cart, review forms, sharing controls, and Stripe Elements. This keeps interactive state localized while retaining server-rendered content.

### Provider Composition

[components/layout/SessionProviderWrapper.tsx](components/layout/SessionProviderWrapper.tsx) resolves session-linked state and seeds the provider tree. [providers/Providers.tsx](providers/Providers.tsx) composes filtering, sort, user, cart, and notification providers. User/cart providers use reducers and separate state/action contexts; Realtime listeners refresh authoritative state.

### Dual Context + Reducer Pattern

Cart and user transitions are centralized in [providers/cart/CartReducer.ts](providers/cart/CartReducer.ts) and [providers/user/UserReducer.ts](providers/user/UserReducer.ts). Separate state/action contexts let mutation-only consumers avoid subscribing to every state update. This is a client-state optimization, not a replacement for server authorization or database consistency.

### Server-Seeded Initial State

The server loads initial authenticated state before rendering the provider tree, reducing empty-cart or anonymous-state flashes after hydration. Browser listeners handle later authentication and database changes.

### Service and Repository Boundaries

Domain code generally separates request parsing, business orchestration, database access, and row-to-view mapping. Checkout re-reads product prices and availability on the server. [data/checkout/services/CheckoutServiceUtils.ts](data/checkout/services/CheckoutServiceUtils.ts) contains the extracted checkout operations for loading products and discounts, calculating totals, building/persisting order payloads, and handling PaymentIntent recovery. Final discount reservation is enforced by the database migration during order creation.

### Schema-First Validation

Zod schemas cover authentication, onboarding, cart, review, wishlist, and checkout input. Checkout validates its payload at the action boundary and derives product IDs/quantities from the signed-in user's database cart. Runtime-parse external and database RPC responses as needed; TypeScript declarations alone do not validate runtime data.

### Real-Time Synchronization

Supabase Realtime listeners in user/cart providers refresh authoritative data. This limits reliance on stale optimistic assumptions but can multiply database reads under high event volume; event coalescing and operational metrics are recommended before scaling.

## Data Model

Generated type declarations describe users, books, reviews, carts/cart items, wishlist, orders/order items, discounts, order discounts, addresses, and webhook events. The migrations define the checked-in SQL schema and functions, including order creation and Stripe event processing.

```mermaid
erDiagram
    USERS ||--o| SHOPPING_CARTS : owns
    USERS ||--o{ BOOK_REVIEWS : writes
    USERS ||--o{ WISHLIST : saves
    USERS ||--o{ ORDERS : places
    BOOKS ||--o{ BOOK_REVIEWS : receives
    BOOKS ||--o{ SHOPPING_CART_ITEMS : included_in
    BOOKS ||--o{ WISHLIST : added_to
    SHOPPING_CARTS ||--o{ SHOPPING_CART_ITEMS : contains
    ORDERS ||--o{ ORDER_ITEMS : consists_of
    BOOKS ||--o{ ORDER_ITEMS : sold_as
    ORDERS ||--o{ ORDER_DISCOUNTS : uses
    DISCOUNTS ||--o{ ORDER_DISCOUNTS : applied_to
    WEBHOOK_EVENTS }o..o{ ORDERS : reconciles
```

The diagram is a high-level application view, not a substitute for reviewing migration DDL, constraints, indexes, RLS policies, and function grants in the target database.

## Usability and Interaction Design

- Search suggestions are bounded and keyboard-operable.
- Forms provide validation, pending, success, and error feedback.
- Cart and wishlist controls provide interaction feedback.
- Loading skeletons, empty states, restricted/unavailable states, and error components are shared across routes.
- MUI and Tailwind support responsive forms, drawers, navigation, and catalog layouts.
- Checkout currently has a card-only payment interface; the schema's alternative payment enum is not a complete payment implementation.

## Accessibility Posture

The application has semantic form controls, explicit error states, and some keyboard behavior for search and MUI dialogs. The initial PR 7 source and browser audit recorded below found concrete keyboard, dialog, landmark, and small-screen issues that must be resolved before claiming an accessible experience. This was a targeted triage, not a complete WCAG 2.2 AA assessment: assistive-technology testing, contrast measurement, zoom/reflow testing, and route-by-route interaction testing remain outstanding. There is no automated axe suite or general browser E2E suite configured.

Existing Lighthouse artifacts show accessibility 90 for desktop and mobile, but they are historical scores, not current measurements or WCAG conformance evidence. Follow the ordered PR 7 steps below, then conduct manual keyboard and assistive-technology checks and regenerate the Lighthouse reports against the production build. The existing mobile performance score is 71.

## Security and Data Protection

### Authentication and Authorization

- Supabase browser, SSR, and admin clients are separate; admin/service-role access bypasses RLS and must remain server-only.
- `proxy.ts` handles sessions on selected private routes. It is not a substitute for action-level authentication/authorization.
- Many domain mutations resolve the current actor and apply ownership rules; order details check ownership.
- Stripe webhook requests verify their signature before processing.
- The `/dev-tools` route and all its server actions are restricted to `NODE_ENV=development` and are unavailable otherwise, including production builds and test environments. The tools use service-role privileges to seed and reset development data; run them only against the intended development project and do not expose the development server to untrusted users or networks.

### Privacy Model and Data Exposure

Privacy controls are independent for the profile, reviews, and wishlist:

- A private profile page can still indicate the username and private status but does not expose profile sections there.
- Review and username-addressed wishlist visibility are independent. A public review or wishlist may be reached through its own route even if the profile is private; the profile page displays a section only when both the profile and that section are public.
- Public profile data exposes the username and, when enabled, join month/year.
- Public reviews expose review/book identifiers, username, rating, review text, timestamps, and book title/author.
- Public wishlist entries expose username and book/catalog display data such as book ID, title, author, price, image URL, and description.
- Private address, contact details, date of birth, phone number, and wishlist share token are not intended public fields.
- A private wishlist share token is a bearer secret. Anyone holding the current token can view the shared list; rotating or revoking it must invalidate prior access.

The profile RPC is restricted to `service_role` by migration; review visibility is enforced by RLS and privacy settings; wishlist access is constrained by public visibility or a matching share token. The production migration history and key RLS definitions were checked during PR 3 verification; re-verify route behavior and deployed policies after future privacy/schema changes. Social feeds, messaging, and other community features are not implemented and should not be added until this privacy/data-exposure contract is explicitly reviewed and tested.

### Input and Error Safety

Zod validation and shared Supabase error utilities are used across important boundaries. Checkout validates request data, obtains line items from the authenticated user's server-side cart, and re-reads product data. The order transaction atomically validates and reserves discount usage; client-visible discount preview is not a final authorization decision. Client responses should remain sanitized while server-side diagnostics preserve enough context for safe operations.

### Response Security

[next.config.ts](next.config.ts) configures CSP, HSTS, frame/content-type protections, referrer policy, permissions policy, compression, image hosts, and disabled powered-by headers. CSP currently includes `'unsafe-inline'` and `'unsafe-eval'`; evaluate a nonce/hash strategy compatible with Next.js, MUI, and Stripe before tightening it.

### Security Gaps

- Development seed/reset actions are destructive and use service-role privileges. The app-mode guard prevents access outside development, but operators must also ensure the configured Supabase project is the intended development database.
- IP-based rate limiting and security-audit metadata accept only a validated `x-real-ip` header. The generated `vercel.app` production hostname is the only configured production hostname; re-verify the trusted-proxy assumption before adding another origin or proxy.
- Production catalog inspection and post-deployment checks are documented in [Deployment Readiness (PR 3)](#deployment-readiness-pr-3). Future changes still require production migration/policy verification; never infer production state from local migrations alone.
- General security-audit writes are best effort and do not have the DevTools outbox's durable retry behavior. There is no configured automated alert for reconciliation failures; Vercel Cron does not retry failed invocations.
- `/api/cron/reconcile` processes at most 50 stale orders and 50 unmatched events per daily run. Monitor backlog and oldest-record age; the confirmed scheduled invocation proves delivery, not capacity under sustained backlog.
- `next.config.ts` currently permits `'unsafe-inline'` and `'unsafe-eval'` in its CSP. Evaluate a compatible nonce/hash policy before treating the header as strong script-injection mitigation.

## Testing and Quality Assurance

### Test Organization

Tests in [__tests__/](__tests__/) cover app/components, domain actions/services/repositories/schemas, hooks, providers/reducers, and utilities. Framework and external-service mocks are in [__mocks__/](__mocks__/). The standard Jest suite excludes opt-in database integration tests.

The local Supabase integration suites cover privacy behavior, commerce RPC role permissions, user-owned-row RLS, checkout discount redemption and webhook recovery, and repeat-run book, discount, review, wishlist, order, and cart generation in DevTools. They require a running local Supabase stack and loopback endpoint; the 11 suite commands are `npm run test:db:privacy`, `npm run test:db:rpc-security`, `npm run test:db:ownership-rls`, `npm run test:db:discount-redemption`, `npm run test:db:checkout-webhook-recovery`, `npm run test:db:dev-tools-books`, `npm run test:db:dev-tools-discounts`, `npm run test:db:dev-tools-reviews`, `npm run test:db:dev-tools-wishlists`, `npm run test:db:dev-tools-orders`, and `npm run test:db:dev-tools-carts`. CI runs these against local Supabase. Integration tests verify local database behavior only; production migration history and RLS catalogs were checked read-only after PR 3 deployment, but mutation tests are intentionally not run against production. There is no configured browser E2E suite, and mocks do not establish live Stripe delivery or deployed database correctness.

### Current Coverage

The December 19, 2026 full Jest run passed all 256 suites, 2,012 tests, and one snapshot. The configured V8 report measured 100% statements, branches, functions, and lines for the files selected in [jest.config.ts](jest.config.ts), with each global threshold set to 100%. These figures do not represent source files excluded by that configuration or live integrations.

The percentages exclude source and behavior outside the configured collection. They do not cover all route/deployment boundaries, CSS, live Supabase/Stripe interactions, environment configuration, or customer journeys in a browser. Coverage is a regression measure, not proof of system correctness.

### Verification Commands

```powershell
# Install exact locked dependencies
npm ci

# Start the development server
npm run dev

# Run Jest and collect configured coverage
npm run test

# Run lint and production build/type verification
npm run lint
npm run build

# Start the production server after a successful build
npm start

# Run Jest in watch mode
npm run test:watch

# Check dependency audit/signatures (network access may be required)
npm run secure-check
npm run safe-install
```

For database integration tests, start/reset the local Supabase project and use only local credentials:

```powershell
npx supabase start
npx supabase db reset
npx supabase status -o env

# Set these from local Supabase output; use API_URL, not REST_URL or DB_URL.
$env:SUPABASE_INTEGRATION_URL = "http://127.0.0.1:54321"
$env:SUPABASE_INTEGRATION_ANON_KEY = "<local anon key>"
$env:SUPABASE_INTEGRATION_SERVICE_KEY = "<local service-role key>"

npm run test:db:privacy
npm run test:db:rpc-security
npm run test:db:ownership-rls
npm run test:db:discount-redemption
npm run test:db:checkout-webhook-recovery
npm run test:db:dev-tools-books
npm run test:db:dev-tools-carts
npm run test:db:dev-tools-discounts
npm run test:db:dev-tools-reviews
npm run test:db:dev-tools-wishlists
npm run test:db:dev-tools-orders
```

The integration suites are restricted to loopback URLs and clean up their own fixtures. Do not point them at production or a customer database.

To regenerate Lighthouse reports after building:

```powershell
npm run build:audit
```

The optional database-type refresh script reads `.env` and requires `NEXT_PUBLIC_SUPABASE_PROJECT_ID`; review the target project carefully because generated output comes from that remote schema:

```powershell
npm run db:types-refresh
```

### Build and Route Verification

`npm run build` passed on December 13, 2026. TypeScript verification and route generation completed. The application route set includes the storefront, book details, checkout and confirmation, account/profile/orders/reviews/wishlists, information pages, `/api/webhooks/stripe`, `/api/cron/reconcile`, `/api/cron/security-audit`, and the development-only `/dev-tools` route. Exact filesystem routes are maintained under [app/](app/).

```text
Storefront: /
Catalog: /book/[slug]
Checkout: /checkout, /checkout/success
Authentication: /user/auth/signin, /user/auth/signup, /user/auth/change_password
Account: /user/profile, /user/profile/change_address, /user/orders, /user/order/[orderId]
Public user content: /user/profile/public/[username], /user/reviews/[username],
  /user/wishlist/[username], /user/wishlist/token/[token], /user/wishlist/shared/[username],
  /user/wishlist/shared/token/[token]
Information: /infos/privacypolicy, /infos/returnpolicy, /infos/shippinginfo, /infos/tos
APIs: /api/webhooks/stripe, /api/cron/reconcile, /api/cron/security-audit
Development-only UI: /dev-tools
```

The build reports application routes according to the current Next.js build output. Route generation does not verify database availability, authorization correctness, or payment delivery.

### Directory Structure

```text
app/                  App Router pages, route handlers, checkout and account flows
components/           Shared storefront, catalog, layout, cart, forms and UI
data/                 Domain schemas, actions, services, repositories and mappers
providers/             User/cart reducers and catalog state providers
hooks/                 Search and interaction hooks
utils/                 Supabase clients, errors, network helpers, audit and seed utilities
supabase/migrations/   14 migration files; ownership-RLS correction is production-applied
__tests__/             Jest app, component, data, hook, provider and utility tests
__tests__/integration/ Opt-in local Supabase integration tests
__mocks__/             Framework/external dependency mocks
public/                Static assets
database.types.ts      Generated Supabase type declarations
jest.config.ts         Jest and coverage configuration
next.config.ts         Next.js image, compression and security-header configuration
proxy.ts               Selected route session handling
package.json           Scripts and dependency declarations
```

## Getting Started

### Prerequisites

- Node.js compatible with the project lockfile and npm; the current GitHub Actions workflow uses Node.js 25.
- A Supabase project with the checked-in migrations applied for application data, authentication, policies, and RPCs. A local development project can be run with the Supabase CLI.
- Stripe test-mode publishable/secret keys and a webhook signing secret to exercise checkout.
- Upstash Redis REST credentials for shared rate limiting. Sensitive operations fail closed when required rate-limit configuration is unavailable.
- hCaptcha site key and matching CAPTCHA configuration in Supabase Auth for signup/sign-in.

### Install Dependencies

```powershell
npm ci
```

### Configure Environment Variables

Copy `.env.example` to `.env.local` in the repository root and replace every placeholder with the appropriate value. The template includes application, integration-test, and tooling variables; integration credentials must point only to a disposable database. Environment files are ignored by Git except for the placeholder-only `.env.example`; never commit real credentials.

| Variable | Purpose / exposure |
| :--- | :--- |
| `NEXT_PUBLIC_SUPABASE_DB_URL` | Supabase project API URL; used by browser/server clients |
| `NEXT_PUBLIC_SUPABASE_PUBLIC_KEY` | Supabase publishable/anon key; public client configuration |
| `SUPABASE_SECRET_KEY` | Supabase server-only secret/service-role credential; never expose to the browser |
| `DEV_TOOLS_ALLOWED_SUPABASE_URL` | Exact development Supabase API origin allowlist for destructive DevTools actions |
| `SUPABASE_INTEGRATION_URL` | Local Supabase API URL for integration tests only |
| `SUPABASE_INTEGRATION_ANON_KEY` | Local integration-test anon key |
| `SUPABASE_INTEGRATION_SERVICE_KEY` | Local integration-test service-role key; use only with disposable local Supabase |
| `NEXT_PUBLIC_SUPABASE_PROJECT_ID` | Project reference used by the optional remote type-refresh script |
| `NEXT_PUBLIC_HCAPTCHA_SITE_KEY` | Browser-visible hCaptcha site key |
| `HCAPTCHA_SECRET` | hCaptcha server secret |
| `STRIPE_SECRET_KEY` | Stripe server secret; use test mode for development |
| `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Browser-visible Stripe publishable key |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook signature verification secret |
| `CRON_SECRET` | Bearer secret required by cron endpoints |
| `UPSTASH_REDIS_REST_URL` | Upstash Redis REST endpoint for shared rate limiting |
| `UPSTASH_REDIS_REST_TOKEN` | Upstash Redis REST token; server-only |

The application runtime uses the Supabase URL/public key and server secret. Configure Stripe test keys and the matching webhook signing secret to exercise checkout, hCaptcha credentials and Supabase Auth CAPTCHA settings to exercise authentication, and Upstash credentials for rate-limited actions. Set `CRON_SECRET` to invoke protected cron routes. The three `SUPABASE_INTEGRATION_*` values are needed only for database integration tests and must point to local Supabase; `DEV_TOOLS_ALLOWED_SUPABASE_URL` is needed for destructive development tools; `NEXT_PUBLIC_SUPABASE_PROJECT_ID` is only needed for the optional type-refresh script.

`SUPABASE_SECRET_KEY`, `UPSTASH_REDIS_REST_TOKEN`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, and `CRON_SECRET` are server-only secrets. Never prefix them with `NEXT_PUBLIC_` or expose them to the browser. The Supabase public key and Stripe publishable key are intended for browser use. Configure the matching hCaptcha secret in the Supabase Auth dashboard; application code consumes the site key/token.

The `/api/cron/reconcile` and `/api/cron/security-audit` endpoints require `CRON_SECRET`; configure any scheduler to send the matching authorization header. DevTools audit events are delivered opportunistically during development actions, with the security-audit endpoint available for manual recovery. Do not schedule that endpoint with Vercel Cron: Vercel invokes cron jobs only on production deployments, where DevTools is disabled. Supabase `pg_cron` deletes `audit_logs` rows older than 90 days daily at 12:00 UTC. IP-based limiting and security-audit metadata use only a syntactically valid `x-real-ip`; they ignore `cf-connecting-ip` and `x-forwarded-for`. Production verification confirmed the generated `vercel.app` hostname is the only production hostname and HTTPS is enabled. Recheck the trust boundary before adding a custom domain, proxy, or alternate origin.

`DEV_TOOLS_ALLOWED_SUPABASE_URL` is a server-only safety allowlist for destructive `/dev-tools` actions. Set it to the exact API origin of the intended development Supabase project; actions are blocked unless it matches `NEXT_PUBLIC_SUPABASE_DB_URL`. Do not point it at production or a customer database.

The type-refresh script uses `NEXT_PUBLIC_SUPABASE_PROJECT_ID` in `.env.local`. It generates types from the configured remote Supabase project, so confirm the target before running it.

### Start Development

1. Start a local Supabase project or provision a development Supabase project.
2. Apply the checked-in migrations to that development database and confirm the configured Auth/CAPTCHA behavior.
3. Add the required local environment variables.
4. Start Next.js:

   ```powershell
   npm run dev
   ```

5. Open `http://localhost:3000`.
6. For local Stripe webhook testing, install the Stripe CLI separately and forward events to `http://localhost:3000/api/webhooks/stripe`; set its generated signing secret as `STRIPE_WEBHOOK_SECRET`.

Seed/reset tools use service-role access and may delete or replace database data. They fail closed unless `DEV_TOOLS_ALLOWED_SUPABASE_URL` matches the configured Supabase URL. Run them only against a disposable development project, never production or a customer database.

### Production Verification

```powershell
npm run lint
npm run test
npm run build
```

Before enabling live payments, also verify migration history and RLS in the target project, keep the `/dev-tools` runtime guard in place, test discount redemption and payment/webhook retries against a disposable database and Stripe test account, and confirm tax/shipping rules. Passing the commands above alone is not production certification.

## Deployment Readiness (PR 3)

PR [#151](https://github.com/ArturN31/bookstore/pull/151) moves the deployment-readiness work from local implementation to verified production configuration. The production environment is hosted on Vercel and uses Supabase for persistence. The following records the deployed controls and the remaining operator checks; a completed roadmap checkbox alone is not evidence that a provider setting or scheduled invocation was verified.

### Database migrations and row-level security

Migration [`20261208162500_enforce_authenticated_row_ownership.sql`](./supabase/migrations/20261208162500_enforce_authenticated_row_ownership.sql) replaces permissive authenticated insert policies with ownership checks for `users`, `shopping_carts`, `shopping_cart_items`, `book_reviews`, and `wishlist`. Cart-item inserts require the referenced cart to belong to the authenticated user. The migration was applied to the production Supabase project on 2026-12-12.

Post-deployment, `supabase migration list --remote` showed local and remote migration histories in sync. Read-only catalog queries confirmed RLS remains enabled on all 15 public tables and that the five insert policies have the intended ownership checks. The disposable-database ownership integration suite passed with 2/2 tests:

```powershell
npm run test:db:ownership-rls
```

The integration test helper rejects non-loopback Supabase API URLs. Do not run mutation-based RLS tests against production; verify production policy definitions through read-only metadata queries instead.

### Trusted client IP and Vercel deployment protection

Rate-limited application requests and security-audit metadata use only a syntactically valid Vercel `x-real-ip` value. The application ignores `cf-connecting-ip` and `x-forwarded-for`; for rate-limited requests in production, a missing or invalid `x-real-ip` is an error rather than silently accepting a client-supplied alternative. Security-audit records use `unknown` when the trusted value is unavailable. Vercel documents `x-real-ip` as equivalent to its overwritten `x-forwarded-for`.

The production deployment succeeded on 2026-12-12 with this behavior. An unauthenticated request to its generated Vercel deployment URL redirects to Vercel SSO, and the browser shows a valid HTTPS connection. The user confirmed this generated `vercel.app` hostname is the only production hostname; there is no custom domain or separately managed application origin to configure. Vercel operates the app origin behind its platform. The lock icon confirms TLS for the visited hostname; it does not by itself verify proxy-header trust, which is covered by the deployed `x-real-ip` implementation and focused tests.

### Scheduled payment reconciliation

[`vercel.json`](./vercel.json) schedules only `GET /api/cron/reconcile`, once daily at 03:17 UTC. On Vercel Hobby, execution may occur any time during the 03:00–03:59 UTC hour. The route requires `Authorization: Bearer <CRON_SECRET>`; Vercel Cron supplies the configured `CRON_SECRET` automatically. The route reconciles pending orders older than 30 minutes and unmatched webhook events older than 15 minutes, processing at most 50 of each per run. It is not a substitute for immediate webhook processing.

If any record fails reconciliation, the route preserves per-record details in the response, logs the partial failure, and returns HTTP 500 with `success: false` so monitoring can detect it. Vercel Cron does not retry failed invocations. The project has `CRON_SECRET` configured and a production deployment containing the schedule completed on 2026-12-12. The Vercel Cron Jobs dashboard shows `/api/cron/reconcile` as Active with trigger `17 3 * * * UTC`. A manual invocation from the Vercel dashboard on 2026-12-12 returned HTTP 200 in 3.11 seconds with user agent `vercel-cron/1.0`. On 2026-12-13, confirmed the unattended scheduled run occurred; the production Observability showed one HTTP 200 request in the preceding 12-hour window, consistent with the scheduled 03:17 UTC run. This confirms successful scheduled delivery and that the route authorization passed. An unauthenticated manual request to the generated cron URL redirects to SSO; that request did not include `CRON_SECRET` and did not run reconciliation.

Vercel's built-in alerting is available on Pro and Enterprise plans; error-anomaly alerts require Observability Plus and may not be useful at this project's once-daily, low-volume traffic. The route logs failures and returns HTTP 500, which can be reviewed in Vercel Logs. The user chose to defer automated alert configuration for this personal project; revisit if it becomes an actively used store or requires prompt incident notification.

Do not schedule `/api/cron/security-audit` in production: it processes the development-only DevTools audit outbox.

## Known Limitations

See [Known Issues & Limitations](#known-issues--limitations) and [Future Roadmap](#future-roadmap) for current risks and planned work.

## Known Issues & Limitations

### Commerce Completion

1. **Tax and shipping scope:** tax defaults to zero, and shipping methods/prices use UK postcode zones; confirm applicable business, tax, and fulfillment requirements.
2. **Payment scope:** the UI supports Stripe card payment only. Alternative payment methods are not implemented as complete server-validated flows.
3. **Cross-system recovery:** Stripe and Supabase do not share a transaction. Checkout attempts to recover an order after an ambiguous RPC result and cancel an orphaned PaymentIntent when no order exists. Local integration tests cover replaying an initially unmatched webhook after its order appears, and the same-PaymentIntent test-mode failure→retry→success flow was verified in local and production checkout. Production webhook delivery HTTP response codes were not separately captured; other partial failures and reconciliation edge cases still need verification.

### Discounts and Promotions

Discount preview is informational; final order creation is authoritative. The `20261022130000_enforce_checkout_discount_redemptions.sql` migration adds a database trigger that validates active status, date window, minimum subtotal, global usage, and per-user usage while the order transaction inserts its discount relation. It increments usage atomically and releases the reservation when an order transitions from pending to failed/cancelled. A focused local Supabase integration suite covers date/minimum rejection, global/per-user limits, release behavior, and concurrent reservation. The migration is part of the production-verified migration history; run the suite against disposable local Supabase after changes to this workflow.

### Administration and Operations

`/dev-tools` is a personal-project development console for seeding books, reviews, carts, wishlists, orders, and discounts, adding generated data, and resetting the database. The page returns not found outside `NODE_ENV=development`, and all exported server actions independently enforce the same runtime guard before privileged work. Its seed/reset operations use the service role and can destroy data; keep the server private and verify that the configured Supabase project is the development database before running them.

There is no reviewed production RBAC/admin console. The reconciliation route is configured with `CRON_SECRET` and a daily Vercel Cron schedule; automated alerts are deferred, and Vercel does not retry failed invocations.

### Public Profiles and Community Features

Public profile, review, and wishlist routes follow the [Privacy Model and Data Exposure](#privacy-model-and-data-exposure). Their visibility settings are independent; a private profile does not by itself revoke a public review, public username wishlist, or existing private wishlist bearer link. No social feed, messaging, or moderation workflow is implemented.

### Security, Accessibility, and Observability

- Production rate limits depend on correctly configured Upstash credentials and trusted proxy headers; prevent direct-origin access and header spoofing.
- Re-verify deployed Supabase migrations, RLS policies, and service-role-only RPC permissions after future schema/security changes; PR 3's current production verification is documented above.
- CSP includes `'unsafe-inline'` and `'unsafe-eval'`; assess nonce/hash hardening alongside Next.js/MUI/Stripe compatibility.
- DevTools mobile and focused accessibility fixes are complete and verified; no complete WCAG audit, automated axe suite, or browser E2E suite is configured for the full application.
- Existing Lighthouse artifacts record mobile performance 71 and accessibility 90; the artifacts are not current audit runs or accessibility certification.
- Pull-request CI runs Jest, ESLint, production build/type checks, local migration reset, and local Supabase integration tests. A full browser E2E suite and automated accessibility checks are not configured.
- The generic security-audit logger does not durably retry failed audit inserts; the separate durable outbox applies to DevTools events only.
- DevTools distributed tracing and automated alerts remain deferred; structured lifecycle logs, console metrics, durable audit outbox delivery, and 90-day retention are implemented for this development-only console.
- A safe `.env.example` template is included, but complete deployment-specific environment validation is not provided.

## Roadmap

### Future Roadmap

The roadmap lists remaining work based on the audited local checkout; completed work is recorded in the section below.

### PR 2: Commerce Requirements and Payment Methods

- [ ] Confirm tax calculation, shipping coverage/pricing, cancellation, refund, and order-state requirements.
- [ ] Verify cancellation/refund and inventory behavior under real database/payment integration tests.
- [ ] Add alternative payment methods only as complete server-validated and recoverable flows.

### PR 4: Application Security and Reliability

- [ ] Harden CSP with a compatible nonce/hash strategy where feasible.
- [ ] Add dependency/security checks and secret scanning to release workflows.
- [ ] Replace unvalidated RPC/external payload assumptions with runtime validation.
- [ ] Make retry logic explicit for transient failures and idempotent operations.
- [ ] Add alerting and backlog/age metrics for reconciliation failures; Vercel Cron does not retry failed invocations.
- [ ] Decide whether general security-audit events require durable delivery; the current outbox is specific to DevTools.
- [ ] Add browser E2E coverage for critical authentication, checkout, order, and privacy journeys.

### PR 5: Production Administration

- [ ] Build a protected production administration surface separate from `/dev-tools`.
- [ ] Add server-enforced roles/claims and caller authorization for every privileged operation.
- [ ] Add inventory, order, and discount administration with auditable changes.
- [ ] Add review moderation and audit-log browsing.
- [ ] Add sales analytics and controlled bulk catalog/customer operations.

### PR 6: Privacy and Community

- [ ] Keep the exposure contract documented and test it at SQL/RLS and route boundaries as features evolve.
- [ ] Consider social/community features only after privacy rules, data exposure, moderation, and user controls are explicitly designed and documented.

### PR 7: Accessibility and Mobile Experience

- [x] **Step 1 — Complete an initial source and browser audit.** Audited the homepage at 320, 375, 768, and 1280 CSS-pixel viewport widths (900px high), inspected its accessibility tree, performed a keyboard tab pass, and reviewed shared card, search, consent, cart, form, and modal implementations. No source fixes were made during this audit.
  - **Scope limitation:** this is a targeted initial audit, not a complete WCAG 2.2 AA assessment. Screen readers and other assistive technologies, contrast measurement, 200%/400% zoom, all customer routes, and complete checkout/auth/filter/drawer workflows were not tested. Source-level risks below need browser and assistive-technology verification as part of their fix steps.
  - **High — product cards are not keyboard-operable links or buttons.** [components/books/bookCard/BookCard.tsx](components/books/bookCard/BookCard.tsx) attaches navigation to a MUI `Card` `onClick`; the card is exposed as a generic element, not a link/button, and cannot be activated with the keyboard. This affects catalog cards as well as the bestseller carousel.
  - **High — the closed cart is still exposed and tabbable.** [components/CartSidebar/CartSidebar.tsx](components/CartSidebar/CartSidebar.tsx) always renders `role="dialog" aria-modal="true"` and only moves the closed panel offscreen with a transform. The closed dialog remained in the accessibility tree and its offscreen close button remained in tab order. The dialog also lacks an accessible name and does not implement open-state focus management or Escape-to-close behavior.
  - **High — bestseller cards are substantially clipped on mobile.** In [components/books/BooksCarousel/BooksCarousel.tsx](components/books/BooksCarousel/BooksCarousel.tsx), the 220px card sits in an internal horizontal-scroll viewport measuring 71px at 320px wide and 102px at 375px wide; the screenshot at 320px shows only part of the card. The corresponding measured viewport widths were 479px at 768px and 991px at 1280px. No page-level horizontal overflow was measured at these widths (document width matched the available client width); that does not resolve the internal clipping.
  - **High — the fixed header can hide keyboard focus.** During the tab pass at 320px, focus reached the search, cart, and account controls while [components/layout/Header.tsx](components/layout/Header.tsx) had translated the header above the viewport after scrolling. The hide-on-scroll behavior must not leave keyboard focus on visually hidden controls.
  - **Medium — dialog semantics and focus behavior are inconsistent.** [OrderCancelModal.tsx](<app/user/order/[orderId]/components/OrderCancelModal.tsx>) displays a custom overlay without dialog semantics, an accessible name, Escape handling, or focus management. [PrivacySettingsModal.tsx](<app/user/profile/public/[username]/components/Settings/PrivacySettingsModal/PrivacySettingsModal.tsx>) has a named modal dialog and handles Escape/body scroll locking, but does not manage initial focus, contain focus, or restore focus on close. The cart has the related closed-state and focus issues described above.
  - **Medium — interactive control semantics need correction.** [components/layout/UserNavbar/UserBtn.tsx](components/layout/UserNavbar/UserBtn.tsx) places a `role="button"` element inside the actual menu-trigger button rendered by [components/ui/CustomPopoverWithList.tsx](components/ui/CustomPopoverWithList.tsx). [SearchBar.tsx](components/layout/UserNavbar/SearchBar/SearchBar.tsx) places `role="combobox"` and expanded state on a wrapper rather than the input; [SearchOutput.tsx](components/layout/UserNavbar/SearchBar/SearchOutput.tsx) assigns `role="option"` to suggestion buttons, and the active suggestion is not connected to the input with `aria-activedescendant` or DOM focus. [useSearchNavigation.ts](hooks/SearchBar/useSearchNavigation.ts) changes the active index for arrow keys, but screen-reader announcement/selection behavior has not been verified.
  - **Medium — form controls have missing or incomplete accessible names.** [components/formItems/PasswordField.tsx](components/formItems/PasswordField.tsx) has no accessible name or pressed/state announcement for its visibility button. Its `aria-describedby` points to `${id}-helper`, but the current auth-form call sites do not render matching helper elements. [DeleteReviewModal.tsx](app/user/reviews/components/DeleteReviewModal.tsx)'s confirmation `TextField` and [PrivateWishlistShareLink.tsx](<app/user/profile/public/[username]/components/Settings/PrivacySettingsModal/PrivateWishlistShareLink.tsx>)'s read-only share URL input have no associated labels. Ensure all error/help text is programmatically associated.
  - **Medium — landmarks and headings are invalid or ambiguous.** The homepage contains nested `main` landmarks ([components/layout/RootLayoutContent.tsx](components/layout/RootLayoutContent.tsx) and [app/page.tsx](app/page.tsx)) and [components/consent/ConsentBanner.tsx](components/consent/ConsentBanner.tsx) adds a second `h1`. [components/HomepageHero.tsx](components/HomepageHero.tsx) uses `dt`/`dd` without a `dl`. Hero statistic labels render at 7–8px on small screens and need a legibility review.
  - **Medium — consent choice is not respected after reload.** On the 320px homepage, selecting **Reject All** set `sb_consent_prefs` with `analytics:false` and dismissed the banner; after a full page reload, the privacy banner appeared again. Investigate cookie parsing/initialization in [components/layout/SessionProviderWrapper.tsx](components/layout/SessionProviderWrapper.tsx), [providers/ConsentProvider.tsx](providers/ConsentProvider.tsx), and [components/consent/ConsentBanner.tsx](components/consent/ConsentBanner.tsx).
  - **Medium — visible focus and reduced motion are incomplete.** [PrivacySettingsToggleSwitch.tsx](<app/user/profile/public/[username]/components/Settings/PrivacySettingsModal/PrivacySettingsToggleSwitch.tsx>) removes the outline without supplying a visible focus style. The reduced-motion rules in [app/globals.css](app/globals.css) do not target the bestseller carousel's `scroll-smooth` element.
  - **Browser checks:** on the homepage, page-level horizontal overflow was absent at all four tested widths. This finding is limited to the tested page and does not establish reflow for other routes or zoom levels.
- [x] **Step 2 — Fix the homepage's mobile layout and verify its navigation panels.**
  - [x] Remove the carousel's mobile-only 96px horizontal padding, allow cards to shrink to the available viewport up to their 220px desktop width, and move its 44px navigation targets into the heading-to-carousel gap on small screens. At 320, 375, 768, and 1280px, the carousel viewport measured 167, 198, 479, and 991px; the first card measured 167, 198, 220, and 220px respectively. The homepage had no document-level horizontal overflow at these widths.
  - [x] Keep the hide-on-scroll header visible when keyboard focus enters or remains within it. In the 320px browser check, scrolling hid the unfocused header; focusing its home link made it visible, and further scrolling while that control retained focus did not hide it.
  - [x] Verify narrow-screen panels at 320px: the filter drawer filled the 320×900 viewport without horizontal overflow; the open cart remained 288×900 and fixed in place while the document scrolled. Cart content scrolling with populated data was not assessed.
  - **Scope:** this completes the homepage carousel/header fixes and the mobile cart/filter layout checks for this step. Responsive verification of checkout, auth forms, profiles, and other routes remains in Step 7.
- [x] **Step 3 — Make catalog and navigation controls keyboard-accessible.**
  - [x] Make the book-card content a named Next.js link and keep wishlist/cart actions as independent controls outside the link. Add a visible keyboard focus outline and use an article landmark for each card.
  - [x] Remove nested interactive elements from the account trigger; use one descriptively named button and add arrow-key, Home/End, Escape, and focus-return behavior to the shared menu.
  - [x] Put combobox semantics and expanded/controlled/active-descendant state on the search input; expose results as non-tabbable listbox options so keyboard navigation stays on the input; announce loading and empty/error states.
  - [x] Verify keyboard behavior for the search hook, shared menus, sort options, and filter drawer. Focused component/hook suites passed; a live browser keyboard/assistive-technology walkthrough remains part of Step 7 because the local Supabase service was unavailable during this pass.
- [ ] **Step 4 — Correct dialog and drawer behavior.**
  - [x] **4.1 — Name the cart dialog.** Associate its dialog role with the visible “Your Cart” heading and verify its accessible name in a component test.
  - [x] **4.2 — Remove the closed cart from the accessibility tree and tab order.** The closed panel now has `inert` and `aria-hidden`, no dialog role or dialog-only labeling, while retaining its slide-out transition. Closing from a focused cart control blurs that control before applying the closed state. Component tests verify closed-state semantics, hidden controls, preserved transition class, and focus clearing.
  - [x] **4.3 — Complete the cart keyboard lifecycle.** Opening focuses the Close cart control, Tab stays contained within the dialog, Escape closes it, and a non-tabbable backdrop closes it on pointer interaction. Document body scrolling is locked while open, focus attempts outside the dialog are redirected back inside, and close/backdrop/checkout paths restore focus to the cart trigger. The trigger exposes `aria-expanded` and `aria-controls` for the open state.
  - [x] **4.4 — Correct order-cancellation dialog semantics and focus behavior.** The confirmation has a programmatic name and modal semantics, initially focuses the non-destructive “Keep Order” action, traps Tab navigation, redirects focus attempts back into the dialog, closes on Escape when a cancellation is not pending, and restores focus to the opener when dismissed. The focused component tests verify naming, initial focus, focus containment, Escape dismissal, and focus restoration. Manual browser and assistive-technology verification remains in Step 4.7.
  - [ ] **4.5 — Complete privacy-settings dialog focus behavior.** Manage initial focus, contain focus, and restore focus after close while preserving its existing name and Escape/body-scroll behavior.
  - [ ] **4.6 — Verify the filter drawer’s dialog name and keyboard lifecycle.** Check Escape/backdrop dismissal, focus behavior, and scrolling without making background controls available.
  - [ ] **4.7 — Run keyboard checks across the updated dialogs and drawers.** Record manual results and remaining exceptions; automated component tests alone do not complete this verification.
- [ ] **Step 5 — Complete consent, form, status, and document semantics.** Make saved consent choices survive a full reload and keep the banner dismissed when a valid preference cookie exists; reproduce and verify the Reject All case. Name the password visibility control and expose its state; associate password help/error text; label the delete-review confirmation and wishlist-share fields; ensure validation and async feedback are announced; correct the nested `main`, duplicate `h1`, and definition-list markup; make small-screen statistic text legible. Acceptance: choices persist and match the stored preference, controls have programmatic names/descriptions, status changes are announced, and each page has a coherent landmark and heading structure.
- [ ] **Step 6 — Verify visual accessibility and motion preferences.** Provide visible focus styles for all custom controls; measure text and control contrast; ensure reduced-motion preferences disable or materially reduce non-essential animation and smooth scrolling; test 200%/400% zoom, text resizing, touch-target sizing, and responsive reflow. Record measurements and any justified exceptions.
- [ ] **Step 7 — Add automated checks and complete the full assessment.** Add axe checks for key customer journeys (home/catalog/search, auth/forms, cart/checkout, reviews, and profile/privacy); run keyboard-only checks across those flows and manual assistive-technology checks; audit checkout, filters/drawers, public profiles/wishlist, review forms, and DevTools at mobile and desktop sizes. Re-run the targeted checks after fixes, document remaining exceptions, and regenerate Lighthouse reports. Acceptance: no unresolved critical/serious automated findings in covered journeys, manual results are recorded, and no claim of WCAG conformance is made without a complete assessment.

### PR 8: Performance and Load

- [ ] Regenerate comparable mobile/desktop reports and improve the mobile performance baseline.
- [ ] Measure query, Realtime, and application behavior under representative load, including the reconciliation batch/backlog boundary.

### Completed Work

#### Deployment Readiness

- [x] Applied `20261208162500_enforce_authenticated_row_ownership.sql` to production on 2026-12-12. Read-only checks confirmed migration history is synchronized, RLS is enabled on all 15 public tables, and ownership checks are in place for inserts to `users`, `shopping_carts`, `shopping_cart_items`, `book_reviews`, and `wishlist`.
  - [x] The ownership integration suite passed 2/2 against the disposable database. No mutation-based RLS tests were run against production.
- [x] Deployed validated `x-real-ip` handling for rate limiting and security-audit metadata. The generated deployment hostname redirects unauthenticated requests to Vercel SSO; the user confirmed it is the only production hostname and the browser reports HTTPS. No separate custom domain or origin is configured.
- [x] Configured Vercel Cron for `/api/cron/reconcile` at `17 3 * * * UTC`, with `CRON_SECRET` set in Vercel. The schedule dashboard showed Active; a manual dashboard invocation returned HTTP 200 with `vercel-cron/1.0`, and the user confirmed an unattended scheduled invocation returned HTTP 200 on 2026-12-13.
  - [x] Reconciliation returns HTTP 500 and logs partial record errors; Vercel Cron does not retry. Automated alerts were explicitly deferred for this personal project; review Vercel Logs if an issue needs investigation. The DevTools audit route is not scheduled.
- [x] Added a placeholder-only `.env.example`; environment files remain ignored except for that template.

#### Checkout and Webhook Recovery

- [x] Run the discount-redemption integration suite against local Supabase.
  - [x] Local verification (2026-12-07): all 4 discount-redemption integration tests passed and the local migration history showed all 13 checked-in migrations applied, including `20261022130000_enforce_checkout_discount_redemptions.sql` and `20261205130000_keep_stock_reserved_for_retryable_payment_failures.sql`.
- [x] Test payment/webhook failure and retry flows against local Supabase and Stripe test environments.
  - [x] Local Supabase webhook recovery: retain and replay the same `order_not_found` event ID when its order appears. Failed card attempts remain retryable on the same PaymentIntent without releasing inventory; cancellation releases reserved stock and bestseller counts once, and a later cancellation does not reverse a paid order. Reconciliation cancels stale retryable intents after 30 minutes. Checkout, webhook, and reconciliation tests passed locally.
  - [x] Distinguish an expected missing order from a failed order lookup during reconciliation; a focused route test verifies that database errors are reported.
  - [x] Stripe test-mode delivery (2026-12-07): `stripe listen` forwarded separate `payment_intent.payment_failed` and `payment_intent.succeeded` trigger events to `http://localhost:3000/api/webhooks/stripe`; both returned HTTP 200. The app logged `ORDER_NOT_FOUND` for each, so these events verified signature/delivery handling only, not order transitions. They were separate trigger fixtures, not a failure-to-success sequence on one PaymentIntent.
  - [x] Verify failure-to-success retries for the same PaymentIntent through Stripe test-mode webhooks.
    - [x] Stripe test-mode end-to-end verification (2026-12-07): in the local checkout against local Supabase, a Stripe insufficient-funds test card returned “Your card has insufficient funds” and kept the order reserved for retry. Retried from the same checkout with Stripe's success test card. Stripe CLI event queries filtered with `--delivery-success=true` confirmed `payment_intent.payment_failed` followed by `payment_intent.succeeded` for the same PaymentIntent (GBP 31.68; both events had `pending_webhooks: 0`). The checkout confirmation page showed both payment and fulfillment status as `PAID`. The test order remains in the local database. Test mode only; no live charge.
    - [x] Local route-unit coverage: `__tests__/app/api/webhooks/stripe/route.test.ts` verifies `payment_intent.payment_failed` and `payment_intent.canceled` are forwarded to the transaction RPC; the targeted Jest run passed all 11 tests (`--coverage=false` avoids applying the global coverage threshold to this single-file run).
    - [x] Local checkout-form retry coverage: `__tests__/app/checkout/useCheckoutForm.test.tsx` simulates a declined attempt followed by success with mocked Stripe, verifying the same order and PaymentIntent client secret are reused without creating a second checkout; the targeted Jest run passed all 19 tests. This is not an end-to-end Stripe verification.
- [x] Final deployment verification:
  - [x] After PR #145 was merged, applied the seven migrations missing from production in timestamp order: `20261111185200_enforce_discount_code_uniqueness.sql`, `20261112192700_add_dev_tools_book_write_guard.sql`, `20261125185000_create_dev_tools_audit_outbox.sql`, `20261127183000_schedule_audit_log_retention.sql`, `20261203164500_retry_unmatched_checkout_webhooks.sql`, `20261204153000_prevent_duplicate_checkout_sales_count.sql`, and `20261205130000_keep_stock_reserved_for_retryable_payment_failures.sql`. A subsequent remote migration listing confirmed all 13 local and remote migration versions match.
  - [x] Production checkout: the checkout displayed “Test Mode Enabled”; an insufficient-funds attempt with the Stripe test card ending `9995` showed the retry state, then a retry with the test card ending `4242` reached the order confirmation page with payment status `PAID` and fulfillment state `PENDING`. The Stripe payment details show a failed attempt followed by success on the same PaymentIntent. The Transactions list correctly shows only its final Succeeded state; a separate failed transaction row is not expected. This verifies checkout retry and order payment state. The webhook delivery HTTP response codes were not separately captured.

#### DevTools Work

- [x] Require an explicit `DEV_TOOLS_ALLOWED_SUPABASE_URL` match before destructive seed/reset operations.

- [x] Make all development seeding and generated-data commands collision-aware, capacity-bounded, and safe to retry:
  **Original failure evidence (updated after Step 5):** [generateBook.ts](utils/db/dbSeed/generateBook.ts) previously had an unbounded fill loop; it now plans normalized title/author keys with bounded attempts and additive book commands preflight stored keys. [generateReview.ts](utils/db/dbSeed/generateReview.ts) previously could return fewer than requested; it now plans within finite user/book capacity and additive review commands preflight stored pairs. Multi-table additive writes now authorize once before the first write and compensate failed order/cart batches where possible; remaining checks and integration coverage are tracked below.

  **Rate-limit requirement:** `/dev-tools` is currently limited to 10 privileged actions per hour. Treat one user-initiated command as one rate-limited write operation: candidate generation, deduplication, capacity calculation, preflight reads, and internal batches/retries must not consume additional rate-limit hits. Perform the check at most once per command, immediately before beginning its database writes; reject invalid commands, invalid target configuration, and preflight failures before consuming a write allowance. Do not weaken fail-closed behavior or allow internal loops to call the limiter repeatedly.
  - [x] Inventory every generator and write path used by full reset and individual commands; findings and database constraints are recorded below.
  - [x] Define canonical comparison rules before generating candidates: books by normalized title plus author (case/whitespace-insensitive); reviews by `(user_id, book_id)`; discounts by normalized code; users by normalized email and username independently; cart items by `(cart_id, book_id)`; wishlists by `(user_id, book_id)`. Order items have no schema-defined natural key beyond their primary key and foreign keys, so do not impose pair uniqueness. Candidate keys are compared against both stored keys and keys reserved in the current batch.
  - [x] Fetch only the existing keys needed for a command, merge them with keys reserved in the current batch, and reject candidates that collide with either set. Do not rely on Faker randomness, UUIDs alone, or a database exception as the normal deduplication strategy.
  - [x] Replace retry-until-count loops with bounded candidate generation. Calculate remaining capacity for constrained pairs (especially reviewable user/book combinations) and fail before writing if the exact requested count cannot be met, reporting the available capacity; never loop indefinitely or silently return fewer records as success.
  - [x] Make requested count semantics explicit: add exactly the requested number of new unique records or fail before writing, unless the UI explicitly offers a partial-count mode and reports requested/available/created counts.
  - [x] Preflight complete related batches before inserts: validate references, uniqueness within/across tables, order item composition, discount eligibility/capacity, and generated user identities. Keep generated relationships consistent with the users/books actually present rather than fixed fixture IDs.
    - [x] Add pre-write reference and basic shape validation for additive sales batches (order users, item books/orders, discount references, duplicate IDs, quantities, and prices).
    - [x] Validate additive sales order composition and financial consistency before authorization or writes: every order has items, line prices match current books, subtotals match line items, discounts match their referenced rules, and totals match subtotal/discount/shipping/tax.
    - [x] Validate assigned sales discounts before authorization or writes: active date window, minimum subtotal, supported per-user limits, order status, and remaining global usage capacity.
    - [x] Validate generated user email and username identities for valid/non-empty values and normalized batch uniqueness before creating Auth identities.
  - [x] Define partial-failure and retry behavior for multi-table generation. Prefer transactional persistence for a generation batch where practical; otherwise track completed stages, surface partial results, and make retry safe without duplicating records.
  - [x] Preserve the 10-per-hour privileged-action limit without charging for generation loops: one limiter check at most per user-requested command, after non-mutating validation/preflight and immediately before writes. Ensure no per-row/per-batch/per-retry checks; test that preflight-only/invalid requests do not consume a write allowance and actual write attempts are limited exactly once.
  - [x] Return actionable outcomes to the dev-tools UI (inserted count, skipped collisions if intentionally supported, exhausted capacity, and failed stage); do not report success after unchecked insert errors or ignored `Promise.all` results.
  - [x] Add deterministic unit tests for canonical-key collisions, existing-database collisions, batch-internal duplicates, capacity exhaustion, exact-count behavior, sequential repeated generation, cleanup failures, and command error reporting.
  - [x] Extract reusable service helpers from `DevToolsService.ts` into `DevToolsServiceUtils.ts` and add a focused `DevToolsServiceUtils` test file.
  - [x] Evaluate concurrent additive writes against local Supabase (2026-11-11): the local database had 100 books and 5 discounts with no normalized-key collisions. A controlled concurrent insert probe confirmed both identical book title/author pairs and identical discount codes were accepted (2 of 2 inserts each); probe rows were removed.
    - Decision: add a case-insensitive unique constraint for discount codes, which checkout trims and uppercases before exact-code lookup. Do not add global uniqueness for book title/author because different editions can share those fields; use an atomic dev-tools-scoped write guard if concurrent additive book generation must be prevented.
  - [x] Add a case-insensitive database uniqueness guard for discount codes, validated with a concurrent insert integration test.
  - [x] Add an atomic dev-tools-scoped guard for concurrent additive book writes without imposing global title/author uniqueness; the guarded insert RPC serializes additive book batches and checks natural-key conflicts within its transaction.
  - [x] Add local Supabase repeat-run and fixture-preservation integration tests:
    - [x] Books: exact inserted counts on repeat runs, distinct natural keys, pre-existing fixture preserved, and test rows cleaned up.
    - [x] Discounts: exact inserted counts on repeat runs, distinct normalized codes, pre-existing fixture preserved, and test rows cleaned up.
    - [x] Reviews: exact inserted counts on repeat runs, distinct user/book pairs, pre-existing fixture preserved, and test rows cleaned up.
    - [x] Wishlists: exact inserted counts on repeat runs, distinct user/book pairs, pre-existing fixture preserved, and test rows cleaned up.
      - [x] Plan requested wishlist pairs without materializing the full user/book Cartesian product; capacity is still checked exactly before writes.
    - [x] Orders: complete order/item batches use current database users/books and only test-owned fixtures are cleaned up.
    - [x] Carts: exact cart/item batches use current database users/books, preserve a pre-existing cart, and clean up test-owned rows.
  - [x] Keep full reset semantics separate from additive generation: the full-reset action and seed runner both require development mode and an exact allowlisted database target before creating an admin client or clearing data. Additive generation commands remain separate handlers and insert only new rows; rollback paths target only IDs confirmed as created by that command.

  **Generator/write-path inventory (2026-11-01):**

  | Data | Generator/write paths | Database uniqueness / relationship constraints | Legacy risk to address |
  | --- | --- | --- | --- |
  | Books | `generateBook.ts`; full reset `seedCatalog`; `addBooks` | Primary key; Stripe product ID unique. No global unique title/author constraint. | Additive command preflights title/author keys and inserts through a transaction-scoped advisory-lock RPC that rejects concurrent natural-key conflicts. |
  | Reviews | `generateReview.ts`; full reset `seedMarketActivity`; `reviewBomb` | Primary key; unique `(user_id, book_id)`; book/user foreign keys. | Additive command now loads existing `(user_id, book_id)` keys before planning, then fails on insufficient remaining capacity. |
  | Users / Auth identities | `generateUsers.ts`; full reset `seedIdentities` via Supabase Auth then `users` | `users.id` primary key and username unique; Auth email uniqueness is enforced by Supabase Auth. | Batch email/username candidates are checked with bounded attempts. Full-reset identity creation now removes previously created Auth identities if a later identity/profile stage fails and reports cleanup failures. |
  | Discounts | `generateDiscounts.ts`; full reset `seedCatalog`; `seedDiscounts` | Primary key; Stripe coupon ID unique; unique index on `upper(btrim(code))`. | Additive command preflights normalized codes; the unique index rejects concurrent case/space variants. |
  | Orders and order items | `generateOrders.ts`; full reset `seedMarketActivity`; `addSales` | Order primary key; Stripe session/payment-intent IDs unique; item primary key and order/book foreign keys. No unique `(order_id, book_id)` constraint. | Generator now receives the users selected/created by its caller and uses their IDs instead of fixture IDs. Repeated books within an order remain allowed by schema and generator. |
  | Order discounts | `generateOrders.ts`; full reset and `addSales` | Primary key and order/discount foreign keys; no unique constraint, but `reserve_checkout_discount` rejects applying the same discount twice to one order. | Generator tracks usage only within one invocation; generated orders must remain consistent with discount reservations/status transitions. |
  | Shopping carts/items | Full reset `seedMarketActivity`; `addCarts` | Cart primary key/user foreign key; item primary key and unique `(cart_id, book_id)`. | Additive command uses fetched current user/book IDs and plans items before writing. It removes confirmed inserted carts/items after later-stage failures; ambiguous insert outcomes require verification before retrying. |
  | Wishlists | Full reset `seedMarketActivity`; `addWishlists` | Primary key; unique `(user_id, book_id)`; user/book foreign keys. | Additive command reads current pairs and filters them, but full reset path does not share that preflight helper. |

  **Exact-count behavior:** Generation commands are all-or-nothing with respect to the requested count: if preflight shows insufficient capacity, return the requested and available counts without writing any records. Do not silently downgrade to a partial result.

  **Rate-limit contract:** One user-initiated command is one write operation. Validate input, plan candidates, calculate capacity, and perform preflight reads before checking the limiter. If these steps fail, do not consume an allowance. Check the 10/hour limiter at most once per command, immediately before the first database write; internal batches or retries do not check it again. Keep enforcement fail-closed.

  **Execution order:** (1) inventory/schema audit (complete); (2) canonical keys and exact-count/rate-limit behavior (complete); (3) bounded, pure candidate planning and capacity reporting (complete); (4) additive-command existing-key preflight and current relationship IDs (complete); (5) single write authorization boundary, staged failure reporting, compensation, and write-result checks (complete); (6) add deterministic unit coverage (complete); (7) add local-Supabase repeat-run and fixture-preservation integration tests (complete); (8) validate dev-tools UI feedback and reset/additive separation (complete: command success/error messages are surfaced, reset uses its dedicated action, and additive commands use the command action). Keep each numbered stage as a separate task/PR-sized change; do not begin the next stage until its predecessor is reviewed and tested.

- [x] Bring Jest coverage for all `app/dev-tools/` production code to 100% statements, branches, functions, and lines. Coverage was explicitly collected across the full directory and all uncovered behavior was tested.
  - [x] Cover every DevTools repository query path, including order/cart rollback deletes (100% statements, branches, functions, and lines).
- [x] Add concise, accurate JSDoc to application functions where it adds useful context, documenting purpose, parameters, and return values so code is easier to revisit and maintain. Avoid duplicating information already clear from names and types.

- [x] Complete DevTools structured logging, metrics, and durable security audit delivery; distributed tracing and automated alerts are deferred for this personal, development-only project.
  - [x] Record DevTools admin actions and rejected access attempts with authenticated actor IDs where available and action/outcome metadata in `audit_logs`.
  - [x] Define audit-delivery requirements: persist an audit intent before any privileged DevTools mutation and do not proceed if that intent cannot be stored; retry delivery of completion/outcome events; retain audit rows for 90 days, then delete older entries automatically.
  - [x] Implement and validate the durable outbox, protected worker endpoint, retries, stale-intent recovery, and idempotent delivery; add tests for write failures and recovery.
  - [x] Attempt outbox delivery after DevTools audit events are queued and keep the protected endpoint for manual recovery. Do not configure Vercel Cron: it runs only on production deployments, where DevTools is disabled.
  - [x] Use Supabase `pg_cron` to delete `audit_logs` entries older than 90 days daily at 12:00 UTC; verify scheduled-job registration and retention behavior locally.
  - [x] Add structured DevTools command lifecycle logs for validated commands and full resets via `console.info`; include action, command where applicable, actor ID when known, outcome, and duration, without raw error details.
  - [x] Reuse structured lifecycle events for command volume, duration, and outcomes, and emit a low-cardinality rate-limit rejection event without actor/IP data; test emitted events. Metrics are development-console signals, not persistent aggregates or a dashboard.
  - [x] Defer distributed tracing for the personal, development-only DevTools: existing lifecycle logs already capture action duration/outcome, and there is no tracing backend. Revisit stage-level diagnostics if troubleshooting needs arise.
  - [x] Defer automated DevTools alerts for this personal, development-only project; failures are logged to the console and audit delivery can be inspected or manually recovered through the protected endpoint. Revisit if DevTools becomes an always-on service or an alerting channel is added.

- [x] Complete DevTools accessibility and mobile verification.
  - [x] Assess DevTools keyboard navigation, focus, names, live announcements, and text contrast in the browser at 320px and desktop widths; document findings below. This was a browser/DOM assessment, not a screen-reader audit.
    - Finding: the action buttons and Clear Buffer control have accessible names and are reachable in keyboard order; native focus outlines are visible. The Reset control's name does not communicate its destructive effect, though a warning is adjacent.
    - Finding: the scrolling System Log has no `role="log"`/live-region semantics and is skipped in keyboard tab order, so new entries are not announced and the log cannot be deliberately keyboard-scrolled.
    - Finding: slate-400 text on white measures about 2.63:1 (telemetry labels and action descriptions); slate-600 on black measures about 2.78:1 (log timestamps). Both are below 4.5:1 for normal text.
    - Finding: the shared root layout's `<main>` wraps the DevTools page's own `<main>`, creating nested main landmarks.
    - Finding: DevTools scan/pulse animations have no `prefers-reduced-motion` override.
  - [x] Fix accessibility findings in focused changes and add automated checks where practical.
    - [x] Converted the DevTools inner `<main>` to a neutral wrapper, responsive heading, keyboard-focusable named log region, separate polite status feedback, destructive reset name, and darker accessible text.
    - [x] Added scoped `prefers-reduced-motion` overrides and disabled smooth log scrolling when reduced motion is preferred.
    - [x] Verified the focused component/page test suite: 54 tests pass across the System Log, action controls, telemetry, and page.
  - [x] Assess the DevTools layout at 320px, 375px, 768px, and 1280px browser widths. At 320px, document width is 326px; the 60px heading reaches x=326px and causes 6px of horizontal overflow. No overflow was measured at the wider viewports. Action controls remain within the viewport and their labels wrap; measured heights range from 41px to 61px.
  - [x] Fix mobile findings and verify the updated layouts at the same target viewports.
    - [x] Reduced the 320px heading size and verified browser document widths at 320, 375, 768, and 1280px: 305, 360, 753, and 1265px respectively, with no horizontal overflow.

### Completed Security Work

- [x] Restrict `/dev-tools` and every exported server action to development mode; other environments return not found or reject the action.
- [X] Extend CI with lint, TypeScript/build, migrations, database integration, and E2E gates.

This repository is a personal engineering project demonstrating a full-stack bookstore. It does not provide a support contact, service-level commitment, or production operations team. Do not treat the demo as an operated retail service without the deployment, security, legal, and payment work listed above.

## Engineering Decisions and Tradeoffs

### Why Supabase

Supabase supplies PostgreSQL, Auth, SSR-friendly session integration, and Realtime with a small operational footprint. The tradeoff is a requirement for explicit RLS, well-scoped service-role usage, and reviewed migrations that are applied consistently to every environment.

### Why Server Actions

Server Actions reduce custom mutation API boilerplate and integrate with App Router forms and transitions. They are callable server endpoints: every exported action must validate untrusted input, authenticate the caller, authorize the requested resource, and apply abuse controls independently of whether its UI route is visible.

### Why Reducers Instead of Scattered Local State

Cart and user state have multi-step transitions and asynchronous refresh paths. Reducers provide explicit, unit-testable transitions; ephemeral input state remains local to pages/components.

### Why Separate State and Action Contexts

Separating state from actions lets mutation-only consumers avoid rerenders tied to unrelated state changes. Keep this pattern where profiling supports it and avoid creating duplicated sources of server state.

### Why Seeded Development Data

Faker-generated related data supports UI development and test setup. Full reset and service-role seed utilities are destructive and must remain restricted to disposable development environments.

## Conclusion

The workspace provides a broad bookstore prototype with domain-oriented code, 14 migration files, database-backed webhook idempotency, atomic discount reservation, and a substantial Jest suite. PR 3's ownership-RLS correction is applied to production and its migration/policy state was checked read-only; the test suite verifies mutation behavior against disposable local Supabase. December 13, 2026 lint and production-build/type checks passed. The December 19 full Jest run passed with 100% coverage in all four configured metrics; refer to [Verification Snapshot](#verification-snapshot) for counts and scope.

The project has verified test-mode checkout recovery, a production HTTPS hostname, and an unattended daily reconciliation invocation. This does not certify live-mode payments, tax/shipping compliance, complete accessibility, or commercial production operations. The next highest-value work is reconciliation alerting/backlog visibility, a browser E2E suite, CSP hardening, runtime validation of RPC/external data, and a full accessibility assessment. The personal-project DevTools console remains development-only, service-role privileged, and destructive by design.
