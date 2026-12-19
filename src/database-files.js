// Files that are attached to records. They stay on this computer, next to the database.
window.BrightdeskDatabaseFiles = (() => {
  'use strict';

  const STORE = 'files';
  const MEGABYTE = 1024 * 1024;
  const MOST = 25;
  let opening = null;

  function open() {
    opening ||= new Promise((resolve, reject) => {
      const request = indexedDB.open('brightdesk-database-files', 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => {
        opening = null;
        reject(request.error);
      };
    });
    return opening;
  }
  async function work(mode, action) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const step = db.transaction(STORE, mode);
      const request = action(step.objectStore(STORE));
      step.oncomplete = () => resolve(request.result);
      step.onerror = step.onabort = () => reject(step.error || new Error('The file could not be kept on this device.'));
    });
  }
  async function keep(file) {
    if (file.size > MOST * MEGABYTE) throw new Error(`${file.name} is larger than ${MOST} MB.`);
    const id = crypto.randomUUID();
    await work('readwrite', store => store.put(file, id));
    return { id, name: file.name, size: file.size, type: file.type };
  }
  async function save({ id, name }) {
    const file = await work('readonly', store => store.get(id));
    if (!file) throw new Error(`${name} is no longer on this device.`);
    const link = document.createElement('a');
    link.href = URL.createObjectURL(file);
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  }
  // Lets go of files that no record uses any more. It runs when the program opens, so Undo can still bring them back until then.
  async function tidy(used) {
    const wanted = new Set(used);
    const ids = await work('readonly', store => store.getAllKeys());
    for (const id of ids) if (!wanted.has(id)) await work('readwrite', store => store.delete(id));
  }
  const sizeOf = bytes =>
    bytes < MEGABYTE ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / MEGABYTE).toLocaleString(undefined, { maximumFractionDigits: 1 })} MB`;

  // The box in a record: it says how many files there are, and opens them. It has a value and tells of changes, like any other box.
  function control(field, value) {
    const frame = window.BrightdeskFrame;
    const { make, icon } = frame;
    const button = make('button', {
      type: 'button',
      className: 'database-files'
    });
    let files = Array.isArray(value) ? value : [];
    Object.defineProperty(button, 'value', { get: () => files });
    const draw = () => {
      button.replaceChildren(icon('attach', 15), files.length ? `${files.length} ${files.length === 1 ? 'file' : 'files'}` : 'Add');
      button.title = files.map(file => file.name).join('\n') || 'Attach files';
    };
    button.addEventListener('click', event => {
      event.preventDefault();
      let now = files;
      const list = make('div', { className: 'database-file-list' });
      const drawList = () =>
        list.replaceChildren(
          ...(now.length
            ? now.map(file => {
                const name = make(
                  'button',
                  {
                    type: 'button',
                    className: 'database-file',
                    title: `Save ${file.name}`
                  },
                  [icon('page', 15), make('span', { text: file.name }), make('small', { text: sizeOf(file.size) })]
                );
                name.addEventListener('click', () => save(file).catch(error => frame.showMessage(error.message)));
                const out = make(
                  'button',
                  {
                    type: 'button',
                    className: 'database-x',
                    title: `Take out ${file.name}`
                  },
                  [icon('close', 14)]
                );
                out.setAttribute('aria-label', `Take out ${file.name}`);
                out.addEventListener('click', () => {
                  now = now.filter(other => other !== file);
                  drawList();
                });
                return make('div', {}, [name, out]);
              })
            : [make('p', { text: 'No files yet.' })])
        );
      const problem = make('p', { className: 'bd-problem' });
      problem.setAttribute('role', 'alert');
      const box = make('input', { type: 'file', multiple: true });
      box.setAttribute('aria-label', 'Attach files');
      box.addEventListener('change', async () => {
        problem.textContent = '';
        for (const file of [...box.files]) {
          try {
            now = [...now, await keep(file)];
          } catch (error) {
            problem.textContent = error.message;
          }
        }
        box.value = '';
        drawList();
      });
      drawList();
      frame.dialog({
        title: field.name,
        content: [
          list,
          box,
          problem,
          make('small', {
            text: `Choose a name to save that file somewhere. Up to ${MOST} MB each. Files stay on this device.`
          })
        ],
        action: 'OK',
        onAction: () => {
          if (now === files) return;
          files = now;
          draw();
          button.dispatchEvent(new Event('change', { bubbles: true }));
        }
      });
    });
    draw();
    return button;
  }

  return Object.freeze({ keep, save, tidy, control });
})();
