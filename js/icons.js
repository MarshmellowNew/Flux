// Все иконки — собственные SVG. Классы частей (.a .b .c .d) анимируются в css/icons.css
const P = {
  btphones: '<path d="M3 15v-3a7 7 0 0 1 13-3.600"/><rect class="a" x="2.500" y="13.500" width="4.500" height="7" rx="2.200"/><path class="b" d="m12.500 11.500 7 6-3.500 3v-12l3.500 3-7 6"/>',
  headphones: '<path d="M4 15v-3a8 8 0 0 1 16 0v3"/><rect class="a" x="3.500" y="13.500" width="4.500" height="7" rx="2.200"/><rect class="b" x="16" y="13.500" width="4.500" height="7" rx="2.200"/>',
  noheart: '<g class="a"><path d="M12 20.3c-.4 0-.8-.1-1.1-.4C6.2 16.3 3 13.3 3 9.3 3 6.6 5.1 4.5 7.7 4.5c1.7 0 3.3.9 4.3 2.4 1-1.5 2.6-2.4 4.3-2.4 2.6 0 4.7 2.1 4.7 4.8 0 4-3.2 7-7.9 10.6-.3.3-.7.4-1.1.4z"/><path d="M4 3.5 20.5 20"/></g>',
  download: '<path class="a" d="M12 4v11M7 10.500l5 5 5-5"/><path d="M4.500 17v1.500a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V17"/>',
  info: '<circle class="s" cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="8.500"/><path class="a" d="M12 11.200v5M12 7.800v.1"/>',
  eye: '<path class="s" d="M2.5 12C4.6 8 8 5.8 12 5.8s7.400 2.200 9.500 6.200c-2.100 4-5.500 6.200-9.500 6.200S4.600 16 2.500 12z"/><path d="M2.5 12C4.6 8 8 5.8 12 5.8s7.4 2.2 9.5 6.2c-2.1 4-5.5 6.2-9.5 6.2S4.6 16 2.5 12z"/><circle class="a" cx="12" cy="12" r="3"/>',
  check: '<path class="a" pathLength="1" d="M4.8 12.6 9.6 17.3 19.4 7.2"/>',
  tune: '<path d="M3.5 7h4M13.5 7h7M3.5 17h7M16.5 17h4"/><circle class="a" cx="10.5" cy="7" r="2.6"/><circle class="b" cx="13.5" cy="17" r="2.6"/>',
  chev: '<path class="a" d="M9.5 5.5 16 12l-6.5 6.5"/>',
  moon: '<g class="a"><path class="s" d="M20 14.6A8.4 8.4 0 0 1 9.4 4a8.4 8.4 0 1 0 10.6 10.6z"/><path d="M20 14.6A8.4 8.4 0 0 1 9.4 4a8.4 8.4 0 1 0 10.6 10.6z"/></g>',
  home: '<path class="s" d="M4.5 10.2 12 4l7.500 6.200v8.300a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2z"/><path class="a" d="M4.5 10.2 12 4l7.5 6.2"/><path d="M4.5 10.2v8.3a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-8.3"/><path class="b" d="M9.5 20.5v-4.7a2.5 2.5 0 0 1 5 0v4.7"/>',
  search: '<g class="a"><circle class="s" cx="10.8" cy="10.8" r="6.8"/><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4.5 4.5"/></g>',
  library: '<rect class="s" x="3.500" y="4" width="4.500" height="16" rx="1.500"/><rect class="a" x="3.5" y="4" width="4.5" height="16" rx="1.5"/><rect class="b" x="10" y="4" width="4.5" height="16" rx="1.5"/><path class="c" d="m16.3 5.2 1.6-.4a1.2 1.2 0 0 1 1.5.9l3 12.4a1.2 1.2 0 0 1-.9 1.5l-1.2.3"/>',
  wave: '<path class="a" d="M3.5 10v4"/><path class="b" d="M7.75 6v12"/><path class="c" d="M12 3.5v17"/><path class="d" d="M16.25 7.5v9"/><path class="a" d="M20.5 10.5v3"/>',
  play: '<path class="a fill" d="M7.5 5.8c0-1.1 1.2-1.8 2.2-1.2l9.4 6c.9.6.9 2 0 2.8l-9.4 6c-1 .6-2.2-.1-2.2-1.2z" stroke="none"/>',
  pause: '<rect class="a fill" x="6" y="4.5" width="4.4" height="15" rx="1.6" stroke="none"/><rect class="b fill" x="13.6" y="4.5" width="4.4" height="15" rx="1.6" stroke="none"/>',
  next: '<g class="a"><path class="fill" d="M4.5 7c0-1 1.1-1.6 1.9-1l7.3 4.9c.8.5.8 1.7 0 2.2L6.4 18c-.8.6-1.9 0-1.9-1z"/><path d="M18.5 6v12" stroke-width="2.6"/></g>',
  prev: '<g class="a"><path class="fill" d="M19.5 7c0-1-1.1-1.6-1.9-1l-7.3 4.9c-.8.5-.8 1.7 0 2.2l7.3 4.9c.8.6 1.9 0 1.9-1z"/><path d="M5.5 6v12" stroke-width="2.6"/></g>',
  shuffle: '<path class="a" pathLength="1" d="M3 7h2.8c2 0 3.2.9 4.4 2.6l3.6 4.8c1.2 1.7 2.4 2.6 4.4 2.6H21"/><path class="b" pathLength="1" d="M3 17h2.8c2 0 3.2-.9 4.4-2.6m3.6-4.8C15 7.9 16.200 7 18.200 7H21"/><path d="m18.5 4.5 2.5 2.5-2.5 2.5M18.5 14.5 21 17l-2.5 2.5"/>',
  repeat: '<g class="a"><path d="M4 11.5V11a4 4 0 0 1 4-4h11.5M17 4.5 19.5 7 17 9.5"/><path d="M20 12.5v.5a4 4 0 0 1-4 4H4.5M7 19.5 4.5 17 7 14.5"/></g>',
  repeat1: '<g class="a"><path d="M4 11.5V11a4 4 0 0 1 4-4h11.5M17 4.5 19.5 7 17 9.5"/><path d="M20 12.5v.5a4 4 0 0 1-4 4H4.5M7 19.5 4.5 17 7 14.5"/></g><path d="M11 11.2 12.4 10.3V14.3"/>',
  heart: '<path class="a" d="M12 20.3c-.4 0-.8-.1-1.1-.4C6.2 16.3 3 13.3 3 9.3 3 6.6 5.1 4.5 7.7 4.5c1.7 0 3.3.9 4.3 2.4 1-1.5 2.6-2.4 4.3-2.4 2.6 0 4.7 2.1 4.7 4.8 0 4-3.2 7-7.9 10.6-.3.3-.7.4-1.1.4z"/>',
  dislike: '<g class="a"><circle class="s" cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="8.5"/><path d="m6.2 6.2 11.6 11.6"/></g>',
  plus: '<path class="a" d="M12 5v14M5 12h14"/>',
  queue: '<path class="a" d="M4 6.500h16"/><path class="b" d="M4 11.500h16"/><path class="c" d="M4 16.500h8"/><path class="d fill" d="M15.500 14.800v5.400l4.800-2.700z"/>',
  lyrics: '<path class="s" d="M6.500 4.500h11a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H11l-4.500 3.500v-3.500a3 3 0 0 1-3-3v-6a3 3 0 0 1 3-3z"/><path d="M6.5 4.5h11a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3H11l-4.5 3.5v-3.500a3 3 0 0 1-3-3v-6a3 3 0 0 1 3-3z"/><path class="a" pathLength="1" d="M8 9h8"/><path class="b" pathLength="1" d="M8 12.5h5"/>',
  video: '<rect class="s" x="3" y="5" width="18" height="14" rx="4"/><rect x="3" y="5" width="18" height="14" rx="4"/><path class="a fill" d="M10.200 9.200v5.600l4.800-2.800z"/>',
  down: '<path class="a" d="M5.5 9 12 15.5 18.5 9"/>',
  back: '<path class="a" d="M14.5 5.5 8 12l6.500 6.500"/>',
  close: '<path class="a" d="M6.500 6.500l11 11M17.500 6.500l-11 11"/>',
  more: '<circle class="a fill" cx="5" cy="12" r="1.800" stroke="none"/><circle class="b fill" cx="12" cy="12" r="1.800" stroke="none"/><circle class="c fill" cx="19" cy="12" r="1.800" stroke="none"/>',
  trash: '<path class="s" d="M6 7l1 11.500a2 2 0 0 0 2 1.800h6a2 2 0 0 0 2-1.800L18 7z"/><path class="a" d="M4 7h16M9 7V5.500A1.500 1.500 0 0 1 10.500 4h3A1.500 1.500 0 0 1 15 5.500V7"/><path d="M6 7l1 11.500a2 2 0 0 0 2 1.800h6a2 2 0 0 0 2-1.800L18 7M10 11v5M14 11v5"/>',
  history: '<path d="M4.200 10a8 8 0 1 1 .3 5M3.800 5.200 4.200 10l4.700-.6"/><path class="a" d="M12 8v4.300l3 1.800"/>',
  people: '<g class="a"><circle class="s" cx="9" cy="8.500" r="3.500"/><circle cx="9" cy="8.500" r="3.500"/><path d="M2.8 19.500a6.200 6.200 0 0 1 12.4 0"/></g><path class="b" d="M15.500 5.200a3.500 3.500 0 0 1 0 6.600M17.500 14.200a6 6 0 0 1 3.700 5.300"/>',
  folder: '<path class="s" d="M3 7a2 2 0 0 1 2-2h4l2 2.500h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 7a2 2 0 0 1 2-2h4l2 2.500h8a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path class="a" d="M12 11v4.500M9.750 13.250h4.500"/>',
  playlist: '<path d="M4 6h12M4 11h12M4 16h6"/><g class="a"><ellipse class="fill" cx="15.300" cy="17.800" rx="2.600" ry="2.200"/><path d="M17.900 17.800V9.500c.4 1.500 1.800 2 3 2.6"/></g>',
  settings: '<g class="a"><circle class="s" cx="12" cy="12" r="3.200"/><circle cx="12" cy="12" r="3.200"/><path d="M10.400 3.500h3.200l.5 2.400 1.6.9 2.300-.8 1.6 2.800-1.800 1.600v1.8l1.8 1.600-1.6 2.8-2.300-.8-1.6.9-.5 2.4h-3.200l-.5-2.4-1.6-.9-2.3.8-1.6-2.8 1.8-1.6v-1.8L4.400 8.800 6 6l2.3.8 1.6-.9z"/></g>',
  drag: '<path class="a" d="M5 9h14"/><path class="b" d="M5 15h14"/>',
  visual: '<path class="a" d="M4 14v5"/><path class="b" d="M8 8v11"/><path class="c" d="M12 11v8"/><path class="d" d="M16 4.500V19"/><path class="a" d="M20 10v9"/>',
  note: '<g class="a"><path class="s" d="M9 6.500l10-2.500v4L9 10.500z"/><path d="M9 17.500v-11l10-2.500v11.500M9 10.500 19 8"/><ellipse class="fill" cx="6.500" cy="17.500" rx="2.500" ry="2.200"/><ellipse class="fill" cx="16.500" cy="15.500" rx="2.500" ry="2.200"/></g>',
  share: '<path class="a" d="M12 14.500V4M8 7.500l4-4 4 4"/><path d="M8 10.500H7a2.500 2.500 0 0 0-2.500 2.500v5A2.500 2.500 0 0 0 7 20.500h10a2.500 2.500 0 0 0 2.500-2.500v-5a2.500 2.500 0 0 0-2.500-2.500h-1"/>',
};
export const names = Object.keys(P);
export const icon = (name, cls = '') =>
  `<svg class="ic ic-${name} ${cls}" viewBox="0 0 24 24" aria-hidden="true">${P[name]}</svg>`;
// разовая анимация по нажатию
export function animate(el) {
  const svg = el?.querySelector?.('.ic');
  if (!svg) return;
  svg.classList.remove('go'); void svg.getBoundingClientRect(); svg.classList.add('go');
  clearTimeout(svg._t); svg._t = setTimeout(() => svg.classList.remove('go'), 900);
}
