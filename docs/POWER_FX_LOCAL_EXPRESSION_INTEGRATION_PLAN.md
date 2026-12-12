# Brightdesk Database — local expression-engine integration plan

## Current Brightdesk data model

Brightdesk Database currently owns a local schema made of tables, fields and rows. The existing field types are text, number, date, email, URL, checkbox and select. Records are validated and queried locally by the Brightdesk database service.

There is no calculated-field type or formula engine in the current schema. Do not change existing saved databases or silently add formula fields as part of the Microsoft source import.

## Microsoft source already preserved

- Fluent UI Web Components 3.2.6 source snapshot: UI controls only; not loaded in the runtime.
- Microsoft Power Fx source snapshot: MIT-licensed C#/.NET code; not a JavaScript library and not connected to the Node/Electron renderer.
- Source and license provenance remain recorded in the existing vendor directories and [Microsoft source import map](MICROSOFT_SOURCE_IMPORT_MAP.md).

The complete Fluent UI dependency closure (FAST, Fluent tokens and supporting utilities) still needs a local pinned browser bundle before any UI control can be used.

## Proposed first feature: calculated fields

A future Brightdesk calculated field could be a read-only field whose value is computed from other fields in the same record. A formula must be stored separately from the current literal field value and evaluated locally.

Proposed first-release boundaries:
- Same-row field references only; no cross-table lookup or remote data.
- Deterministic, side-effect-free functions from a Brightdesk-approved allowlist.
- Typed output compatible with the target field type.
- Explicit parse, type, missing-reference and evaluation errors.
- Bounded formula length, expression depth, operation count and execution time.
- No arbitrary JavaScript, reflection, file access, process execution, network calls or connector functions.
- Calculated values are not manually editable; source field changes trigger local recomputation.
- Export calculated values as ordinary cell values where the target format requires it, while preserving formulas in Brightdesk's own project format.

## Power Fx integration boundary

Power Fx is a C#/.NET engine. The copied source cannot be called directly from a normal Electron renderer. Before using it:
1. Resolve the exact .NET project/package dependency graph and preserve every MIT/third-party notice.
2. Test whether a minimal subset can be built as a locally packaged native library or self-contained helper on Windows, macOS and Linux.
3. Evaluate startup size, runtime availability, NativeAOT compatibility and cross-platform support. Do not assume Power Fx supports the desired NativeAOT path without proof.
4. Define a versioned, bounded request/response API in the shared Brightdesk Engine boundary. The request contains only the current record's allowed field values and formula.
5. Keep all formula evaluation in-process/local to the installed app. No hosted Power Fx service, Power Apps connectors, Microsoft sign-in or network dependencies.
6. If the dependency or runtime cost is unsuitable, keep the source as reference and implement a smaller Brightdesk-owned expression language after a documented compatibility decision.

Do not add a system-wide .NET installation requirement for customers or a network-downloaded runtime.

## Fluent UI controls

Use Fluent UI only for appropriate local presentation controls such as buttons, checkboxes, selects and dialogs. Keep Brightdesk table editing, schema validation, keyboard behaviour, data state, local save and export under Brightdesk control. Do not change the visual brand to Microsoft's.

## Verification gates

- Legacy database documents load and save without schema migration.
- Formula parse/type/evaluation errors do not corrupt records.
- Test nulls, dates, numbers, strings, empty fields, invalid references, division-by-zero, long expressions and malicious input.
- Repeat evaluation with identical inputs and prove deterministic output.
- Verify recalculation order and that only affected records are recomputed.
- Test CSV export and local project save/reopen.
- Run offline tests on packaged Windows, macOS and Linux applications.
- Generate dependency and licence reports for the selected .NET components.

## Current status

**Source snapshots only; no expression engine or Fluent UI runtime integration is complete.** The existing Brightdesk database schema and local service remain unchanged. This document records a future calculated-field design and the proof required before adopting Power Fx.