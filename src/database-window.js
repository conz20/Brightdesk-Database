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
  let viewName = null;

  const fields = () =>
    ui()
      .current()
      .fields.filter(field => !field.system);
  const rows = () =>
    ui()
      .current()
      .rows.map(record => fields().map(field => (field.type === 'checkbox' ? (record.values[field.id] ? 'Yes' : 'No') : (record.values[field.id] ?? ''))));

  const newRecord = () => (fields().length ? pane.show('record', 'New record') : newField());
  const newField = () => {
    pane.show('fields', 'Fields');
    $('database-field-name').focus();
  };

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
    viewName.textContent = views.isDesign() ? 'Design view' : 'Datasheet view';
  }

  const ribbon = {
    home(toolbar) {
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
      const text = group(toolbar, 'Text formatting');
      const font = $('database-font-family');
      if (font) {
        choice(text, {
          caption: 'Font',
          width: 160,
          value: font.value,
          choices: [...font.options].map(option => [option.value, option.text]),
          pick: value => {
            window.BrightdeskDatabaseTypography.showFont(font, value);
            font.dispatchEvent(new Event('change'));
          }
        });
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
        });
      window.BrightdeskDictation.addTool(group(toolbar, 'Voice'));
    },
    create(toolbar) {
      large(group(toolbar, 'Tables'), 'table', 'Table', () => void newTable());
      large(group(toolbar, 'Records'), 'rowAdd', 'Record', newRecord);
    },
    fields(toolbar) {
      const fieldTools = group(toolbar, 'Add & Delete');
      large(fieldTools, 'columnAdd', 'New field', newField);
      large(fieldTools, 'list', 'All fields', () => pane.show('fields', 'Fields'));
      const tables = group(toolbar, 'Table');
      large(tables, 'rename', 'Rename table', () => $('database-rename-table').click());
      large(tables, 'trash', 'Delete table', () => $('database-delete-table').click());
    },
    external(toolbar) {
      const out = group(toolbar, 'Export');
      large(out, 'table', 'CSV file', () => $('database-export').click(), {
        hint: 'Save this table as a file that spreadsheets can open'
      });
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
    pane.add('record', $('database-new-record'));
    pane.add('fields', make('div', {}, [$('database-fields-list'), $('database-new-field')]));
    status = make('span');
    status.setAttribute('role', 'status');
    const view = make('span', { text: 'Datasheet view' });
    viewName = view;
    views = window.BrightdeskDatabaseViews.create({ frame, ui, renderRibbon: () => renderToolbar() });
    document.addEventListener('keydown', useShortcut);
    const bar = make('div', { className: 'bd-bottom' }, [status, make('span', { className: 'bd-bottom-space' }), view]);
    $('workspace').append(bar);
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
    frame.start({
      id: 'database',
      productName: 'Brightdesk Database',
      files: false,
      searchBox: 'database-search',
      statusFrom: 'database-status',
      create: [{ caption: 'New table', drawing: 'pages', pick: newTable }],
      exportCaption: 'Save this table as CSV…',
      exportFile: () => $('database-export').click(),
      read: () => ui().read(),
      write: () => ui().write(),
      restore: text => ui().restore(text),
      subject: () => ui().current()?.name || 'Database',
      emailText: () => [fields().map(field => field.name), ...rows()].map(row => row.join('\t')).join('\n'),
      printed: () => [
        make('h1', { text: ui().current().name }),
        frame.printTable(
          fields().map(field => field.name),
          rows()
        )
      ],
      tabs: () => window.BrightdeskProductWindow.tabs,
      currentTab: () => tab,
      openTab: id => {
        tab = id;
        state.ribbonTab = id;
        renderToolbar();
      },
      renderRibbon: () => renderToolbar()
    });
  }

  window.BrightdeskProductWindow = Object.freeze({
    start,
    arrange,
    tabs: [
      ['home', 'Home'],
      ['create', 'Create'],
      ['external', 'External Data'],
      ['fields', 'Table Fields'],
      ['view', 'View'],
      ['help', 'Help']
    ],
    renderRibbon(toolbar, open) {
      tab = open;
      (ribbon[open] || ribbon.home)(toolbar);
    }
  });
})();
