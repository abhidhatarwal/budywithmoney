# Architecture rules
- Net Worth page and dashboard must use the shared Net Worth hook and row merger so user overrides and exclusions produce identical totals.
- Buddy chat owns milestone badge awards and removals; layout must not automatically recreate deleted badges.
- Portfolio reports use compressed canvas charts, quantitative analysis, all investment totals (including Emergency Fund), and colorful category/holdings/monthly autoTable tables without individual transaction history or monthly share percentages.
- Page visibility is stored per user and gates navigation, routes, and module-derived dashboard totals so disabled modules contribute nothing.
- User-initiated data edits across app pages record reversible operations in shared history, including linked effects and month-specific ledger changes.