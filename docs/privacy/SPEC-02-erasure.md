# SPEC-02 — Current-Owned-Data Erasure Status

**Policy:** 2.0
**Status:** Desktop target coverage is statically mapped; no real erasure has been run or released. Web and full-device erasure are unavailable.
**Related:** SPEC-01 (manifest), ADR-002 (inert historical retention), ADR-003 (export)

## Next V2 candidate — exact readable-profile erasure

The following is a future all-data candidate, distinct from the scoped Desktop route described
below; it is not current behavior or an available operation. Under ADR-004, any future
user-triggered erasure must have an exact, inventoried scope of active
readable profile data and its declared metadata/ledger records on each supported platform. It
must verify its postcondition and report partial failure truthfully. It must not scan or delete
unrelated browser keys, profiles, external backups, or the retired
`open3dcalc_pii_vault` database. The candidate manifest and tests must name the exact local keys
and platform adapters before an operation can be authorized or advertised. Migration-source
cleanup remains a separate explicit post-verification choice under SPEC-05; erasing a destination
profile does not imply migration-source cleanup.

## 1. Current implementation status

The Desktop manifest and policy now map the bounded candidate plan to the exact SQLite tables,
storage rows, renderer-local legacy keys, and owned file patterns below. Focused static tests verify
that target parity and that unsupported drift blocks availability. This establishes inventory
coverage only; it is not evidence of a real profile erase or release approval. No delete-all
operation has been run. A `completed` status alone is not success; completion requires main's final
target rescan and receipt, and the independent safety review remains a release gate.

The route's exact scope is:

- SQLite `storage` rows: `open3dcalc_pwless_customers_v1`,
  `open3dcalc_pwless_quotes_v1`, and `open3dcalc_pwless_history_v1`;
- legacy-key rows in SQLite `storage`: `open3dcalc_customers_v1`, `open3dcalc_quotes_v1`,
  `open3dcalc_history_v2`, and `open3dcalc_migration_done_v2`;
- the consent record `open3dcalc_consent_v1` (removed last);
- six SQLite PII tables: `customers`, `quotes`, `quote_items`, `history_entries`, `pii_stage`,
  and `legacy_residue`; and
- exact app-owned file patterns: the current erasure snapshot and its PID-suffixed temporary,
  UUID-named legacy erasure snapshot files/metadata, and `.open3dcalc-import-<timestamp>.tmp`
  staging files.

During an explicitly authorized Desktop renderer-clear request, the Electron renderer also removes
and verifies absence of only these historical v1.14.0 `localStorage` keys before acknowledging:
`open3dcalc_customers_v1`, `open3dcalc_quotes_v1`, and `open3dcalc_history_v2`. Unrelated keys and
preferences remain untouched. This is limited to the Desktop Electron origin; it does not access
or clear the Web origin. The renderer acknowledgement proves only that renderer-owned state was
cleared; it is not proof of overall erasure.

This is scoped Desktop-profile PII erasure, not full-device or all-app-data erasure. Automated tests
use synthetic fixtures only; no real profile was accessed or erased. A completion receipt may
report only its verified postcondition and does not promise physical overwrite.

The candidate Desktop scope does not cover browser/Web stores, the database file, preferences,
arbitrary app data, or user-selected exports/backups outside the exact approved app-owned file
patterns. It does not promise secure physical overwrite. Full-device and Web erasure remain
unavailable; no real-profile Desktop erasure has been run. Do not tell users or release materials
that all current local data, migration sources, external copies, or historical data have been
erased; do not provide instructions for bypassing a lock.

Consent withdrawal is a separate, non-destructive action. It preserves all stored PII and only
revokes the receipt; it does not call a purge or this erasure route. Web withdrawal may retain a
durable IndexedDB lock that pauses PII hydration/use while the app shell remains available. On
Desktop, main persists a durable withdrawal lock before receipt readback. The renderer closes its
gate and clears in-memory PII at initiation; if the result is ambiguous it queries status only to
reconcile, stays locked, and exposes a retry rather than treating the withdrawal as successful.
After a confirmed withdrawal, explicit reconsent persists and verifies a new receipt before main
releases the lock. Withdrawal preserves stored PII.

This is an engineering status statement, not a determination of legal duties, legal basis, or
whether any particular withdrawal satisfies a legal requirement.

## 2. Data that may remain

No claim is made that the complete set of local or historical data has been erased. This includes:

- data in the retired `open3dcalc_pii_vault` IndexedDB database;
- retired migration, quarantine, preimage, and legacy targets;
- migration-source values; and
- exports, backups, or other copies outside the application's current profile stores.

These bytes and copies may remain. The vault and other historical targets must remain outside
any future erasure scope unless separately inventoried and authorized; this restriction is not
evidence that their contents were deleted.

Existing origin and migration policy remains governed by SPEC-01 and SPEC-05. In particular,
the explicit migration and its source-preservation/cleanup rules are not changed by this status
specification; migration does not constitute erasure.

## 3. Operational and release gate

Any release/promotion claiming full deletion remains blocked until all of the following are
completed and explicitly authorized in the future. The scoped Desktop route must not be described
as full deletion while its correctness/security review is pending:

1. Complete, platform-specific inventory of relevant data stores, migration sources, and copies.
2. A complete implementation for the approved full-deletion scope, with truthful failure
   reporting and no unapproved scope expansion.
3. Tests that verify the declared postconditions, refusal/failure behavior, and data-integrity
   boundaries on every supported target.
4. Future explicit product/owner authorization for the operation and its release claim. This
   specification does not decide what legal authorization may be required.

Until then, do not advertise full-device erasure/delete-all or purge as available or complete.
A durable Web lock may remain engaged and pause PII hydration/use, while the app shell remains
available; do not provide instructions for bypassing it.

## 4. Per-record actions and channel boundaries

This specification concerns full-device/all-surfaces erasure, not ordinary per-record actions.
A record-level delete, where available, does not establish that all local or historical data is
erased. Full-device erasure remains unavailable across channels; do not infer support or
completion from the scoped Desktop PII route or channel-specific storage/migration behavior.
