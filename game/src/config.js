// config.js — the five Emberwick mazes: size, wardens, traps and palette per level.
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const PANEL_X = 896;          // right-hand map + HUD panel starts here
export const PLAY_W = PANEL_X;       // maze board area
export const PLAYER_SPEED = 5.4;     // tiles per second
export const DASH_SPEED = 9.2;
export const WARDEN_SPEED = 3.1;

export const LEVELS = [
  {
    name: 'Moss Court', sub: 'Level 1 · the garden gate', cols: 13, rows: 9,
    wardens: 1, gems: 6, traps: 2, portals: 0, compass: 3, par: 75,
    palette: { floor: '#1d2b22', floorAlt: '#223527', wall: '#3f6b4a', wallTop: '#5d9268', fog: '#0a120d', accent: '#ffd166', glow: '#ffe9a8' },
  },
  {
    name: 'Ember Halls', sub: 'Level 2 · under the old kilns', cols: 16, rows: 11,
    wardens: 2, gems: 8, traps: 5, portals: 1, compass: 3, par: 110,
    palette: { floor: '#2b1d18', floorAlt: '#34231c', wall: '#7a4632', wallTop: '#a86644', fog: '#140c09', accent: '#ffb703', glow: '#ffd60a' },
  },
  {
    name: 'Frost Vault', sub: 'Level 3 · the cold archive', cols: 19, rows: 12,
    wardens: 3, gems: 10, traps: 8, portals: 1, compass: 2, par: 150,
    palette: { floor: '#16222e', floorAlt: '#1b2a38', wall: '#3d6079', wallTop: '#6390ad', fog: '#08111a', accent: '#8be9fd', glow: '#caf0f8' },
  },
  {
    name: 'Dusk Garden', sub: 'Level 4 · hedges at nightfall', cols: 22, rows: 14,
    wardens: 4, gems: 12, traps: 11, portals: 2, compass: 2, par: 195,
    palette: { floor: '#221a33', floorAlt: '#2a2040', wall: '#553f7d', wallTop: '#7d5fa8', fog: '#0e0a1a', accent: '#ff8fab', glow: '#ffc2d4' },
  },
  {
    name: 'The Sunken Crown', sub: 'Level 5 · below the river', cols: 25, rows: 15,
    wardens: 5, gems: 14, traps: 14, portals: 2, compass: 2, par: 245,
    palette: { floor: '#14262b', floorAlt: '#193038', wall: '#2f5d63', wallTop: '#4b8b8f', fog: '#071114', accent: '#ffd166', glow: '#fff3b0' },
  },
];

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}
