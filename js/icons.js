// Line icons and tokens, from the board mock-ups.
import { CARD_ICONS } from './card-icons.js';
const I = {
  ...CARD_ICONS,
  navigation: '<circle cx="12" cy="12" r="9"/><path d="M15.5 8.5l-2 5-5 2 2-5z"/>',
  science: '<path d="M9 3h6M10 3v6l-5 9.5A1.7 1.7 0 0 0 6.5 21h11a1.7 1.7 0 0 0 1.5-2.5L14 9V3M7.5 15h9"/>',
  supply: '<path d="M4 7h16v13H4zM4 11.5h16M9 7V4h6v3M12 11.5V15"/>',
  publicity: '<path d="M3 7.5h4l2-3h6l2 3h4V19H3z"/><circle cx="12" cy="13" r="3.7"/>',
  money: '<circle cx="12" cy="12" r="8.5"/><circle cx="12" cy="12" r="5"/>',
  crew: '<circle cx="12" cy="7" r="3.5"/><path d="M4.5 20.500c0-5 3-7.500 7.500-7.500s7.500 2.500 7.500 7.500z"/>',
  training: '<path d="M4 20h5v-5h5v-5h5V4M15.500 7L19 3.500 22 7"/>',
  workshop: '<path d="M13.500 6a4.200 4.200 0 0 1 5.400-.7l-2.800 2.800.9 1.400 1.600.7 2.300-2.300a4.200 4.200 0 0 1-5.900 4.700L7.400 20 3.300 15.800l7.400-7.400A4.200 4.200 0 0 1 13.500 6z"/>',
  fame: '<path d="M12 3l2.700 5.800 6.300.8-4.600 4.400 1.200 6.300L12 17.200 6.400 20.300 7.600 14 3 9.600l6.300-.8z"/>',
  march: '<path d="M3 19h15a3 3 0 0 0 3-3M6 19v-4h10v4M8 15v-4h6v4"/>',
  push: '<path d="M4 12h15M13 5.500l6.500 6.500-6.500 6.500M4 7v10"/>',
  depot: '<path d="M12 21V3l7 3.500-7 3.500M5 21h14l-3-5H8z"/>',
  camp: '<path d="M12 4L2.500 20h19zM12 11l-4 9M12 11l4 9"/>',
  ship: '<path d="M3 15h18l-3 5.500H6zM12 15V3M12 4c4 2 6 5 6 8.500h-6M12 6C9 7.500 7 10 6.500 12.500H12"/>',
  oddjobs: '<path d="M4 9h16v11H4zM9 9V5h6v4M4 14h16"/>',
  flag: '<path d="M6 21V3h12l-3 4 3 4H6"/>',
  home: '<path d="M4 11l8-7 8 7M6 9.500V20h12V9.500M10 20v-6h4v6"/>',
};
export const TILE = {
  clear: ['#fff', '#17262b', '<circle r="4.5"/><path d="M0-10v2.500M0 7.500V10M-10 0h2.500M7.500 0H10M-7-7l1.700 1.700M5.300 5.300L7 7M7-7L5.300-5.300M-5.300 5.300L-7 7"/>'],
  crevasses: ['#6474c0', '#fff', '<path d="M-9-7l5 5-3 4 4 6M1-10l4 6-4 5 5 8M8-6l2 5-2 4"/>'],
  blizzard: ['#a9b7bd', '#17262b', '<path d="M0-10V10M-8.700-5L8.700 5M8.700-5L-8.700 5"/>'],
  water: ['#2f88a3', '#fff', '<path d="M-10-5c3-3 4 3 7 0s4 3 7 0 3 2 6 0M-10 1c3-3 4 3 7 0s4 3 7 0 3 2 6 0M-10 7c3-3 4 3 7 0s4 3 7 0 3 2 6 0"/>'],
  blocked: ['#33414a', '#fff', '<path d="M-7-7L7 7M7-7L-7 7"/>'],
};
export const PLAYER = { red: '#c62f2b', blue: '#1f5fbf', black: '#1d1d1d', white: '#ffffff' };
const MP = 'M12 2.500a3.600 3.600 0 0 0-3.400 4.800C5 8 1.800 9.800 1.800 11.600c0 1.400 1.600 1.800 5.400 1.600L4 21.500h6l2-4.500 2 4.500h6l-3.200-8.300c3.800.2 5.400-.2 5.400-1.600 0-1.800-3.200-3.600-6.800-4.300A3.600 3.600 0 0 0 12 2.500z';
export const icon = (n, s = 22) => `<svg class="ic" aria-hidden="true" width="${s}" height="${s}" viewBox="0 0 24 24">${I[n]}</svg>`;
export const pathOf = (n) => I[n];
export const meeple = (color, s = 26) => `<svg aria-hidden="true" class="mp" width="${s}" height="${s}" viewBox="0 0 24 24"><path fill="${PLAYER[color]}" stroke="#17262b" stroke-width="1.300" d="${MP}"/></svg>`;
export const meeplePath = MP;
