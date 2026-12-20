// The macro designer: the steps from top to bottom, and the button that does them.
window.BrightdeskDatabaseMacroScreen = (() => {
  'use strict';

  function create(kit, { show, onShow }) {
    const { make, item, keepItem, frame, say } = kit;
    const macros = window.BrightdeskDatabaseMacros;
    const sql = window.BrightdeskDatabaseSql;

    const tell = words =>
      new Promise(resolve => {
        frame.dialog({ title: 'Message', content: [make('p', { text: words })] }).addEventListener('close', resolve);
      });
    const openers = {
      openTable: 'tables',
      openQuery: 'queries',
      openForm: 'forms',
      openReport: 'reports'
    };
    const actions = {
      ...Object.fromEntries(Object.entries(openers).map(([name, kind]) => [name, step => show(kind, step.what)])),
      change: step => kit.runChange(kit.db().queries.find(other => other.id === step.what)),
      newRecord: () => void window.BrightdeskProductWindow.newRecord(),
      find(step) {
        const box = document.getElementById('database-search');
        box.value = step.text;
        box.dispatchEvent(new Event('input'));
      },
      message: step => tell(step.text),
      question: step => window.confirm(step.text),
      exportCsv() {
        const { headings, rows } = onShow();
        frame.saveCsv(kit.db().name, [headings, ...rows]);
      },
      pdf: () => frame.savePdf()
    };
    async function run(macro) {
      const wrong = macros.problem(kit.db(), macro.steps);
      if (wrong) return say(`${macro.name}: ${wrong}`);
      try {
        const isDone = await macros.run(macro.steps, actions);
        return isDone ? undefined : say(`${macro.name} was stopped`);
      } catch (error) {
        return say(error.message);
      }
    }

    const steps = () => item().steps || [];
    const setStep = (index, patch) =>
      keepItem({
        steps: steps().map((step, place) => (place === index ? { ...step, ...patch } : step))
      });
    function first(name) {
      const kind = macros.STEPS[name];
      return {
        do: name,
        ...(kind.from ? { what: macros.choicesFor(kit.db(), name)[0]?.id || '' } : {}),
        ...(kind.text ? { text: '' } : {})
      };
    }
    function drawStep(step, index) {
      const kind = macros.STEPS[step.do];
      const which = `of step ${index + 1}`;
      const move = (by, caption, text) => {
        const button = kit.button(text, () => {
          const next = [...steps()];
          next.splice(index + by, 0, ...next.splice(index, 1));
          keepItem({ steps: next });
        });
        button.classList.add('database-step-move');
        button.disabled = !steps()[index + by];
        button.setAttribute('aria-label', `${caption} step ${index + 1}`);
        return button;
      };
      const parts = [
        make('b', { text: `${index + 1}` }),
        kit.select(
          `Action ${which}`,
          Object.entries(macros.STEPS).map(([name, { caption }]) => [name, caption]),
          step.do,
          name =>
            keepItem({
              steps: steps().map((other, place) => (place === index ? first(name) : other))
            })
        )
      ];
      if (kind?.from) {
        const choices = macros.choicesFor(kit.db(), step.do).map(other => [other.id, other.name]);
        const isKnown = choices.some(([id]) => id === step.what);
        parts.push(kit.select(`What ${which}`, isKnown ? choices : [['', 'Choose…'], ...choices], isKnown ? step.what : '', what => setStep(index, { what })));
      }
      if (kind?.text) parts.push(kit.box(`${kind.text} ${which}`, step.text, text => setStep(index, { text }), { placeholder: kind.text }));
      parts.push(
        move(-1, 'Move up', 'Up'),
        move(1, 'Move down', 'Down'),
        kit.remove(`Remove step ${index + 1}`, () => keepItem({ steps: steps().filter((_, place) => place !== index) }))
      );
      return make('div', { className: 'database-rule database-step' }, parts);
    }

    return {
      run,
      draw(panel) {
        const wrong = macros.problem(kit.db(), steps());
        const area = make('div', { className: 'database-macro' }, [
          ...steps().map(drawStep),
          make('div', { className: 'database-rule' }, [
            kit.button('Add a step', () => keepItem({ steps: [...steps(), first('openTable')] })),
            kit.button('Run', () => void run(item()), 'primary')
          ]),
          ...(wrong && steps().length ? [make('p', { className: 'database-problem', text: wrong })] : []),
          kit.tick('Run this macro when the database opens', item().start === true, start => keepItem({ start })),
          make('p', {
            text: 'Steps are done from top to bottom. A macro can also be a button on an entry form: open the form in Design view and tick it there.'
          })
        ]);
        area.dataset.scroll = 'macro';
        panel.append(area);
      },
      tools(toolbar) {
        frame.large(frame.group(toolbar, 'Macro'), 'play', 'Run', () => void run(item()));
      },
      count: () => `Steps: ${steps().length}`,
      isChange: query => query.sql !== undefined && sql.isChange(query.sql)
    };
  }

  return Object.freeze({ create });
})();
