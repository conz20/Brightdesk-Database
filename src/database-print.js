// What Brightdesk Database can print of a table: chosen fields, every record, the records on show, one record, or the details of each record.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.BrightdeskDatabasePrint = api;
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  // A date such as 2026-12-24 stays on one line in a narrow column.
  const MOST_UPRIGHT = 6;
  const whole = value => (typeof value === 'string' ? value.replace(/^(\d{4})-(\d\d)-(\d\d)$/, '$1\u2011$2\u2011$3') : value);

  // `objectOpen()` is true while a query, form or report is open: those print themselves, through `drawObject()`.
  // `last()` is the id of the record worked in last.
  function create({ make, printTable, current, fields, shown, textOf, last, objectOpen, drawObject }) {
    let scope = null;
    // The fields somebody chose for paper. A field that is gone no longer counts.
    const chosenFields = () => {
      const { printFields } = current();
      const kept = Array.isArray(printFields) ? fields().filter(field => printFields.includes(field.id)) : [];
      return kept.length < fields().length ? kept : [];
    };
    const lastRecord = () => current().rows.find(record => record.id === last());

    function scopes() {
      if (objectOpen() || !current()) return [];
      const landscape = fields().length > MOST_UPRIGHT;
      const isSearched = shown().length !== current().rows.length;
      return [
        // Chosen fields come first, so they are what the Print page starts with.
        ...(chosenFields().length ? [{ id: 'fields', caption: 'Print chosen fields', landscape: chosenFields().length > MOST_UPRIGHT }] : []),
        { id: 'all', caption: 'Print everything', landscape },
        ...(isSearched ? [{ id: 'shown', caption: 'Print what is on show', landscape }] : []),
        ...(lastRecord() ? [{ id: 'record', caption: 'Print the record you worked in', drawing: 'onePage', landscape: false }] : []),
        { id: 'details', caption: 'Print details', note: 'One after another, with every field', landscape: false }
      ];
    }

    const details = record =>
      printTable(
        ['Field', 'Value'],
        fields().map(field => [field.name, textOf(field, record)])
      );

    function printed() {
      if (objectOpen()) return drawObject();
      const title = make('h1', { text: current().name });
      if (scope === 'record' && lastRecord()) return [title, details(lastRecord())];
      if (scope === 'details')
        return [
          title,
          ...shown().flatMap((record, index) => [
            make('h2', {
              text: (fields().length && textOf(fields()[0], record)) || `Record ${index + 1}`
            }),
            details(record)
          ])
        ];
      // Chosen fields are printed of the records on show, so a search counts too.
      const isChosen = scope === 'fields' && chosenFields().length > 0;
      const columns = isChosen ? chosenFields() : fields();
      const records = isChosen || scope === 'shown' ? shown() : current().rows;
      return [
        title,
        printTable(
          columns.map(field => field.name),
          records.map(record => columns.map(field => whole(textOf(field, record))))
        )
      ];
    }

    return Object.freeze({ scopes, choose: id => (scope = id), printed });
  }

  return Object.freeze({ create });
});
