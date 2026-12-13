# Roadmap

## Completed this turn
6. [x] Portfolio PDF report export — exportPortfolioReport (jsPDF: gradient cover, stat cards, donut charts, trend chart, past-months table); "Download Portfolio Report (PDF)" button on /portfolio. Verified: real 13MB PDF downloaded in preview.
7. [x] Cross-device sync for settled/hidden ledger flags — ledger_month_flags table; lib/ledgerMonthFlags.ts + useLedgerFlagsSync (loads on sign-in/focus, app-wide in App.tsx); localStorage stays as offline cache. Verified: toggle → 200 upsert + cloud read.
8. [x] Net Worth page (/net-worth) — Savings page card after Portfolio; edit mode toggles auto-tracked sources (savings by type, ledger lended/borrowed) and manual assets/liabilities; computeNetWorth; net_worth_items table synced via cloud.

## In progress (this turn)
1. [x] AI bulk transactions — buddy-ai generates `[ADD_TRANSACTIONS:{...}]`, BuddyAI.tsx confirms & inserts (undo-able)
2. [x] Current Value toggle — per-category dropdown (CurrentValueDropdown) on Savings, Portfolio and via cards; projections applied to Savings, Investments, Portfolio, Dashboard, This Month Saved, Emergency Fund. Withdrawals never grow. Original/Current rows shown in Portfolio hero + Past Months table and Dashboard Savings & Investments card. Tests: src/test/currentValue.test.tsx (6 passing).
3. [x] Undo/Redo system (50 moves) — actionHistory.ts wired into all mutations (transactions, salary_budget, incoming, outgoing, savings, ledger_entries); ActionHistorySync in App.tsx scopes history per user; route /menu/undo + "Undo Actions" row in Menu. Verified end-to-end in preview: add → undo removes row → redo restores it (checked in DB).
4. [x] Calculator buttons smoother & easier to touch — FloatingCalculator rewritten: 72-76px keys, onPointerDown instant press + haptics, keyboard press feedback, aria-labels on every key, desktop keyboard hint badges + footer hint
5. [x] "Other" savings entry with a custom name becomes its own category everywhere (customName input + addCustomSavingsType in handleSave; test: src/test/customSavingsTypes.test.ts)

## Notes
- Undo history is client-side (localStorage per user), capped at 50 actions. Transaction undo covers the transaction row itself, not the linked incoming/outgoing/ledger side effects.
- Current Value: withdrawals (negative amounts) are never grown; gating happens inside project().

## Current request
- [ ] Add user-controlled page visibility and make dashboard/card calculations respect disabled pages
- [ ] Remove explanatory microcopy from cards across the requested finance views
- [ ] Remove Smart Alerts from Financial Health and preserve custom ledgers when deleting month-specific records
- [ ] Extend undo/redo coverage to edits across every app page
- [x] Full Net Worth item/category edit and removal controls
- [x] Phone-safe centered Current Value dropdown
- [x] Compact portfolio report, at most two pages with all details
- [x] Dashboard Net Worth total before Financial Health
- [x] AI milestone awards and chat-based badge removal
- Signed-in UI and live AI chat checks were unavailable: own-account sign-in failed and temporary test-user creation was declined. Pure logic tests passed; report and dropdown were exercised independently in the browser.
