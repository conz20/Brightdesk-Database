// What to photograph for the New page of Brightdesk Database.
'use strict';

module.exports = {
  items: require('../src/database-templates').items,
  themes: ['light', 'dark'],
  theme: () => "localStorage.setItem('brightdesk-window-theme', 'system'); 1",
  width: 1440,
  height: 1000,
  size: 1000,
  shots: number => (number > 1 ? null : { x: 232, y: 214, width: 1194, height: 796 })
};
