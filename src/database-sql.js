// SQL for Brightdesk Database: SELECT, INSERT, UPDATE and DELETE, worked out on this computer. Nothing is sent anywhere.
((root, factory) => {
  const api = factory(typeof module === 'object' && module.exports ? require('./database-service.js') : root.BrightdeskDatabaseService);
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskDatabaseSql = api;
})(typeof window === 'undefined' ? globalThis : window, service => {
  'use strict';

  const fail = words => {
    throw new Error(words);
  };
  const DAY = 86400000;
  const isDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
  // A linked record is known by its ID and by its name, so either can be compared with it.
  class Linked {
    constructor(id, label) {
      Object.assign(this, { id, label });
    }
    toString() {
      return this.label;
    }
  }

  /* ---------- reading ---------- */
  const WORDS = new Set(
    'SELECT DISTINCT TOP AS FROM INNER LEFT OUTER JOIN ON WHERE GROUP BY HAVING UNION ORDER ASC DESC LIMIT AND OR NOT IN IS NULL LIKE BETWEEN TRUE FALSE INSERT INTO VALUES UPDATE SET DELETE'.split(
      ' '
    )
  );
  // LEFT is also a function, so it is only a join when no bracket follows it.
  const PIECES =
    /\s*(?:(\d+(?:\.\d+)?|\.\d+)|'((?:[^']|'')*)'|"((?:[^"]|"")*)"|#(\d{4}-\d{2}-\d{2})#|\[([^\]]+)\]|([\p{L}_][\p{L}\p{N}_]*)|(<>|!=|<=|>=|[-+*/&=<>(),.;]))/uy;
  function split(text) {
    const source = String(text ?? '').trim();
    if (!source) fail('Write some SQL first, such as SELECT * FROM Customers.');
    const pieces = [];
    PIECES.lastIndex = 0;
    while (PIECES.lastIndex < source.length) {
      const at = PIECES.lastIndex;
      const found = PIECES.exec(source);
      if (!found) fail(`“${source.slice(at).trim().slice(0, 20)}” could not be read.`);
      const [, number, single, double, date, bracketed, word, sign] = found;
      if (number !== undefined) pieces.push({ kind: 'value', value: Number(number) });
      else if (single !== undefined) pieces.push({ kind: 'value', value: single.replaceAll("''", "'") });
      else if (double !== undefined) pieces.push({ kind: 'value', value: double.replaceAll('""', '"') });
      else if (date) pieces.push({ kind: 'value', value: date });
      else if (bracketed !== undefined) pieces.push({ kind: 'name', name: bracketed.trim(), isBracketed: true });
      else if (word !== undefined) {
        const upper = word.toUpperCase();
        const isCall = upper === 'LEFT' && /^\s*\(/.test(source.slice(PIECES.lastIndex));
        pieces.push(WORDS.has(upper) && !isCall ? { kind: 'word', word: upper } : { kind: 'name', name: word });
      } else pieces.push({ kind: 'sign', sign });
    }
    while (pieces.at(-1)?.sign === ';') pieces.pop();
    return pieces;
  }

  const ADDERS = new Set(['COUNT', 'SUM', 'AVG', 'MIN', 'MAX']);
  function parse(text) {
    const pieces = split(text);
    let at = 0;
    let depth = 0;
    const here = () => pieces[at];
    const isWord = (...words) => here()?.kind === 'word' && words.includes(here().word);
    const isSign = (...signs) => here()?.kind === 'sign' && signs.includes(here().sign);
    const takeWord = word => isWord(word) && Boolean((at += 1));
    const takeSign = sign => isSign(sign) && Boolean((at += 1));
    const shown = piece => (piece ? `“${piece.word || piece.sign || piece.name || piece.value}”` : 'the end');
    const needWord = word => takeWord(word) || fail(here() ? `${word} is expected before ${shown(here())}.` : `This SQL is not finished. ${word} is missing.`);
    const needSign = sign => takeSign(sign) || fail(here() ? `${sign} is expected before ${shown(here())}.` : `This SQL is not finished. ${sign} is missing.`);
    function name(what) {
      const piece = pieces[at++];
      if (!piece) fail(`This SQL is not finished. The name of ${what} is missing.`);
      return piece.kind === 'name' ? piece.name : fail(`The name of ${what} is expected at ${shown(piece)}. Put names like that in square brackets.`);
    }
    const listOf = read => {
      const found = [read()];
      while (takeSign(',')) found.push(read());
      return found;
    };

    /* what to work out */
    function any() {
      let left = all();
      while (takeWord('OR')) left = { do: 'or', left, right: all() };
      return left;
    }
    function all() {
      let left = not();
      while (takeWord('AND')) left = { do: 'and', left, right: not() };
      return left;
    }
    const not = () => (takeWord('NOT') ? { do: 'not', inside: not() } : test());
    function test() {
      const left = plus();
      if (isSign('=', '<>', '!=', '<', '>', '<=', '>=')) {
        const { sign } = pieces[at++];
        return {
          do: 'compare',
          sign: sign === '!=' ? '<>' : sign,
          left,
          right: plus()
        };
      }
      if (takeWord('IS')) {
        const isNot = takeWord('NOT');
        needWord('NULL');
        return { do: 'empty', inside: left, isNot };
      }
      const isNot = takeWord('NOT');
      const turn = made => (isNot ? { do: 'not', inside: made } : made);
      if (takeWord('LIKE')) return turn({ do: 'like', left, right: plus() });
      if (takeWord('IN')) {
        needSign('(');
        const values = listOf(plus);
        needSign(')');
        return turn({ do: 'in', left, values });
      }
      if (takeWord('BETWEEN')) {
        const low = plus();
        needWord('AND');
        return turn({
          do: 'and',
          left: { do: 'compare', sign: '>=', left, right: low },
          right: { do: 'compare', sign: '<=', left, right: plus() }
        });
      }
      return isNot ? fail(`LIKE, IN or BETWEEN is expected after NOT, at ${shown(here())}.`) : left;
    }
    function plus() {
      let left = times();
      while (isSign('+', '-', '&')) left = { do: 'work', sign: pieces[at++].sign, left, right: times() };
      return left;
    }
    function times() {
      let left = one();
      while (isSign('*', '/')) left = { do: 'work', sign: pieces[at++].sign, left, right: one() };
      return left;
    }
    function one() {
      if (takeSign('-'))
        return {
          do: 'work',
          sign: '-',
          left: { do: 'value', value: 0 },
          right: one()
        };
      if (takeWord('NULL')) return { do: 'value', value: null };
      if (isWord('TRUE', 'FALSE')) return { do: 'value', value: pieces[at++].word === 'TRUE' };
      if (takeSign('(')) {
        if ((depth += 1) > 60) fail('There are too many brackets inside each other.');
        if (isWord('SELECT')) fail('A SELECT inside another one cannot be used yet.');
        const inside = any();
        needSign(')');
        depth -= 1;
        return inside;
      }
      const piece = pieces[at++];
      if (!piece) fail('This SQL is not finished.');
      if (piece.kind === 'value') return { do: 'value', value: piece.value };
      if (piece.kind !== 'name') fail(`Something is missing before ${shown(piece)}.`);
      if (takeSign('(')) return call(piece.name.toUpperCase());
      return takeSign('.')
        ? { do: 'field', table: piece.name, name: name('a field') }
        : { do: 'field', name: piece.name, ...(piece.isBracketed ? { mayAsk: true } : {}) };
    }
    function call(called) {
      if (called === 'COUNT' && takeSign('*')) {
        needSign(')');
        return { do: 'add', name: 'COUNT', inside: null };
      }
      const values = isSign(')') ? [] : listOf(any);
      needSign(')');
      if (ADDERS.has(called)) return values.length === 1 ? { do: 'add', name: called, inside: values[0] } : fail(`${called} needs one field.`);
      const known = Object.hasOwn(FUNCTIONS, called) ? FUNCTIONS[called] : fail(`There is no function called ${called}.`);
      if (values.length < known[0] || values.length > known[1])
        fail(`${called} needs ${known[0] === known[1] ? known[0] : `${known[0]} to ${known[1]}`} values.`);
      return { do: 'call', name: called, values };
    }

    /* whole statements */
    function source() {
      const table = name('a table');
      const alias = takeWord('AS') || here()?.kind === 'name' ? name('a table') : table;
      return { table, alias };
    }
    function select() {
      const made = {
        do: 'select',
        distinct: takeWord('DISTINCT'),
        from: [],
        joins: []
      };
      const count = word => {
        const piece = pieces[at++];
        return Number.isInteger(piece?.value) && piece.value >= 0 ? piece.value : fail(`${word} needs a whole number.`);
      };
      if (takeWord('TOP')) made.limit = count('TOP');
      made.columns = listOf(() => {
        if (takeSign('*')) return { all: true };
        if (here()?.kind === 'name' && pieces[at + 1]?.sign === '.' && pieces[at + 2]?.sign === '*') {
          const { name: table } = here();
          at += 3;
          return { all: true, table };
        }
        const value = any();
        const caption = takeWord('AS') || here()?.kind === 'name' ? name('a column') : '';
        return { value, caption };
      });
      needWord('FROM');
      made.from = listOf(source);
      while (isWord('INNER', 'LEFT', 'JOIN')) {
        const isLeft = takeWord('LEFT');
        if (isLeft) takeWord('OUTER');
        else takeWord('INNER');
        needWord('JOIN');
        const joined = source();
        needWord('ON');
        made.joins.push({ ...joined, isLeft, on: any() });
      }
      if (takeWord('WHERE')) made.where = any();
      if (takeWord('GROUP')) {
        needWord('BY');
        made.group = listOf(any);
      }
      if (takeWord('HAVING')) made.having = any();
      if (takeWord('ORDER')) {
        needWord('BY');
        made.order = listOf(() => {
          const value = any();
          const isDown = takeWord('DESC');
          if (!isDown) takeWord('ASC');
          return { value, isDown };
        });
      }
      if (takeWord('LIMIT')) made.limit = count('LIMIT');
      return made;
    }
    function statement() {
      if (takeWord('SELECT')) {
        const first = select();
        if (!isWord('UNION')) return first;
        const made = { do: 'union', selects: [first], keeps: [] };
        while (takeWord('UNION')) {
          const all = here()?.kind === 'name' && here().name.toUpperCase() === 'ALL';
          if (all) at += 1;
          needWord('SELECT');
          made.keeps.push(all);
          made.selects.push(select());
        }
        // ORDER BY and LIMIT at the end are for the whole answer.
        const last = made.selects.at(-1);
        Object.assign(made, { order: last.order, limit: last.limit });
        Object.assign(last, { order: undefined, limit: undefined });
        if (made.selects.some(inside => inside.order)) fail('Put ORDER BY at the very end, after the last SELECT.');
        return made;
      }
      if (takeWord('DELETE')) {
        takeSign('*');
        needWord('FROM');
        return {
          do: 'delete',
          table: name('a table'),
          where: takeWord('WHERE') ? any() : null
        };
      }
      if (takeWord('UPDATE')) {
        const table = name('a table');
        needWord('SET');
        const sets = listOf(() => {
          const field = name('a field');
          needSign('=');
          return { field, value: any() };
        });
        return {
          do: 'update',
          table,
          sets,
          where: takeWord('WHERE') ? any() : null
        };
      }
      if (takeWord('INSERT')) {
        needWord('INTO');
        const table = name('a table');
        needSign('(');
        const fields = listOf(() => name('a field'));
        needSign(')');
        if (takeWord('SELECT')) return { do: 'insert', table, fields, select: select() };
        needWord('VALUES');
        const lines = listOf(() => {
          needSign('(');
          const values = listOf(any);
          needSign(')');
          return values.length === fields.length ? values : fail(`There are ${fields.length} fields but ${values.length} values.`);
        });
        return { do: 'insert', table, fields, lines };
      }
      return fail('SQL has to start with SELECT, INSERT, UPDATE or DELETE.');
    }
    const made = statement();
    if (here()) fail(`Something does not belong at ${shown(here())}.`);
    return made;
  }

  /* ---------- working out ---------- */
  const words = value => (value === null ? '' : typeof value === 'boolean' ? (value ? 'Yes' : 'No') : String(value));
  function number(value) {
    if (typeof value === 'boolean') return value ? 1 : 0;
    const found = typeof value === 'number' ? value : words(value).trim() ? Number(words(value)) : Number.NaN;
    return Number.isFinite(found) ? found : fail(`“${words(value)}” is not a number.`);
  }
  const tidy = value => (Number.isFinite(value) ? Number(value.toPrecision(15)) : null);
  const addDays = (date, days) => new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
  function order(a, b) {
    if (typeof a === 'boolean' || typeof b === 'boolean') return number(a) - number(b);
    if (typeof a === 'number' || typeof b === 'number') {
      const [x, y] = [Number(words(a) || Number.NaN), Number(words(b) || Number.NaN)];
      if (Number.isFinite(x) && Number.isFinite(y)) return x - y;
    }
    return words(a).localeCompare(words(b), undefined, {
      numeric: true,
      sensitivity: 'base'
    });
  }
  function isSame(a, b) {
    if (a instanceof Linked && b instanceof Linked) return a.id === b.id;
    if (a instanceof Linked && a.id === b) return true;
    if (b instanceof Linked && b.id === a) return true;
    return order(a, b) === 0;
  }
  function work(sign, a, b) {
    if (sign === '&') return words(a) + words(b);
    if (a === null || b === null) return null;
    if (isDate(a) && isDate(b) && sign === '-') return (Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / DAY;
    if (isDate(a) && (sign === '+' || sign === '-')) return addDays(a, sign === '+' ? number(b) : -number(b));
    if (sign === '+' && typeof a === 'string' && Number.isNaN(Number(a))) return words(a) + words(b);
    const [x, y] = [number(a), number(b)];
    return tidy({ '+': x + y, '-': x - y, '*': x * y, '/': x / y }[sign]);
  }
  const patterns = new Map();
  function like(value, pattern) {
    if (!patterns.has(pattern)) {
      if (patterns.size > 200) patterns.clear();
      const turn = { '%': '.*', '*': '.*', _: '.', '?': '.', '#': '\\d' };
      const made = [...pattern].map(letter => turn[letter] ?? letter.replace(/[\\^$.|+()[\]{}]/, '\\$&')).join('');
      patterns.set(pattern, new RegExp(`^${made}$`, 'isu'));
    }
    return patterns.get(pattern).test(value);
  }
  const onWords =
    read =>
    (value, ...more) =>
      value === null ? null : read(words(value), ...more.map(number));
  const onDate = read => value => (value === null ? null : isDate(value) ? read(value) : fail(`“${words(value)}” is not a date.`));
  // Each one: the fewest and most values, what it does, and what kind of answer it gives.
  const FUNCTIONS = {
    UPPER: [1, 1, onWords(text => text.toLocaleUpperCase()), 'text'],
    LOWER: [1, 1, onWords(text => text.toLocaleLowerCase()), 'text'],
    TRIM: [1, 1, onWords(text => text.trim()), 'text'],
    LEN: [1, 1, onWords(text => [...text].length), 'number'],
    LEFT: [2, 2, onWords((text, count) => [...text].slice(0, Math.max(0, count)).join('')), 'text'],
    RIGHT: [2, 2, onWords((text, count) => (count > 0 ? [...text].slice(-count).join('') : '')), 'text'],
    MID: [2, 3, onWords((text, from, count = Infinity) => [...text].slice(Math.max(0, from - 1), Math.max(0, from - 1) + count).join('')), 'text'],
    ROUND: [1, 2, (value, places = 0) => (value === null ? null : tidy(Math.round((number(value) + Number.EPSILON) * 10 ** places) / 10 ** places))],
    ABS: [1, 1, value => (value === null ? null : Math.abs(number(value)))],
    NZ: [2, 2, (value, other) => value ?? other],
    IIF: [3, 3, (test, yes, no) => (test === true || (typeof test === 'number' && test !== 0) ? yes : no)],
    YEAR: [1, 1, onDate(date => Number(date.slice(0, 4))), 'number'],
    MONTH: [1, 1, onDate(date => Number(date.slice(5, 7))), 'number'],
    DAY: [1, 1, onDate(date => Number(date.slice(8))), 'number'],
    DATE: [0, 0, null, 'date'],
    NOW: [0, 0, null, 'date']
  };

  const findTable = (db, name) =>
    db.tables.find(table => table.name.toLowerCase() === name.toLowerCase()) ??
    fail(`There is no table called ${name}. ${name.includes(' ') ? '' : 'Put a name with spaces in square brackets.'}`.trim());
  function valueOf(db, field, row) {
    if (!row) return null;
    if (field.system) return row.id;
    const value = row.values[field.id] ?? null;
    if (value === null) return null;
    if (field.type === 'lookup') return new Linked(value, service.display(db, field, value));
    return field.type === 'attachment' ? service.display(db, field, value) : value;
  }

  const parts = tree => [tree.left, tree.right, tree.inside, ...(tree.values || [])].filter(Boolean);
  const uses = (tree, test) => test(tree) || parts(tree).some(inside => uses(inside, test));
  const hasAdder = tree => uses(tree, inside => inside.do === 'add');

  // Turns what was written into something that can be worked out for a line of joined records.
  function ready(db, sources, { today, answers = {} }) {
    const entries = sources.map(({ table, alias }, index) => ({
      table: findTable(db, table),
      alias: alias.toLowerCase(),
      index
    }));
    const names = entries.map(entry => entry.alias);
    if (new Set(names).size !== names.length) fail('Two tables have the same name here. Give one of them another name with AS.');
    function find({ table, name }) {
      const wanted = name.toLowerCase();
      const inside = table ? entries.filter(entry => entry.alias === table.toLowerCase()) : entries;
      if (!inside.length) fail(`There is no table called ${table} in this SQL.`);
      const found = inside.flatMap(entry => entry.table.fields.filter(field => field.name.toLowerCase() === wanted).map(field => ({ entry, field })));
      if (!found.length) fail(`There is no field called ${name}${table ? ` in ${table}` : ''}.`);
      return found.length === 1 ? found[0] : fail(`${name} is in more than one table. Write the name of the table and a dot before it.`);
    }
    const isQuestion = tree =>
      tree.mayAsk === true && !entries.some(entry => entry.table.fields.some(field => field.name.toLowerCase() === tree.name.toLowerCase()));
    function make(tree) {
      switch (tree.do) {
        case 'value':
          return () => tree.value;
        case 'field': {
          if (isQuestion(tree)) {
            if (!Object.hasOwn(answers, tree.name)) fail(`There is no field called ${tree.name}, so this SQL asks for it. Choose Run to answer.`);
            const answer = answers[tree.name];
            return () => (answer === '' ? null : answer);
          }
          const { entry, field } = find(tree);
          return line => valueOf(db, field, line[entry.index]);
        }
        case 'or':
        case 'and': {
          const [left, right] = [make(tree.left), make(tree.right)];
          const ends = tree.do === 'or';
          return (line, group) => {
            const a = left(line, group);
            if (a === ends) return ends;
            const b = right(line, group);
            return b === ends ? ends : a === null || b === null ? null : !ends;
          };
        }
        case 'not': {
          const inside = make(tree.inside);
          return (line, group) => {
            const value = inside(line, group);
            return value === null ? null : !value;
          };
        }
        case 'compare': {
          const [left, right] = [make(tree.left), make(tree.right)];
          const check = {
            '=': isSame,
            '<>': (a, b) => !isSame(a, b),
            '<': (a, b) => order(a, b) < 0,
            '>': (a, b) => order(a, b) > 0,
            '<=': (a, b) => order(a, b) <= 0,
            '>=': (a, b) => order(a, b) >= 0
          }[tree.sign];
          return (line, group) => {
            const [a, b] = [left(line, group), right(line, group)];
            return a === null || b === null ? null : check(a, b);
          };
        }
        case 'empty': {
          const inside = make(tree.inside);
          return (line, group) => (inside(line, group) === null) !== tree.isNot;
        }
        case 'like': {
          const [left, right] = [make(tree.left), make(tree.right)];
          return (line, group) => {
            const [a, b] = [left(line, group), right(line, group)];
            return a === null || b === null ? null : like(words(a), words(b));
          };
        }
        case 'in': {
          const left = make(tree.left);
          const values = tree.values.map(make);
          return (line, group) => {
            const a = left(line, group);
            return a === null ? null : values.some(value => isSame(a, value(line, group)));
          };
        }
        case 'work': {
          const [left, right] = [make(tree.left), make(tree.right)];
          return (line, group) => work(tree.sign, left(line, group), right(line, group));
        }
        case 'add': {
          const inside = tree.inside && make(tree.inside);
          return (_line, group) => {
            if (!group) fail(`${tree.name} adds up several records, so it cannot be used in WHERE. Use HAVING instead.`);
            if (!inside) return group.length;
            const found = group.map(line => inside(line)).filter(value => value !== null);
            if (tree.name === 'COUNT') return found.length;
            if (!found.length) return null;
            if (tree.name === 'MIN') return found.reduce((a, b) => (order(b, a) < 0 ? b : a));
            if (tree.name === 'MAX') return found.reduce((a, b) => (order(b, a) > 0 ? b : a));
            const sum = found.reduce((total, value) => total + number(value), 0);
            return tidy(tree.name === 'SUM' ? sum : sum / found.length);
          };
        }
        default: {
          if (tree.name === 'DATE' || tree.name === 'NOW') return () => today;
          const values = tree.values.map(make);
          const action = FUNCTIONS[tree.name][2];
          return (line, group) => action(...values.map(value => value(line, group)));
        }
      }
    }
    // What kind of column an answer makes, so money looks like money.
    function kindOf(tree) {
      if (tree.do === 'field') {
        if (isQuestion(tree)) return 'text';
        const { type } = find(tree).field;
        return ['number', 'currency', 'date', 'checkbox'].includes(type) ? type : 'text';
      }
      if (tree.do === 'value')
        return typeof tree.value === 'number' ? 'number' : isDate(tree.value) ? 'date' : typeof tree.value === 'boolean' ? 'checkbox' : 'text';
      if (tree.do === 'add') return tree.name === 'COUNT' ? 'number' : kindOf(tree.inside);
      if (tree.do === 'call') {
        if (FUNCTIONS[tree.name][3]) return FUNCTIONS[tree.name][3];
        const kinds = (tree.name === 'IIF' ? tree.values.slice(1) : tree.values.slice(0, tree.name === 'NZ' ? 2 : 1)).map(kindOf);
        return kinds.every(kind => kind === kinds[0]) ? kinds[0] : kinds.includes('currency') && !kinds.includes('text') ? 'currency' : 'text';
      }
      if (tree.do !== 'work') return 'checkbox';
      if (tree.sign === '&') return 'text';
      const kinds = [kindOf(tree.left), kindOf(tree.right)];
      if (kinds[0] === 'date') return kinds[1] === 'date' ? 'number' : 'date';
      if (kinds[0] === 'text' && tree.sign === '+') return 'text';
      return kinds.includes('currency') ? 'currency' : 'number';
    }
    return { entries, find, make, kindOf, isQuestion };
  }

  /* ---------- putting records together ---------- */
  const MOST_LINES = 500000;
  // When a join only compares two fields, records are looked up instead of tried one by one.
  function quickKey(tools, { on }, index) {
    if (on.do !== 'compare' || on.sign !== '=' || on.left.do !== 'field' || on.right.do !== 'field') return null;
    const sides = [on.left, on.right].map(tree => ({
      tree,
      ...tools.find(tree)
    }));
    const [own] = sides.filter(side => side.entry.index === index);
    const [other] = sides.filter(side => side.entry.index < index);
    if (!own || !other || own.field.system === other.field.system) return null;
    const linked = own.field.system ? other : own;
    return linked.field.type === 'lookup' ? { own: own.field, other: tools.make(other.tree) } : null;
  }
  function joinAll(db, tools, joins) {
    const first = tools.entries.length - joins.length;
    let lines = [[]];
    const grow = made => (made.length > MOST_LINES ? fail('This SQL puts too many records together. Join the tables with ON, or add rules.') : made);
    for (const { table } of tools.entries.slice(0, first)) lines = grow(lines.flatMap(line => table.rows.map(row => [...line, row])));
    joins.forEach((join, place) => {
      const index = first + place;
      const { table } = tools.entries[index];
      const quick = quickKey(tools, join, index);
      const fits = tools.make(join.on);
      const known = new Map();
      if (quick)
        for (const row of table.rows) {
          const key = quick.own.system ? row.id : row.values[quick.own.id];
          known.set(key, [...(known.get(key) || []), row]);
        }
      const made = [];
      for (const line of lines) {
        let found;
        if (quick) {
          const value = quick.other(line);
          found = value === null ? [] : known.get(value instanceof Linked ? value.id : value) || [];
        } else found = table.rows.filter(row => fits([...line, row]) === true);
        for (const row of found) made.push([...line, row]);
        if (!found.length && join.isLeft) made.push([...line, null]);
        grow(made);
      }
      lines = made;
    });
    return lines;
  }

  const keyOf = values =>
    JSON.stringify(values.map(value => (value instanceof Linked ? `#${value.id}` : typeof value === 'string' ? value.toLowerCase() : value)));
  function select(db, tree, options) {
    const tools = ready(db, [...tree.from, ...tree.joins], options);
    const { entries, make, kindOf } = tools;
    const columns = tree.columns.flatMap(column => {
      if (!column.all) return [column];
      const from = column.table ? entries.filter(entry => entry.alias === column.table.toLowerCase()) : entries;
      if (!from.length) fail(`There is no table called ${column.table} in this SQL.`);
      return from.flatMap(entry =>
        entry.table.fields
          .filter(field => !field.system)
          .map(field => ({
            value: { do: 'field', table: entry.alias, name: field.name },
            caption: field.name
          }))
      );
    });
    if (!columns.length) fail('These tables have no fields to show yet.');
    const captionOf = ({ value, caption }, index) =>
      caption || (value.do === 'field' && !tools.isQuestion(value) ? tools.find(value).field.name : `Column ${index + 1}`);
    const captions = columns.map(captionOf);

    if (tree.where && hasAdder(tree.where)) fail('SUM, COUNT and the like cannot be used in WHERE. Use HAVING instead.');
    const isGrouped = Boolean(tree.group) || Boolean(tree.having) || columns.some(column => hasAdder(column.value));
    const groupBy = tree.group || [];
    if (isGrouped) {
      const same = value =>
        value.do === 'field' && !tools.isQuestion(value) ? `field ${tools.find(value).entry.index} ${tools.find(value).field.id}` : JSON.stringify(value);
      const keys = new Set(groupBy.map(same));
      const isLoose = value =>
        !keys.has(same(value)) && value.do !== 'add' && ((value.do === 'field' && !tools.isQuestion(value)) || parts(value).some(isLoose));
      columns.forEach((column, index) => {
        if (isLoose(column.value)) fail(`${captions[index]} has to be in GROUP BY, or be added up with SUM, COUNT, AVG, MIN or MAX.`);
      });
    }

    const where = tree.where && make(tree.where);
    const lines = joinAll(db, tools, tree.joins).filter(line => !where || where(line) === true);
    let groups;
    if (isGrouped) {
      const readers = groupBy.map(make);
      const found = new Map(groupBy.length ? [] : [['[]', []]]);
      for (const line of lines) {
        const key = keyOf(readers.map(read => read(line)));
        if (!found.has(key)) found.set(key, []);
        found.get(key).push(line);
      }
      const having = tree.having && make(tree.having);
      groups = [...found.values()]
        .map(group => [group[0] || entries.map(() => null), group])
        .filter(([line, group]) => !having || having(line, group) === true);
    } else groups = lines.map(line => [line, undefined]);

    const readers = columns.map(column => make(column.value));
    let rows = groups.map(([line, group]) => ({
      line,
      group,
      cells: readers.map(read => read(line, group))
    }));
    if (tree.distinct) {
      const seen = new Set();
      rows = rows.filter(({ cells }) => {
        const key = keyOf(cells);
        return !seen.has(key) && seen.add(key);
      });
    }
    if (tree.order) {
      const by = tree.order.map(({ value, isDown }) => {
        if (value.do === 'value' && Number.isInteger(value.value)) {
          if (!columns[value.value - 1]) fail(`There is no column ${value.value} to sort by.`);
          return { read: row => row.cells[value.value - 1], isDown };
        }
        const place = value.do === 'field' && !value.table ? captions.findIndex(caption => caption.toLowerCase() === value.name.toLowerCase()) : -1;
        if (place >= 0) return { read: row => row.cells[place], isDown };
        const read = make(value);
        return { read: row => read(row.line, row.group), isDown };
      });
      const keyed = rows.map(row => ({
        row,
        keys: by.map(({ read }) => read(row))
      }));
      keyed.sort((a, b) => {
        for (const [index, { isDown }] of by.entries()) {
          const [x, y] = [a.keys[index], b.keys[index]];
          // Empty boxes stay at the end whichever way the rest goes.
          const answer = x === null || y === null ? (x === null) - (y === null) : order(x, y) * (isDown ? -1 : 1);
          if (answer) return answer;
        }
        return 0;
      });
      rows = keyed.map(({ row }) => row);
    }
    if (tree.limit !== undefined) rows = rows.slice(0, tree.limit);
    return {
      columns: columns.map((column, index) => ({
        key: `${index}:${captions[index]}`,
        caption: captions[index],
        field: { type: kindOf(column.value) }
      })),
      rows: rows.map(({ cells }, index) => ({
        id: `line-${index}`,
        cells: cells.map(value => (value instanceof Linked ? value.label : value))
      }))
    };
  }

  /* ---------- several answers under each other ---------- */
  function unite(db, tree, options) {
    const answers = tree.selects.map(inside => select(db, inside, options));
    const [first] = answers;
    if (answers.some(answer => answer.columns.length !== first.columns.length)) fail('Every SELECT in a UNION needs the same number of columns.');
    const columns = first.columns.map((column, index) => {
      const kinds = new Set(answers.map(answer => answer.columns[index].field.type));
      const type = kinds.size === 1 ? [...kinds][0] : [...kinds].every(kind => kind === 'number' || kind === 'currency') ? 'currency' : 'text';
      return { ...column, field: { type } };
    });
    let lines = [];
    answers.forEach((answer, index) => {
      lines.push(...answer.rows.map(row => row.cells));
      if (!index || tree.keeps[index - 1]) return;
      const seen = new Set();
      lines = lines.filter(cells => !seen.has(keyOf(cells)) && seen.add(keyOf(cells)));
    });
    if (tree.order) {
      const by = tree.order.map(({ value, isDown }) => {
        const place = value.do === 'value' ? value.value - 1 : columns.findIndex(column => column.caption.toLowerCase() === value.name?.toLowerCase());
        if (!columns[place])
          fail(`There is no column ${value.name ?? value.value ?? 'like that'} to sort by. Use a heading of the first SELECT, or its number.`);
        return { place, isDown };
      });
      lines.sort((a, b) => {
        for (const { place, isDown } of by) {
          const [x, y] = [a[place], b[place]];
          const answer = x === null || y === null ? (x === null) - (y === null) : order(x, y) * (isDown ? -1 : 1);
          if (answer) return answer;
        }
        return 0;
      });
    }
    if (tree.limit !== undefined) lines = lines.slice(0, tree.limit);
    return { columns, rows: lines.map((cells, index) => ({ id: `line-${index}`, cells })) };
  }

  /* ---------- questions ---------- */
  // Names in square brackets that are not a field or a heading are asked for, such as [Which town?].
  function questions(db, text) {
    let tree;
    try {
      tree = parse(text);
    } catch {
      return [];
    }
    const found = new Set();
    for (const inside of tree.selects || [tree]) {
      const sources = inside.do === 'insert' ? inside.select || { from: [], joins: [] } : inside.from ? inside : { from: [{ table: inside.table }], joins: [] };
      const names = new Set((sources.columns || []).map(column => column.caption?.toLowerCase()));
      for (const { table } of [...sources.from, ...sources.joins])
        for (const field of db.tables.find(other => other.name.toLowerCase() === table.toLowerCase())?.fields || []) names.add(field.name.toLowerCase());
      const look = part => {
        if (!part || typeof part !== 'object') return;
        if (part.mayAsk && !names.has(part.name.toLowerCase())) found.add(part.name);
        Object.values(part).forEach(look);
      };
      look(inside);
    }
    return [...found];
  }

  /* ---------- changing records ---------- */
  const isChange = text => /^\s*(insert|update|delete)\b/i.test(String(text ?? ''));
  function fieldCalled(table, name) {
    const field = table.fields.find(other => other.name.toLowerCase() === name.toLowerCase()) ?? fail(`There is no field called ${name} in ${table.name}.`);
    if (field.system) fail('The ID of a record cannot be changed.');
    if (field.formula) fail(`${field.name} is worked out by itself.`);
    return field.type === 'attachment' ? fail(`${field.name} holds files, so SQL cannot change it.`) : field;
  }
  // A linked record can be given by its name.
  function fitting(db, field, value) {
    if (field.type !== 'lookup') return value instanceof Linked ? value.label : value;
    if (value === null || value instanceof Linked) return value?.id ?? null;
    const choices = service.choicesOf(db, field).filter(([id, label]) => id === value || label.toLowerCase() === words(value).toLowerCase());
    if (choices.length > 1) fail(`${field.name}: more than one record is called ${words(value)}.`);
    return choices[0]?.[0] ?? value;
  }
  function change(db, text, { today = new Date().toLocaleDateString('en-CA'), answers = {} } = {}) {
    const tree = parse(text);
    const options = { today, answers };
    if (tree.do === 'select' || tree.do === 'union') fail('This SQL only shows records.');
    const table = findTable(db, tree.table);
    if (tree.do === 'insert') {
      const fields = tree.fields.map(name => fieldCalled(table, name));
      let lines;
      if (tree.select) {
        const found = select(db, tree.select, options);
        if (found.columns.length !== fields.length) fail(`There are ${fields.length} fields but ${found.columns.length} columns in SELECT.`);
        lines = found.rows.map(row => row.cells);
      } else {
        const { make } = ready(db, [], options);
        lines = tree.lines.map(values => values.map(value => make(value)([])));
      }
      const records = lines.map(line => Object.fromEntries(fields.map((field, index) => [field.id, fitting(db, field, line[index])])));
      return {
        database: records.length ? service.addRecords(db, table.id, records) : db,
        count: records.length,
        table: table.id,
        words: 'added'
      };
    }
    const { make } = ready(db, [{ table: tree.table, alias: tree.table }], options);
    if (tree.where && hasAdder(tree.where)) fail('SUM, COUNT and the like cannot be used in WHERE.');
    const where = tree.where && make(tree.where);
    const rows = table.rows.filter(row => !where || where([row]) === true);
    if (tree.do === 'delete') {
      const ids = rows.map(row => row.id);
      return {
        database: ids.length ? service.deleteRecords(db, table.id, ids) : db,
        count: ids.length,
        table: table.id,
        words: 'deleted'
      };
    }
    const sets = tree.sets.map(({ field, value }) => ({
      field: fieldCalled(table, field),
      read: make(value)
    }));
    const patches = new Map(rows.map(row => [row.id, Object.fromEntries(sets.map(({ field, read }) => [field.id, fitting(db, field, read([row]))]))]));
    return {
      database: rows.length ? service.updateRecords(db, table.id, patches) : db,
      count: rows.length,
      table: table.id,
      words: 'changed'
    };
  }
  function run(db, text, { today = new Date().toLocaleDateString('en-CA'), answers = {} } = {}) {
    const tree = parse(text);
    if (tree.do === 'union') return unite(db, tree, { today, answers });
    return tree.do === 'select' ? select(db, tree, { today, answers }) : fail('This SQL changes records, so it only runs when you choose Run.');
  }

  return Object.freeze({ run, change, isChange, questions });
});
