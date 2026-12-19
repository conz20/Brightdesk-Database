// The keyboard shortcuts of Brightdesk Database. They follow the keys people already know from similar programs.
((root, factory) => {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.BrightdeskDatabaseShortcuts = api;
    root.BrightdeskShortcuts.begin({
      name: 'Brightdesk Database',
      groups: api.groups,
      window: {
        tabs: () => root.BrightdeskProductWindow.tabs.map(([id]) => id),
        currentTab: () => state.ribbonTab,
        openTab: id => {
          state.ribbonTab = id;
          renderToolbar();
        },
        work: '#database-wrap',
        say: words => root.BrightdeskFrame.showMessage(words)
      }
    });
  }
})(typeof window === 'undefined' ? globalThis : window, () => {
  'use strict';

  const boxes = () => [...document.querySelectorAll('#database-wrap tbody tr')].map(row => [...row.querySelectorAll('input, select')]);
  const inRecord = event =>
    Boolean(event.target.closest?.('#database-wrap tbody')) && event.target.tagName !== 'SELECT' && !['date', 'number'].includes(event.target.type);
  function place() {
    const rows = boxes();
    const row = rows.findIndex(cells => cells.includes(document.activeElement));
    return { rows, row, col: rows[row]?.indexOf(document.activeElement) };
  }
  function move(step) {
    const { rows, row, col } = place();
    rows[Math.min(rows.length - 1, Math.max(0, row + step))]?.[col]?.focus();
  }
  function keep(field, value) {
    field.value = value;
    field.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function above() {
    const { rows, row, col } = place();
    if (row < 1) return BrightdeskFrame.showMessage('Click in a record below another one first');
    keep(document.activeElement, rows[row - 1][col].value);
  }
  function time() {
    if (!document.activeElement?.matches('#database-wrap input')) return BrightdeskFrame.showMessage('Click in a record first');
    keep(document.activeElement, new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
  }
  function make(caption) {
    state.ribbonTab = 'create';
    renderToolbar();
    [...document.querySelectorAll('#toolbar .bd-tool')].find(button => button.textContent.trim() === caption)?.click();
  }

  const groups = [
    {
      name: 'Records',
      entries: [
        { keys: ['Mod++', 'Mod+Shift+='], does: 'New record', press: 'New record' },
        { keys: 'Mod+-', does: 'Delete this record', press: 'Delete record' },
        { keys: 'Mod+;', does: "Today's date", builtIn: true },
        { keys: 'Mod+Shift+;', does: 'The time now', run: time },
        { keys: "Mod+'", does: 'Copy from the record above', run: above },
        { keys: 'F2', does: 'Choose all the words in a box', run: () => document.activeElement.select?.() },
        { keys: 'ArrowDown', does: 'Next record', run: () => move(1), when: inRecord },
        { keys: 'ArrowUp', does: 'Previous record', run: () => move(-1), when: inRecord },
        { keys: ['Mod+Home', 'Mod+ArrowUp'], does: 'First record', run: () => move(-Infinity), when: inRecord },
        { keys: ['Mod+End', 'Mod+ArrowDown'], does: 'Last record', run: () => move(Infinity), when: inRecord }
      ]
    },
    {
      name: 'Tables and fields',
      entries: [
        { keys: 'Mod+N', does: 'New table', run: () => document.querySelector('.bd-file') && make('Table') },
        { keys: 'Mod+Shift+N', does: 'New field', press: 'New field' },
        { keys: 'Mod+Alt+D', does: 'Design or records', press: 'Design view' },
        { keys: 'Mod+Shift+T', does: 'Totals', press: 'Totals' },
        { keys: 'Mod+Shift+H', does: 'Change many records', press: 'Change many' }
      ]
    },
    {
      name: 'Queries, forms and reports',
      entries: [
        { keys: 'Mod+Alt+Q', does: 'New query', run: () => make('Query') },
        { keys: 'Mod+Alt+S', does: 'New SQL query', run: () => make('SQL') },
        { keys: 'Mod+Alt+M', does: 'New macro', run: () => make('Macro') },
        { keys: 'Mod+Alt+F', does: 'New form', run: () => make('Form') },
        { keys: 'Mod+Alt+R', does: 'New report', run: () => make('Report') },
        { keys: 'Mod+Alt+L', does: 'Relationships', press: 'Relationships' },
        { keys: 'F5', does: 'Run the query again', press: 'Run again' }
      ]
    },
    {
      name: 'Find and view',
      entries: [
        { keys: 'Mod+F', does: 'Find', press: 'Find' },
        { keys: 'Mod+Shift+E', does: 'Email as text', press: 'Email text' },
        { keys: 'F11', does: 'Show or hide the list of tables', builtIn: true }
      ]
    }
  ];
  return Object.freeze({ groups });
});
