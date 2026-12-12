# Microsoft Power Fx source intake — Brightdesk Database

Upstream: https://github.com/microsoft/Power-Fx/tree/main  
Licence: MIT; the original upstream LICENSE is included here.  
Source snapshot date: 2026-12-12.

Copied original C# source files: Core Engine, TexlParser, DType, TexlFunctionSet, BuiltinFunctionsCore, Interpreter RecalcEngine, EvalVisitor and ParsedExpression.

Power Fx is Microsoft's open-source, spreadsheet-like formula language. It may be useful for local/offline calculated fields, record expressions and validation rules. It is not the Microsoft Access database engine or a complete replacement for Excel formulas. These C# files are source snapshots only and are not connected to Brightdesk Database's Electron/JavaScript runtime. The project has a broader dependency graph; full dependency closure, local .NET integration, licence review and functional tests are required before use.

No Microsoft account, Power Apps service, Graph, cloud endpoint, OneDrive, SharePoint, file syncing, CDN or remote service code is included. Keep Brightdesk branding original and run any future integration offline.
