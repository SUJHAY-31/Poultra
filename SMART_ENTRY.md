# Smart Entry

Smart Entry is an authenticated, owner-scoped form for mortality, feed consumed, water consumed, sample average body weight and eggs. Enter measurements for a single farm and batch, review the result, then confirm once.

## Enable on the existing Supabase project

1. Apply `supabase/migrations/202612070001_smart_entry.sql` to the existing database using a privileged migration connection. Use the project's existing base tables and policies.
2. Set `VITE_ENABLE_SMART_ENTRY=true` and rebuild or restart Vite. The flag defaults to off for projects without the migration.
3. Sign in as the owner of an existing farm with a batch. The farm population should be reconciled with the batches before recording mortality.

## Records and calculations

The database locks the farm and batch during submission. Each request UUID is unique per actor and exact retries return the original submission. The transaction saves the submitted measurements and canonical events, reduces farm and batch counts for mortality, updates the batch's average weight, and projects eggs into Egg Production. Feed and water are measured quantities. The current slice leaves inventory stock untouched and avoids posting costs from consumption. Alerts prefer Smart Entry's daily feed totals, with legacy data available for days without canonical entries.

Blank fields produce no events. An explicit zero is stored when valid. Mortality and weight are limited to the current farm date in Asia/Kolkata so older records cannot overwrite the current weight or change a prior opening balance. An authenticated caller can read only their own authorized submissions and events. The UI offers English and Tamil labels, local IndexedDB drafts, confirmation, recent activity and same-key retry after an uncertain result.

## Verification and remaining scope

The build and existing alert test passed. The migration was verified with embedded PostgreSQL against fixture base tables. Browser checks used intercepted responses to verify the mobile form, explicit zero, draft persistence, confirmation, same-key retry and activity. A migration credential and live database verification are still required.

Pending work includes organization and employee assignments, shed and shift context, append-only corrections, offline app shell and automatic synchronization, feed stock movements, sales and accounting, verified veterinary workflows, natural-language extraction, voice and document entry, and the complete broiler acceptance scenario.
