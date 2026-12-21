// What to photograph for the New page of Brightdesk Database.
'use strict';

// Gives the usual name when one is asked for, like a person would.
const answer = "await new Promise(done => setTimeout(done, 400)); [...[...document.querySelectorAll('dialog[open]')].at(-1).querySelectorAll('button')].filter(b => b.checkVisibility()).at(-1).click(); await new Promise(done => setTimeout(done, 500));";

module.exports = {
  items: require('../src/database-templates').items,
  blankShot: { x: 232, y: 168, width: 1194, height: 796 },
  starts: [
    { id: 'choose-ready-made', shot: { x: 330, y: 127, width: 780, height: 520 } },
    { id: 'new-table', shot: { x: 0, y: 172, width: 1200, height: 800 }, steps: `(async () => { ${answer} document.querySelector('dialog[open]')?.close(); return 1; })()` },
    { id: 'table-from-file', file: { name: 'Furniture.csv', text: ['Item,Room,Bought,Price', 'Desk,Office,2026-03-02,420', 'Lamp,Office,2026-03-09,65', 'Sofa,Lounge,2026-04-11,980', 'Bookcase,Lounge,2026-04-18,240', 'Kettle,Kitchen,2026-05-02,45'].join('\n') }, steps: `(async () => { ${answer} return 1; })()` }
  ],
  themes: ['light', 'dark'],
  theme: () => "localStorage.setItem('brightdesk-window-theme', 'system'); 1",
  width: 1440,
  height: 1000,
  size: 1000,
  shots: number => (number > 1 ? null : { x: 232, y: 214, width: 1194, height: 796 })
};
