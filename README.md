# Buddy with Money

A personal finance, budgeting, savings/investment, ledger, net worth, and AI coaching web & mobile app built with **React**, **TypeScript**, **Vite**, **Tailwind CSS**, **Supabase**, and **Capacitor**.

## Key Features

- **Dashboard & Salary Cycles**: Real-time summary across Incoming, Outgoing, Planned Budget, Budget Spent, Budget Remaining, Money You Can Spend, Emergency Fund, Investments, Net Worth, Financial Health, and charts — bucketed by calendar month or custom `salary_date` cycle.
- **Page Visibility Gating**: Per-user toggles (`user_page_settings`) for Budget, Transactions, Savings, Incoming, and Outgoing that gate routes, bottom tabs, swipe navigation, and Dashboard totals.
- **Monthly Budget & Spending Calendar**: Auto-seeded budget categories, Copy Last Month (names only), variance tracking, and a color-coded Spending Calendar.
- **Transactions & Linked Balances**: Multi-filter search, receipt attachments, and linked `Deduct From` / `To Be Paid` adjustments on Incoming, Outgoing, Bank Accounts, Vouchers, and Credit Card Bills ledgers.
- **AI Receipt Scanning & Share-Target Inbox**: Multimodal receipt extraction (`scan-receipt`), PWA Share Target (`/share-receive`) + SMS/UPI parser (`parse-share`), and Unsettled Inbox sorting (`/transactions/inbox`).
- **Incoming, Outgoing & Custom Ledgers**: Default and custom ledgers, `synced` across-month ledgers, recurring `EMIs` with duration tracking, per-month `settled` / `hidden` flags (`ledger_month_flags`), partial adjustments (`ledger_adjustments`), and PDF export.
- **Savings, Current Value & Portfolio Reports**: Regular savings + `Emergency Fund`, custom `"Other"` category creation, per-category monthly compound `Current Value` projections, and compact 1–2 page canvas-charted Portfolio PDF reports (`exportPortfolioReport`) plus full Excel/PDF exports.
- **Net Worth**: Auto-tracked savings and unsettled ledger balances merged with user overrides, exclusions, reclassifications, and manual assets/liabilities (`net_worth_items`).
- **Undo / Redo History**: Per-user 50-action reversible history (`/menu/undo`) covering budget, incoming, outgoing, transactions (including linked balance adjustments), unsettled inbox, savings, emergency fund, big spendings, net worth, and ledger edits/flags.
- **Buddy AI & Badges**: Context-aware AI assistant (`buddy-ai`) with monthly report generation and chat-driven milestone badge awards/removals.
- **Big Spendings, Trips, Splits, Friends & Calculators**: Large one-off expense tracking, group trip expense splitting & settlement, friend IOU records, friend search/activity/badge sharing, 6 financial calculators, floating calculator, 7 appearance palettes + dark mode, 10 currencies, beta toggles, and 4-digit PIN / biometric App Lock.

## Setup

1. Copy `.env.example` to `.env` and fill in your Supabase project credentials:
   ```bash
   cp .env.example .env
   ```
2. Apply all SQL migrations in `supabase/migrations/` to your Supabase Postgres instance (`supabase db push` or SQL Editor).
3. Deploy the Supabase Edge Functions in `supabase/functions/` (`buddy-ai`, `scan-receipt`, `parse-share`, `delete-account`) and configure `LOVABLE_API_KEY`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, and `SUPABASE_SERVICE_ROLE_KEY`.
4. Install and run locally:
   ```bash
   npm install
   npm run dev
   ```

## Commands

- `npm run dev` — Start Vite dev server on port `8080`
- `npm run build` — Build production bundle in `dist/`
- `npm run lint` — Run ESLint
- `npm test` — Run Vitest unit tests (`vitest run`)
- `npm run preview` — Preview production build
