# Brightdesk Database — Offline-First and Rust Implementation Status

**Repository:** `Brightdesk-Database`  
**Scope:** This standalone application only. Brightdesk Suite is separate.  
**Current overall state:** **Not yet evidenced**.

## Rust native support inventory

No Rust Cargo workspace or `src/rust-engine.js` wrapper is currently present on main.

**Candidate workload to profile:** Profile large local record scans, sorting/filtering, indexed search and CSV/import preflight. Keep database transactions and validation semantics in the existing data layer; add Rust only to a measured, isolated CPU-heavy part.

Required outcome:
- Add a small Rust N-API component only where profiling proves a benefit for local database processing.
- Preserve local transactions, schema validation, constraints, indexes and data-integrity guarantees; do not move authoritative writes outside the existing persistence layer.
- Keep an equivalent JavaScript fallback and package/test native loading explicitly.
- Rust must be deterministic, bounded, validate inputs, avoid panics across N-API and remain network-free.
- Benchmark the same synthetic local dataset in JavaScript and Rust, including memory and query latency.

## Offline-first acceptance record

| Requirement | Status | Evidence / commit |
| --- | --- | --- |
| Clean offline installation and first launch | Not yet evidenced | Outstanding |
| Create, edit, save, close and reopen local databases | Not yet evidenced | Outstanding |
| Product workflow: tables, fields, records, queries, sort/filter, search and reports offline | Not yet evidenced | Outstanding |
| Local import/export and validation | Not yet evidenced | Outstanding |
| Interrupted write and database recovery | Not yet evidenced | Outstanding |
| Local workflow continues during loss of connectivity | Not yet evidenced | Outstanding |
| Optional update/language-resource failure affects only that feature | Not yet evidenced | Outstanding |
| Approved optional functionality returns without app restart | Not yet evidenced | Outstanding |
| Outbound destinations limited to approved official update/resource hosts | Not yet evidenced | Outstanding |
| No records, query contents, filenames or paths leave the device | Not yet evidenced | Outstanding |
| Installed fonts/dictionaries/language resources work offline | Not yet evidenced | Outstanding |
| Offline schema migration and existing-data preservation | Not yet evidenced | Outstanding |
| Rust native operation, JS fallback and real local DB call site | Not yet evidenced | Outstanding |
| Rust format, Clippy, Cargo tests and Node/N-API integration tests | Not yet evidenced | Outstanding |
| Windows packaged runtime verification | Not yet evidenced | Outstanding |
| macOS packaged runtime verification | Not yet evidenced | Outstanding |
| Linux packaged runtime verification | Not yet evidenced | Outstanding |

## Evidence format

Record repository, full commit SHA, product version, OS/version/architecture, isolation method, test procedure, results, dataset characteristics, benchmark and CI/report link. Use synthetic records. Never record real customer records, query text or local database paths.

Do not mark any row complete based only on documentation or compilation.
