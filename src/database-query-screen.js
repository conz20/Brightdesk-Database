// The query designer: tables and their fields on top, the chosen fields in a grid, and the rules under it.
window.BrightdeskDatabaseQueryScreen = (() => {
  'use strict';

  const TOTALS = [
    ['', 'Group by'],
    ['sum', 'Sum'],
    ['average', 'Average'],
    ['count', 'Count'],
    ['minimum', 'Smallest'],
    ['maximum', 'Largest']
  ];
  const ORDERS = [
    ['', 'Not sorted'],
    ['asc', 'Ascending'],
    ['desc', 'Descending']
  ];

  function create(kit) {
    const { make, query, item, keepItem, frame, say } = kit;
    let answers = {};
    let last = null;

    /* ---------- asking before it runs ---------- */
    async function askAll() {
      const given = {};
      for (const question of query.questions(item())) {
        const answer = await frame.ask(question, answers[question] || '', {
          action: 'Run'
        });
        if (answer === null) return;
        given[question] = answer;
      }
      answers = given;
      kit.redraw();
    }

    /* ---------- changes ---------- */
    const columns = () => item().columns || [];
    const rules = () => item().rules || [];
    const swap = (list, index, next) => list.map((other, place) => (place === index ? next : other));
    const setColumn = (index, patch) =>
      keepItem({
        columns: swap(columns(), index, { ...columns()[index], ...patch })
      });
    const setRule = (index, patch) =>
      keepItem({
        rules: swap(rules(), index, { ...rules()[index], ...patch })
      });
    const addColumn = path => keepItem({ columns: [...columns(), { path }] });
    function moveColumn(index, by) {
      const next = [...columns()];
      next.splice(index + by, 0, ...next.splice(index, 1));
      keepItem({ columns: next });
    }
    async function addSum() {
      const sum = await frame.ask('What should this column work out? Put field names in square brackets, such as [Price] * [Amount]', '', { action: 'Next' });
      if (!sum?.trim()) return;
      const caption = await frame.ask('Name of the column', 'Total', {
        action: 'Add'
      });
      if (!caption?.trim()) return;
      const column = { calc: sum.trim(), caption: caption.trim() };
      try {
        query.run(kit.db(), { table: item().table, columns: [column] });
      } catch (error) {
        return say(error.message);
      }
      keepItem({ columns: [...columns(), column] });
    }

    /* ---------- the upper half: tables ---------- */
    function drawTables(fields) {
      const groups = new Map([
        [
          '',
          {
            name: kit.db().tables.find(table => table.id === item().table).name,
            fields: []
          }
        ]
      ]);
      for (const entry of fields) {
        const [link, inside] = entry.path.split('.');
        const place = inside ? link : '';
        if (!groups.has(place)) groups.set(place, { name: entry.caption.split(':')[0], fields: [] });
        groups.get(place).fields.push(entry);
      }
      const cards = [...groups.entries()].map(([link, { name, fields: own }]) =>
        make('div', { className: `database-card${link ? ' is-linked' : ''}` }, [
          make('b', { text: name }),
          ...own.map(entry => {
            const button = kit.button(link ? entry.field.name : entry.caption, () => addColumn(entry.path), '');
            button.title = `Add ${entry.caption}`;
            button.setAttribute('aria-label', `Add ${entry.caption}`);
            return button;
          })
        ])
      );
      const area = make('div', { className: 'database-cards' }, cards);
      area.dataset.scroll = 'tables';
      return area;
    }

    /* ---------- the grid of chosen fields ---------- */
    function drawGrid(fields) {
      const choices = fields.map(entry => [entry.path, entry.caption]);
      const known = new Set(fields.map(entry => entry.path));
      const line = (caption, cells) => make('tr', {}, [make('th', { text: caption }), ...cells.map(cell => make('td', {}, [].concat(cell)))]);
      const at = (index, words) => `${words} of column ${index + 1}`;
      const all = columns();
      const top = all.map((column, index) => {
        if (column.calc !== undefined) return kit.box(at(index, 'Sum'), column.calc, calc => setColumn(index, { calc }));
        const lost = known.has(column.path) ? [] : [[column.path, '(field is gone)']];
        return kit.select(at(index, 'Field'), [...lost, ...choices], column.path, path => setColumn(index, { path }));
      });
      const add = kit.select('Add a field', [['', 'Add a field…'], ...choices], '', path => path && addColumn(path));
      const rows = [line('Field', [...top, add])];
      if (all.some(column => column.calc !== undefined))
        rows.push(
          line('Name', [
            ...all.map((column, index) =>
              column.calc === undefined ? '' : kit.box(at(index, 'Name'), column.caption, caption => setColumn(index, { caption }))
            ),
            ''
          ])
        );
      if (item().totals)
        rows.push(
          line('Total', [...all.map((column, index) => kit.select(at(index, 'Total'), TOTALS, column.total || '', total => setColumn(index, { total }))), ''])
        );
      rows.push(
        line('Sort', [...all.map((column, index) => kit.select(at(index, 'Sort'), ORDERS, column.sort || '', sort => setColumn(index, { sort }))), ''])
      );
      const move = (index, by, caption, drawing) => {
        const button = make(
          'button',
          {
            type: 'button',
            className: 'database-x',
            title: caption,
            disabled: !all[index + by]
          },
          [window.BrightdeskFrameIcons.createIcon(drawing, 14)]
        );
        button.setAttribute('aria-label', `${caption} column ${index + 1}`);
        button.addEventListener('click', () => moveColumn(index, by));
        return button;
      };
      rows.push(
        line('Place', [
          ...all.map((_, index) => [
            move(index, -1, 'Move left', 'left'),
            move(index, 1, 'Move right', 'right'),
            kit.remove(`Remove column ${index + 1}`, () => keepItem({ columns: all.filter((__, place) => place !== index) }))
          ]),
          ''
        ])
      );
      const area = make('div', { className: 'database-query-grid' }, [make('table', {}, [make('tbody', {}, rows)])]);
      area.dataset.scroll = 'grid';
      return area;
    }

    /* ---------- a crosstab ---------- */
    const PARTS = [
      ['', 'Every day'],
      ['month', 'Month'],
      ['quarter', 'Quarter'],
      ['year', 'Year']
    ];
    function firstCross() {
      const fields = query.fieldsFor(kit.db(), item().table);
      const number = fields.find(entry => query.isNumber(entry.field));
      const words = fields.filter(entry => entry !== number);
      return {
        rows: [words[0]?.path || ''],
        columns: words[1]?.path || '',
        value: (number || fields[0])?.path || '',
        total: number ? 'sum' : 'count',
        by: 'month',
        sums: true
      };
    }
    // The tools of a crosstab are not those of an ordinary query.
    function setCross(cross) {
      keepItem({ cross });
      kit.redrawTools();
    }
    function drawCross(fields) {
      const { cross } = item();
      const set = patch => keepItem({ cross: { ...cross, ...patch } });
      const known = new Set(fields.map(entry => entry.path));
      const pick = (caption, value, none, change) =>
        kit.row(
          caption,
          kit.select(
            caption,
            [['', none], ...(value && !known.has(value) ? [[value, '(field is gone)']] : []), ...fields.map(entry => [entry.path, entry.caption])],
            value || '',
            change
          )
        );
      const top = fields.find(entry => entry.path === cross.columns);
      const area = make('div', { className: 'database-cross' }, [
        pick('Down the side', cross.rows[0], 'Choose a field…', path => set({ rows: [path, cross.rows[1]].filter((other, at) => at === 0 || other) })),
        pick('Then by', cross.rows[1], 'Nothing more', path => set({ rows: [cross.rows[0], path].filter((other, at) => at === 0 || other) })),
        pick('Across the top', cross.columns, 'Choose a field…', path => set({ columns: path })),
        ...(top?.field.type === 'date'
          ? [
              kit.row(
                'Put dates together by',
                kit.select('Put dates together by', PARTS, cross.by || '', by => set({ by }))
              )
            ]
          : []),
        pick('Field to work out', cross.value, 'Choose a field…', path => set({ value: path })),
        kit.row(
          'How',
          kit.select('How', TOTALS.slice(1), cross.total, total => set({ total }))
        ),
        kit.tick('Show the total of each line', cross.sums === true, sums => set({ sums }))
      ]);
      area.dataset.scroll = 'cross';
      return area;
    }

    /* ---------- the rules ---------- */
    function drawRules(fields) {
      const lines = rules().map((rule, index) => {
        const entry = fields.find(field => field.path === rule.path);
        const which = `of rule ${index + 1}`;
        const pickField = path => {
          const next = fields.find(field => field.path === path);
          const is = Object.hasOwn(query.rulesFor(next.field), rule.is) ? rule.is : Object.keys(query.rulesFor(next.field))[0];
          setRule(index, { path, is, value: '', to: '' });
        };
        const parts = [
          kit.select(
            `Field ${which}`,
            [...(entry ? [] : [[rule.path, '(field is gone)']]), ...fields.map(field => [field.path, field.caption])],
            rule.path,
            pickField
          )
        ];
        if (entry) {
          parts.push(kit.select(`Test ${which}`, Object.entries(query.rulesFor(entry.field)), rule.is, is => setRule(index, { is })));
          if (query.needsValue(rule.is)) {
            const hint = entry.field.type === 'date' && !rule.is.endsWith('Days') ? '2026-12-31' : 'Value';
            parts.push(kit.box(`Value ${which}`, rule.value, value => setRule(index, { value }), { placeholder: hint }));
            if (rule.is === 'between')
              parts.push(
                'and',
                kit.box(`Second value ${which}`, rule.to, to => setRule(index, { to }), { placeholder: hint })
              );
          }
        }
        parts.push(kit.remove(`Remove rule ${index + 1}`, () => keepItem({ rules: rules().filter((_, place) => place !== index) })));
        return make('div', { className: 'database-rule' }, parts);
      });
      const add = kit.button('Add a rule', () => {
        const [first] = fields;
        keepItem({
          rules: [
            ...rules(),
            {
              path: first.path,
              is: Object.keys(query.rulesFor(first.field))[0],
              value: '',
              to: ''
            }
          ]
        });
      });
      const match = kit.select(
        'Which rules have to fit',
        [
          ['all', 'Every rule has to fit'],
          ['any', 'Any one rule is enough']
        ],
        item().match || 'all',
        value => keepItem({ match: value })
      );
      return make('div', { className: 'database-rules' }, [
        make('div', { className: 'database-rule' }, [make('b', { text: 'Criteria' }), match, add]),
        ...lines,
        make('p', {
          text: 'To be asked each time, type a question in square brackets as the value, such as [Which town?].'
        })
      ]);
    }

    /* ---------- SQL ---------- */
    const sql = window.BrightdeskDatabaseSql;
    const isSql = () => item().sql !== undefined;
    const isChange = () => isSql() && sql.isChange(item().sql);
    function drawSql(panel) {
      const problem = make('p', { className: 'database-sql-problem' });
      problem.setAttribute('role', 'alert');
      const text = make('textarea', { value: item().sql, rows: 9, spellcheck: false });
      text.setAttribute('aria-label', 'SQL');
      // Trying a change only counts the records. Nothing is kept.
      const tryOut = () => {
        try {
          if (sql.isChange(text.value)) sql.change(kit.db(), text.value);
          else sql.run(kit.db(), text.value);
          problem.textContent = '';
          return true;
        } catch (error) {
          problem.textContent = error.message;
          return false;
        }
      };
      const keep = () => text.value === item().sql || keepItem({ sql: text.value });
      const go = () => {
        if (!tryOut()) return;
        keep();
        kit.run();
      };
      text.addEventListener('change', () => {
        keep();
      });
      text.addEventListener('keydown', event => {
        if (event.key !== 'Enter' || !(event.ctrlKey || event.metaKey)) return;
        event.preventDefault();
        go();
      });
      const put = words => {
        text.setRangeText(words, text.selectionStart, text.selectionEnd, 'end');
        text.focus();
      };
      const nameOf = name => (/^[\p{L}_][\p{L}\p{N}_]*$/u.test(name) ? name : `[${name}]`);
      const cards = kit
        .db()
        .tables.map(table =>
          make('div', { className: 'database-card' }, [
            kit.button(table.name, () => put(nameOf(table.name)), 'database-card-name'),
            ...table.fields.filter(field => !field.system).map(field => kit.button(field.name, () => put(nameOf(field.name)), ''))
          ])
        );
      const run = kit.button('Run', go, 'primary');
      run.addEventListener('mousedown', event => event.preventDefault());
      panel.append(
        make('div', { className: 'database-query-bar' }, [
          make('span', { text: 'Use SELECT to show records, or INSERT, UPDATE and DELETE to change them.' }),
          run
        ]),
        make('div', { className: 'database-sql' }, [text, problem]),
        make('div', { className: 'database-cards' }, cards)
      );
      if (text.value.trim()) tryOut();
    }
    function drawChange(panel) {
      const done = sql.change(kit.db(), item().sql);
      const table = kit.db().tables.find(other => other.id === done.table).name;
      const words = { added: 'This would add', deleted: 'This would delete', changed: 'This would change' }[done.words];
      panel.append(
        make('div', { className: 'database-change' }, [
          make('p', { text: `${words} ${done.count.toLocaleString()} ${done.count === 1 ? 'record' : 'records'} in ${table}. Nothing has been changed yet.` }),
          make('pre', { text: item().sql }),
          ...(done.count ? [kit.button('Run it', () => void kit.runChange(item()), 'primary')] : [])
        ])
      );
    }

    function drawDesign(panel) {
      if (isSql()) return drawSql(panel);
      const { tables } = kit.db();
      const source = kit.select(
        'Table',
        tables.map(table => [table.id, table.name]),
        item().table,
        table => {
          if ((!columns().length && !item().cross) || window.confirm('Use another table? The fields and rules chosen so far are taken out.'))
            keepItem({ table, columns: [], rules: [], cross: null });
          else kit.redraw();
        }
      );
      const top = kit.box('How many records to show', item().top, value => keepItem({ top: Math.max(0, Math.floor(Number(value) || 0)) || '' }), {
        inputMode: 'numeric',
        placeholder: 'All'
      });
      top.classList.add('database-short');
      const bar = make('div', { className: 'database-query-bar' }, [
        make('span', { text: 'From' }),
        source,
        kit.select(
          'Kind of query',
          [
            ['', 'Records'],
            ['cross', 'Crosstab']
          ],
          item().cross ? 'cross' : '',
          kind => setCross(kind ? firstCross() : null)
        ),
        ...(item().cross ? [] : [kit.tick('Totals', item().totals === true, totals => keepItem({ totals }))]),
        make('span', { text: 'Show the first' }),
        top,
        kit.button('Run', kit.run, 'primary')
      ]);
      const fields = query.fieldsFor(kit.db(), item().table);
      if (!fields.length) {
        panel.append(
          bar,
          make('p', {
            className: 'database-problem',
            text: 'This table has no fields yet. Add fields to it first.'
          })
        );
        return undefined;
      }
      return panel.append(bar, ...(item().cross ? [drawCross(fields)] : [drawTables(fields), drawGrid(fields)]), drawRules(fields));
    }

    function drawResult(panel) {
      last = null;
      if (isChange()) {
        drawChange(panel);
        return;
      }
      const missing = query.questions(item()).filter(question => !answers[question]);
      if (missing.length) {
        panel.append(
          make('div', { className: 'database-problem' }, [
            make('p', { text: 'This query asks a question before it runs.' }),
            kit.button('Answer and run', () => void askAll(), 'primary')
          ])
        );
        return;
      }
      last = query.run(kit.db(), item(), { answers });
      const wanted = document.getElementById('database-search').value.trim().toLowerCase();
      if (wanted) last.rows = last.rows.filter(row => row.text.some(text => text.toLowerCase().includes(wanted)));
      const table = kit.sheet(
        last.columns.map(column => column.caption),
        last.rows.map(row => row.text)
      );
      last.columns.forEach((column, index) => {
        if (!query.isNumber(column.field)) return;
        for (const row of table.rows) row.cells[index].classList.add('is-number');
      });
      const area = make('div', { className: 'database-result-area' }, [table]);
      area.dataset.scroll = 'result';
      if (!last.rows.length)
        area.append(
          make('p', {
            className: 'database-problem',
            text: wanted ? 'No matching records.' : 'No records fit this query.'
          })
        );
      panel.append(area);
    }

    return {
      opened() {
        answers = {};
        if (!kit.isDesign() && query.questions(item()).length) queueMicrotask(() => void askAll());
      },
      makeCross: () => setCross(firstCross()),
      draw: panel => (kit.isDesign() ? drawDesign(panel) : drawResult(panel)),
      tools(toolbar) {
        const own = frame.group(toolbar, kit.isDesign() ? 'Query setup' : 'Results');
        if (kit.isDesign() && isSql()) frame.large(own, 'play', 'Run', () => document.querySelector('.database-query-bar .primary').click());
        else if (kit.isDesign() && item().cross) frame.large(own, 'update', 'Run', kit.run);
        else if (kit.isDesign())
          frame.large(own, 'function', 'Calculated field', () => void addSum(), {
            hint: 'Add a column that is worked out from other fields'
          });
        else frame.large(own, 'update', 'Run again', () => (query.questions(item()).length ? void askAll() : kit.redraw()));
      },
      count: () => (kit.isDesign() || !last ? '' : `Records: ${last.rows.length}`),
      table: () =>
        kit.isDesign() || !last
          ? null
          : {
              headings: last.columns.map(column => column.caption),
              rows: last.rows.map(row => row.text)
            }
    };
  }

  return Object.freeze({ create });
})();
