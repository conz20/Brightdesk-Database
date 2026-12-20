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
    const questions = () => query.questions(item(), kit.db());
    async function askAll() {
      const given = await kit.askAll(item(), answers);
      if (!given) return;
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
    const addColumn = path => {
      const name = query
        .fieldsFor(kit.db(), item().table)
        .find(entry => entry.path === path)
        ?.caption.toLowerCase();
      const into = item().action?.kind === 'append' && kit.db().tables.find(table => table.id === item().action.into);
      const to = into && into.fields.find(field => !field.system && !field.formula && field.name.toLowerCase() === name)?.id;
      keepItem({ columns: [...columns(), { path, ...(to ? { to } : {}) }] });
    };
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
      if (item().action?.kind === 'append') {
        const into = kit.db().tables.find(other => other.id === item().action.into);
        const places = (into?.fields || [])
          .filter(field => !field.system && !field.formula && field.type !== 'attachment')
          .map(field => [field.id, field.name]);
        rows.push(
          line('Goes into', [
            ...all.map((column, index) => kit.select(at(index, 'Goes into'), [['', 'Leave out'], ...places], column.to || '', to => setColumn(index, { to }))),
            ''
          ])
        );
      }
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
    const isChange = () => query.isChange(item());
    function drawSql(panel) {
      const problem = make('p', { className: 'database-sql-problem' });
      problem.setAttribute('role', 'alert');
      const text = make('textarea', { value: item().sql, rows: 9, spellcheck: false });
      text.setAttribute('aria-label', 'SQL');
      // Trying a change only counts the records. Nothing is kept.
      const tryOut = () => {
        try {
          const blank = Object.fromEntries(sql.questions(kit.db(), text.value).map(question => [question, null]));
          if (sql.isChange(text.value)) sql.change(kit.db(), text.value, { answers: blank });
          else sql.run(kit.db(), text.value, { answers: blank });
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
          make('span', {
            text: 'Use SELECT to show records, UNION to put answers together, or INSERT, UPDATE and DELETE to change them. [A question?] is asked each time.'
          }),
          run
        ]),
        make('div', { className: 'database-sql' }, [text, problem]),
        make('div', { className: 'database-cards' }, cards)
      );
      if (text.value.trim()) tryOut();
    }
    function drawChange(panel) {
      const done = query.change(kit.db(), item(), { answers });
      const table = done.database.tables.find(other => other.id === done.table).name;
      const amount = `${done.count.toLocaleString()} ${done.count === 1 ? 'record' : 'records'}`;
      const words = {
        added: `This would add ${amount} to ${table}`,
        deleted: `This would delete ${amount} in ${table}`,
        changed: `This would change ${amount} in ${table}`,
        made: `This would make a table called ${table} with ${amount}`
      }[done.words];
      panel.append(
        make('div', { className: 'database-change' }, [
          make('p', { text: `${words}. Nothing has been changed yet.` }),
          ...(isSql() ? [make('pre', { text: item().sql })] : []),
          ...(done.count
            ? [
                kit.button(
                  'Run it',
                  () =>
                    kit.runChange(item(), answers).catch(error => {
                      say(error.message);
                    }),
                  'primary'
                )
              ]
            : [])
        ])
      );
      if (!done.preview?.rows.length) return;
      const area = make('div', { className: 'database-result-area' }, [
        kit.sheet(done.preview.headings, done.preview.rows),
        ...(done.count > done.preview.rows.length
          ? [make('p', { className: 'database-problem', text: `The first ${done.preview.rows.length} of ${done.count.toLocaleString()} are shown.` })]
          : [])
      ]);
      area.dataset.scroll = 'result';
      panel.append(area);
    }

    /* ---------- queries that change records, and queries put together ---------- */
    const action = () => item().action;
    const setAction = patch => keepItem({ action: { ...action(), ...patch } });
    const KINDS = [['', 'Show records'], ['cross', 'Crosstab'], ['union', 'Union'], ...Object.entries(query.ACTIONS)];
    const kindNow = () => (item().cross ? 'cross' : item().union ? 'union' : action()?.kind || '');
    // A field goes to the field with the same name, so there is little left to choose.
    function matched(into) {
      const fields = query.fieldsFor(kit.db(), item().table);
      const there =
        kit
          .db()
          .tables.find(table => table.id === into)
          ?.fields.filter(field => !field.system && !field.formula) || [];
      return columns().map(column => {
        const caption = column.caption || fields.find(entry => entry.path === column.path)?.caption || '';
        return { ...column, to: there.find(field => field.name.toLowerCase() === caption.toLowerCase())?.id || '' };
      });
    }
    function setKind(kind) {
      const plain = { cross: null, union: null, action: null };
      if (kind === 'cross') keepItem({ ...plain, cross: firstCross() });
      else if (kind === 'union') keepItem({ ...plain, union: { sources: [`tables:${item().table}`, ''], all: false } });
      else if (kind === 'update') {
        const [first] = changeable();
        keepItem({ ...plain, action: { kind, sets: first ? [{ path: first[0], value: '' }] : [] } });
      } else if (kind === 'append') {
        const into = kit.db().tables.find(table => table.id !== item().table)?.id || item().table;
        keepItem({ ...plain, columns: matched(into), action: { kind, into } });
      } else if (kind === 'make') keepItem({ ...plain, action: { kind, name: `${kit.db().tables.find(table => table.id === item().table).name} copy` } });
      else keepItem({ ...plain, ...(kind ? { action: { kind } } : {}) });
      kit.redrawTools();
    }
    const changeable = () =>
      kit
        .db()
        .tables.find(table => table.id === item().table)
        .fields.filter(field => !field.system && !field.formula && field.type !== 'attachment')
        .map(field => [field.id, field.name]);
    function drawSets() {
      const sets = action().sets || [];
      const setOne = (index, patch) => setAction({ sets: swap(sets, index, { ...sets[index], ...patch }) });
      const choices = changeable();
      const lines = sets.map((set, index) => {
        const which = `of change ${index + 1}`;
        const known = choices.some(([id]) => id === set.path);
        return make('div', { className: 'database-rule' }, [
          kit.select(`Field ${which}`, [...(known ? [] : [[set.path, '(field is gone)']]), ...choices], set.path, path => setOne(index, { path })),
          'becomes',
          kit.box(`New value ${which}`, set.value, value => setOne(index, { value }), { placeholder: 'Empty' }),
          kit.remove(`Remove change ${index + 1}`, () => setAction({ sets: sets.filter((_, place) => place !== index) }))
        ]);
      });
      const area = make('div', { className: 'database-sets' }, [
        make('div', { className: 'database-rule' }, [
          make('b', { text: 'Changes' }),
          kit.button('Change another field', () => setAction({ sets: [...sets, { path: choices[0][0], value: '' }] }))
        ]),
        ...lines,
        make('p', { text: 'Write a value, a sum such as [Price] * 1.1, or a question such as [New price?]. Leave it empty to clear the box.' })
      ]);
      area.dataset.scroll = 'sets';
      return area;
    }
    function drawUnion(panel, bar) {
      const { union } = item();
      const set = patch => keepItem({ union: { ...union, ...patch } });
      const { tables, queries = [] } = kit.db();
      const sources = [
        ['', 'Choose a table or query…'],
        ...tables.map(table => [`tables:${table.id}`, table.name]),
        ...queries.filter(other => other.id !== item().id && !query.isChange(other)).map(other => [`queries:${other.id}`, `${other.name} (query)`])
      ];
      const parts = union.sources.map((source, index) =>
        make('div', { className: 'database-rule' }, [
          make('b', { text: index ? 'and' : 'Put together' }),
          kit.select(`Part ${index + 1}`, sources.some(([id]) => id === source) ? sources : [[source, '(no longer here)'], ...sources], source, next =>
            set({ sources: swap(union.sources, index, next) })
          ),
          ...(union.sources.length > 2
            ? [kit.remove(`Remove part ${index + 1}`, () => set({ sources: union.sources.filter((_, place) => place !== index) }))]
            : [])
        ])
      );
      let heads = [];
      try {
        const blank = Object.fromEntries(questions().map(question => [question, '0']));
        heads = query.run(kit.db(), item(), { answers: blank }).columns.map(column => [column.caption, column.caption]);
      } catch {
        // The result says what is wrong when the query is run.
      }
      const area = make('div', { className: 'database-cross database-union' }, [
        ...parts,
        kit.button('Add another', () => set({ sources: [...union.sources, ''] })),
        kit.tick('Keep records that are the same', union.all === true, all => set({ all })),
        kit.row(
          'Sort by',
          kit.select('Sort by', [['', 'Not sorted'], ...heads], heads.some(([id]) => id === union.sort) ? union.sort : '', sort => set({ sort }))
        ),
        ...(union.sort ? [kit.tick('Largest or last first', union.down === true, down => set({ down }))] : []),
        make('p', { text: 'Columns with the same heading go under each other. A column that only one part has stays empty for the others.' })
      ]);
      area.dataset.scroll = 'union';
      panel.append(bar, area);
    }

    function drawDesign(panel) {
      if (isSql()) return drawSql(panel);
      const { tables } = kit.db();
      const source = kit.select(
        'Table',
        tables.map(table => [table.id, table.name]),
        item().table,
        table => {
          if ((!columns().length && !item().cross && !action()?.sets) || window.confirm('Use another table? The fields and rules chosen so far are taken out.'))
            keepItem({ table, columns: [], rules: [], cross: null, ...(action()?.sets ? { action: { kind: 'update', sets: [] } } : {}) });
          else kit.redraw();
        }
      );
      const top = kit.box('How many records to show', item().top, value => keepItem({ top: Math.max(0, Math.floor(Number(value) || 0)) || '' }), {
        inputMode: 'numeric',
        placeholder: 'All'
      });
      top.classList.add('database-short');
      const kind = kindNow();
      const isWhole = ['union', 'update', 'delete'].includes(kind);
      const bar = make('div', { className: 'database-query-bar' }, [
        ...(kind === 'union' ? [] : [make('span', { text: 'From' }), source]),
        kit.select('Kind of query', KINDS, kind, setKind),
        ...(kind === 'append'
          ? [
              make('span', { text: 'Add to' }),
              kit.select(
                'Add to',
                tables.map(table => [table.id, table.name]),
                action().into,
                into => keepItem({ columns: matched(into), action: { kind, into } })
              )
            ]
          : []),
        ...(kind === 'make' ? [make('span', { text: 'Called' }), kit.box('Name of the new table', action().name, name => setAction({ name }))] : []),
        ...(isWhole || kind === 'cross' ? [] : [kit.tick('Totals', item().totals === true, totals => keepItem({ totals }))]),
        ...(isWhole ? [] : [make('span', { text: 'Only the first' }), top]),
        kit.button(isChange() ? 'See what it does' : 'Run', kit.run, 'primary')
      ]);
      if (kind === 'union') return drawUnion(panel, bar);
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
      return panel.append(
        bar,
        ...(kind === 'cross' ? [drawCross(fields)] : kind === 'update' ? [drawSets()] : kind === 'delete' ? [] : [drawTables(fields), drawGrid(fields)]),
        drawRules(fields)
      );
    }

    function drawResult(panel) {
      last = null;
      const missing = questions().filter(question => !Object.hasOwn(answers, question));
      if (missing.length) {
        panel.append(
          make('div', { className: 'database-problem' }, [
            make('p', { text: 'This query asks a question before it runs.' }),
            kit.button('Answer and run', () => void askAll(), 'primary')
          ])
        );
        return;
      }
      if (isChange()) {
        drawChange(panel);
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
      query.colours(kit.db(), item(), last).forEach((marks, index) => {
        const row = table.tBodies[0].rows[index];
        if (marks.line) row.classList.add(`is-colour-${marks.line}`);
        marks.cells.forEach((colour, place) => colour && row.cells[place].classList.add(`is-colour-${colour}`));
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
        if (!kit.isDesign() && questions().length) queueMicrotask(() => void askAll());
      },
      makeCross: () => setCross(firstCross()),
      setKind,
      draw: panel => (kit.isDesign() ? drawDesign(panel) : drawResult(panel)),
      tools(toolbar) {
        const own = frame.group(toolbar, kit.isDesign() ? 'Query setup' : 'Results');
        if (kit.isDesign() && isSql()) frame.large(own, 'play', 'Run', () => document.querySelector('.database-query-bar .primary').click());
        else if (kit.isDesign() && (item().cross || item().union || ['update', 'delete'].includes(item().action?.kind)))
          frame.large(own, 'update', 'Run', kit.run);
        else if (kit.isDesign())
          frame.large(own, 'function', 'Calculated field', () => void addSum(), {
            hint: 'Add a column that is worked out from other fields'
          });
        else frame.large(own, 'update', 'Run again', () => (questions().length ? void askAll() : kit.redraw()));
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
