# Brightdesk Database — Offline-First and Rust Implementation Status

**Repository:** `Brightdesk-Database`  
**Scope:** This standalone application only. Brightdesk Suite is separate.  
**Current overall state:** **Not yet evidenced**.

## Ribbon and toolbar, 2 January 2027

Branch `feat/settings`.

- **What it does:** File, Options, Ribbon and toolbar lists everything on the ribbon behind arrows, with the pictures of the ribbon, and changes the small buttons in the title bar. The choices are kept on this computer. Nothing here makes a request.
- **Commands and results (Linux x86_64 container, Node.js 26.15.1, Electron from package-lock):**
  - `npm test`: 613 passed, 0 failed.
  - `BRIGHTDESK_OFFLINE_E2E=1 xvfb-run -a node --test tests/settings-pages.e2e.test.js`: 1 of 1 passed. In a real window with the network off, the list is compared with the ribbon itself, and a button is added to the title bar, moved, pressed, removed and still there after the window loads again. No request was attempted.
- **Windows and macOS:** outstanding until the checks have run there.

## Settings in one place, 2 January 2027

Branch `feat/settings`, made from `976b8b58e3751a29316eeac69f53f203560450b1`.

- **What it does:** File, Options shows every setting as groups of pages, with a search. Each switch is kept on this computer. Nothing here makes a request.
- **Commands and results (Linux x86_64 container, Node.js 26.15.1, Electron from package-lock):**
  - `npm test`: 619 tests: 602 passed, 0 failed, 17 skipped.
  - `BRIGHTDESK_OFFLINE_E2E=1 xvfb-run -a node --test tests/settings-pages.e2e.test.js`: 1 of 1 passed. In a real window with the network off, every page opens, every switch is turned over and back, and search finds a setting. No request was attempted.
- **Windows and macOS:** outstanding until the checks have run there.

## Rust native support inventory

The earlier main-branch snapshot had no Rust Cargo workspace or native wrapper. This implementation branch now adds a small Rust N-API parser for large local CSV/TSV imports; it is verified by CI on the latest recorded branch commit, but not yet verified by exercising the installed customer app.

**Selected workload:** CSV/TSV parsing for imports of at least 64 KiB. The existing JavaScript parser remains the reference and fallback. The Rust path enforces the existing 50 MiB file and 250,000-cell limits, strict quoting, CRLF and embedded newline handling, and UTF-8 parsing. Rust performs no filesystem or network access.

Implementation present on this branch:
- Rust workspace, locked dependencies and root toolchain pin at Rust 1.101.0.
- `rust/crates/brightdesk-engine` implements bounded comma/tab-delimited parsing and Rust unit tests.
- `src/rust-engine.js` loads the native addon and supports native-required CI mode.
- `src/file-service.js` routes large local CSV/TSV imports through Rust when available; all other cases use the existing JavaScript parser.
- `scripts/build-native.js` builds Windows/Linux native modules and universal macOS (arm64/x86_64).
- Electron packaging includes and unpacks the native module for Database only.
- Rust parser integration tests, offline import tests and a parity-checked 50,000-row benchmark are present.
- The product installer workflow installs Rust 1.101.0, runs formatting/Clippy/Cargo tests, benchmark and Node tests with native loading required.

Required verification still outstanding:
- Execute the current workflow to completion and fix any failures on this branch.
- Confirm benchmark results show a meaningful benefit; adjust the 64 KiB threshold or disable native routing if performance does not justify it.
- Verify actual native module loading and CSV/TSV import in packaged Windows, macOS and Linux builds.
- Confirm JavaScript fallback remains usable when the addon is unavailable.
- Keep Rust local-only, deterministic, bounded, validated and network-free.
- Record exact platform/commit/test/benchmark evidence in this document when available.
 

Additional platform-build CI evidence (run 50499191370, tested branch commit `152e9c24e848bab7a33425993fee5c580586cfce`):
- Test job passed: Rust format, Clippy, Cargo tests, native addon build, 50k-row CSV benchmark, full npm test suite with native required, release preflight and dependency audit.
- Benchmark parity: 50,000 rows, 150,003 cells, 2,216,687 bytes. JavaScript median 115.67 ms; Rust median 71.72 ms; 1.61× measured speed ratio on this Ubuntu CI runner.
- Windows, universal macOS and Linux installer build jobs and their product installer-verification scripts all passed.
- Packaged native runtime acceptance is not complete until the macOS job finishes and generated installers are exercised for actual CSV/TSV import on Windows, macOS and Linux.



## Latest verified CI run — Database

- Branch commit: `2d262614d9a46c34624bfd767525dc6520992290`.
- GitHub Actions run: [50500048793](https://github.com/conz20/Brightdesk-Database/actions/runs/50500048793).
- Rust toolchain: pinned Rust 1.101.0; formatting, Clippy with warnings denied, Cargo tests and native addon build passed.
- Native-required Node test suite, CSV/TSV parity benchmark, release preflight and high-severity dependency audit passed.
- Windows, universal macOS and Linux installer build jobs and the corresponding product installer-verification scripts passed.
- The benchmark is a single Ubuntu-runner result; no cross-platform speed guarantee is claimed.
- **Still not verified:** manually installing and launching each packaged build, confirming the native addon loads inside the installed app, exercising large local CSV/TSV import, and completing the full offline/connection-loss/reconnect/network-privacy acceptance tests on each OS.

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
| Rust native parser serves the large local CSV/TSV import path; JS fallback parity | Not yet evidenced | Outstanding |
| Rust format, Clippy, Cargo tests and Node/N-API integration tests | Verified in CI | Commit `2d262614d9a46c34624bfd767525dc6520992290`; run [50500048793](https://github.com/conz20/Brightdesk-Database/actions/runs/50500048793) |
| Windows packaged runtime verification | Not yet evidenced | Outstanding |
| macOS packaged runtime verification | Not yet evidenced | Outstanding |
| Linux packaged runtime verification | Not yet evidenced | Outstanding |

## Evidence format

Record repository, full commit SHA, product version, OS/version/architecture, isolation method, test procedure, results, dataset characteristics, benchmark and CI/report link. Use synthetic records. Never record real customer records, query text or local database paths.

Do not mark any row complete based only on documentation or compilation.

## Packaged Rust evidence, 20 December 2026

Commit `bf7a0f5348a84b98d44552bd733f331b8cd022c2`, Node.js 26.14.0, Rust 1.101.0, Electron 45.8.0, GitHub-hosted runners.

| Build | Result | Rust inside the packaged program |
| --- | --- | --- |
| [Build win desktop installer](https://github.com/conz20/Brightdesk-Database/actions/runs/50556079392/job/155996756375) | success | Loaded and gave the right answer (win32 x64) |
| [Build linux desktop installer](https://github.com/conz20/Brightdesk-Database/actions/runs/50556079392/job/155996756352) | success | Loaded and gave the right answer (linux x64) |
| [Build mac desktop installer](https://github.com/conz20/Brightdesk-Database/actions/runs/50556079392/job/155996756341) | success | Loaded and gave the right answer (darwin arm64) |

Benchmark on Linux x64 (two cores): 50,000-row CSV: JavaScript 62.44 ms, Rust 34.39 ms (1.82x). Same result.

## Installed product evidence, 20 December 2026

`node scripts/verify-installer.js <win|mac|linux> <installer folder>` installs the finished installer, makes work through the product's own window with the internet cut off, ends the program without warning, opens it again, loses and regains the connection, installs again over the top, checks the work is still there, and uninstalls. Node.js 26.14.0, Electron 45.8.0.

| System | Result |
| --- | --- |
| Windows Server 2025 x64, installer, commit `53fb6db`, [GitHub job 156190933271](https://github.com/conz20/Brightdesk-Database/actions/jobs/156190933271) | Passed |
| macOS arm64, disk image and package, commit `53fb6db`, [GitHub job 156190933256](https://github.com/conz20/Brightdesk-Database/actions/jobs/156190933256) | Passed |
| Linux x64, deb and AppImage, commit `53fb6db`, [GitHub job 156190933273](https://github.com/conz20/Brightdesk-Database/actions/jobs/156190933273) | Passed |
| Later merges of `main`, on Linux x64 from the source | Full test suite, required Rust and offline use passed; the installers are built and tested again in the pull request |
| macOS on Intel processors | Outstanding: GitHub's free Macs are Apple silicon; the universal build is not yet run on an Intel Mac |

The internet is replaced by a local stand-in that records every request made by the windows and by the program behind them. Nothing was requested until new fonts were asked for, and then only `raw.githubusercontent.com` was contacted. Automatic updates stay switched off until a release exists.

A Rust module that was cut short ended the whole program on Linux. Its length is now checked before loading, and the JavaScript version takes over. The check has unit tests here; opening the packaged program with a damaged module was done in Planner and Lists.

**Still outstanding:** upgrading from an older version (no earlier release exists, so the same version was installed again), Intel Macs, and importing and exporting files through the installed window while offline. With every network connection removed from the test computer, the full test suite passes, including a font download that drops halfway.

## Computer language detection, 27 December 2026

Branch `feat/computer-language-2026-12-27`, made from main at `6b7892f725191056772f019d2c2e775304c8d75b`.

- **What it does:** the first start reads only the computer's own settings (Electron `app.getPreferredSystemLanguages()`, `app.getSystemLocale()`, `app.getLocale()` and `app.getLocaleCountryCode()`) and sets the menu, spelling, dictation and typing-font languages. No network request is made; the end-to-end check records every request the window makes that is not inside Brightdesk and expects none.
- **Offline:** the language packs, dictionaries, speech files and fonts it chooses from are all already on the computer. A font that would need a download is only named, never loaded.
- **Commands and results (Linux, Ubuntu 24.04.5 container, x86_64, Node.js 26.14.0, Electron from package-lock):**
  - `node --test tests/language-detection.test.js` — 17 of 17 passed. Without this change the file fails, because `src/language-detection.js` does not exist.
  - `npm test` — 510 tests: 499 passed, 0 failed, 11 skipped (the 4 end-to-end language checks, which need a display, and 7 that were skipped before).
  - `BRIGHTDESK_OFFLINE_E2E=1 xvfb-run -a npm run test:offline` — 5 of 5 passed, including the 4 language checks: German, Thai, Welsh and Arabic computers, with no requests outside the computer.
- **Windows and macOS:** outstanding until the Offline acceptance workflow on this pull request has run there. A test on Linux is not evidence for them.
- **Not yet done:** menus for the 59 catalogue languages that have no translation yet (marked "none yet" in the catalogue); the 33 translated menu packs are machine-made and marked as not yet checked by a native speaker; spelling for a language without a Brightdesk dictionary on Windows and Linux; dictation in languages without an offline speech model.

## Rust failure while in use, 30 December 2026

Branch `fix/rust-failure-fallback-2026-12-30`, made from main at `45267e1db8ac3450de07f80a1c0514f4a302ac81`.

- **What it does:** If the Rust parser loads but fails while reading a file, the JavaScript parser reads that same file instead. The customer sees nothing unless the file itself cannot be read; the reason is written only to the local program log.
- **Commands and results (Linux x86_64 container, Node.js 26.14.0):**
  - `node --test tests/rust-csv-failure.test.js` — 4 of 4 passed. Without the change, every one of them fails.
  - `npm run rust:check` — passed (format, Clippy, Cargo tests and native build).
  - `BRIGHTDESK_REQUIRE_NATIVE_ENGINE=1 npm test` — 562 tests: 554 passed, 0 failed, 8 skipped.
- **Windows and macOS:** outstanding until the installer checks on the pull request have run there.

## Typing before the fonts are listed, 1 January 2027

Branch `fix/typing-before-fonts-2027-01-01`.

- **What went wrong:** the start-up waited for the list of fonts before it drew the work, so on a computer that is slow to list them there was nothing to type in.
- **What changed:** the language is set first, then the work is drawn, then the fonts are read. The work is not drawn again when they arrive, so typing is not interrupted.
- **Test:** `tests/slow-start.e2e.test.js` holds the list of fonts back and types meanwhile. It fails without the change and passes with it (Linux x86_64 container, Node.js 26.15.1).
- **Windows and macOS:** outstanding until the offline checks have run there with this change.

## Update checks send no identifier, 1 January 2027

- **What was wrong:** the update library adds a lasting random number for each computer to every update check, and Brightdesk Database did not stop it. That breaks section 4 of the contract.
- **What changed:** every computer now sends the same word. `tests/update-privacy.test.js` runs the real library and reads the headers it would send.
- **Also:** the steps for getting past a macOS security warning are gone from the install window, the installer's last screen and the README (owner's decision, 1 January 2027).
- **Checked on Linux x86_64, Node.js 26.15.1.** An installed copy, Windows and macOS: outstanding.

## Files opened from the computer, 1 January 2027

Branch `feat/open-from-computer-2027-01-01`.

- **What changed:** a BDDB file opens by double-clicking it, or with Open with.
- **What is kept:** the database that was open is put under Recent first. A locked file asks for its password. A file that cannot be used changes nothing.
- **Privacy:** the window is told only that a file is waiting, never its name or place. No network is used, and `scripts/verify-open-file.js` fails if anything about the files leaves the computer.

| Check | Where | Result |
| --- | --- | --- |
| `npm test` | Linux x64, Node.js 26.15.1 | Passed |
| `scripts/verify-open-file.js` with the packed program (not installed from a package) | Linux x64 | Passed: a file at the start, a second one while it is open, and a damaged one |
| The same script after installing, and the "Open with" entries | Windows, macOS, Linux | **Outstanding** until the installer checks of this branch have run |
| A real double-click by a person | Windows, macOS, Linux | **Outstanding** |
