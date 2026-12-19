// The window for a calculated field: the calculation, the fields that can go in it, and the answer for the first record.
window.BrightdeskDatabaseCalculated = (() => {
  'use strict';

  const RESULTS = [
    ['', 'Work it out for me'],
    ['number', 'Number'],
    ['currency', 'Currency'],
    ['date', 'Date'],
    ['yesno', 'Yes/No'],
    ['text', 'Text']
  ];
  const HELP = 'Choose a field to put it in. Use + - * / and functions such as IF, ROUND, SUM and TODAY. Put words in quotation marks.';

  function create({ frame, ui }) {
    const { make, dialog } = frame;
    const service = window.BrightdeskDatabaseService;
    const query = window.BrightdeskDatabaseQuery;

    // Without a field it makes a new one. With an ordinary field it turns that one into a calculated field.
    function open(field) {
      const table = ui().current();
      const others = table.fields.filter(other => !other.system && other.id !== field?.id);
      const trial = field?.id || 'trial';
      const name = make('input', {
        type: 'text',
        maxLength: 60,
        value: field?.name || ''
      });
      const formula = make('textarea', {
        rows: 3,
        placeholder: '[Price]*[Amount]',
        value: field?.formula || '',
        spellcheck: false
      });
      formula.setAttribute('aria-label', 'Calculation');
      const result = make(
        'select',
        { className: 'bd-select' },
        RESULTS.map(([value, text]) => make('option', { value, text }))
      );
      const answer = make('p', { className: 'database-formula-answer' });
      answer.setAttribute('role', 'status');

      const given = () => ({
        type: 'calculated',
        formula: formula.value,
        result: result.value
      });
      // Makes the change to a copy, so what is shown here is exactly what will be kept.
      const changed = (words = name.value.trim() || 'Answer') =>
        field
          ? service.updateField(ui().database(), table.id, field.id, {
              ...given(),
              name: words
            })
          : service.addField(ui().database(), table.id, { ...given(), name: words }, { id: trial });

      function tryOut() {
        answer.classList.remove('is-wrong');
        answer.textContent = '';
        if (!formula.value.trim()) return;
        try {
          const next = changed().tables.find(other => other.id === table.id);
          const [row] = next.rows;
          if (!row) answer.textContent = 'This calculation works.';
          else if (row.problems?.[trial]) throw new Error(`First record: ${row.problems[trial]}`);
          else {
            const made = next.fields.find(other => other.id === trial);
            answer.textContent = `First record: ${query.textOf(ui().database(), made, row.values[trial]) || 'empty'}`;
          }
        } catch (error) {
          answer.classList.add('is-wrong');
          answer.textContent = error.message;
        }
      }
      const names = make(
        'div',
        { className: 'database-formula-names' },
        others.map(other => {
          const button = make('button', {
            type: 'button',
            text: other.name,
            title: `Put ${other.name} in the calculation`
          });
          button.addEventListener('click', () => {
            formula.setRangeText(`[${other.name}]`, formula.selectionStart, formula.selectionEnd, 'end');
            formula.focus();
            tryOut();
          });
          return button;
        })
      );
      formula.addEventListener('input', tryOut);
      result.addEventListener('change', tryOut);
      tryOut();

      dialog({
        title: field?.formula ? `Calculation for ${field.name}` : 'Calculated field',
        content: [
          make('div', { className: 'database-formula' }, [
            make('label', {}, ['Name of the field', name]),
            formula,
            names,
            make('small', { text: HELP }),
            make('label', {}, ['Show the answer as', result]),
            answer
          ])
        ],
        action: field?.formula ? 'Save' : 'Add field',
        onAction: () => {
          try {
            const next = field
              ? changed(name.value)
              : service.addField(ui().database(), table.id, {
                  ...given(),
                  name: name.value
                });
            if (!ui().fits(next)) return 'There is not enough space on this computer for this field. Nothing was changed.';
            ui().replace(next, table.id);
            return undefined;
          } catch (error) {
            return error.message;
          }
        }
      });
    }

    return Object.freeze({ open });
  }

  return Object.freeze({ create });
})();
