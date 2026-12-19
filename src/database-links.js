// The map of links: every table as a box, with a line from each linked field to the table it belongs to.
window.BrightdeskDatabaseLinks = (() => {
  'use strict';

  const RULES = [
    ['stop', 'Do not allow it while it is in use'],
    ['clear', 'Empty the box in the linked records'],
    ['delete', 'Delete the linked records too']
  ];
  const SVG = 'http://www.w3.org/2000/svg';

  function create(kit) {
    const { make, service, say } = kit;

    function add() {
      const tables = kit.db().tables.map(table => [table.id, table.name]);
      if (tables.length < 2) return say('Make a second table first, then link the two');
      const current = kit.ui().current().id;
      const from = kit.select('Table that holds the link', tables, current, () => {});
      const to = kit.select('Table it belongs to', tables, tables.find(([id]) => id !== current)[0], () => {});
      const name = make('input', { type: 'text', value: '' });
      const suggest = () => {
        if (!name.dataset.typed) name.value = to.selectedOptions[0].text;
      };
      name.addEventListener('input', () => (name.dataset.typed = 'yes'));
      to.addEventListener('change', suggest);
      suggest();
      const rule = kit.select('If that record is deleted', RULES, 'stop', () => {});
      return kit.frame.dialog({
        title: 'New link between two tables',
        content: [
          make('label', {}, ['Each record in', from]),
          make('label', {}, ['belongs to one record in', to]),
          make('label', {}, ['Name of the linked field', name]),
          make('label', {}, ['If that record is deleted', rule])
        ],
        action: 'Add link',
        onAction() {
          const field = {
            name: name.value,
            type: 'lookup',
            link: { table: to.value, onDelete: rule.value }
          };
          try {
            service.addField(kit.db(), from.value, field);
          } catch (error) {
            return error.message;
          }
          kit.change(db => service.addField(db, from.value, field));
          return undefined;
        }
      });
    }

    function openLink(button, table, field) {
      const setRule = onDelete =>
        kit.change(db =>
          service.updateField(db, table.id, field.id, {
            link: { ...field.link, onDelete }
          })
        );
      kit.frame.menu(button, `${table.name}: ${field.name}`, [
        ...RULES.map(([id, caption]) => ({
          caption: `When deleted: ${caption.toLowerCase()}`,
          current: field.link.onDelete === id,
          pick: () => setRule(id)
        })),
        {
          caption: 'Remove this link',
          pick: () => {
            if (window.confirm(`Remove the ${field.name} field from ${table.name}? Its values are lost.`))
              kit.change(db => service.deleteField(db, table.id, field.id));
          }
        }
      ]);
    }

    function drawLines(map, boxes) {
      map.querySelector('svg')?.remove();
      const svg = document.createElementNS(SVG, 'svg');
      svg.setAttribute('width', map.scrollWidth);
      svg.setAttribute('height', map.scrollHeight);
      svg.setAttribute('aria-hidden', 'true');
      const mark = (text, x, y) => {
        const label = document.createElementNS(SVG, 'text');
        label.setAttribute('x', x);
        label.setAttribute('y', y - 5);
        label.textContent = text;
        svg.append(label);
      };
      for (const { box, rows } of boxes.values()) {
        for (const [target, row] of rows) {
          const other = boxes.get(target)?.box;
          if (!other) continue;
          const onRight = other === box || other.offsetLeft > box.offsetLeft;
          const x1 = box.offsetLeft + (onRight ? box.offsetWidth : 0);
          const y1 = box.offsetTop + row.offsetTop + row.offsetHeight / 2;
          const x2 = other.offsetLeft + (onRight && other !== box ? 0 : other.offsetWidth);
          const y2 = other.offsetTop + 46;
          const bend = onRight ? 45 : -45;
          const end = other === box ? 45 : -bend;
          const path = document.createElementNS(SVG, 'path');
          path.setAttribute('d', `M${x1} ${y1}C${x1 + bend} ${y1} ${x2 + end} ${y2} ${x2} ${y2}`);
          svg.append(path);
          mark('many', onRight ? x1 + 5 : x1 - 34, y1);
          mark('1', x2 + (end > 0 ? 6 : -12), y2);
        }
      }
      map.prepend(svg);
    }

    function draw(panel) {
      const { tables, map: places = {} } = kit.db();
      const boxes = new Map();
      const map = make('div', { className: 'database-map' });
      map.dataset.scroll = 'map';
      tables.forEach((table, index) => {
        const rows = [];
        const heading = make('b', { text: table.name });
        const box = make('div', { className: 'database-card' }, [heading, make('span', { className: 'is-key', text: 'ID' })]);
        for (const field of table.fields.filter(other => !other.system)) {
          if (field.type !== 'lookup') {
            box.append(make('span', { text: field.name }));
            continue;
          }
          const row = kit.button(field.name, () => openLink(row, table, field), 'is-link');
          row.title = 'Change or remove this link';
          rows.push([field.link.table, row]);
          box.append(row);
        }
        const place = places[table.id] || {
          x: 30 + (index % 4) * 260,
          y: 30 + Math.floor(index / 4) * 260
        };
        box.style.left = `${place.x}px`;
        box.style.top = `${place.y}px`;
        heading.addEventListener('pointerdown', event => {
          if (event.button !== 0) return;
          event.preventDefault();
          heading.setPointerCapture(event.pointerId);
          const start = {
            x: event.clientX - box.offsetLeft,
            y: event.clientY - box.offsetTop
          };
          const move = now => {
            box.style.left = `${Math.max(0, now.clientX - start.x)}px`;
            box.style.top = `${Math.max(0, now.clientY - start.y)}px`;
            drawLines(map, boxes);
          };
          heading.addEventListener('pointermove', move);
          heading.addEventListener(
            'pointerup',
            () => {
              heading.removeEventListener('pointermove', move);
              const to = { x: box.offsetLeft, y: box.offsetTop };
              if (to.x !== place.x || to.y !== place.y)
                kit.change(db => ({
                  ...db,
                  map: { ...db.map, [table.id]: to }
                }));
            },
            { once: true }
          );
        });
        boxes.set(table.id, { box, rows });
        map.append(box);
      });
      panel.append(map);
      drawLines(map, boxes);
      if (![...boxes.values()].some(({ rows }) => rows.length))
        panel.append(
          make('p', {
            className: 'database-hint',
            text: 'No tables are linked yet. Choose New link to say which records belong together, such as orders and their customer.'
          })
        );
    }

    // The links as a list, for paper, email and spreadsheet files.
    function table() {
      const { tables } = kit.db();
      const rows = tables.flatMap(from =>
        from.fields
          .filter(field => field.type === 'lookup')
          .map(field => [
            from.name,
            field.name,
            tables.find(other => other.id === field.link.table)?.name || '',
            RULES.find(([id]) => id === field.link.onDelete)[1]
          ])
      );
      return { headings: ['Table', 'Linked field', 'Belongs to', 'If that record is deleted'], rows };
    }

    return { add, draw, table };
  }

  return Object.freeze({ create, RULES });
})();
