// Design view, the total row, column menus and the bar for moving between records.
window.BrightdeskDatabaseViews = (() => {
  'use strict';

  const TYPES = [
    ['text', 'Short text'],
    ['memo', 'Long text'],
    ['number', 'Number'],
    ['currency', 'Currency'],
    ['date', 'Date'],
    ['checkbox', 'Yes/No'],
    ['select', 'Choice list'],
    ['email', 'Email address'],
    ['url', 'Web address'],
    ['lookup', 'Linked record'],
    ['attachment', 'Attachment'],
    ['calculated', 'Calculated']
  ];
  const TOTALS = {
    sum: 'Sum',
    average: 'Average',
    count: 'Count',
    minimum: 'Minimum',
    maximum: 'Maximum'
  };
  const STYLES = `
@media screen {
html.bd-database .database-no-side .database-sidebar { display: none; }
html.bd-database .database-no-side { grid-template-columns: minmax(0, 1fr); }
html.bd-database .database-no-side.has-pane { grid-template-columns: minmax(0, 1fr) auto; }
html.bd-database .database-grid-wrap[hidden] { display: none; }
html.bd-database .database-column { display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%; height: 26px; min-height: 0; margin: 0; padding: 0; color: inherit; background: none; border: 0; border-radius: 0; box-shadow: none; font: inherit; cursor: pointer; }
html.bd-database .database-column::after { content: ""; width: 5px; height: 5px; margin: -3px 2px 0 0; border: solid var(--bd-quiet); border-width: 0 1.5px 1.5px 0; transform: rotate(45deg); }
html.bd-database .database-data-grid th:has(.database-column):hover { background: var(--bd-hover); }
html.bd-database .database-data-grid tbody tr.is-current td:first-child { background: var(--bd-tint); box-shadow: inset 3px 0 0 var(--bd-accent2); }
html.bd-database .database-data-grid tfoot td { position: sticky; bottom: 0; background: var(--bd-bar); border-top: 1px solid var(--bd-rule); font-weight: 600; }
html.bd-database .database-data-grid tfoot td:first-child { font-size: 12px; }
html.bd-database .database-total { width: 100%; height: 27px; min-height: 0; margin: 0; padding: 0 9px; color: var(--bd-ink2); background: none; border: 0; border-radius: 0; box-shadow: none; font: inherit; font-size: 13px; text-align: left; cursor: pointer; }
html.bd-database .database-total:hover { background: var(--bd-hover); }
html.bd-database .database-total.is-none { color: var(--bd-quiet); font-weight: 400; }
html.bd-database .database-nav { display: flex; flex: 0 0 30px; align-items: center; gap: 2px; padding: 0 10px; color: var(--bd-ink2); background: var(--bd-bar); border-top: 1px solid var(--bd-rule); font-size: 12.5px; }
html.bd-database .database-nav > span { margin: 0 8px 0 2px; }
html.bd-database .database-nav button { min-width: 26px; height: 24px; min-height: 0; padding: 0 6px; color: var(--bd-ink2); background: none; border: 0; border-radius: 4px; box-shadow: none; font: inherit; font-size: 14px; cursor: pointer; }
html.bd-database .database-nav button:hover:not(:disabled) { background: var(--bd-hover); }
html.bd-database .database-nav button:disabled { opacity: .4; cursor: default; }
html.bd-database .bd-panel .database-nav input, html.bd-database .database-nav input { width: 96px; height: 22px; min-height: 0; margin: 0; padding: 0 7px; color: var(--bd-ink2); background: var(--bd-field); border: 1px solid var(--bd-rule); border-radius: 2px; font: inherit; text-align: center; }
html.bd-database .database-design { display: flex; flex: 1; flex-direction: column; min-height: 0; background: var(--bd-field); border-top: 1px solid var(--bd-rule); }
html.bd-database .database-design-fields { flex: 1; min-height: 0; overflow: auto; }
html.bd-database .database-design table { width: 100%; border-collapse: separate; border-spacing: 0; font-size: 13px; }
html.bd-database .database-design th { position: sticky; z-index: 1; top: 0; height: 28px; padding: 0 9px; background: var(--bd-bar); border: solid var(--bd-rule); border-width: 0 1px 1px 0; font-size: 12.5px; font-weight: 600; text-align: left; }
html.bd-database .database-design td { height: 30px; padding: 0; border: solid var(--bd-rule); border-width: 0 1px 1px 0; }
html.bd-database .database-design td:first-child { width: 34px; color: var(--bd-accent2); background: var(--bd-bar); text-align: center; }
html.bd-database .database-design td:last-child { width: 106px; white-space: nowrap; text-align: center; }
html.bd-database .database-design tr.is-current td:first-child { background: var(--bd-tint); box-shadow: inset 3px 0 0 var(--bd-accent2); }
html.bd-database .database-design td > :is(input, select) { box-sizing: border-box; width: 100%; height: 29px; min-height: 0; margin: 0; padding: 0 9px; color: var(--bd-ink2); background: var(--bd-field); border: 0; border-radius: 0; box-shadow: none; font: inherit; }
html.bd-database .database-design td > :is(input, select):focus { outline: 2px solid var(--bd-accent2); outline-offset: -2px; }
html.bd-database .database-design td > span { padding: 0 9px; color: var(--bd-quiet); }
html.bd-database .database-design td button { min-width: 28px; height: 24px; min-height: 0; padding: 0 5px; color: var(--bd-quiet); background: none; border: 0; border-radius: 4px; font: inherit; cursor: pointer; }
html.bd-database .database-design td button:hover:not(:disabled) { color: var(--bd-ink2); background: var(--bd-hover); }
html.bd-database .database-design td button:disabled { opacity: .35; }
html.bd-database .database-properties { flex: 0 0 auto; padding: 12px 16px 16px; background: var(--bd-bar); border-top: 1px solid var(--bd-rule); }
html.bd-database .database-properties h3 { margin: 0 0 10px; color: var(--bd-ink2); font-size: 13px; font-weight: 600; }
html.bd-database .database-properties label { display: grid; grid-template-columns: 130px minmax(0, 420px); align-items: center; min-height: 32px; margin: 0; color: var(--bd-ink2); font-size: 13px; }
html.bd-database .database-properties input:not([type="checkbox"]) { height: 28px; min-height: 0; }
html.bd-database .database-properties input[type="checkbox"] { justify-self: start; width: 16px; height: 16px; accent-color: var(--bd-accent2); }
html.bd-database .database-properties p { margin: 0; font-size: 12.5px; }
}`;

  function create({ frame, ui, renderRibbon, calculate, rules }) {
    const { make } = frame;
    const $ = id => document.getElementById(id);
    const wrap = $('database-grid-wrap');
    let design = false;
    let totals = false;
    let place = 0;
    let chosen = null;

    const sheet = new CSSStyleSheet();
    sheet.replaceSync(STYLES);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];

    /* ---------- moving between records ---------- */
    const rowsNow = () => [...wrap.querySelectorAll('tbody tr')].filter(row => !row.querySelector('.database-empty'));
    const box = make('input', { type: 'text', inputMode: 'numeric' });
    box.setAttribute('aria-label', 'Current record');
    const word = make('span');
    const step = (caption, text, action) => {
      const button = make('button', { type: 'button', text, title: caption });
      button.setAttribute('aria-label', caption);
      button.addEventListener('click', action);
      return button;
    };
    const first = step('First record', '⏮', () => go(0));
    const before = step('Record before', '◀', () => go(place - 1));
    const next = step('Next record', '▶', () => go(place + 1));
    const last = step('Last record', '⏭', () => go(rowsNow().length - 1));

    const nav = make('div', { className: 'database-nav' }, [make('span', { text: 'Record:' }), first, before, box, next, last, word]);

    nav.setAttribute('role', 'group');
    nav.setAttribute('aria-label', 'Move between records');
    wrap.after(nav);

    function mark() {
      const rows = rowsNow();
      place = Math.max(0, Math.min(place, rows.length - 1));
      rows.forEach((row, index) => row.classList.toggle('is-current', index === place));
      box.value = rows.length ? `${place + 1} of ${rows.length}` : '0 of 0';
      first.disabled = before.disabled = !rows.length || place === 0;
      next.disabled = last.disabled = !rows.length || place === rows.length - 1;
      word.textContent = $('database-search').value.trim() ? 'Filtered' : 'No filter';
    }
    function go(index) {
      place = index;
      mark();
      rowsNow()[place]?.querySelector('.database-cell-input')?.focus();
    }
    box.addEventListener('focus', () => box.select());
    box.addEventListener('keydown', event => {
      if (event.key !== 'Enter') return;
      const wanted = Number.parseInt(box.value, 10);
      if (Number.isInteger(wanted)) go(wanted - 1);
      else mark();
    });
    box.addEventListener('blur', mark);
    wrap.addEventListener('focusin', event => {
      const index = rowsNow().indexOf(event.target.closest('tbody tr'));
      if (index < 0 || index === place) return;
      place = index;
      mark();
    });

    /* ---------- datasheet ---------- */
    const hasTotals = () =>
      totals ||
      ui()
        .current()
        .fields.some(field => field.total);

    // The two sort choices of a field, in the words its kind of value needs.
    const sortWords = field =>
      ({
        number: ['Smallest to largest', 'Largest to smallest'],
        currency: ['Smallest to largest', 'Largest to smallest'],
        date: ['Oldest to newest', 'Newest to oldest']
      })[field.type] || ['A to Z', 'Z to A'];

    function openColumnMenu(button, field) {
      const words = sortWords(field);
      frame.menu(button, field.name, [
        { caption: words[0], pick: () => ui().sort(field.id, 'asc') },
        { caption: words[1], pick: () => ui().sort(field.id, 'desc') },
        { caption: 'Remove sort', pick: () => ui().sort('', 'asc') },
        {
          caption: 'Change this field…',
          pick: () => {
            chosen = field.id;
            design = true;
            ui().render();
            renderRibbon();
          }
        }
      ]);
    }

    function addTotals(table, fields) {
      const service = window.BrightdeskDatabaseService;
      const shown = ui().shown();
      const row = table.createTFoot().insertRow();
      fields.forEach(field => {
        const cell = row.insertCell();
        if (field.system) {
          cell.textContent = 'Total';
          return;
        }
        const value = service.fieldTotal(field, shown, field.total);
        const button = make('button', {
          type: 'button',
          className: `database-total${field.total ? '' : ' is-none'}`,
          text: field.total ? (value === null ? '–' : value.toLocaleString(undefined, { maximumFractionDigits: 4 })) : 'Choose…',
          title: field.total ? TOTALS[field.total] : 'Choose a total'
        });
        button.setAttribute('aria-label', `${field.name}: ${field.total ? `${TOTALS[field.total]} ${button.textContent}` : 'choose a total'}`);
        button.addEventListener('click', () =>
          frame.menu(
            button,
            'Total',
            ['', ...service.totalKinds(field)].map(kind => ({
              caption: TOTALS[kind] || 'None',
              current: (field.total || '') === kind,
              pick: () => ui().change((api, database, tableId) => api.setFieldTotal(database, tableId, field.id, kind))
            }))
          )
        );
        cell.append(button);
      });
      row.insertCell();
    }

    function paint(table) {
      const { id, fields, colours } = ui().current();
      if (!colours?.length) return;
      const shown = ui().shown();
      rowsNow().forEach((line, index) => {
        const marks = window.BrightdeskDatabaseService.coloursOf(ui().database(), id, shown[index]);
        if (marks.line) line.classList.add(`is-colour-${marks.line}`);
        fields.forEach((field, place) => marks.fields[field.id] && line.cells[place].classList.add(`is-colour-${marks.fields[field.id]}`));
      });
    }
    function arrangeSheet() {
      const table = wrap.querySelector('.database-data-grid');
      if (!table) return;
      const { fields } = ui().current();
      paint(table);
      fields.forEach((field, index) => {
        if (field.system) return;
        const button = make('button', {
          type: 'button',
          className: 'database-column',
          text: field.name,
          title: field.description || `Sort by ${field.name}`
        });
        button.setAttribute('aria-haspopup', 'true');
        button.addEventListener('click', () => openColumnMenu(button, field));
        table.tHead.rows[0].cells[index].replaceChildren(button);
      });
      if (hasTotals()) addTotals(table, fields);
    }

    /* ---------- design view ---------- */
    const changeField = (id, patch) => ui().change((api, database, tableId) => api.updateField(database, tableId, id, patch));
    const otherTable = () =>
      ui()
        .database()
        .tables.find(table => table.id !== ui().current().id) || ui().current();
    function toFiles(field, type) {
      const isEmpty = ui()
        .current()
        .rows.every(row => row.values[field.id] === null || row.values[field.id] === undefined);
      if (!isEmpty && !window.confirm(`${field.name} will hold files. What is in it now is taken out. Undo brings it back.`)) {
        type.value = field.formula ? 'calculated' : field.type;
        return false;
      }
      return ui().change((api, database, tableId) => {
        const next = api.updateField(database, tableId, field.id, { type: 'text', required: false });
        const table = next.tables.find(other => other.id === tableId);
        const empty = api.updateRecords(next, tableId, new Map(table.rows.map(row => [row.id, { [field.id]: null }])));
        return api.updateField(empty, tableId, field.id, { type: 'attachment' });
      });
    }
    const typePatch = (field, type) => ({
      type,
      ...(type === 'lookup' ? { link: field.link || { table: otherTable().id } } : {}),
      options: type === 'select' && !field.options?.length ? ['Option 1', 'Option 2'] : field.options
    });

    function drawRow(field, index, fields) {
      const row = make('tr');
      row.classList.toggle('is-current', field.id === chosen);
      const cells = children => row.append(...children.map(child => make('td', {}, [].concat(child))));
      if (field.system) {
        const key = make('span', { title: 'Primary key' }, [frame.icon('key', 16)]);
        cells([key, make('span', { text: 'ID' }), make('span', { text: 'AutoNumber' }), make('span', { text: 'Every record has its own number' }), '']);
        return row;
      }
      const name = make('input', {
        type: 'text',
        value: field.name,
        maxLength: 60
      });
      name.setAttribute('aria-label', 'Field name');
      name.addEventListener('change', () => changeField(field.id, { name: name.value }));
      const type = make(
        'select',
        {},
        TYPES.map(([value, text]) => make('option', { value, text }))
      );
      type.value = field.formula ? 'calculated' : field.type;
      type.setAttribute('aria-label', `Data type of ${field.name}`);
      type.addEventListener('change', () => {
        // Words cannot become files, so what is there is emptied first, after asking.
        if (type.value === 'attachment' && field.type !== 'attachment') return toFiles(field, type);
        if (type.value !== 'calculated') return changeField(field.id, typePatch(field, type.value));
        type.value = field.type;
        return calculate(field);
      });
      const description = make('input', {
        type: 'text',
        value: field.description || '',
        maxLength: 255
      });
      description.setAttribute('aria-label', `Description of ${field.name}`);
      description.addEventListener('change', () => changeField(field.id, { description: description.value }));
      const move = by => () => ui().change((api, database, tableId) => api.moveField(database, tableId, field.id, by));
      const up = step(`Move ${field.name} up`, '↑', move(-1));
      const down = step(`Move ${field.name} down`, '↓', move(1));
      up.disabled = fields[index - 1].system === true;
      down.disabled = index === fields.length - 1;
      const remove = step(`Delete ${field.name}`, '×', () => {
        if (window.confirm(`Remove the ${field.name} field and its values from every record?`))
          ui().change((api, database, tableId) => api.deleteField(database, tableId, field.id));
      });
      cells(['', name, type, description, [up, down, remove]]);
      row.addEventListener('focusin', () => {
        if (chosen === field.id) return;
        chosen = field.id;
        row.parentElement.querySelectorAll('.is-current').forEach(other => other.classList.remove('is-current'));
        row.classList.add('is-current');
        document.querySelector('.database-properties')?.replaceWith(drawProperties(field));
      });
      return row;
    }

    function drawNewRow() {
      const name = make('input', {
        type: 'text',
        placeholder: 'Add a field',
        maxLength: 60
      });
      name.setAttribute('aria-label', 'Name of a new field');
      name.addEventListener('change', () => {
        if (!name.value.trim()) return;
        const id = crypto.randomUUID();
        if (!ui().change((api, database, tableId) => api.addField(database, tableId, { name: name.value }, { id }))) return;
        chosen = id;
        ui().render();
        document.querySelector('.database-design tr.is-current select')?.focus();
      });
      return make('tr', {}, [make('td'), make('td', {}, [name]), make('td'), make('td'), make('td')]);
    }

    function linkProperties(field) {
      const { tables } = ui().database();
      const pick = (caption, choices, value, name) => {
        const box = make(
          'select',
          {},
          choices.map(([id, text]) => make('option', { value: id, text }))
        );
        box.value = value;
        box.addEventListener('change', () => changeField(field.id, { link: { ...field.link, [name]: box.value, ...(name === 'table' ? { show: '' } : {}) } }));
        return make('label', {}, [caption, box]);
      };
      const names = (tables.find(table => table.id === field.link.table)?.fields || []).filter(other => !other.system).map(other => [other.id, other.name]);
      return [
        pick(
          'Linked to',
          tables.map(table => [table.id, table.name]),
          field.link.table,
          'table'
        ),
        pick('Show this field', names, field.link.show || names[0]?.[0] || '', 'show'),
        pick('If it is deleted', window.BrightdeskDatabaseLinks.RULES, field.link.onDelete, 'onDelete')
      ];
    }

    function drawProperties(field) {
      const panel = make('section', { className: 'database-properties' }, [
        make('h3', {
          text: field ? `Field properties: ${field.name}` : 'Field properties'
        })
      ]);
      if (!field) {
        panel.append(make('p', { text: 'Choose a field above to see its properties.' }));
        return panel;
      }
      if (field.formula) {
        const change = make('button', { type: 'button', className: 'secondary', text: 'Change…' });
        change.addEventListener('click', () => calculate(field));
        panel.append(
          make('div', { className: 'database-formula-line' }, [make('span', { text: 'Calculation' }), make('code', { text: field.formula }), change])
        );
        return panel;
      }
      const required = make('input', {
        type: 'checkbox',
        checked: field.required
      });
      required.addEventListener('change', () => changeField(field.id, { required: required.checked }));
      panel.append(make('label', {}, ['Required', required]));
      if (field.type === 'select') {
        const options = make('input', {
          type: 'text',
          value: field.options.join(', ')
        });
        options.addEventListener('change', () =>
          changeField(field.id, {
            options: options.value
              .split(',')
              .map(option => option.trim())
              .filter(Boolean)
          })
        );
        panel.append(make('label', {}, ['Choices', options]));
      }
      if (field.type === 'lookup') panel.append(...linkProperties(field));
      panel.append(...rules.properties(field, patch => changeField(field.id, patch)));
      return panel;
    }

    function drawDesign() {
      const { fields } = ui().current();
      const body = make('tbody', {}, [...fields.map((field, index) => drawRow(field, index, fields)), drawNewRow()]);
      const head = make('thead', {}, [
        make(
          'tr',
          {},
          ['', 'Field name', 'Data type', 'Description', ''].map(text => make('th', { text }))
        )
      ]);
      return make('div', { className: 'database-design' }, [
        make('div', { className: 'database-design-fields' }, [make('table', {}, [head, body])]),
        drawProperties(fields.find(field => field.id === chosen && !field.system))
      ]);
    }

    return {
      isDesign: () => design,
      setDesign(on) {
        design = on;
      },
      hasTotals,
      toggleTotals() {
        if (hasTotals()) {
          totals = false;
          // One change, so one Undo brings every total back.
          ui().change((api, database, tableId) =>
            ui()
              .current()
              .fields.filter(field => field.total)
              .reduce((next, field) => api.setFieldTotal(next, tableId, field.id, ''), database)
          );
        } else {
          totals = true;
          ui().render();
        }
        renderRibbon();
      },
      deleteRecord: () => rowsNow()[place]?.querySelector('.database-remove')?.click(),
      // A cell of the datasheet: its field's sort choices and its record's Delete, or null elsewhere.
      cellChoices(target) {
        const cell = design ? null : target?.closest?.('.database-data-grid tbody td');
        const field = cell && ui().current().fields[cell.cellIndex];
        const remove = cell?.parentElement.querySelector('.database-remove');
        if (!field || !remove) return null;
        const words = sortWords(field);
        return {
          sort: [
            { caption: words[0], run: () => ui().sort(field.id, 'asc') },
            { caption: words[1], run: () => ui().sort(field.id, 'desc') },
            { caption: 'Remove sort', run: () => ui().sort('', 'asc') }
          ],
          remove: { caption: 'Delete record', run: () => remove.click() }
        };
      },
      arrange() {
        document.querySelector('.database-design')?.remove();
        wrap.hidden = design;
        nav.hidden = design;
        nav.style.display = design ? 'none' : '';
        if (design) wrap.after(drawDesign());
        else arrangeSheet();
        mark();
      }
    };
  }

  return Object.freeze({ create });
})();
