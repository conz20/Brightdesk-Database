// Macros: a list of steps that is done from top to bottom, such as open a form, ask a question, run a query.
((root, factory) => {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory(isNode ? require('./database-sql.js') : root.BrightdeskDatabaseSql);
  if (isNode) module.exports = api;
  else root.BrightdeskDatabaseMacros = api;
})(typeof window === 'undefined' ? globalThis : window, sql => {
  'use strict';

  // `from` is where a step finds what it opens, and `text` is the question beside its box of words.
  const STEPS = {
    openTable: { caption: 'Open a table', from: 'tables' },
    openQuery: { caption: 'Open a query', from: 'queries' },
    openForm: { caption: 'Open a form', from: 'forms' },
    openReport: { caption: 'Open a report', from: 'reports' },
    change: { caption: 'Run a query that changes records', from: 'queries' },
    newRecord: { caption: 'Start a new record' },
    find: { caption: 'Find words', text: 'Words to find' },
    message: { caption: 'Show a message', text: 'Message' },
    question: { caption: 'Ask, and stop at No', text: 'Question' },
    exportCsv: { caption: 'Save what is on show as CSV' },
    pdf: { caption: 'Save what is on show as PDF' }
  };
  // Queries that change records run with their own step. The others are opened.
  const choicesFor = (db, name) => {
    const { from } = STEPS[name];
    const all = db[from] || [];
    const isChange = item => Boolean(item.action) || (item.sql !== undefined && sql.isChange(item.sql));
    return from === 'queries' ? all.filter(item => isChange(item) === (name === 'change')) : all;
  };
  // What is wrong with the first step that cannot be done, or nothing.
  function problem(db, steps) {
    if (!steps?.length) return 'This macro has no steps yet.';
    for (const [index, step] of steps.entries()) {
      const kind = Object.hasOwn(STEPS, step.do) ? STEPS[step.do] : null;
      if (!kind) return `Step ${index + 1} is not known.`;
      if (kind.from && !choicesFor(db, step.do).some(item => item.id === step.what)) return `Step ${index + 1}: choose what to use.`;
      if (kind.text && !String(step.text ?? '').trim()) return `Step ${index + 1}: write the words.`;
    }
    return '';
  }
  // Gives back whether every step was done. A step that answers false ends the macro.
  async function run(steps, actions) {
    for (const step of steps) if ((await actions[step.do](step)) === false) return false;
    return true;
  }

  return Object.freeze({ STEPS, choicesFor, problem, run });
});
