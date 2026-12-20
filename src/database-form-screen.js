// Entry forms: one record at a time, with the records that belong to it listed underneath.
window.BrightdeskDatabaseFormScreen = (() => {
  'use strict';

  function create(kit) {
    const { make, service, query, item, keepItem, say } = kit;
    let place = 0;
    // What has been typed for a record that is not in the table yet, by table.
    let drafts = {};

    const table = () => {
      const found = kit.db().tables.find(other => other.id === item().table);
      if (!found) throw new Error('The table this form uses is no longer in the database.');
      return found;
    };
    const shown = () => table().fields.filter(field => !field.system && !(item().hidden || []).includes(field.id));
    const isBlank = () => place >= table().rows.length;
    const record = () => table().rows[place];
    const read = input => (input.type === 'checkbox' ? input.checked : input.value);

    // A change that does not suit the field is refused, and the box goes back to what is kept.
    function keepValue(tableId, recordId, field, input) {
      kit.change(db => service.updateRecord(db, tableId, recordId, { [field.id]: read(input) }));
    }
    function control(field, value, pick, where = '') {
      const input = kit.ui().makeControl(field, value, where !== '');
      input.setAttribute('aria-label', `${field.name}${where}`);
      input.addEventListener('change', () => pick(input));
      return input;
    }
    const draftOf = key => (drafts[key] ||= {});

    function addRecord(tableId, values, key, after) {
      const added = kit.change(db => service.addRecord(db, tableId, values));
      if (!added) return;
      delete drafts[key];
      after?.();
      kit.redraw();
    }

    /* ---------- the boxes of one record ---------- */
    function drawBoxes() {
      const blank = isBlank();
      const draft = draftOf('main');
      const marks = blank ? null : service.coloursOf(kit.db(), table().id, record());
      return shown().map(field => {
        const value = blank ? (draft[field.id] ?? null) : record().values[field.id];
        const pick = input => {
          if (blank) draft[field.id] = read(input);
          else keepValue(table().id, record().id, field, input);
        };
        const box = control(field, value, pick);
        const colour = marks?.fields[field.id] || marks?.line;
        if (colour) box.classList.add(`is-colour-${colour}`);
        const label = make('label', { className: field.type === 'memo' ? 'is-wide' : '' }, [
          make('span', {
            text: `${field.name}${field.required ? ' *' : ''}`
          }),
          box
        ]);
        if (field.description) label.title = field.description;
        return label;
      });
    }

    /* ---------- records that belong to this one ---------- */
    function drawUnder({ table: other, field: link, rows }) {
      const fields = other.fields.filter(field => !field.system && field.id !== link.id);
      const key = `${other.id}:${link.id}:${record().id}`;
      const draft = draftOf(key);
      const head = make('tr', {}, [...fields.map(field => make('th', { text: field.name })), make('th', { text: '' })]);
      const lines = rows.map((row, index) =>
        make('tr', {}, [
          ...fields.map(field =>
            make('td', {}, [control(field, row.values[field.id], input => keepValue(other.id, row.id, field, input), ` in ${other.name} ${index + 1}`)])
          ),
          make('td', {}, [
            kit.remove(`Delete ${other.name} ${index + 1}`, () => {
              if (window.confirm('Delete this record?')) kit.change(db => service.deleteRecord(db, other.id, row.id));
            })
          ])
        ])
      );
      const add = kit.button('Add', () => addRecord(other.id, { ...draft, [link.id]: record().id }, key));
      add.setAttribute('aria-label', `Add to ${other.name}`);
      const blank = make('tr', { className: 'is-new' }, [
        ...fields.map(field =>
          make('td', {}, [control(field, draft[field.id] ?? null, input => (draft[field.id] = read(input)), ` of a new record in ${other.name}`)])
        ),
        make('td', {}, [add])
      ]);
      const own = other.fields.filter(field => field.type === 'lookup' && field.link.table === table().id).length > 1 ? ` (${link.name})` : '';
      return make('section', { className: 'database-under' }, [
        make('h3', { text: `${other.name}${own}` }),
        make('div', { className: 'database-under-scroll' }, [
          make('table', { className: 'database-data-grid' }, [make('thead', {}, [head]), make('tbody', {}, [...lines, blank])])
        ])
      ]);
    }

    /* ---------- moving between records ---------- */
    function go(index) {
      place = Math.max(0, Math.min(index, table().rows.length));
      kit.redraw();
    }
    function drawNav() {
      const { length } = table().rows;
      const step = (caption, drawing, index, off) => {
        const button = make('button', { type: 'button', title: caption, disabled: off }, [window.BrightdeskFrameIcons.createIcon(drawing, 14)]);
        button.setAttribute('aria-label', caption);
        button.addEventListener('click', () => go(index));
        return button;
      };
      const box = kit.box('Record number', isBlank() ? 'New' : `${place + 1} of ${length}`, value => {
        const wanted = Number.parseInt(value, 10);
        go(Number.isInteger(wanted) ? Math.min(wanted, length) - 1 : place);
      });
      const nav = make('div', { className: 'database-nav' }, [
        make('span', { text: 'Record:' }),
        step('First record', 'first', 0, place === 0),
        step('Record before', 'left', place - 1, place === 0),
        box,
        step('Next record', 'right', place + 1, isBlank()),
        step('Last record', 'last', length - 1, length === 0 || place === length - 1),
        step('New record', 'plus', length, isBlank())
      ]);
      nav.setAttribute('role', 'group');
      nav.setAttribute('aria-label', 'Move between records');
      return nav;
    }

    /* ---------- settings ---------- */
    function drawSettings() {
      const hidden = item().hidden || [];
      const fields = table().fields.filter(field => !field.system);
      const ticks = fields.map(field =>
        kit.tick(field.name, !hidden.includes(field.id), on => {
          const next = on ? hidden.filter(id => id !== field.id) : [...hidden, field.id];
          if (next.length === fields.length) {
            say('A form needs at least one field');
            return kit.redraw();
          }
          return keepItem({ hidden: next });
        })
      );
      return make('aside', { className: 'database-settings' }, [
        make('h3', { text: 'Form design' }),
        kit.row(
          'Title',
          kit.box('Title of the form', item().title, title => keepItem({ title }))
        ),
        kit.row(
          'Fields side by side',
          kit.select(
            'Fields side by side',
            [
              ['1', 'One'],
              ['2', 'Two'],
              ['3', 'Three']
            ],
            String(item().across || 1),
            across => keepItem({ across: Number(across) })
          )
        ),
        kit.tick('Show linked records underneath', item().under !== false, under => keepItem({ under })),
        make('h3', { text: 'Fields on the form' }),
        ...ticks,
        ...(kit.macros().length
          ? [
              make('h3', { text: 'Buttons that run a macro' }),
              ...kit.macros().map(macro => {
                const chosen = item().macros || [];
                return kit.tick(macro.name, chosen.includes(macro.id), on =>
                  keepItem({ macros: on ? [...chosen, macro.id] : chosen.filter(id => id !== macro.id) })
                );
              })
            ]
          : [])
      ]);
    }

    function draw(panel) {
      place = Math.min(place, table().rows.length);
      const page = make('div', { className: 'database-form-page' }, [make('h2', { text: item().title || item().name })]);
      const boxes = make('div', { className: 'database-form-fields' }, drawBoxes());
      const buttons = kit.macros().filter(macro => item().macros?.includes(macro.id));
      if (buttons.length)
        page.append(
          make(
            'div',
            { className: 'database-form-buttons' },
            buttons.map(macro => kit.button(macro.name, () => void kit.runMacro(macro.id)))
          )
        );
      boxes.style.setProperty('--across', item().across || 1);
      page.append(boxes);
      if (isBlank()) {
        page.append(
          make('div', { className: 'database-form-buttons' }, [
            kit.button('Add record', () => addRecord(table().id, draftOf('main'), 'main', () => (place = table().rows.length - 1)), 'primary'),
            kit.button('Clear', () => {
              drafts = {};
              kit.redraw();
            })
          ])
        );
      } else if (item().under !== false) page.append(...query.under(kit.db(), table().id, record().id).map(drawUnder));
      const area = make('div', { className: 'database-form-area' }, [page]);
      area.dataset.scroll = 'form';
      const middle = make('div', { className: 'database-form-middle' }, [area, drawNav()]);
      panel.append(middle);
      if (kit.isDesign()) panel.append(drawSettings());
    }

    const asText = () => shown().map(field => [field.name, isBlank() ? '' : query.textOf(kit.db(), field, record().values[field.id])]);
    return {
      opened() {
        place = 0;
        drafts = {};
      },
      draw,
      blank: () => go(table().rows.length),
      tools(toolbar) {
        const own = kit.frame.group(toolbar, 'Records');
        kit.frame.large(own, 'rowAdd', 'New record', () => go(table().rows.length));
        kit.frame.large(own, 'trash', 'Delete record', () => {
          if (isBlank()) return say('This record has not been added yet');
          if (!window.confirm('Delete this record?')) return undefined;
          return kit.change(db => service.deleteRecord(db, table().id, record().id));
        });
      },
      count: () => (isBlank() ? 'New record' : `Record: ${place + 1} of ${table().rows.length}`),
      table: () => ({ headings: ['Field', 'Value'], rows: asText() }),
      printed: () => [make('h1', { text: item().title || item().name }), kit.frame.printTable(['Field', 'Value'], asText())]
    };
  }

  return Object.freeze({ create });
})();
