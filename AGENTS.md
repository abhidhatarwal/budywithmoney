# Architecture rules
- Net Worth page and dashboard must use the shared Net Worth hook and row merger so user overrides and exclusions produce identical totals.
- Buddy chat owns milestone badge awards and removals; layout must not automatically recreate deleted badges.
- Portfolio reports use compressed canvas charts and full multi-page colorful autoTable tables covering every category, holding, month, entry, and Emergency Fund without WinAnsi glyph corruption.
- Page visibility is stored per user and gates navigation, routes, and module-derived dashboard totals so disabled modules contribute nothing.
- User-initiated data edits across app pages record reversible operations in shared history, including linked effects and month-specific ledger changes.