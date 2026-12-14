# Local database import and export

> **Status:** Product implementation brief. It is not a claim that every operation is already implemented.

## Scope

Brightdesk Database owns table schemas, field types, records, relations, validation, transactions and export semantics. Shared local processing may provide file inspection and progress contracts for larger operations.

## Required behaviour

- Accept only explicit local file selection or a file already in the product workspace.
- Detect format from file contents and validate structure, size, record count, nesting and decompression limits before processing.
- Show a preview of the proposed schema and representative rows before committing an import.
- Validate field mappings, types, required values and duplicate behaviour before writing.
- Commit a complete import transactionally or leave the prior database unchanged.
- Run large import/export work away from the renderer's main thread and report stage, row progress and cancellation state.
- Write exports to a temporary file and replace the destination only after successful completion.
- Keep original imported files unchanged and record a local recovery point where appropriate.

## Ownership

Database owns schema migrations, relational rules, transaction boundaries, conflict policy and data-loss warnings. Common Libraries owns only product-neutral contracts. Engine may supply signature inspection and safe file metadata.

## Acceptance checks

Test malformed files, misleading extensions, oversized input, duplicate columns, invalid types, foreign-key failures, transaction rollback, interrupted export, cancellation and export/reimport fidelity.