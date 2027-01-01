// The separate Brightdesk Database window: ribbon, list of tables, datasheet and side pane.
(() => {
  'use strict';

  const frame = window.BrightdeskFrame;
  const { tool, group, stack, choice, large, make } = frame;
  const $ = id => document.getElementById(id);
  const ui = () => window.BrightdeskDatabaseUI;
  let pane = null;
  let status = null;
  let tab = 'home';
  let views = null;
  let objects = null;
  let manyRecords = null;
  let viewName = null;
  let calculated = null;
  let rules = null;
  let whole = null;

  const fields = () =>
    ui()
      .current()
      .fields.filter(field => !field.system);
  const cellText = (field, record) =>
    field.type === 'checkbox' ? (record.values[field.id] ? 'Yes' : 'No') : window.BrightdeskDatabaseQuery.textOf(ui().database(), field, record.values[field.id]);
  const rows = () =>
    ui()
      .current()
      .rows.map(record => fields().map(field => cellText(field, record)));

  const newRecord = () => {
    if (objects.newRecord()) return undefined;
    if (objects.isOpen()) backToTable();
    const { linked, name } = ui().current();
    if (linked) return frame.showMessage(`${name} is linked to ${linked.file}. Add records there, and then choose Refresh`);
    return fields().length ? pane.show('record', 'New record') : newField();
  };
  function backToTable() {
    objects.close();
    ui().render();
  }
  // What is on show, as headings and rows: a query, a form, a report or the table itself.
  const onShow = () => (objects.isOpen() && objects.table()) || { headings: fields().map(field => field.name), rows: rows() };
  const exportShown = () =>
    objects.isOpen() && objects.table() ? frame.saveCsv(objects.name(), [onShow().headings, ...onShow().rows]) : $('database-export').click();
  const newField = () => {
    if (objects.isOpen()) backToTable();
    pane.show('fields', 'Fields');
    $('database-field-name').focus();
  };

  // Which fields belong on paper. The choice is kept with the table.
  function choosePrintFields() {
    if (objects.isOpen()) backToTable();
    const kept = ui().current().printFields;
    const ticks = fields().map(field => {
      const tick = make('input', { type: 'checkbox', checked: !kept?.length || kept.includes(field.id) });
      // Names somebody typed are never translated.
      const name = make('span', { text: field.name });
      name.dataset.ownWords = '';
      return { id: field.id, tick, line: make('label', { className: 'database-print-field' }, [tick, name]) };
    });
    const chosen = () => ticks.filter(({ tick }) => tick.checked).map(({ id }) => id);
    const box = frame.dialog({
      title: 'Fields to print',
      content: [
        make(
          'div',
          { className: 'database-print-fields' },
          ticks.map(({ line }) => line)
        )
      ],
      action: 'Save',
      onAction() {
        ui().change((api, database, tableId) => api.setPrintFields(database, tableId, chosen()));
        renderToolbar();
      }
    });
    // At least one field has to be on the paper.
    const check = () => (box.querySelector('button.is-main').disabled = !chosen().length);
    box.addEventListener('change', check);
    check();
  }

  function showDesign(on) {
    if (views.isDesign() === on) return;
    if (on) pane.hide();
    views.setDesign(on);
    ui().render();
    renderToolbar();
  }

  function useShortcut(event) {
    const field = document.activeElement;
    if ((event.ctrlKey || event.metaKey) && event.key === ';' && field?.matches('#database-wrap input')) {
      event.preventDefault();
      field.value = field.type === 'date' ? new Date().toLocaleDateString('en-CA') : new Date().toLocaleDateString();
      field.dispatchEvent(new Event('change', { bubbles: true }));
    }
    if (event.key === 'F11') {
      event.preventDefault();
      $('database-wrap').classList.toggle('database-no-side');
    }
  }

  function importFile(load) {
    if (objects.isOpen()) backToTable();
    showDesign(false);
    return manyRecords.importFile(load);
  }

  async function newTable() {
    const name = await frame.ask('Name of the new table', 'Table', {
      action: 'Create'
    });
    if (name === null) return;
    $('database-new-table-name').value = name;
    $('database-new-table').requestSubmit();
    newField();
  }

  function arrange() {
    const table = ui().current();
    document.querySelectorAll('#database-wrap .database-table-item').forEach(item => item.classList.add('bd-side-item'));
    $('database-name').textContent = table?.name || 'Tables';
    const shown = document.querySelectorAll('#database-grid-wrap tbody tr:not(:has(.database-empty))').length;
    status.textContent = table ? `Record${shown === 1 ? '' : 's'}: ${shown} of ${table.rows.length}` : '';
    document.querySelector('#database-grid-wrap .database-empty')?.replaceChildren('No records here yet. Choose New record to add one.');
    views.arrange();
    objects.arrange();
    if (objects.isOpen()) status.textContent = objects.count();
    // The records of a linked table are changed in their file.
    if (table?.linked) document.querySelectorAll('#database-grid-wrap tbody :is(input, select, textarea, button)').forEach(box => (box.disabled = true));
    ui()
      .database()
      .tables.forEach((other, index) => {
        if (!other.linked) return;
        const item = document.querySelectorAll('#database-wrap .database-table-item:not([data-kind])')[index];
        item?.append(frame.icon('link', 14));
        if (item) item.title = `Linked to ${other.linked.path}`;
      });
    viewName.textContent = objects.isOpen() ? objects.view() : views.isDesign() ? 'Design view' : 'Datasheet view';
  }

  const ribbon = {
    home(toolbar) {
      if (objects.isOpen()) {
        objects.ribbon(toolbar);
        window.BrightdeskDictation.addTool(group(toolbar, 'Voice'));
        return;
      }
      const design = views.isDesign();
      large(group(toolbar, 'Views'), design ? 'table' : 'rename', design ? 'Datasheet view' : 'Design view', () => showDesign(!design), {
        hint: design ? 'Go back to the records' : 'Change the fields of this table'
      });
      const records = group(toolbar, 'Records');
      large(records, 'rowAdd', 'New record', () => {
        showDesign(false);
        newRecord();
      });
      const more = stack(records);
      tool(more, { icon: 'sum', caption: 'Totals', size: 'small', pressed: views.hasTotals(), disabled: design, action: () => views.toggleTotals() });
      tool(more, { icon: 'trash', caption: 'Delete record', size: 'small', disabled: design, action: () => views.deleteRecord() });
      tool(more, {
        icon: 'rename',
        caption: 'Change many',
        hint: 'Change one field in every record on show',
        size: 'small',
        disabled: design,
        action: () => manyRecords.changeMany()
      });
      const sort = stack(group(toolbar, 'Sort & Filter'));
      choice(sort, {
        caption: 'Sort by',
        width: 150,
        value: $('database-sort').value,
        choices: [...$('database-sort').options].map(option => [option.value, option.value ? `Sort by ${option.text}` : 'Default order']),
        pick: value => {
          $('database-sort').value = value;
          $('database-sort').dispatchEvent(new Event('change'));
        }
      });
      tool(sort, {
        icon: 'find',
        caption: 'Find',
        size: 'small',
        action: () => $('database-search').focus()
      });
      const fit = group(toolbar, 'Rules');
      large(fit, 'palette', 'Colour rules', () => rules.colours(), { hint: 'Give records a colour when they fit a rule' });
      large(fit, 'proofing', 'Record rule', () => rules.record(), { hint: 'Something every record in this table has to fit' });
      const text = group(toolbar, 'Text formatting');
      const font = $('database-font-family');
      if (font) {
        // The shared font list finds its menus by this name, because their labels change with the language.
        choice(text, {
          caption: 'Font',
          width: 160,
          value: font.value,
          choices: [...font.options].map(option => [option.value, option.text]),
          pick: value => {
            window.BrightdeskDatabaseTypography.showFont(font, value);
            font.dispatchEvent(new Event('change'));
          }
        }).dataset.fontMenu = 'font';
      }
      const size = $('database-font-size');
      if (size)
        choice(text, {
          caption: 'Font size',
          width: 62,
          value: size.value,
          choices: [...size.options].map(option => [option.value, option.text]),
          pick: value => {
            window.BrightdeskDocumentText.showChoice(size, value);
            size.dispatchEvent(new Event('change'));
          }
        }).dataset.fontMenu = 'size';
      window.BrightdeskDictation.addTool(group(toolbar, 'Voice'));
    },
    create(toolbar) {
      large(group(toolbar, 'Tables'), 'table', 'Table', () => void newTable());
      objects.createTools(toolbar);
      large(group(toolbar, 'Records'), 'rowAdd', 'Record', newRecord);
    },
    fields(toolbar) {
      const fieldTools = group(toolbar, 'Add & Delete');
      large(fieldTools, 'columnAdd', 'New field', newField);
      large(
        fieldTools,
        'function',
        'Calculated field',
        () => {
          if (objects.isOpen()) backToTable();
          calculated.open();
        },
        { hint: 'A field that is worked out from the others' }
      );
      large(fieldTools, 'list', 'All fields', () => pane.show('fields', 'Fields'));
      if (fields().length) large(group(toolbar, 'Print'), 'paper', 'Fields to print', choosePrintFields, { pressed: Boolean(ui().current().printFields?.length) });
      const tables = group(toolbar, 'Table');
      large(tables, 'rename', 'Rename table', () => $('database-rename-table').click());
      large(tables, 'trash', 'Delete table', () => $('database-delete-table').click());
    },
    tools(toolbar) {
      objects.linkTools(toolbar);
      const own = group(toolbar, 'This database');
      large(own, 'rename', 'Rename', () => void whole.rename(), { hint: 'Give this database another name' });
      large(own, 'update', 'Compact and repair', () => whole.compact(), { hint: 'Look for broken links and left-over values, and mend them' });
      const lock = group(toolbar, 'Password');
      const has = Boolean(ui().database().protection);
      large(lock, 'key', has ? 'Change password' : 'Set password', () => whole.setPassword(), { hint: 'Nobody can open this database without it' });
      if (has) {
        const more = stack(lock);
        tool(more, { icon: 'eye', caption: 'Lock now', size: 'small', action: () => void whole.lockNow().then(renderToolbar) });
        tool(more, { icon: 'close', caption: 'Take it away', size: 'small', action: () => void whole.removePassword().then(renderToolbar) });
      }
    },
    external(toolbar) {
      large(group(toolbar, 'Import'), 'inbox', 'CSV, Excel or Access file', () => void importFile(), {
        hint: 'Make new tables from a CSV, Excel or Access file'
      });
      const links = group(toolbar, 'Linked tables');
      large(links, 'link', 'Link to a file', () => void whole.linkFile(), {
        hint: 'Show records that stay in a CSV, Excel, Access or Brightdesk database file'
      });
      const more = stack(links);
      tool(more, { icon: 'update', caption: 'Refresh', size: 'small', disabled: !whole.hasLinks(), action: () => void whole.refresh() });
      tool(more, { icon: 'list', caption: 'Manage links', size: 'small', disabled: !whole.hasLinks(), action: () => whole.manageLinks() });
      const out = group(toolbar, 'Export');
      large(out, 'database', 'Database file', () => void whole.saveFile(), {
        hint: 'Save the whole database, with its files, to keep or to move to another computer'
      });
      large(out, 'table', 'CSV file', exportShown, { hint: 'Save what is on show as a file that spreadsheets can open' });
      large(out, 'emailFile', 'Email as PDF', () => void frame.email(true));
      large(out, 'email', 'Email text', () => void frame.email(false));
    },
    view(toolbar) {
      frame.addAppearance(toolbar);
    },
    help(toolbar) {
      frame.addHelpTab(toolbar, 'Brightdesk Database', 'Your records stay on this device.');
    }
  };

  function start() {
    const panel = $('database-wrap');
    panel.classList.add('bd-panel');
    panel.querySelector('.database-sidebar').classList.add('bd-side');
    pane = frame.addPane(panel);
    manyRecords = window.BrightdeskDatabaseImportScreen.create({ frame, ui });
    pane.add('record', $('database-new-record'));
    pane.add('fields', make('div', {}, [$('database-fields-list'), $('database-new-field')]));
    whole = window.BrightdeskDatabaseFilesWindow.create({
      frame,
      ui,
      opened: () => begin(),
      showTable: action => {
        objects.close();
        views.setDesign(false);
        action();
        renderToolbar();
      }
    });
    status = make('span');
    status.setAttribute('role', 'status');
    const view = make('span', { text: 'Datasheet view' });
    viewName = view;
    calculated = window.BrightdeskDatabaseCalculated.create({ frame, ui });
    rules = window.BrightdeskDatabaseRulesWindow.create({ frame, ui });
    views = window.BrightdeskDatabaseViews.create({ frame, ui, rules, renderRibbon: () => renderToolbar(), calculate: field => calculated.open(field) });
    // The record menu of a right click in the datasheet, as in Access (spelling-menu.js shows it).
    window.BrightdeskDatabaseCellMenu = Object.freeze({
      items(target) {
        const choices = views.cellChoices(target);
        if (!choices) return [];
        const addRecord = { caption: 'New record', run: () => { showDesign(false); newRecord(); } };
        return [{ divider: true }, ...choices.sort, { divider: true }, addRecord, choices.remove];
      }
    });
    objects = window.BrightdeskDatabaseObjects.create({ frame, ui, renderRibbon: () => renderToolbar(), leaveDesign: () => views.setDesign(false), onShow });
    document.addEventListener('keydown', useShortcut);
    const bar = make('div', { className: 'bd-bottom' }, [status, make('span', { className: 'bd-bottom-space' }), view]);
    $('workspace').append(bar);
    // The bar is made after the language is chosen, so it is translated here.
    window.BrightdeskWindowWords.show(bar);
    window.BrightdeskStatusMenu.attach({
      bar,
      key: 'database',
      locksAfter: status,
      items: [
        { id: 'records', caption: 'Number of records', parts: [status], value: () => status.textContent },
        {},
        { id: 'caps', caption: 'Caps Lock', lock: 'CapsLock', off: true },
        { id: 'num', caption: 'Num Lock', lock: 'NumLock', off: true },
        {},
        { id: 'view', caption: 'View name', parts: [view], value: () => view.textContent }
      ]
    });
    // The record worked in last can be printed on its own.
    let lastRecord = null;
    $('database-grid-wrap').addEventListener('focusin', event => {
      const line = event.target.closest('tbody tr');
      if (line) lastRecord = ui().shown()[line.sectionRowIndex]?.id || null;
    });
    const printing = window.BrightdeskDatabasePrint.create({
      make,
      printTable: frame.printTable,
      current: () => ui().current(),
      fields,
      shown: () => ui().shown(),
      textOf: cellText,
      last: () => lastRecord,
      objectOpen: () => objects.isOpen(),
      drawObject: () => objects.printed() || [make('h1', { text: objects.name() }), frame.printTable(onShow().headings, onShow().rows)]
    });
    frame.start({
      id: 'database',
      productName: 'Brightdesk Database',
      files: false,
      documents: whole.documents,
      openNote: 'Choose a Brightdesk database file on this computer',
      facts: () => whole.facts(),
      exportItems: [
        {
          caption: 'Database file',
          about: 'Keeps every table, form, query, report and attached file, to open on another computer or put away.',
          drawing: 'file',
          pick: () => void whole.saveFile()
        }
      ],
      searchBox: 'database-search',
      statusFrom: 'database-status',
      create: [
        { caption: 'Blank database', drawing: 'file', pick: () => void whole.blank() },
        { caption: 'Ready-made database', about: 'Compare them all first', picture: 'choose-ready-made', pick: () => whole.chooseTemplate() },
        { caption: 'New table', about: 'In this database', picture: 'new-table', pick: newTable },
        { caption: 'Table from a file', about: 'CSV, Excel or Access', picture: 'table-from-file', pick: () => void importFile() }
      ],
      templates: {
        ...whole.ready,
        own: window.brightdesk.templates && {
          list: () => window.brightdesk.templates.list(),
          import: () => window.brightdesk.templates.import(),
          open: id => importFile(() => window.brightdesk.templates.open(id)),
          preview: id => window.brightdesk.templates.preview(id),
          remove: id => window.brightdesk.templates.remove(id),
          findOnline: () => window.brightdesk.templates.findOnline()
        }
      },
      exportCaption: 'Save as CSV…',
      exportFile: exportShown,
      read: () => ui().read(),
      write: () => ui().write(),
      restore: text => ui().restore(text),
      subject: () => (objects.isOpen() ? objects.name() : ui().current()?.name || 'Database'),
      emailText: () => [onShow().headings, ...onShow().rows].map(row => row.join('\t')).join('\n'),
      // Sheets of labels use the whole paper, so every label lands where it should.
      paper: () => {
        const paper = objects.labelPaper();
        return paper ? { papers: [paper], margins: [], read: () => ({ paper, landscape: false, margins: 'none' }), write: () => {} } : null;
      },
      savePdf: async () => {
        const result = await window.brightdesk.exportPdf({
          title: objects.isOpen() ? objects.name() : ui().current()?.name || 'Database',
          ...(objects.labelPaper() ? { wholePaper: objects.labelPaper() } : {})
        });
        if (result?.canceled === true) return false;
        frame.showMessage('PDF saved');
        return true;
      },
      scopes: printing.scopes,
      chooseScope: printing.choose,
      printed: printing.printed,
      tabs: () => window.BrightdeskProductWindow.tabs,
      currentTab: () => tab,
      openTab: id => {
        tab = id;
        state.ribbonTab = id;
        renderToolbar();
      },
      renderRibbon: () => renderToolbar()
    });
    queueMicrotask(() => void firstOpen());
  }
  // What happens each time a database is opened.
  function begin() {
    if (objects.isOpen()) backToTable();
    views.setDesign(false);
    renderToolbar();
    objects.begin();
    if (whole.hasLinks()) void whole.refresh(undefined, { quiet: true });
  }
  async function firstOpen() {
    if (ui().waiting()) await whole.unlockWaiting();
    whole.tellDamage();
    begin();
    // Files of deleted records are let go when the program opens, but only when every saved database could be read.
    whole.tidy().catch(error => console.warn('Unused files could not be removed.', error));
  }

  window.BrightdeskProductWindow = Object.freeze({
    start,
    arrange,
    newRecord: () => newRecord(),
    tabs: [
      ['home', 'Home'],
      ['create', 'Create'],
      ['external', 'External Data'],
      ['fields', 'Table Fields'],
      ['tools', 'Database Tools'],
      ['view', 'View'],
      ['help', 'Help']
    ],
    renderRibbon(toolbar, open) {
      tab = open;
      (ribbon[open] || ribbon.home)(toolbar);
    }
  });
})();
