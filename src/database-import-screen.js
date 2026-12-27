// The two windows for many records at once: bring in a CSV or Excel file, and change the records on show.
window.BrightdeskDatabaseImportScreen = (() => {
  'use strict';

  const KINDS = [
    ['text', 'Short text'],
    ['memo', 'Long text'],
    ['number', 'Number'],
    ['currency', 'Currency'],
    ['date', 'Date'],
    ['checkbox', 'Yes/No'],
    ['email', 'Email'],
    ['url', 'Web address'],
    ['', 'Leave out']
  ];
  const SAMPLE = 5;
  // A day and month that could be either way round are read the way this computer writes them.
  const localOrder = () =>
    new Intl.DateTimeFormat().formatToParts(new Date()).find(part => part.type === 'month' || part.type === 'day').type === 'month' ? 'mdy' : 'dmy';
  const many = (count, word) => `${count.toLocaleString()} ${word}${count === 1 ? '' : 's'}`;

  function create({ frame, ui }) {
    const { make, dialog, showMessage } = frame;
    const bulk = window.BrightdeskDatabaseImport;
    const reader = window.BrightdeskTableImport;
    const service = window.BrightdeskDatabaseService;

    const selectOf = (label, choices, value) => {
      const box = make(
        'select',
        { className: 'bd-select' },
        choices.map(([id, text]) => make('option', { value: id, text }))
      );
      box.setAttribute('aria-label', label);
      if (value !== undefined) box.value = value;
      return box;
    };
    const labelled = (text, box) => make('label', { className: 'database-bulk-field' }, [text, box]);

    // `load` gives the rows: the chosen file, or an imported template.
    async function importFile(load = () => window.brightdesk.readTableFile()) {
      let file;
      try {
        file = await load();
      } catch (error) {
        dialog({
          title: 'The file was not brought in',
          content: [
            make('p', {
              text: error.message.replace(/^Error invoking remote method '[^']+': (?:Error: )?/, '')
            })
          ]
        });
        return;
      }
      if (!file) return;

      const sheet = selectOf(
        'Sheet',
        file.sheets.map((item, at) => [String(at), item.name])
      );
      const name = make('input', {
        type: 'text',
        maxLength: 100,
        value: file.sheets.length > 1 || file.sheets[0].named ? file.sheets[0].name : file.title
      });
      const names = make('input', { type: 'checkbox' });
      const all = make('input', { type: 'checkbox' });
      const preview = make('div', { className: 'database-import-preview' });
      preview.tabIndex = 0;
      preview.setAttribute('role', 'region');
      preview.setAttribute('aria-label', 'The first records of the file');
      const about = make('p', { className: 'database-import-about' });
      about.setAttribute('role', 'status');
      let plan = null;

      function count() {
        const lost = plan.records.reduce(
          (sum, record) =>
            sum +
            plan.columns.filter((column, at) => column.type && String(record[at] ?? '').trim() !== '' && reader.convert(record[at], column) === null).length,
          0
        );
        about.textContent = `${many(plan.records.length, 'record')}.${lost ? ` ${many(lost, 'value')} do not suit the chosen type and will be empty.` : ''}`;
      }
      function show() {
        plan = reader.plan(file.sheets[Number(sheet.value)].rows, {
          names: names.checked,
          order: localOrder(),
          kinds: names.checked ? file.sheets[Number(sheet.value)].kinds : []
        });
        const kinds = make('tr');
        const headings = make('tr');
        plan.columns.forEach(column => {
          headings.append(make('th', { text: column.name, scope: 'col' }));
          const kind = selectOf(`Type of ${column.name}`, KINDS, column.type);
          kind.addEventListener('change', () => {
            column.type = kind.value;
            count();
          });
          kinds.append(make('td', {}, [kind]));
        });
        const lines = plan.records.slice(0, SAMPLE).map(record =>
          make(
            'tr',
            {},
            record.map(value =>
              make('td', {
                text: typeof value === 'boolean' ? (value ? 'Yes' : 'No') : String(value)
              })
            )
          )
        );
        preview.replaceChildren(make('table', {}, [make('thead', {}, [headings, kinds]), make('tbody', {}, lines)]));
        count();
      }
      const start = () => {
        const chosen = file.sheets[Number(sheet.value)];
        names.checked = chosen.named || reader.hasNames(chosen.rows);
        names.disabled = chosen.named === true;
        show();
      };
      sheet.addEventListener('change', () => {
        name.value = file.sheets[Number(sheet.value)].name;
        start();
      });
      names.addEventListener('change', show);
      start();

      const box = dialog({
        title: 'Bring in a file',
        content: [
          make('p', {
            text: 'The file becomes a new table. The file itself is not changed.'
          }),
          make('div', { className: 'database-bulk-row' }, [labelled('Name of the table', name), ...(file.sheets.length > 1 ? [labelled('Sheet', sheet)] : [])]),
          ...(file.sheets.length > 1
            ? [make('label', { className: 'database-bulk-tick' }, [all, `Bring in all ${file.sheets.length}, each as its own table`])]
            : []),
          make('label', { className: 'database-bulk-tick' }, [names, 'The first line holds the names of the columns']),
          preview,
          about
        ],
        action: 'Bring in',
        onAction: () => {
          try {
            if (!plan.records.length) return 'There are no records below the names.';
            // The sheet on show keeps the choices made here. The others are read the way they come.
            const others = all.checked ? file.sheets.filter((_, at) => at !== Number(sheet.value)) : [];
            let result = bulk.importTable(service, ui().database(), { name: name.value, ...plan });
            const { tableId } = result;
            for (const other of others)
              result = bulk.importTable(service, result.database, {
                name: other.name,
                ...reader.plan(other.rows, { names: other.named || reader.hasNames(other.rows), order: localOrder(), kinds: other.kinds })
              });
            if (!ui().fits(result.database))
              return 'These records do not fit in the space Brightdesk Database has on this computer. Leave out some columns, or split the file. Nothing was changed.';
            ui().replace(result.database, tableId);
            showMessage(others.length ? `${others.length + 1} tables brought in` : `${many(plan.records.length, 'record')} brought in to ${result.name}`);
            return undefined;
          } catch (error) {
            return error.message;
          }
        }
      });
      box.classList.add('database-import');
    }

    function changeMany() {
      const table = ui().current();
      const shown = ui().shown();
      const fields = table.fields.filter(field => !field.system && !field.formula && field.type !== 'attachment');
      if (!fields.length || !shown.length) {
        showMessage('There are no records on show to change');
        return;
      }
      const field = selectOf(
        'Field',
        fields.map(item => [item.id, item.name])
      );
      const how = selectOf('What to do', []);
      const inputs = make('div');
      let read = () => ({});
      const chosen = () => fields.find(item => item.id === field.value);

      function drawInputs() {
        if (how.value === 'clear') {
          inputs.replaceChildren();
          read = () => ({});
        } else if (how.value === 'set') {
          const control = ui().makeControl({ ...chosen(), required: false }, null);
          inputs.replaceChildren(
            control.type === 'checkbox' ? make('label', { className: 'database-bulk-tick' }, [control, 'Yes']) : labelled('New value', control)
          );
          read = () => ({
            value: control.type === 'checkbox' ? control.checked : control.value
          });
        } else {
          const find = make('input', { type: 'text' });
          const value = make('input', { type: 'text' });
          inputs.replaceChildren(labelled('Words to find', find), labelled('Replace with', value));
          read = () => ({ find: find.value, value: value.value });
        }
      }
      function drawHow() {
        const words = ['text', 'memo', 'email', 'url'].includes(chosen().type);
        const choices = [['set', 'Set to one value'], ...(words ? [['replace', 'Replace some words']] : []), ['clear', 'Make empty']];
        how.replaceChildren(...choices.map(([value, text]) => make('option', { value, text })));
        drawInputs();
      }
      field.addEventListener('change', drawHow);
      how.addEventListener('change', drawInputs);
      drawHow();
      const all = shown.length === table.rows.length;
      dialog({
        title: 'Change many records',
        content: [
          make('p', {
            text: all
              ? `This changes all ${many(shown.length, 'record')} of ${table.name}. To change only some, search first. Undo takes it back.`
              : `This changes the ${many(shown.length, 'record')} on show, out of ${table.rows.length.toLocaleString()}. Undo takes it back.`
          }),
          make('div', { className: 'database-bulk-row' }, [labelled('Field', field), labelled('What to do', how)]),
          inputs
        ],
        action: 'Change',
        onAction: () => {
          try {
            const result = bulk.changeMany(
              service,
              ui().database(),
              table.id,
              shown.map(row => row.id),
              { field: field.value, how: how.value, ...read() }
            );
            if (!ui().fits(result.database)) return 'There is not enough space on this computer for this change. Nothing was changed.';
            if (result.count) ui().replace(result.database, table.id);
            showMessage(result.count ? `${many(result.count, 'record')} changed` : 'Nothing needed to change');
            return undefined;
          } catch (error) {
            return `${error.message} Nothing was changed.`;
          }
        }
      });
    }

    return Object.freeze({ importFile, changeMany });
  }

  return Object.freeze({ create });
})();
