# Brightdesk Database

> **Portfolio contract:** This repository follows the [Brightdesk Portfolio Charter](https://github.com/conz20/Brightdesk-suite/blob/main/docs/architecture/BRIGHTDESK_PORTFOLIO_CHARTER.md) alongside its repository-specific requirements.


<p align="center"><img src="src/branding/mark.svg" alt="Brightdesk brand mark" width="82" height="82"><br><strong>brightdesk</strong></p>
<p align="center"><img src="src/branding/icons/database.svg" alt="Brightdesk Database application icon" width="112" height="112"></p>
<p align="center"><sub>This original Brightdesk product icon is used by the standalone desktop application and its Windows, macOS and Linux installers. The application can be opened directly or launched from Brightdesk Office Suite.</sub></p>

<p align="center"><strong>Create local tables, define fields, manage records and export data.</strong></p>

<p align="center"><a href="https://raw.githubusercontent.com/conz20/Brightdesk-Database/main/src/branding/previews/database.svg"><img src="src/branding/previews/database.svg" alt="Brightdesk Database window with sample content" width="100%"></a></p>

<p align="center"><sub>Select the picture to open it full size.</sub></p>

> **Drawn from the real product.** This is a vector drawing of the Brightdesk Database window as it was on 21 December 2026, running from source on Linux with made-up sample content. It is not a verified screenshot of an installed copy.

Brightdesk Database is a dedicated desktop application within the independent Brightdesk Office Suite. It uses the shared Brightdesk design language and opens directly into Database.


## Offline-first operation and local Rust processing

Brightdesk Database keeps its ordinary database work on the device: creating and editing tables, fields and records; running local queries, sorting, filtering and search; saving, reopening and recovering local databases; and importing/exporting supported files. Internet access is optional and must not be required for everyday database work.

This implementation branch adds a Rust N-API parser for large local CSV and TSV imports (64 KiB and above) in the trusted Electron main process. Smaller files and environments where the native module cannot load continue through the existing JavaScript parser. The native parser performs no file or network access, enforces the existing 50 MB file and 250,000-cell limits, and follows the existing strict quote validation.

The native module is built with the repository-pinned Rust 1.101.0 toolchain and included unpacked in the Database desktop package. Rust/JavaScript parity, benchmark benefit and packaged Windows, macOS and Linux verification remain required before this native path is considered release-verified. If the Rust parser loads but fails while reading a file, the JavaScript parser reads that same file instead. The customer sees nothing unless the file itself cannot be read; the reason is written only to the local program log.


## Shared Brightdesk design standard

This product follows the [Brightdesk visual and interaction standard](https://github.com/conz20/Brightdesk-suite/blob/main/docs/BRIGHTDESK_VISUAL_STANDARD.md) for branding, icon usage, layout, responsive behaviour and accessibility.



### Live interaction motion

The shared motion stylesheet now animates the entry of the document and product workspaces, the Get apps and Languages views, and native disclosure-panel content. Product buttons use the shared timing and easing scale while preserving the existing horizontal navigation hover treatment. Update checks and downloads show a decorative loading spinner beside the live status text; presentation mode uses the shared open/close overlay and closes immediately when reduced motion is requested.

## Shared motion foundation

This product bundles the canonical Brightdesk motion stylesheet locally at `src/motion.css`, loaded after `src/design-system.css`. Existing product controls use the shared fast timing and standard easing tokens (120 ms); the shared scale also defines 180 ms and 260 ms transitions. Reusable surface, interactive-control, overlay, progress and loading-indicator primitives are available for product-owned components.

The stylesheet is packaged with the desktop product and does not load from GitHub or another network service at runtime. The `prefers-reduced-motion: reduce` setting disables the shared transitions and spinner animation. Motion does not replace keyboard focus, accessibility semantics or component-specific state handling.

## Languages

The Database window, with its ribbon, menus, panes, pop-up windows, bottom bar and File area, can be shown in 60 languages. The nine kinds of English differ only in spelling. Arabic, Hebrew, Persian and Urdu are shown right to left.

| No. | Language | No. | Language | No. | Language |
| ---: | --- | ---: | --- | ---: | --- |
| 1 | English (Australia) | 21 | French (France): Français (France) | 41 | Persian: فارسی |
| 2 | English (United States) | 22 | German (Germany): Deutsch (Deutschland) | 42 | Polish: Polski |
| 3 | English (United Kingdom) | 23 | Greek: Ελληνικά | 43 | Portuguese (Brazil): Português (Brasil) |
| 4 | English (Canada) | 24 | Gujarati: ગુજરાતી | 44 | Punjabi: ਪੰਜਾਬੀ |
| 5 | English (New Zealand) | 25 | Hausa | 45 | Romanian: Română |
| 6 | English (Ireland) | 26 | Hebrew: עברית | 46 | Russian: Русский |
| 7 | English (South Africa) | 27 | Hindi: हिन्दी | 47 | Sinhala: සිංහල |
| 8 | English (India) | 28 | Hungarian: Magyar | 48 | Slovak: Slovenčina |
| 9 | English (Singapore) | 29 | Igbo: Asụsụ Igbo | 49 | Spanish (Spain): Español (España) |
| 10 | Amharic: አማርኛ | 30 | Indonesian: Bahasa Indonesia | 50 | Swahili: Kiswahili |
| 11 | Arabic: العربية | 31 | Italian: Italiano | 51 | Swedish: Svenska |
| 12 | Bengali: বাংলা | 32 | Japanese: 日本語 | 52 | Tamil: தமிழ் |
| 13 | Burmese: မြန်မာ | 33 | Kannada: ಕನ್ನಡ | 53 | Telugu: తెలుగు |
| 14 | Chinese (Simplified): 简体中文 | 34 | Khmer: ខ្មែរ | 54 | Thai: ไทย |
| 15 | Chinese (Traditional): 繁體中文 | 35 | Korean: 한국어 | 55 | Turkish: Türkçe |
| 16 | Czech: Čeština | 36 | Malay: Bahasa Melayu | 56 | Ukrainian: Українська |
| 17 | Danish: Dansk | 37 | Malayalam: മലയാളം | 57 | Urdu: اردو |
| 18 | Dutch: Nederlands | 38 | Marathi: मराठी | 58 | Vietnamese: Tiếng Việt |
| 19 | Filipino | 39 | Nepali: नेपाली | 59 | Yoruba: Yorùbá |
| 20 | Finnish: Suomi | 40 | Norwegian: Norsk bokmål | 60 | Zulu: isiZulu |

- **Follows this computer the first time it opens.** Database reads the computer's own language and region (never the internet, an address or any online service) and sets four things: the menu language, the spelling language, the dictation language and a typing font for that language's writing system. Each can be changed under Help, Languages, and a choice the person makes is kept: detection never changes it again. **Use this computer's language** on the same page follows the computer once more. Somebody who already used Database before keeps their settings.
- When the computer's language has no menus yet, the menus are in English and the language page says so. Spelling, dictation and the font are still set where this copy has them. Dictate in this product has offline speech files for 19 languages (English, Bahasa Indonesia, Bahasa Melayu, Deutsch, Español, Français, Italiano, Nederlands, Polski, Português, Svenska, Tiếng Việt, Türkçe, Русский, Українська, ไทย, 中文, 日本語, 한국어). For any other language, dictation types English and the language page says dictation in that language is not available offline yet.
- The typing font is chosen only from fonts already on this computer, such as Noto Sans Thai, Noto Sans Arabic or Noto Sans JP. A free font that needs a download is only suggested by name; it is downloaded from the Brightdesk-Fonts catalogue only if the person chooses it.
- `src/language-catalogue.json` lists 108 languages: the ones offered by [Microsoft 365 Apps](https://learn.microsoft.com/en-us/microsoft-365-apps/deploy/overview-deploying-languages-microsoft-365-apps) (all 95) and by [Google](https://support.google.com/accounts/answer/32047?hl=en) ([Docs](https://support.google.com/docs/answer/187189?hl=en)), plus Amharic, Burmese, Khmer and seven more kinds of English, which Brightdesk added, with the writing systems a font needs for each. Menus are shown in 65 of them so far (56 translated, such as Portuguese (Portugal) using the Brazilian wording, and 9 kinds of English); the other 43 show English menus until their translations are added. The catalogue marks each translated menu as machine-made and not yet checked by a native speaker. `src/language-detection.js` makes the choices and is tested in `tests/language-detection.test.js` and, in the real window, `tests/language-detection.e2e.test.js`.
- The ribbon always fits the window: when it is narrow, small buttons keep only their icons (their names stay as tips), then whole groups fold into one button that opens them.
- The ribbon can be collapsed to its tabs and shown again, with the button at the end of the tab row, Ctrl+F1, or by double-clicking a tab. While collapsed, clicking a tab opens its commands over the page until one is used. The choice is remembered.
- Records, and the names of tables, fields, queries, forms, reports and macros, stay as you typed them, even a field called "Description" or a record that says "Done".
- Command search finds a command by its name in the chosen language and by its English name. Keyboard shortcuts are the same in every language.
- When a file cannot be opened, a plain reason is shown in the chosen language, such as that the file is damaged or incomplete.
- **Not yet read by native speakers.** The translations were written by an AI assistant. Corrections are welcome.
- Messages are translated too: the notes at the bottom of the window, update messages and the questions and notes Database shows in a small window, such as "Delete this record?". A name inside a message, such as a table, a field or an error from the computer, stays as it was written.
- Hover tips are translated too, including the longer button tips and the tips inside pop-up windows. A keyboard shortcut in a tip stays as it is, such as (Ctrl+Shift+F).
- The start page is translated too: every template's name, group, description and list of what is inside. The words inside databases made from a template stay as they are.
- **Menus in every language:** the Share menu's save items and the short line under each template are translated too.
- **Template search in every language:** a template is found by the words shown in the chosen language, and by its English name.
- **Clearer wording:** the label Colour now names a colour to choose in the eight languages where it meant “in colour”, and the start page calls New by its own name in Greek, Tamil and Urdu. The message about unused files calls Undo by its own name in Bengali and Yoruba.
- The Print page, the other File pages and the Fonts window are translated too. Names of fonts and of their styles stay as they are.
- The font list, the size list and the Fonts window now open in every language. Before, they appeared only in English.
- **Still in English:** the tables, fields and example records of the ready-made databases, and a few messages of the older shared screens.
- In Arabic the window runs from right to left.

The words are in `src/window-words/`, one file for each language, and `src/window-words.js` shows them. The tests fail when a word, or a blank such as `{count}`, is missing.

Brightdesk Database is connected to [Brightdesk-Localization](https://github.com/conz20/Brightdesk-Localization), which holds the wording of every Brightdesk product. New words added here reach it each day by themselves. Corrections from translators come back with `npm run words:update`, which changes only `src/window-words/`; run `npm test` afterwards and open a pull request. This is a developer step: the installed product already contains its words and needs no internet for them.

## Fonts and text sizes

The Font and Font size boxes are drop-down lists you can scroll through or type in. Choose a font and size for the tables from the Home ribbon. They are saved with the database and do not change its records.

- The list holds about 2,070 free fonts: Google Fonts, Microsoft's open fonts, and fonts from SIL Global, Noto and other publishers. Fonts already on the computer appear too, including Aptos and other Microsoft fonts. Brightdesk never copies or supplies Microsoft's proprietary fonts. When a file asks for Calibri, Cambria, Arial, Times New Roman, Courier New, Georgia or Aptos and the computer does not have it, a built-in free font is drawn instead and the file keeps the name.
- Type the name of a language, in English or as its speakers write it, to see the fonts that suit it. More than 120 languages are listed.
- 160 font families are built in and work offline straight away, with at least one for every language in the list. They include free fonts with the same letter widths as Calibri, Cambria, Arial, Times New Roman, Courier New and Georgia.
- A cloud with a down arrow marks a font that is online. Choose its name to use it straight away while connected; it takes a moment to load each time. Click the cloud to download it: the cloud goes, and the font then also works offline in every Brightdesk product.
- **More fonts…** opens a larger view to preview, compare and install fonts.
- Windows that ask for a name or an answer have their normal size and spacing again. The font window no longer changes them.

The shared code in `src/vendor/brightdesk-fonts` and `src/vendor/brightdesk-type-preview` is copied from those repositories. `src/vendor/fonts-vendored.json` records the exact versions. Change it there, not here.

## Cross-platform consistency

The Windows, macOS and Linux editions use the same approved Brightdesk interface and supported product scope. Shared layout, typography, spacing, component states and navigation follow the [Brightdesk visual and interaction standard](https://github.com/conz20/Brightdesk-suite/blob/main/docs/BRIGHTDESK_VISUAL_STANDARD.md). This product's original icon and approved accent remain the same on every operating system. Only operating-system integrations such as window controls, native file dialogs, keyboard conventions and package formats may adapt to platform conventions. The font tests run on Windows, macOS and Linux for every change to the source or tests (`.github/workflows/font-checks.yml`), and each pull request shows their results. When a document names a Windows or Office font the computer does not have, such as Verdana, Segoe UI, Consolas or Meiryo, a built-in free look-alike is drawn in its place and the document keeps the name. Segoe UI is drawn with Microsoft's own open-licence Selawik, which is built in. Inconsolata, Chakra Petch, Ubuntu Sans, Ubuntu Sans Mono and the Tibetan fonts Jomolhari and Uchen from Google Fonts can now be downloaded as well. Seven more Google Fonts families can be downloaded too: Cal Sans Text UI, Google Sans Gurage, Google Sans Khmer Loopless, Google Sans Lao Loopless, Google Sans Thai Loopless, Metropolitan Line and Sistype. When no font matches what you type in the font box, it says so straight under the box. The full font browser says so too. Typing a size that is not in the size list now says so too.

| Operating system | Configured package targets |
| --- | --- |
| Windows | x64 NSIS installer (.exe) |
| macOS | Universal disk image (.dmg), package installer (.pkg) and archive (.zip) |
| Linux | x64 AppImage (.AppImage) and Debian package (.deb) |

These are configured build targets, not confirmation that a package has passed its native build, installation, upgrade and removal checks. Each operating system must pass its own release verification before its download is described as available.

**Terms and first launch:** You agree to the Brightdesk Terms and Conditions once. On Windows and macOS the installer shows them, so the product opens straight away afterwards. On Linux `installer/install-linux.sh` shows them, so the product opens straight away afterwards too. A Linux package installed without that script shows them the first time the product opens. The installer check in `scripts/verify-installer.js` follows the same rule. Accept continues; declining or closing the window exits the product.

**Updates and removal:** The approved product version and feature scope must remain aligned across all operating systems. Update packages must come from the same tested release. Native installation and removal controls can differ by operating system, but the expected outcome is consistent: remove the product without silently deleting local project data. Do not claim update, upgrade or uninstall verification for an operating system until its native workflow has passed.

### Tabs in a narrow window

Tab names are longer in many languages. In a narrow window the tabs sit closer together and a name may use two lines, so every tab stays in view. `tests/tabs-stay-in-view.test.js` checks this.

### Words in every language

The messages about saving, the keyboard shortcuts and dictation are shown in every menu language. They were written by an AI assistant and have not been checked by native speakers. `tests/shared-phrases.test.js` checks that no language lacks one.

### Readable text

The hint in an empty box can be read in light and dark mode (a contrast of at least 4.5 to 1). `tests/readable-text.test.js` checks this.

### Mac microphone permission

A signed Mac build blocks the microphone unless the installer declares it. `installer/entitlements.mac.plist` now does, so dictation and local voice conversion can ask for permission once the installers are signed. This has not been tested in a signed build, because signing credentials are not set up yet.

## Local voice conversion

Brightdesk Database integrates the shared Brightdesk Voice local conversion manager through a trusted Electron main/preload boundary. The sidebar opens a dedicated manager window where users can import a compatible local VFRM voice bundle, review its source and licence details, confirm their rights to use the model and source voice, select microphone/speaker devices, and start or stop on-device conversion. Raw audio remains in the native host; it is not passed through renderer IPC or uploaded to a service.

The installer build compiles the pinned `vocal-fast-rs` CPU runtime and the matching oneDNN THREADPOOL library, then stages the executable, dynamic library, SHA-256 manifest and legal notices as native resources. No voice-model weights are bundled. Imported model assets have their own licence and consent requirements; the runtime source licences do not grant rights to those assets.

**Rollout status:** part of the current source, not yet in a released installer. Automated checks build the installers with the Voice engine inside on Windows x64, macOS universal and Linux x64. Converting a real voice with a licensed model, microphone and speakers has not been tested yet.

## The Database window

- Work in the Database window: Home, Create, External Data, Table Fields, View and Help tabs, the list of tables, a datasheet you can type in, and a side pane for new records and fields.
- Rename a table from a proper question box.
- **Settings in one place**: **File, Options** shows every setting as groups of pages with a picture, and **Search settings** finds any of them by its name in your language or in English. Cmd+comma on a Mac and Ctrl+comma on Windows and Linux open it too.
- **Ribbon and toolbar**: under File, Options, **Ribbon** shows everything on the ribbon. An arrow opens each group, and every button has the same picture as on the ribbon. The tick box next to a tab shows or hides it; Home always stays. **Quick Access Toolbar** adds up to 12 buttons of the ribbon to the small ones in the title bar, and can move or remove them. The three dots in the title bar go straight there. The choices are kept on this computer.
- Turn AutoSave on or off at the top left. When it is off, changes wait for Save, the title bar shows "Not saved", and closing asks whether to save.
- Undo and Redo take back any change, one step at a time.
- Dictate in 19 languages into any text box, and choose the language in the dictation bar. Speech becomes text on this computer, with no internet, and no sound is kept. Accuracy differs between languages. If unclear sound makes the speech files repeat themselves, the repeat is typed once.
- Use File for New, Info, Save, Print, Share, Export and Options.
- Print from File or with Ctrl+P. Choose the printer, copies, pages, one or both sides, collating, direction, paper size, margins, pages per sheet and colour, with a preview of the real paper. Choose Save as PDF instead of a printer to keep a file.
- **Help with printing**, next to the Print button, explains the Print page and what to do when a printer is paused, offline or not taking jobs. It works offline and in every language of the window. A PDF that is saved from the Print page replaces an older one only when it is complete.
- The Print page starts with the default printer of the computer and says when a printer is paused or offline. It leaves out colour or two-sided printing when the printer has said it cannot do them, takes margins of your own in centimetres, and opens the printer settings of the computer to add a printer. What comes out of the printer is the same paper as the preview.
- Choose which fields belong on paper with **Fields to print** (Fields tab). The choice is kept with the table, and a search counts too.
- Print a whole table, the records a search found, the record you worked in, or the details of every record. Wide tables start sideways. The preview can also fit its width. A printer that refuses jobs is named, nothing is said to be sent to it, and a job for a paused or offline printer is said to wait. The state under the printer's name follows the printer after each job, and a printer that is gone says "Not found".
- **Link tables** so that each order belongs to a customer. Choose the record from a list, and choose what happens when it is deleted: do not allow it, empty the box, or delete the linked records too. Database Tools shows every table and link on a map that you can arrange.
- **Queries** find the records you want. Choose fields from a table and the tables it is linked to, set rules, sort, work out a column such as `[Price] * [Amount]`, group with totals, show only the first few, or ask a question each time. Results are for reading; change records in the table or a form.
- **Entry forms** show one record at a time, with the records linked to it listed underneath, ready to change or add to. Choose the fields, the title and how many fields sit side by side.
- **Reports** put records on paper, in groups, with a total for each group and for everything. Print them or save them as a PDF.
- Long text, currency and linked record fields.
- **Bring in a CSV or Excel file** as a new table, from External Data or File, New. Database works out whether each column holds text, numbers, money, dates, ticks, email or web addresses, shows the first records, and lets you change the type or leave a column out. It counts the values that do not suit their column before anything is brought in. A file can be up to 50 MB, but the records also have to fit in the space Database has on the computer, about 5 million letters in all.
- **Calculated fields** (Table Fields, Calculated field): a field that is worked out from the others, such as `[Price]*[Amount]` or `IF([Amount]<5,"Order more","Enough")`, with more than 30 functions. It follows every change, and works in queries, forms, reports and totals. The answer for the first record shows while you type.
- **Crosstab queries** (Create, Crosstab): one or two fields down the side, one across the top, and a sum, average, count, smallest or largest where they meet. Dates can be put together by month, quarter or year.
- **SQL** (Create, SQL): write `SELECT` with joins, groups, rules and 16 functions, or `INSERT`, `UPDATE` and `DELETE`. A change says how many records it touches and asks first, and Undo takes it back. Reports can use a SQL query.
- **Queries that change records, without SQL** (Query, Kind of query): update records, add them to another table, delete them, or make a new table from them. Database shows what would happen first, with the values now and after, and asks before it does it. Undo takes it back.
- **Queries that ask a question:** write a question in square brackets, such as `[Which town?]`, in a rule, a sum, a new value or in SQL. Database asks it each time the query runs.
- **Union queries:** put two or more tables or queries under each other. Columns with the same heading belong together. In SQL, use `UNION` or `UNION ALL`.
- **Input masks** (Design view): phone numbers, postcodes, business numbers and your own patterns, such as `(00) 0000 0000`. The brackets and spaces fill in while you type.
- **Validation rules:** what a field has to fit, with your own message, and a rule for the whole record, such as `[Start]<=[End]`. Records from before the rule stay as they are, and Database says how many do not fit yet.
- **Colour rules** (Home, Colour rules): give a box or a whole record a colour when it fits a rule. Colours show in tables, queries, forms, reports and PDF files.
- **Forms inside forms** (a form in Design view, Add a form): show the orders of a customer on the customer's form, one at a time, and add new ones there. A form can show only what belongs to the record, or every record.
- **Charts on forms and reports:** columns, bars, a line or a pie, with a sum, average, count, smallest or largest. A chart on a form can show one record's own numbers. Dates can be put together by month, quarter or year.
- **Navigation forms** (Create, Navigation): tabs across the top or down the left that open your forms, reports and queries in one place. Any form can open by itself when the database opens.
- **Mailing labels** (Create, Labels): names and addresses on seven sizes of A4 and US Letter label sheets. Choose the words, skip labels that are used already, and print or save a PDF at the real size.
- **Ready-made databases** (File, New): contacts, customers and orders, stock, equipment, projects, members, events, a lending library, students, a home inventory, recipes and a job search. Each has tables, forms, queries and reports. Start empty or with a few examples.
- **Templates with real pictures**: 18 ready-made databases (among them contacts, orders, stock, equipment, projects, members, an event, a library, students, a home inventory, recipes and a job search) on the Home and New pages, with a few linked example records if you want them. Search or choose a group, look at a large picture, then press Create. The pictures are taken from Brightdesk Database itself, in light and dark, so they show what opens. They come with the product and work offline. Some carry words or figures from ArtCraft's open-source WordCraft, under the MIT licence; `THIRD_PARTY_NOTICES.md` has the credit.
- **Opens on Home, like Word**: the window starts on the Home page, with a blank file, the template pictures and recent work. Back or Esc goes straight to your work, and File > Options > Start up turns this off. The Save button on the Save as page looks the same before and after Print was opened. `tests/start-on-home.test.js` and `tests/save-button-look.test.js` cover it.
- **The empty file on top, with a real picture**: like Word, the empty file sits on its own "Start new" row above the templates on Home and New, as a large card with a picture of what opens, taken from the product itself in light and dark. `npm run templates:pictures blank` takes it again. A new table, a table from a file and the choice of ready-made databases have their own picture beside it.
- **Light pictures, templates that follow your mode**: the template pictures you click on are always the light version, in light and dark mode alike. Once opened, a template follows your mode, so in dark mode it shows dark.
- **Your own templates**: import a template downloaded from Microsoft, Google, Canva or any other site (.xlsx, .xltx, .xlsm or .xltm). It is checked first: the file must really be what its name says, nothing inside may try to escape the file or swell to a huge size, and files holding programs are refused. Macros, ActiveX controls and objects from other programs are removed, and links that would fetch something are dropped. The computer's own virus scanner checks it too where one can be used (Microsoft Defender on Windows, ClamAV on Linux; macOS has none a program can call). A file that fails is moved to a quarantine folder and never opened. Imported templates appear under **Your templates** on the New page with a preview, open as new work and can be removed. They are kept in this product's user-data folder (`Templates/Imported`), apart from the built-in templates, so updates and reinstalling leave them in place, and they work offline. **Find templates online** opens template websites in your web browser; Brightdesk downloads nothing itself. Every installer build checks that an imported template is still there after installing again, after uninstalling and after installing fresh, on Windows, macOS and Linux. The reasons for refusing or changing a template are shown in every language Brightdesk speaks.
- **Open a BDDB file from the computer:** double-click it, or right-click it and choose Open with. The database you had is put under Recent first.
- **Several databases:** New, Open and Recent keep the database you had open. Save a whole database as one file (`.bddb`), with its attached files, to put away or open on another computer.
- **A password** (Database Tools): locks the records and their files on this computer and in database files, with AES-256. It cannot be looked up when it is forgotten. Set it before you fill a database in: parts of the older, open records can stay on the disk until the computer writes over them.
- **Linked tables** (External Data, Link to a file): show records that stay in a CSV, Excel, Access or Brightdesk database file. They are read again when Database opens and when you choose Refresh. Change them in the file, or choose to keep the records here.
- **Compact and repair** (Database Tools): finds links to records that are gone, values that do not suit their field and left-over values, mends them, and takes out unused files. If the saved database is ever damaged, Database saves what it can read and keeps the damaged copy.
- **Macros** (Create, Macro): steps that are done one after the other, such as open a form, ask a question, run a query or save a PDF. Run one yourself, from a button on an entry form, or when the database opens.
- **Attachment fields** keep files with a record, up to 25 MB each. They stay on this computer.
- **Open Access files** (External Data): bring in the tables of an .accdb or .mdb file, one or all at once, with the kind of each column. Forms, reports, links between tables, pictures and files inside it are not brought in, and the Access file is not changed.
- **Change many records at once**: set one field to the same value, replace some words, or make it empty, in every record on show. If one record would break a rule, none is changed. Undo takes it back.
- **Keyboard shortcuts** to move between records, copy from the record above, add today's date or the time, and make tables and fields, with the whole list under F1.
- **Letters for every ribbon button** on Windows and Linux: press Alt to see a letter over each tab, then press the letters shown to use a button without the mouse. Esc goes back a step and Alt puts them away.
- **More keyboard shortcuts**: Alt and a letter opens a tab, Ctrl+Up and Ctrl+Down for the first and last record and email the table, F12 for Save as or export, Ctrl+W to close, and Alt+` to start dictation.
- Email your work as text, or save a PDF to attach. Database opens your own email program; you choose who it goes to and press Send.
- Choose Light, Dark or Match my computer. The same design is used on Windows, macOS and Linux. The font boxes change with the rest of the window.
- Right-click a record in the datasheet for Cut, Copy and Paste, sorting by that field (A to Z, Smallest to largest or Oldest to newest, the other way round, or Remove sort), New record and Delete record. Delete record asks first, as the row's own Delete does.
- Right-click the bottom bar to choose what it shows. Tick or untick the number of records, Caps Lock, Num Lock and the view name. The choice is remembered on this device.
- Switch to Design view on the Home tab to add fields, change their names, data types and descriptions, put them in order and set their properties. A change that does not suit the records already there is refused with a reason.
- Choose Totals on the Home tab for a total row. Number fields can show a sum, average, count, minimum or maximum, and other fields can show a count.
- Move between records with the bar under the datasheet, or type a record number in it. Choose a column heading to sort by that field.
- Press F11 to show or hide the list of tables, and Ctrl+; to write today's date in a box. On a Mac, use Command.

The print preview uses PDF.js 6.5.438 from Mozilla (Apache License 2.0), kept in `src/frame/pdfjs/` with its licence. The Print page is the shared one of [Brightdesk-Printing](https://github.com/conz20/Brightdesk-Printing/blob/main/docs/print-page.md), copied into `src/vendor/brightdesk-printing/` and never edited here. On 22 December 2026 real jobs were printed through a Linux print queue and the finished pages were compared with the preview. It has not been tried on Windows or macOS or on a physical printer yet.

`src/frame/` holds the window shared by the Brightdesk products, and `src/database-window.js` holds the parts that belong to Database. Dictation uses `sherpa-onnx` 2.0.4 and the Moonshine Tiny English model, a Thai Zipformer model for Thai, and the multilingual Whisper base model for 17 other languages, which `scripts/prepare-speech-model.js` fetches and checks when Database is packaged; Database itself never downloads them. On the three real Thai recordings supplied with the Thai model, it got 14% of characters wrong and Whisper base got 78% wrong. That is a small test, and those recordings may favour the Thai model. Dictation has been checked on Linux only, with a recording played through a pretend microphone. Real microphones, Windows, macOS and Australian accents are still to be tested.

If Database's own speech files cannot start, Brightdesk Voice takes over for English. It runs the Moonshine model in its own native host, which the installer carries in `native-host/dictation`, and hears the microphone itself, on this computer. `src/frame/speech-backup.js` decides when Voice may help: only for English, and not when the microphone is missing or not allowed. Copies without that folder, such as Intel Macs, keep Database's own dictation only. Voice dictation was checked in Brightdesk Voice's own CI on Linux, Windows x64 and Apple Silicon macOS with synthetic speech; it has not been tried inside an installed Database yet.

## Keyboard shortcuts

Press F1 (Fn+F1 on a Mac) to see this list while you work.

| What it does | Mac | Windows | Linux |
| --- | --- | --- | --- |
| **Records** |  |  |  |
| New record | Cmd++ or Cmd+Shift+= | Ctrl++ or Ctrl+Shift+= | Ctrl++ or Ctrl+Shift+= |
| Delete this record | Cmd+- | Ctrl+- | Ctrl+- |
| Today's date | Cmd+; | Ctrl+; | Ctrl+; |
| The time now | Cmd+Shift+; | Ctrl+Shift+; | Ctrl+Shift+; |
| Copy from the record above | Cmd+' | Ctrl+' | Ctrl+' |
| Choose all the words in a box | Fn+F2 | F2 | F2 |
| Next record | Down | Down | Down |
| Previous record | Up | Up | Up |
| First record | Cmd+Fn+Left or Cmd+Up | Ctrl+Home or Ctrl+Up | Ctrl+Home or Ctrl+Up |
| Last record | Cmd+Fn+Right or Cmd+Down | Ctrl+End or Ctrl+Down | Ctrl+End or Ctrl+Down |
| **Tables and fields** |  |  |  |
| New table | Cmd+N | Ctrl+N | Ctrl+N |
| New field | Cmd+Shift+N | Ctrl+Shift+N | Ctrl+Shift+N |
| Design or records | Cmd+Option+D \* | Ctrl+Alt+D | Ctrl+Alt+D |
| Totals | Cmd+Shift+T | Ctrl+Shift+T | Ctrl+Shift+T |
| Change many records | Cmd+Shift+H | Ctrl+Shift+H | Ctrl+Shift+H |
| **Queries, forms and reports** |  |  |  |
| New query | Cmd+Option+Q | Ctrl+Alt+Q | Ctrl+Alt+Q |
| New SQL query | Cmd+Option+S | Ctrl+Alt+S | Ctrl+Alt+S |
| New macro | Cmd+Option+M | Ctrl+Alt+M | Ctrl+Alt+M |
| New form | Cmd+Option+F | Ctrl+Alt+F | Ctrl+Alt+F |
| New report | Cmd+Option+R | Ctrl+Alt+R | Ctrl+Alt+R |
| Relationships | Cmd+Option+L | Ctrl+Alt+L | Ctrl+Alt+L |
| Run the query again | Fn+F5 | F5 | F5 |
| **Find and view** |  |  |  |
| Find | Cmd+F | Ctrl+F | Ctrl+F |
| Email as text | Cmd+Shift+E | Ctrl+Shift+E | Ctrl+Shift+E |
| Show or hide the list of tables | Fn+F11 \* | F11 | F11 |
| **Everywhere** |  |  |  |
| Save | Cmd+S | Ctrl+S | Ctrl+S |
| Open a file | Cmd+O | Ctrl+O | Ctrl+O |
| Print | Cmd+P | Ctrl+P | Ctrl+P |
| Options | Cmd+, | Ctrl+, | Ctrl+, |
| Undo | Cmd+Z | Ctrl+Z | Ctrl+Z |
| Redo | Cmd+Y | Ctrl+Y | Ctrl+Y |
| Cut | Cmd+X | Ctrl+X | Ctrl+X |
| Copy | Cmd+C | Ctrl+C | Ctrl+C |
| Paste | Cmd+V | Ctrl+V | Ctrl+V |
| Search for a command | Option+Q | Alt+Q | Alt+Q |
| Show or hide the ribbon | Cmd+Fn+F1 | Ctrl+F1 | Ctrl+F1 |
| Move to the next part of the window | Fn+F6 | F6 | F6 |
| Move to the previous part of the window | Shift+Fn+F6 | Shift+F6 | Shift+F6 |
| Save as, or export | Fn+F12 | F12 | F12 |
| Close the window | Cmd+W | Ctrl+W | Ctrl+W |
| Start or stop dictation | Option+\` | Alt+\` | Alt+\` |
| Show this list | Fn+F1 | F1 | F1 |
| Open a tab | No shortcut | Alt and the letter of the tab | Alt and the letter of the tab |

\* macOS normally uses these keys itself. To use them here, turn off the macOS one in System Settings > Keyboard > Keyboard Shortcuts.

Some Linux desktops also keep a few Alt and Ctrl+Alt keys for themselves. You can change those in the settings of the desktop.

## Current first-use workflows

- Create, rename and delete local tables.
- Add fields with supported text, number, date, email, web address, checkbox and choice-list types.
- Add, edit, search, sort and delete records, with validation for required values.
- Export a table to CSV and keep the database data on this device.
- Choose a font family for the database workspace; the preference is saved locally with the database and applied to tables, records and editing controls.

Aptos is local-system only. CSV export remains plain text and does not preserve the database workspace's font display preference.

**Not included in this first version:** saving as a Microsoft Access file, online hosting and collaboration.
## Desktop installers

| Platform | Installer |
| --- | --- |
| Windows | Windows x64 installer (.exe) |
| macOS | Universal installer (.dmg), package (.pkg) and archive (.zip) |
| Linux | x64 AppImage and Debian package (.deb) |

Installers are built and verified by this repository's release workflow. Publishing a GitHub Release is a separate manual choice and is disabled by default.

The complete ten-product desktop suite remains available from [Brightdesk-suite](https://github.com/conz20/Brightdesk-suite).

### Brightdesk Database on a Mac

The Mac installers are offered to customers once Apple has approved them and one has opened with no warning on a real Mac. Nobody is asked to change a security setting. macOS asks once for the microphone the first time you dictate. The last screen of the Mac installer appears in the language your Mac uses; any language Brightdesk Database does not offer shows English.

A check for updates sends nothing about you, your work or your computer: `tests/update-privacy.test.js` checks this.

## Run from source

Use Node.js **26.15.1**.

    npm ci
    npm start

To build and verify an installer on its native operating system:

    npm run dist:product:mac
    npm run verify:product:mac

Use win on Windows or linux on Linux instead of mac.

## Project structure

- src/ — Brightdesk desktop renderer and product modules.
- `src/branding/icons/database.svg` — original Brightdesk Database application icon.
- `src/branding/previews/database.svg` — vector drawing of the real window.
- scripts/ — build and release verification tools.
- tests/ — automated product and shared-engine tests.

## Related project

[Brightdesk Office Suite](https://github.com/conz20/Brightdesk-suite) brings all ten approved Brightdesk products together in one desktop installer.

## Project identity

Brightdesk is independent and is not affiliated with Microsoft. It uses original product names, code, interface design and artwork.

## CI and installer build cadence

Pull requests and pushes to `main` run the product validation job. Markdown-only changes are excluded from this test workflow because they do not change executable product code; the README freshness check remains responsible for documentation changes. Every workflow checks out the code with `actions/checkout` 7.0.1, pinned to its full commit (`3d3c42e5aac5ba805825da76410c181273ba90b1`).

A scheduled maintenance validation runs every **Thursday at 04:53 UTC**. The scheduled run performs product validation on Brightdesk's private macOS ARM64 runner, including release preflight and dependency audit; it does not create desktop installers.

The Windows, macOS and Linux installer matrix remains available through a manual workflow dispatch with `build_installers: true`. Publishing remains a separate opt-in action with `publish_release: true`. This keeps routine checks lighter without removing any operating-system build target or reducing cross-platform release coverage.

The macOS installer is universal: it runs on Apple-chip and Intel Macs. After the installer matrix, a GitHub-hosted Intel Mac (`macos-15-intel`) takes the same macOS installer, checks that its Rust native engine loads there, and installs it, uses it without internet, installs it again and uninstalls it. Each installer also gets a SHA-256 checksum: it is written and checked on the machine that built it, checked again on the Intel Mac, and checked once more before an approved release, which then attaches only the installers and one `SHA256SUMS.txt` file.

## Documentation freshness

The root README is maintained alongside the product, not as an end-of-project task. Every pull request that changes application code, tests, UI, design assets, screenshots, icons, configuration, dependencies, packaging, or build/release workflows must also update this README in the same pull request. Keep feature status, screenshots and visual references, application icons, setup/build instructions, platform compatibility, and repository links aligned with the latest verified implementation. Describe planned or untested functionality as planned, never as completed. The **README freshness** GitHub Actions check requires a root `README.md` update whenever a pull request or direct push to `main` changes a non-Markdown file; a passing check confirms inclusion, while reviewers remain responsible for checking factual accuracy and current visuals. Dependabot pull requests that only change dependency and workflow files (`package.json`, `package-lock.json`, `Cargo.toml`, `Cargo.lock` and `.github/workflows`) are let through, because Dependabot cannot edit this README; anything else added to them still needs a README update.


## Customer network policy

Once installed, this product uses the internet for two things: to check for, download and install official Brightdesk updates, and to load or download a free font marked with a cloud and arrow when you choose it or open your own work that uses it. Fonts come from the publisher's public files, no account is needed, and nothing you write is sent. The product does not provide separate in-product installer downloads, customer accounts, passwords, profiles, subscriptions, cloud storage or online services. Normal product work remains local and available offline. Initial installer distribution takes place outside the running product. Spelling checks run locally. Already-installed, integrity-verified dictionaries remain available offline. Entries that are not included in this build are catalogue information only and cannot be downloaded in-product. Future dictionary pack discovery, download and updates must use verified official Brightdesk resources; automatic hybrid fallback and the complete pack catalogue are still pending for this product.

## Private CI runner

Pull-request product tests and README checks run on Brightdesk's private macOS ARM64 runner. Routine pull-request verification does not use GitHub-hosted paid runners. Installer matrix builds and release publishing are separate manual workflow actions and are not run by pull-request checks.


## Shared offline JSON storage

This product bundles the Brightdesk Common-Libs JSON storage helper locally at `src/vendor/brightdesk-common-libs/json-storage.js`. The renderer keeps the established `brightdesk-docs-v3` and `brightdesk-app-setup-v1` storage keys and reads the older `brightdesk-docs-v2` key as a fallback without deleting it. The exact upstream repository, source commit, path, API version and Git blob SHA are recorded in `src/vendor/brightdesk-common-libs/UPSTREAM.json`.

The helper is loaded from the installed product before `src/app.js`. It does not load from GitHub, a package registry or another network service at runtime, so normal document storage remains on this device and works offline.

## Application identity

The Electron main process validates the configured product ID against the shared ten-product catalogue exported by `src/standalone-downloads.js`. The startup import is covered by `tests/main-product-catalog.test.js`, which guards the approved product list so unsupported IDs cannot enter the product launch path.

## Test discovery

`npm test` uses Node.js 24's built-in automatic test discovery (`node --test`). It runs discovered test files under `tests/`, including newly added regression tests, without maintaining a manually curated file list. Platform-specific installer acceptance must still be run on the relevant native operating system; a macOS test run does not verify Windows or Linux installer behaviour.


### Product folder tests and build output

`npm run repositories:prepare` and its tests copy the repository into product folders. They leave out `rust/target` and the built `native/*.node`, which git never keeps. After `npm run rust:check` the Rust build folder is about 270 MB, and copying it ten times made the tests run past the 15-minute CI limit on 28 December 2026. The Pages check now prepares only the Pages folder (`appIds: ['pages']`).

## Local image preview fallbacks

App Centre preview cards now use a shared Brightdesk placeholder when a local preview image cannot be loaded. The browser component, stylesheet and eight original SVG placeholder files are bundled locally under `src/vendor/brightdesk-design-system/`; they do not use a CDN, remote image service or runtime network request. The `UPSTREAM.json` file records the exact Design System source commit and file hashes. The fallback is for unavailable preview media and is not a verified product screenshot.


## Current development runtime

The Brightdesk Database development and release-check runtime is **Node.js 26.15.1 LTS**, aligned across package and lock metadata, setup scripts, and GitHub Actions. Customers do not need Node.js installed to use the desktop application.

## Current desktop runtime

The desktop application uses Electron **45.8.3** (stable) and electron-builder **26.18.1**. Development and CI use Node.js **26.15.1 LTS**; repositories with the shared native engine also use Rust **1.101.0**. Electron bundles Node.js **24.24.0** internally, separate from the development runtime. Customers do not need Node.js or Rust installed to use the desktop application. Word import previews use Mammoth **1.13.1**. Word export uses the docx library **9.18.0**.


## Imported Microsoft source code

This repository preserves selected original source files from Microsoft's MIT-licensed Fluent UI Web Components library under `src/vendor/microsoft/fluentui-web-components/`. They are being held for engineering review and are not yet loaded by the Brightdesk runtime. Before use, the complete FAST and Fluent UI dependency set must be bundled locally, Brightdesk styling and accessibility reviewed, and product tests passed. See [the Microsoft source import map](docs/MICROSOFT_SOURCE_IMPORT_MAP.md) and [the local Power Fx expression plan](docs/POWER_FX_LOCAL_EXPRESSION_INTEGRATION_PLAN.md). The existing database schema remains unchanged; Power Fx is C#/.NET source and is not yet integrated.

Brightdesk is an independent product; these source imports do not imply Microsoft affiliation.


## Offline font families

Brightdesk Database keeps eight of its offline font families in its own files: Inter, Roboto, Open Sans, IBM Plex Sans, Playfair Display, Carter One, Archivo and Geist Mono. Original font files and full OFL 1.1 notices are stored under `src/assets/fonts/` and `src/licenses/fonts/`. Shared `src/fonts.css` exposes local family variables and utility classes. Aptos is a local-system reference only; Brightdesk does not redistribute or bundle Aptos font files.

## Brightdesk Suite launch registration

The standalone installer uses the native identifiers expected by Brightdesk Suite: macOS bundle ID: `org.brightdesk.database`, Windows Start Menu shortcut `Programs/Brightdesk/Brightdesk Database.lnk`, and Linux desktop entry `org.brightdesk.database.desktop`. Native installation and open/close verification is still required on each operating system; configuration alone does not prove an installed application is registered correctly.

## Installer build script

`scripts/build-app.js` starts electron-builder's own CLI with the running Node.js binary rather than `npx` through a shell, so installer builds on Windows also work from folders whose paths contain spaces or shell characters. `tests/build-app-invocation.test.js` covers this.

The installer builder uses `tar` 8.2.3, which fixes the high-severity `tar` notices of December 2026, including those published late in the month. `tar` is a build tool only and is not part of the installed app.

Saving and exporting never write into the old file. `src/safe-save.js` writes a complete new file beside it, flushes it to the disk and only then gives it the old file's name, so a save that stops half-way leaves the last saved file whole.

## Offline acceptance

`tests/offline-acceptance.e2e.test.js` opens the real Database three times with the network turned off, each time using a new, empty profile. `tests/offline/network-recorder.js` blocks every connection the main process or any window tries to make, and writes each attempt down. Brightdesk Notes, Pages, Sheets and Decks use the same recorder. The Database-specific steps are in `tests/offline/product-steps.js`. They add a Note field to the first table, add records through New record, and search the records. The test checks that:

- without a connection, the first-start agreement, a new field, a new record and installing a bundled language pack all work;
- adding records still saves while an update check fails, and the check can be tried again without restarting;
- after closing and reopening, all records are still there and search finds them;
- no request carries the records, and nothing tries to reach anywhere except the official update locations. In the current run, Database made no network attempts at all.

It needs a display, so `npm test` skips it. Run it with `BRIGHTDESK_OFFLINE_E2E=1 npm run test:offline` on Windows or macOS, and add `xvfb-run -a` in front on Linux. Set `BRIGHTDESK_OFFLINE_REPORT` to a folder to keep the evidence files. `.github/workflows/offline-acceptance.yml` runs it on Windows, macOS and Linux for every change to Database, and keeps the evidence for 30 days.

This test runs Database from source.

### Offline acceptance on the installed program

`scripts/verify-installed-acceptance.js` runs the cases of the Brightdesk offline-first test matrix on the program the installer puts in place. `scripts/verify-installer.js` calls it for every installed form (Windows installer, macOS disk image and package, Linux deb package and AppImage), and the installer workflow keeps a report of every case for 30 days (the `Brightdesk-Database-offline-evidence-<platform>` files of each run). The internet is replaced by a stand-in that refuses requests, or later lets a secure connection begin and hangs up, and keeps the first bytes of each request. Every table, record and query name carries a new marker word. It checks:

- OF-003: a table is made from the Create tab, Item and Amount fields are added, and three records are added through New record; one amount is typed over in the datasheet; search leaves only the matching record; Sort by Amount puts the records in order; an SQL query with `WHERE Amount > 10 ORDER BY Amount DESC` shows only the two larger records, is kept with the database and renamed;
- dictation: the bundled speech model starts, processes one second of generated sound and stops without any network request. Generated sound is expected to give no words, so speech recognition itself is not verified (the test computers have no microphone);
- after a sudden stop and a restart, the table, the query (which still gives the same answer) and the imported table are all there, and search finds the records;
- OF-004: the CSV text the Export CSV button writes holds every record, and brought back in through the steps of the "Bring in a file" window it becomes a new table with the same records. "OF-004 database file" then saves the whole database through External Data > Database file and opens the `.bddb` file again through File > Open > This computer, answering the system's Save and Open windows inside the program's main process (reached with `--inspect`, nothing in Database changed for the test) and checking the records on disk and on screen. "OF-004 CSV through the Open window" writes that CSV to a file on the computer and brings it in through External Data > CSV, Excel or Access file and the system's Open window, checking that a new table with all three records is made and kept. "OF-004 Excel and Access files" does the same with an Excel workbook and an Access file from the repository's test files. "OF-004 CSV written" saves the table through External Data > CSV file, answers the browser engine's own download step with a file the check chose, in the same main process, and reads that file back from disk to see the header and all three records;
- OF-005: a saved database cut off part way is found damaged when the program opens, the damaged copy is kept unchanged, the records that are whole in it come back, and a new record then saves as a whole database. Chromium writes each saved value whole, so the cut-off save is put in place by the check rather than made by stopping a real write;
- OF-007 and OF-008: an optional font download and the update check fail cleanly offline while a new record still saves; after reconnecting, nothing is repeated by itself and asking for new fonts works again without a restart;
- OF-010: the marker words appear in no request, and only the update and Brightdesk-Fonts addresses are asked for;
- OF-011: bundled fonts and language packs work offline and a language that is not provided gives only its own message. A wrong word typed in a text box gets a correction from the right-click menu;
- OF-012 is **not run**: Database keeps one storage format, so there is nothing to move from.

`tests/installed-acceptance.test.js` proves the stand-in internet catches customer words in an address, a header or the start of a secure connection, that the CSV the product writes is read back whole, and that a cut-off saved database gives back its whole records. The update check is not yet configured in these builds, so a real update feed failing has not been tested, and the offline-first status stays **In progress**.

The check ends the program at once, like a power cut, and waits until it has really ended. Windows can report an error when a part of the program has just closed by itself; that alone no longer fails the check. `tests/installed-check-clean-up.test.js` proves this, and that a program still running after 15 seconds does fail it.

## Local dependency folder

The `.gitignore` file keeps the locally installed `node_modules/` folder out of the repository, so dependency installs never show up as untracked changes.

### Page start-up check

`tests/page-startup.test.js` loads every page script from `src/index.html` together, the way the window does, and fails if one script stops another from loading, if a script looks up an element the page lacks, or if the Forms workspace markup is left unclosed. The shared service scripts now keep their names out of the global scope, so the Forms, Planner, Database and Workspace modules all load.

### Windows uninstaller patch

`scripts/patch-electron-builder-nsis.js` now expects electron-builder 26.18.1, the version that this repository installs. It previously expected 26.18.0 and stopped the Docker installer build. `tests/nsis-uninstaller-patch.test.js` fails if the two versions differ again.

### Spelling dictionaries and the network

On Windows and Linux, Electron's built-in spell checker used to download dictionaries from a Google server when the program opened. `src/spellcheck-network.js` stops that. English word lists (Australia, Canada, United Kingdom and United States) come with Brightdesk Database in `src/spelling/` instead, and `src/bundled-spelling.js` puts them where the checker looks. Spelling follows the English of the computer. Windows uses its own list where it has one. macOS uses its own spell checker.

Wrong words are underlined in red while somebody types. A right click in a text box offers up to five corrections, with Cut, Copy and Paste (`src/spelling-menu.js`). There is no "add to dictionary" yet. There are also lists for French, German, Spanish, Italian, Russian, Turkish, Dutch, Swedish, Greek, Persian, Hebrew, Romanian and Danish. Windows checks other languages where it has them. Linux does not. `tests/spelling.e2e.test.js` checks this in the real program, with the offline checks.

The word lists are the files Electron publishes with version 45.8.3 (`src/spelling/files.json` has their SHA-256). The English ones are made from SCOWL. Their licences are beside them.

The lists for French, Italian, Russian, Dutch, Swedish, Persian and Romanian are also the files Electron publishes. Those for German, Spanish, Turkish, Greek, Hebrew and Danish are made from the makers' own files with Chromium's converter. `src/spelling/more-languages.json` has their SHA-256 and licences, `README-more-languages.txt` has the notes of their makers, and the source files are in Brightdesk-Localization. `src/more-spelling.js` puts a list where the checker looks when its language is chosen.

### Installed damaged-database recovery check

The installed-program check deliberately stops a saved database part way through its JSON text, confirms the untouched damaged copy is kept, and checks that complete records can still be opened. Before testing a new record after recovery, the check selects the exact recovered table through the visible table list and verifies that its editable field is active. This makes the recovery check deterministic on supported desktop platforms; it does not change customer data handling or the database format.

### Saved work after a sudden stop

`src/storage-durability.js` writes saved work to disk every second. Before this, work shown as saved could be lost if the program was forced to stop within a few seconds. Changes from the last second or so can still be lost.

### A window that stops

If the Database window stops working, `src/frame/window-recovery.js` says so and offers **Restart** and **Close**. Before this, the window stayed blank without a word. Restart opens the window again with the saved records. Changes that had not been saved, with AutoSave off, may be lost, and the message says so. After three stops within two minutes, it also says what else to try. The message is in the language chosen for the menus, and in English if those words cannot be read. Nothing is sent anywhere.

`tests/window-recovery.e2e.test.js` stops the real window by force and looks for the record afterwards. It runs with the offline acceptance tests.

When a save fails, closing the window says so and keeps it open until the work is saved or the person chooses otherwise. The question is in the language chosen for the menus.

### Language files after an update

The program used to refuse to start when the language file on the computer differed from its own, which every update with new wording would have caused. `src/language-pack-store.js` now replaces that file with the copy inside the program. A changed file is never used.

### Mac install window and Linux software centres

The `.dmg` opens a window in the colours of the Brightdesk Database icon. `scripts/make-mac-window.js` draws only the background, from `installer/mac-window/layout.js`; the icon in the window is the product's own. The window still needs to be looked at on a real Mac.

`installer/linux/org.brightdesk.database.metainfo.xml` is what Linux software centres show about Brightdesk Database. The `.deb` puts it in place. Screenshots and the release date are added when the first version is published.

### Installer icon

The Windows, macOS and Linux installers use the icon files in `installer/icons/`, made from `src/branding/icons/database.svg`. Sizes up to 48 pixels use a simpler drawing, so the icon stays clear on a taskbar. The finished installers still need to be looked at on a real Windows, macOS and Linux computer. The small Brightdesk logo, `src/branding/mark.svg`, matches the new Brightdesk Office Suite icon: the same four panels on a deep ink tile. The 16 and 32 pixel Mac icons are stored in macOS's classic colour and mask form, because macOS can misread PNG pictures at those sizes. `tests/installer-icon.test.js` checks this, and the daily Mac job asks macOS itself to open every size.

### Files opened from the computer

`src/open-from-computer.js` lists the kinds of file Brightdesk Database offers to open, and keeps the file that was asked for until the window is ready. Windows and Linux name the file when the program starts; macOS sends it to the program. While Brightdesk Database is open, a second file goes to the open window. The window is told only that a file is waiting, so it cannot ask for a file by name.

The installers offer Brightdesk Database under Open with and never take a kind of file away from another program: `installer/file-types.nsh` does this on Windows, and `electron-builder.app.config.js` on macOS and Linux. `scripts/verify-open-file.js` tries it with the installed program in the installer checks on Windows, macOS and Linux.

### Recent work

The Files page of the Brightdesk Suite lists what was worked on last. For that, `src/recent-work.js` keeps the title and the time of up to 20 changed pieces of work in the folder `Brightdesk Recent Work`, beside this program's own data folder. The work itself is not copied and nothing leaves the computer. Deleted work is taken off the list.

Opening the program while it is already open now shows the open window. Two copies at once could not both save their work.

## Customer-controlled updates

Database can check for official Brightdesk updates when an internet connection is available. A detected update is **not** downloaded or installed automatically. Choose **Download update** to start the download, then choose **Restart to install** when you are ready. Update checks and downloads are optional and do not gate normal local work in Database.

## The former Suite

Brightdesk Database is a product of its own. The former Suite's welcome page, product list and product centre have been removed. If saved settings cannot be read, Database still opens. The hidden screens of the other nine products and the code behind them have been removed too. Work that an earlier version saved for them is kept on the computer as it was.

## While the window opens

Nothing is drawn until the Brightdesk Database window has started. Before this, the page the window is built from showed for a moment each time the window opened.

## When the checks run

Every check runs on every change to Brightdesk Database, on Windows, on macOS (Apple silicon and an Intel Mac) and on Linux: the tests, and the installers, which are built, installed and used offline, with their voice parts. The same checks also run once a day, early in the morning Sydney time, and in runs started by hand. A release builds and checks its own installers and their voice parts before anything is published. The owner asked for no check to be skipped, so a change can wait longer for GitHub's machines.

### Dependency security note

The build-time `js-yaml` dependency is locked to patched version `4.3.3` to address GHSA-2xrw-5p2q-h55j. Electron Builder remains pinned at `26.18.1`. This is a dependency and lockfile security update only; it does not change the product UI, customer data formats or application workflows.

### Database-file interrupted-write protection

The desktop `.bddb` file writer uses the same flushed, atomic safe-save helper as the other Brightdesk file exports. Its installed-handler tests inject stops at file creation, partial write, flush and rename, then verify the previous database file remains byte-for-byte intact, no temporary file is left behind, and a subsequent save reopens correctly. Linked-file metadata uses the same local safe-save path. This is a reliability implementation and test change only; the `.bddb` format and customer workflow are unchanged.

## Ready to type in straight away

Brightdesk Database shows your work before the computer has finished listing its fonts, which can take many seconds. What you type meanwhile stays when the fonts arrive. `tests/slow-start.e2e.test.js` covers it in the real product.

