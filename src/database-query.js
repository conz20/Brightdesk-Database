// Queries and reports of Brightdesk Database: which records to show, what to work out and how to add it up.
((root, factory) => {
  const isNode = typeof module === 'object' && module.exports;
  const api = isNode
    ? factory(require('./database-service.js'), require('./database-sql.js'))
    : factory(root.BrightdeskDatabaseService, root.BrightdeskDatabaseSql);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskDatabaseQuery = api;
})(typeof window === 'undefined' ? globalThis : window, (service, sql) => {
  'use strict';

  const KINDS = { queries: 'query', forms: 'entry form', reports: 'report', macros: 'macro' };
  const TOTAL_WORDS = {
    sum: 'Sum of',
    average: 'Average',
    count: 'Count of',
    minimum: 'Smallest',
    maximum: 'Largest'
  };
  const COUNT = { type: 'number' };
  const isNumber = field => field.type === 'number' || field.type === 'currency';
  const isBlank = value => value === null || value === undefined || value === '';

  /* ---------- things kept with the database ---------- */
  const listOf = (db, kind) => {
    if (!KINDS[kind]) throw new Error('That cannot be kept in a database.');
    return db[kind] || [];
  };
  const find = (db, kind, id) => listOf(db, kind).find(item => item.id === id) || null;
  function keep(db, kind, item, { id = item.id || globalThis.crypto.randomUUID() } = {}) {
    const name = String(item.name ?? '')
      .trim()
      .replace(/\s+/g, ' ')
      .slice(0, 120);
    if (!name) throw new Error('Give it a name first.');
    const list = listOf(db, kind);
    if (list.some(other => other.id !== id && other.name.toLowerCase() === name.toLowerCase()))
      throw new Error(`There is already a ${KINDS[kind]} called ${name}.`);
    const next = { ...item, id, name };
    const known = list.some(other => other.id === id);
    return {
      ...db,
      [kind]: known ? list.map(other => (other.id === id ? next : other)) : [...list, next],
      updatedAt: new Date().toISOString()
    };
  }
  const drop = (db, kind, id) => ({
    ...db,
    [kind]: listOf(db, kind).filter(item => item.id !== id),
    updatedAt: new Date().toISOString()
  });

  /* ---------- fields, here and in linked tables ---------- */
  const tableOf = (db, id) => {
    const table = db.tables.find(item => item.id === id);
    if (!table) throw new Error('The table this uses is no longer in the database.');
    return table;
  };
  // Every field that can be used from a table, with the fields of the tables it is linked to.
  function fieldsFor(db, tableId) {
    const own = tableOf(db, tableId).fields.filter(field => !field.system);
    return own.flatMap(field => {
      const here = { path: field.id, caption: field.name, field };
      if (field.type !== 'lookup') return [here];
      const linked = db.tables.find(table => table.id === field.link.table);
      const there = (linked?.fields || []).filter(item => !item.system);
      return [
        here,
        ...there.map(item => ({
          path: `${field.id}.${item.id}`,
          caption: `${field.name}: ${item.name}`,
          field: item
        }))
      ];
    });
  }
  function readPath(db, table, row, path) {
    const [first, second] = path.split('.');
    const value = row.values[first] ?? null;
    if (!second) return value;
    const { link } = table.fields.find(field => field.id === first);
    const linked = tableOf(db, link.table).rows.find(item => item.id === value);
    return linked?.values[second] ?? null;
  }
  function textOf(db, field, value) {
    if (isBlank(value)) return '';
    if (field.type === 'currency')
      return Number(value).toLocaleString(undefined, {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      });
    if (typeof value === 'number') return value.toLocaleString(undefined, { maximumFractionDigits: 4 });
    return service.display(db, field, value);
  }

  /* ---------- sums in a column ---------- */
  function cutSum(text, fields) {
    const pieces = [];
    const pattern = /\s*(?:(\d+(?:\.\d+)?|\.\d+)|\[([^\]]+)\]|"([^"]*)"|([-+*/()&]))/y;
    const source = String(text ?? '').trim();
    if (!source) throw new Error('Write a sum first, such as [Price] * [Amount].');
    while (pattern.lastIndex < source.length) {
      const at = pattern.lastIndex;
      const found = pattern.exec(source);
      if (!found) throw new Error(`Database does not understand "${source.slice(at, at + 12).trim()}" in this sum.`);
      const [, number, name, words, sign] = found;
      if (number !== undefined) pieces.push({ value: Number(number) });
      else if (words !== undefined) pieces.push({ value: words });
      else if (sign !== undefined) pieces.push({ sign });
      else {
        const field = fields.find(item => item.caption.toLowerCase() === name.trim().toLowerCase());
        if (!field) throw new Error(`There is no field called ${name.trim()}.`);
        pieces.push({ field });
      }
    }
    return pieces;
  }
  // A small reader for sums such as [Price] * [Amount]. It only ever does arithmetic and joins words.
  function readSum(text, fields) {
    const pieces = cutSum(text, fields);
    let place = 0;
    const next = () => pieces[place]?.sign;
    const number = value => (isBlank(value) || !Number.isFinite(Number(value)) ? null : Number(value));
    const both = (left, right, work) => get => {
      const a = number(left(get));
      const b = number(right(get));
      const answer = a === null || b === null ? null : work(a, b);
      return Number.isFinite(answer) ? answer : null;
    };
    function one() {
      const piece = pieces[place++];
      if (!piece) throw new Error('Finish the sum. Something is missing at the end.');
      if (piece.sign === '-')
        return both(
          () => 0,
          one(),
          (a, b) => a - b
        );
      if (piece.sign === '(') {
        const inner = joined();
        if (next() !== ')') throw new Error('Finish the sum. A bracket is still open.');
        place += 1;
        return inner;
      }
      if (piece.sign) throw new Error(`Database does not understand "${piece.sign}" there in this sum.`);
      return piece.field ? (get, words) => get(piece.field, words) : () => piece.value;
    }
    function times() {
      let left = one();
      while (next() === '*' || next() === '/') {
        const divide = pieces[place++].sign === '/';
        left = both(left, one(), divide ? (a, b) => a / b : (a, b) => a * b);
      }
      return left;
    }
    function plus() {
      let left = times();
      while (next() === '+' || next() === '-') {
        const take = pieces[place++].sign === '-';
        left = both(left, times(), take ? (a, b) => a - b : (a, b) => a + b);
      }
      return left;
    }
    function joined() {
      let left = plus();
      while (next() === '&') {
        place += 1;
        const before = left;
        const after = plus();
        left = get => `${before(get, true) ?? ''}${after(get, true) ?? ''}`;
      }
      return left;
    }
    const answer = joined();
    if (place < pieces.length) throw new Error('Database does not understand the end of this sum.');
    return answer;
  }

  /* ---------- rules ---------- */
  const BLANK_RULES = { empty: 'is empty', filled: 'is not empty' };
  const RULES = {
    words: {
      contains: 'contains',
      is: 'is',
      isNot: 'is not',
      starts: 'starts with',
      ends: 'ends with',
      ...BLANK_RULES
    },
    tick: { yes: 'is ticked', no: 'is not ticked' },
    number: {
      is: 'is',
      isNot: 'is not',
      more: 'is more than',
      least: 'is at least',
      less: 'is less than',
      most: 'is at most',
      between: 'is between',
      ...BLANK_RULES
    },
    date: {
      is: 'is',
      before: 'is before',
      after: 'is after',
      between: 'is between',
      today: 'is today',
      lastDays: 'is in the last (days)',
      nextDays: 'is in the next (days)',
      thisMonth: 'is this month',
      thisYear: 'is this year',
      ...BLANK_RULES
    }
  };
  function rulesFor(field) {
    if (field.type === 'checkbox') return RULES.tick;
    if (isNumber(field)) return RULES.number;
    return field.type === 'date' ? RULES.date : RULES.words;
  }
  const NO_VALUE = new Set(['empty', 'filled', 'yes', 'no', 'today', 'thisMonth', 'thisYear']);
  const needsValue = is => !NO_VALUE.has(is);
  const asked = value => /^\[(.+)\]$/.exec(String(value ?? '').trim())?.[1].trim() || '';
  function questions(item) {
    const given = (item.rules || []).filter(rule => needsValue(rule.is)).flatMap(rule => (rule.is === 'between' ? [rule.value, rule.to] : [rule.value]));
    return [...new Set(given.map(asked))].filter(Boolean);
  }
  function dayFrom(today, days) {
    const date = new Date(`${today}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  }
  const CHECKS = {
    is: (here, want) => here === want,
    isNot: (here, want) => here !== want,
    contains: (here, want) => here.includes(want),
    starts: (here, want) => here.startsWith(want),
    ends: (here, want) => here.endsWith(want),
    more: (here, want) => here > want,
    after: (here, want) => here > want,
    least: (here, want) => here >= want,
    less: (here, want) => here < want,
    before: (here, want) => here < want,
    most: (here, want) => here <= want,
    between: (here, want, to) => here >= want && here <= to,
    today: (here, want, to, today) => here === today,
    lastDays: (here, want, to, today) => here <= today && here > dayFrom(today, -Number(want)),
    nextDays: (here, want, to, today) => here >= today && here < dayFrom(today, Number(want)),
    thisMonth: (here, want, to, today) => here.slice(0, 7) === today.slice(0, 7),
    thisYear: (here, want, to, today) => here.slice(0, 4) === today.slice(0, 4)
  };
  function passes(field, value, words, rule, today) {
    if (rule.is === 'yes' || rule.is === 'no') return (value === true) === (rule.is === 'yes');
    if (rule.is === 'empty') return isBlank(value);
    if (rule.is === 'filled') return !isBlank(value);
    if (isBlank(value)) return rule.is === 'isNot';
    const turn = given => (isNumber(field) ? Number(given) : String(given ?? '').toLowerCase());
    const here = isNumber(field) || field.type === 'date' ? value : words.toLowerCase();
    return CHECKS[rule.is](here, turn(rule.value), turn(rule.to), today);
  }
  function readyRule(rule, entry, answers) {
    if (!Object.hasOwn(rulesFor(entry.field), rule.is)) throw new Error(`Choose another rule for ${entry.caption}.`);
    if (!needsValue(rule.is)) return rule;
    const answer = given => (asked(given) ? answers[asked(given)] : given);
    const ready = {
      ...rule,
      value: answer(rule.value),
      to: rule.is === 'between' ? answer(rule.to) : ''
    };
    const given = rule.is === 'between' ? [ready.value, ready.to] : [ready.value];
    if (given.some(isBlank)) throw new Error(`Say what ${entry.caption} should be compared with.`);
    const days = rule.is === 'lastDays' || rule.is === 'nextDays';
    if ((isNumber(entry.field) || days) && given.some(value => !Number.isFinite(Number(value))))
      throw new Error(`${entry.caption} has to be compared with a number.`);
    if (entry.field.type === 'date' && !days && given.some(value => !/^\d{4}-\d{2}-\d{2}$/.test(value)))
      throw new Error(`${entry.caption} has to be compared with a date, such as 2026-12-31.`);
    return ready;
  }

  /* ---------- running a query ---------- */
  function compare(db, field, a, b) {
    if (isBlank(a) || isBlank(b)) return isBlank(a) - isBlank(b);
    if (typeof a === 'number' && typeof b === 'number') return a - b;
    return service.display(db, field, a).localeCompare(service.display(db, field, b), undefined, {
      numeric: true,
      sensitivity: 'base'
    });
  }
  function total(values, kind) {
    const filled = values.filter(value => !isBlank(value) && value !== false);
    if (kind === 'count') return filled.length;
    const numbers = filled.map(Number).filter(Number.isFinite);
    if (!numbers.length) return null;
    if (kind === 'minimum') return numbers.reduce((a, b) => Math.min(a, b));
    if (kind === 'maximum') return numbers.reduce((a, b) => Math.max(a, b));
    const sum = Number(numbers.reduce((a, b) => a + b, 0).toPrecision(15));
    return kind === 'average' ? sum / numbers.length : sum;
  }

  // Money stays money when it is worked out, and joined words are words.
  function sumType(calc, fields) {
    const pieces = cutSum(calc, fields);
    if (pieces.some(piece => piece.sign === '&')) return 'text';
    return pieces.some(piece => piece.field?.field.type === 'currency') ? 'currency' : 'number';
  }
  function readColumn(db, table, fields, entryOf, column, index, totals) {
    const isSum = column.calc !== undefined;
    const entry = isSum ? { caption: column.caption || `Sum ${index + 1}`, field: { type: sumType(column.calc, fields) } } : entryOf(column.path);
    const kind = totals ? column.total || '' : '';
    const work = isSum ? readSum(column.calc, fields) : null;
    const getFrom = row => (other, words) => {
      const value = readPath(db, table, row, other.path);
      return words ? textOf(db, other.field, value) : value;
    };
    return {
      key: `${column.path || entry.caption}${kind ? `:${kind}` : ''}`,
      caption: kind ? `${TOTAL_WORDS[kind]} ${entry.caption}` : entry.caption,
      field: kind === 'count' ? COUNT : entry.field,
      sort: column.sort || '',
      total: kind,
      read: row => (work ? work(getFrom(row)) : readPath(db, table, row, column.path))
    };
  }
  function addUp(rows, columns) {
    const groups = new Map();
    for (const row of rows) {
      const key = JSON.stringify(row.cells.filter((_, index) => !columns[index].total));
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(row);
    }
    return [...groups.values()].map((group, index) => ({
      id: `group-${index}`,
      cells: columns.map((column, place) => {
        if (!column.total) return group[0].cells[place];
        return total(
          group.map(row => row.cells[place]),
          column.total
        );
      })
    }));
  }
  function putInOrder(db, rows, columns) {
    const order = columns.map((column, index) => ({ ...column, index })).filter(column => column.sort);
    if (!order.length) return rows;
    return rows.sort((a, b) => {
      for (const { index, sort, field } of order) {
        const x = a.cells[index];
        const y = b.cells[index];
        const answer = compare(db, field, x, y);
        // Empty boxes stay at the end whichever way the rest goes.
        if (answer) return sort === 'desc' && !isBlank(x) && !isBlank(y) ? -answer : answer;
      }
      return 0;
    });
  }
  /* ---------- crosstabs ---------- */
  const MOST_COLUMNS = 60;
  const EMPTY = '(Empty)';
  function partOfDate(date, by) {
    if (by === 'year') return date.slice(0, 4);
    if (by === 'quarter') return `${date.slice(0, 4)} Q${Math.ceil(Number(date.slice(5, 7)) / 3)}`;
    return by === 'month' ? date.slice(0, 7) : date;
  }
  // One or two fields down the side, one across the top, and a number where they meet.
  function crosstab(db, table, entryOf, records, { rows: side, columns: top, value, total: kind, by, sums }) {
    const sidePaths = (side || []).filter(Boolean);
    if (!sidePaths.length) throw new Error('Choose a field to go down the side.');
    if (!top) throw new Error('Choose a field to go across the top.');
    if (!value) throw new Error('Choose the field to work out.');
    if (sidePaths.includes(top)) throw new Error('The same field cannot go down the side and across the top.');
    const sides = sidePaths.map(entryOf);
    const topEntry = entryOf(top);
    const valueEntry = entryOf(value);
    if (kind !== 'count' && !isNumber(valueEntry.field)) throw new Error(`${valueEntry.caption} is not a number. Choose Count, or another field.`);

    const heads = new Map();
    const groups = new Map();
    for (const record of records) {
      let across = readPath(db, table, record, top);
      if (topEntry.field.type === 'date' && !isBlank(across)) across = partOfDate(across, by);
      const head = isBlank(across) ? '' : String(across);
      if (!heads.has(head)) heads.set(head, isBlank(across) ? null : across);
      if (heads.size > MOST_COLUMNS) continue;
      const cells = sidePaths.map(path => readPath(db, table, record, path));
      const key = JSON.stringify(cells);
      if (!groups.has(key)) groups.set(key, { cells, found: new Map(), all: [] });
      const group = groups.get(key);
      const here = readPath(db, table, record, value);
      group.all.push(here);
      group.found.set(head, [...(group.found.get(head) || []), here]);
    }
    if (heads.size > MOST_COLUMNS)
      throw new Error(`That would make ${heads.size} columns, and ${MOST_COLUMNS} is the most. Put a field with fewer different values across the top.`);

    const field = kind === 'count' ? COUNT : valueEntry.field;
    const inOrder = [...heads].sort((a, b) => compare(db, topEntry.field, a[1], b[1]));
    const textOfHead = head => (isBlank(head) ? EMPTY : textOf(db, topEntry.field, head));
    const columns = [
      ...sides.map((entry, index) => ({ key: sidePaths[index], caption: entry.caption, field: entry.field })),
      ...(sums ? [{ key: 'all', caption: 'Total', field }] : []),
      ...inOrder.map(([head, real]) => ({ key: `top:${head}`, caption: textOfHead(real), field }))
    ];
    const lines = [...groups.values()]
      .sort((a, b) => sides.reduce((answer, entry, index) => answer || compare(db, entry.field, a.cells[index], b.cells[index]), 0))
      .map((group, index) => ({
        id: `group-${index}`,
        cells: [
          ...group.cells,
          ...(sums ? [total(group.all, kind)] : []),
          ...inOrder.map(([head]) => (group.found.has(head) ? total(group.found.get(head), kind) : null))
        ]
      }));
    return { columns, rows: lines };
  }

  function run(db, item, { today = new Date().toLocaleDateString('en-CA'), answers = {} } = {}) {
    if (item.sql !== undefined) {
      const found = sql.run(db, item.sql, { today });
      return {
        columns: found.columns,
        rows: found.rows.map(row => ({ ...row, text: row.cells.map((value, index) => textOf(db, found.columns[index].field, value)) }))
      };
    }
    const table = tableOf(db, item.table);
    const fields = fieldsFor(db, item.table);
    const entryOf = path => {
      const entry = fields.find(field => field.path === path);
      if (!entry) throw new Error('A field this query uses is no longer in the table. Open its design and choose another.');
      return entry;
    };
    const columns = item.cross ? [] : (item.columns || []).map((column, index) => readColumn(db, table, fields, entryOf, column, index, item.totals));
    if (!columns.length && !item.cross) throw new Error('Choose at least one field to show.');
    const rules = (item.rules || []).map(rule => {
      const entry = entryOf(rule.path);
      return { entry, rule: readyRule(rule, entry, answers) };
    });
    const fits = row => {
      const passed = ({ entry, rule }) => {
        const value = readPath(db, table, row, entry.path);
        return passes(entry.field, value, textOf(db, entry.field, value), rule, today);
      };
      return !rules.length || (item.match === 'any' ? rules.some(passed) : rules.every(passed));
    };
    const finish = (heads, lines) => ({
      columns: heads.map(({ key, caption, field }) => ({ key, caption, field })),
      rows: (Number(item.top) > 0 ? lines.slice(0, Number(item.top)) : lines).map(row => ({
        ...row,
        text: row.cells.map((value, index) => textOf(db, heads[index].field, value))
      }))
    });
    if (item.cross) {
      const found = crosstab(db, table, entryOf, table.rows.filter(fits), item.cross);
      return finish(found.columns, found.rows);
    }
    let rows = table.rows.filter(fits).map(row => ({
      id: row.id,
      cells: columns.map(column => column.read(row))
    }));
    if (item.totals) rows = addUp(rows, columns);
    return finish(columns, putInOrder(db, rows, columns));
  }

  /* ---------- reports ---------- */
  function sourceOf(db, source) {
    const [kind, id] = String(source || '').split(':');
    if (kind === 'queries') {
      const item = find(db, 'queries', id);
      if (!item) throw new Error('The query this report uses is no longer in the database.');
      return item;
    }
    const table = tableOf(db, id);
    return {
      table: table.id,
      columns: table.fields.filter(field => !field.system).map(field => ({ path: field.id }))
    };
  }
  function report(db, item, options = {}) {
    const result = run(db, sourceOf(db, item.source), options);
    const by = result.columns.findIndex(column => column.key === item.group);
    const hidden = item.hidden || [];
    const shown = result.columns.map((column, index) => ({ ...column, index })).filter(({ index, key }) => index !== by && !hidden.includes(key));
    if (!shown.length) throw new Error('Choose at least one field for this report.');
    const totalsOf = rows =>
      shown.map(column => {
        const kind = item.totals?.[column.key];
        if (!kind) return '';
        const answer = total(
          rows.map(row => row.cells[column.index]),
          kind
        );
        return textOf(db, kind === 'count' ? COUNT : column.field, answer);
      });
    const groups = new Map();
    if (by < 0) groups.set('', { caption: '', rows: result.rows });
    else {
      const inOrder = [...result.rows].sort((a, b) => compare(db, result.columns[by].field, a.cells[by], b.cells[by]));
      for (const row of inOrder) {
        const key = JSON.stringify(row.cells[by]);
        if (!groups.has(key)) groups.set(key, { caption: row.text[by] || '(empty)', rows: [] });
        groups.get(key).rows.push(row);
      }
    }
    return {
      title: item.title || item.name,
      groupCaption: by < 0 ? '' : result.columns[by].caption,
      columns: shown.map(({ key, caption, field }) => ({
        key,
        caption,
        field,
        total: item.totals?.[key] || ''
      })),
      groups: [...groups.values()].map(group => ({
        caption: group.caption,
        rows: group.rows.map(row => shown.map(column => row.text[column.index])),
        totals: totalsOf(group.rows)
      })),
      totals: totalsOf(result.rows),
      count: result.rows.length
    };
  }

  /* ---------- records under a record ---------- */
  function under(db, tableId, recordId) {
    return service.linksTo(db, tableId).map(({ table, field }) => ({
      table,
      field,
      rows: table.rows.filter(row => row.values[field.id] === recordId)
    }));
  }

  return Object.freeze({
    KINDS,
    TOTAL_WORDS,
    keep,
    drop,
    find,
    fieldsFor,
    textOf,
    rulesFor,
    needsValue,
    questions,
    run,
    sourceOf,
    report,
    under,
    isNumber
  });
});
