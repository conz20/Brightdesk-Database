// The windows for rules: colours for records, what a whole record has to fit, and the rule and mask of one field.
window.BrightdeskDatabaseRulesWindow = (() => {
  'use strict';

  const rules = window.BrightdeskDatabaseRules;

  function create({ frame, ui }) {
    const { make, dialog } = frame;
    const service = window.BrightdeskDatabaseService;

    const select = (caption, choices, value, pick) => {
      const box = make(
        'select',
        { className: 'bd-select' },
        choices.map(([id, text]) => make('option', { value: id, text }))
      );
      box.value = value;
      box.setAttribute('aria-label', caption);
      box.addEventListener('change', () => pick(box.value));
      return box;
    };
    const words = (caption, value, pick, more = {}) => {
      const box = make('input', { type: 'text', value: value ?? '', ...more });
      box.setAttribute('aria-label', caption);
      box.addEventListener('input', () => pick(box.value));
      return box;
    };
    const hintFor = (field, is) => (field.type === 'date' && !is.endsWith('Days') ? '2026-12-31' : 'Value');
    // Tries the change first, so a problem is said in the window and the window stays open.
    function keep(action) {
      try {
        const next = action(ui().database());
        ui().change(() => next);
        return undefined;
      } catch (error) {
        return error.message;
      }
    }

    /* ---------- colours ---------- */
    function colours() {
      const table = ui().current();
      const fields = table.fields.filter(field => !field.system);
      if (!fields.length) return void frame.showMessage('Add a field first');
      let list = (table.colours || []).map(rule => ({ ...rule }));
      const firstRule = field => Object.keys(rules.rulesFor(field))[0];
      const blank = () => ({
        field: fields[0].id,
        is: firstRule(fields[0]),
        value: '',
        to: '',
        colour: 'red'
      });
      if (!list.length) list = [blank()];
      const area = make('div', { className: 'database-colour-rules' });
      function drawOne(rule, index) {
        const which = `of colour rule ${index + 1}`;
        const field = fields.find(other => other.id === rule.field) || fields[0];
        const set = patch => {
          Object.assign(rule, patch);
          draw();
        };
        const sample = make('i', {
          className: `database-colour is-colour-${rule.colour}`,
          text: 'Abc'
        });
        const parts = [
          select(
            `Field ${which}`,
            fields.map(other => [other.id, other.name]),
            field.id,
            id => {
              const next = fields.find(other => other.id === id);
              set({
                field: id,
                value: '',
                to: '',
                is: Object.hasOwn(rules.rulesFor(next), rule.is) ? rule.is : firstRule(next)
              });
            }
          ),
          select(`Test ${which}`, Object.entries(rules.rulesFor(field)), rule.is, is => set({ is }))
        ];
        if (rules.needsValue(rule.is)) {
          const placeholder = hintFor(field, rule.is);
          parts.push(words(`Value ${which}`, rule.value, value => (rule.value = value), { placeholder }));
          if (rule.is === 'between')
            parts.push(
              'and',
              words(`Second value ${which}`, rule.to, to => (rule.to = to), {
                placeholder
              })
            );
        }
        const remove = make('button', { type: 'button', className: 'database-x', title: 'Remove' }, [frame.icon('close', 14)]);
        remove.setAttribute('aria-label', `Remove colour rule ${index + 1}`);
        remove.addEventListener('click', () => {
          list = list.filter(other => other !== rule);
          draw();
        });
        const line = select(
          `Where ${which}`,
          [
            ['', 'The box'],
            ['line', 'The whole record']
          ],
          rule.line ? 'line' : '',
          value => set({ line: value === 'line' })
        );
        parts.push(
          select(`Colour ${which}`, Object.entries(rules.COLOURS), rule.colour, colour => set({ colour })),
          line,
          sample,
          remove
        );
        return make('div', { className: 'database-rule' }, parts);
      }
      const add = make('button', {
        type: 'button',
        className: 'secondary',
        text: 'Add a colour rule'
      });
      add.addEventListener('click', () => {
        list.push(blank());
        draw();
        area.lastElementChild.querySelector('select').focus();
      });
      function draw() {
        const caption = area.contains(document.activeElement) ? document.activeElement.getAttribute('aria-label') : null;
        area.replaceChildren(...list.map(drawOne));
        if (caption) [...area.querySelectorAll('[aria-label]')].find(part => part.getAttribute('aria-label') === caption)?.focus();
      }
      draw();
      const box = dialog({
        title: `Colour rules for ${table.name}`,
        content: [
          area,
          add,
          make('p', {
            className: 'database-rules-help',
            text: 'The first rule that fits is used. Colours also show on forms and reports.'
          })
        ],
        action: 'Use these rules',
        onAction: () => keep(db => service.setColours(db, table.id, list))
      });
      box.classList.add('database-wide');
      return box;
    }

    /* ---------- the whole record ---------- */
    function record() {
      const table = ui().current();
      const formula = make('textarea', {
        rows: 2,
        spellcheck: false,
        value: table.rule?.formula || '',
        placeholder: '[Start]<=[End]'
      });
      const text = make('input', {
        type: 'text',
        maxLength: 255,
        value: table.rule?.text || '',
        placeholder: 'The end has to come after the start.'
      });
      const fields = make(
        'div',
        { className: 'database-rule-fields' },
        table.fields
          .filter(field => !field.system)
          .map(field => {
            const button = make('button', {
              type: 'button',
              className: 'secondary',
              text: field.name
            });
            button.addEventListener('click', () => {
              formula.setRangeText(`[${field.name}]`, formula.selectionStart, formula.selectionEnd, 'end');
              formula.focus();
            });
            return button;
          })
      );
      return dialog({
        title: `Record rule for ${table.name}`,
        content: [
          make('label', { className: 'database-rules-label' }, ['Every record has to fit', formula]),
          fields,
          make('label', { className: 'database-rules-label' }, ['Message when it does not', text]),
          make('p', {
            className: 'database-rules-help',
            text: 'Leave the rule empty to take it away. Records that are here already stay as they are until somebody changes them.'
          })
        ],
        action: 'Use this rule',
        onAction: () =>
          keep(db =>
            service.setTableRule(db, table.id, {
              formula: formula.value,
              text: text.value
            })
          )
      });
    }

    /* ---------- the mask and the rule of one field, in Design view ---------- */
    function properties(field, change) {
      const parts = [];
      const line = (caption, boxes) => make('div', { className: 'database-rule-line' }, [make('span', { text: caption }), ...boxes]);
      if (field.type === 'text') {
        const ready = rules.MASKS.some(([, mask]) => mask === field.mask);
        const own = words(`Input mask of ${field.name}`, field.mask || '', () => {}, { placeholder: '0000 000 000', spellcheck: false });
        own.title = '0 a number, 9 a number or nothing, L a letter, ? a letter or nothing, A a letter or number, > capitals, < small letters';
        own.addEventListener('change', () => change({ mask: own.value }));
        parts.push(
          line('Input mask', [
            select(
              `Ready-made mask of ${field.name}`,
              [['', field.mask ? (ready ? 'No mask' : 'My own') : 'No mask'], ...rules.MASKS.map(([caption, mask]) => [mask, caption])],
              ready ? field.mask : '',
              mask => change({ mask })
            ),
            own
          ])
        );
      }
      if (field.type !== 'attachment') {
        const rule = field.rule || { is: '', value: '', to: '', text: '' };
        // A rule is kept when it has everything it needs.
        const draft = { ...rule };
        const send = () => {
          const full = !rules.needsValue(draft.is) || (draft.value && (draft.is !== 'between' || draft.to));
          if (full) change({ rule: { ...draft } });
        };
        const boxes = make('span', { className: 'database-rule-values' });
        const draw = () => {
          const typed = (caption, name) => {
            const box = words(`${caption} of ${field.name}`, draft[name], value => (draft[name] = value), { placeholder: hintFor(field, draft.is) });
            box.addEventListener('change', send);
            return box;
          };
          boxes.replaceChildren(
            ...(draft.is && rules.needsValue(draft.is)
              ? [typed('Rule value', 'value'), ...(draft.is === 'between' ? ['and', typed('Second rule value', 'to')] : [])]
              : [])
          );
        };
        draw();
        const message = words(`Rule message of ${field.name}`, rule.text || '', value => (draft.text = value), {
          placeholder: 'What to say when it does not fit',
          maxLength: 255
        });
        message.addEventListener('change', () => draft.is && send());
        parts.push(
          line('Validation rule', [
            select(`Validation rule of ${field.name}`, [['', 'No rule'], ...Object.entries(rules.rulesFor(field))], rule.is, is => {
              draft.is = is;
              if (!is) return change({ rule: null });
              draw();
              boxes.querySelector('input')?.focus();
              return send();
            }),
            boxes
          ]),
          line('Validation message', [message])
        );
      }
      if (field.mask || field.rule) {
        const count = service.misfits(ui().database(), ui().current().id, field.id);
        if (count)
          parts.push(
            make('p', {
              className: 'database-misfits',
              text: `${count} ${count === 1 ? 'record does' : 'records do'} not fit yet. They stay as they are until somebody changes this field in them.`
            })
          );
      }
      return parts;
    }

    return { colours, record, properties };
  }

  return Object.freeze({ create });
})();
