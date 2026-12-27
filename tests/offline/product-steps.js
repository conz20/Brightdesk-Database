"use strict";

// Brightdesk Database's own steps for the shared offline acceptance recorder (./network-recorder.js).
// Each step is page code run inside the Database window, in its own block so that the helpers
// it declares do not clash with the next step's.

const pane = `
    const pane = () => document.querySelector('.bd-pane');
    const button = text => [...document.querySelectorAll('button')].find(b => (b.textContent || '').trim() === text);
    const submit = text => [...pane().querySelectorAll('button[type=submit]')].find(b => b.textContent.trim() === text);
    // A busy computer can take longer than usual to show a form.
    const appears = async find => {
      for (let i = 0; i < 150 && !find(); i += 1) await wait(100);
      return find();
    };`;

module.exports = {
  // Where Database keeps its tables and records on this device.
  storageKey: "brightdesk-database-v1",
  // The record search box appears once the database is open.
  editorId: "database-search",
  // A new database's first table has no field to type into, so add a text field called Note,
  // through New record, the way Database asks a person to.
  startNewWork: `{${pane}
    button('New record').click();
    const fieldName = await appears(() => [...(pane()?.querySelectorAll('input') || [])].find(i => i.getAttribute('aria-label') === 'Field name'));
    if (!fieldName) throw new Error('Database did not offer to add a field.');
    fieldName.value = 'Note';
    fieldName.dispatchEvent(new Event('input', { bubbles: true }));
    submit('Add field').click();
    await wait(600);
  }`,
  // Adds a record whose Note is the words, through New record and Add record.
  typeWords: (words) => `{${pane}
    button('New record').click();
    const box = await appears(() => pane() && submit('Add record') && [...pane().querySelectorAll('input[type=text], textarea')].find(i => !i.value));
    if (!box) throw new Error('The new record has no empty text field.');
    box.value = ${JSON.stringify(words)};
    box.dispatchEvent(new Event('input', { bubbles: true }));
    submit('Add record').click();
  }`,
  // Searches the records and returns how many rows on show contain the words.
  search: (word) => `
    const search = document.getElementById('database-search');
    search.value = ${JSON.stringify(word)};
    search.dispatchEvent(new Event('input', { bubbles: true }));
    await wait(800);
    return [...document.querySelectorAll('#database-grid-wrap tbody tr, #database-grid-wrap [role=row]')]
      .filter(row => (row.textContent || '').includes(${JSON.stringify(word)}) || [...row.querySelectorAll('input')].some(i => i.value.includes(${JSON.stringify(word)}))).length;`,
};
