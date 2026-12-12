// game.js — Emberwick run state and simulation: the lantern keeper, patrolling
// wardens, gems, traps, portals, compass pulses and the timed, counted run.
import { LEVELS, PLAYER_SPEED, DASH_SPEED, WARDEN_SPEED, PANEL_X, VIEW_H } from './config.js';
import { generateMaze, buildTileGrid, cellToTile, cellDistances } from './maze.js';
import { findCellPath } from './pathfind.js';
import { keys, pressed, mouse, moveVector } from './input.js';
import { sfx, ensureAudio } from './audio.js';

export function newGame(seedBase = 20261212) {
  return {
    screen: 'title',           // title | play | levelDone | gameOver | champion
    seedBase,
    levelIndex: 0,
    totalScore: 0,
    totalTime: 0,
    totalGems: 0,
    message: '',
    messageUntil: 0,
    now: 0,
    level: null,
  };
}

export function startLevel(game, index) {
  const def = LEVELS[index];
  const maze = generateMaze(def, game.seedBase + index * 7919);
  const tiles = buildTileGrid(maze);
  const startTile = cellToTile(maze.start);
  game.levelIndex = index;
  game.level = {
    def, maze, tiles,
    player: { x: startTile.x, y: startTile.y, dir: 1, moving: false, walkPhase: 0, invuln: 0 },
    wardens: maze.wardenStarts.map((c) => {
      const t = cellToTile(c);
      return { x: t.x, y: t.y, path: [], repath: Math.random() * 0.5, alert: 0, phase: Math.random() * 6 };
    }),
    explored: Array.from({ length: maze.rows }, () => Array(maze.cols).fill(false)),
    chalk: new Set(),
    hasKey: false,
    gemsGot: 0,
    hearts: 3,
    time: 0,
    steps: 0,
    lastCell: maze.start.x + ',' + maze.start.y,
    compassLeft: def.compass,
    compassPath: null,
    compassUntil: 0,
    portalCool: 0,
    trapFlash: 0,
    stamina: 1,
    walkPath: [],
    particles: [],
    finished: null,
  };
  markExplored(game);
  game.screen = 'play';
  say(game, def.name + ' — find the Sun Key, then reach the glowing gate.');
}

function say(game, text, secs = 4) {
  game.message = text;
  game.messageUntil = game.now + secs;
}

export const playerCell = (p) => ({ x: Math.floor(p.x / 2), y: Math.floor(p.y / 2) });

function markExplored(game) {
  const { level } = game;
  const c = playerCell(level.player);
  for (let y = 0; y < level.maze.rows; y += 1) {
    for (let x = 0; x < level.maze.cols; x += 1) {
      if (Math.hypot(x - c.x, y - c.y) <= 3.4) level.explored[y][x] = true;
    }
  }
}

export function exploredPercent(game) {
  const { explored } = game.level;
  let seen = 0;
  for (const row of explored) for (const v of row) if (v) seen += 1;
  return Math.round((seen / (explored.length * explored[0].length)) * 100);
}

// Board geometry shared by render + mouse: fit the tile grid into the play area.
export function boardGeometry(game) {
  const { tw, th } = game.level.tiles;
  const tile = Math.min((PANEL_X - 36) / tw, (VIEW_H - 92) / th);
  return { tile, ox: (PANEL_X - tw * tile) / 2, oy: 72 + (VIEW_H - 92 - th * tile) / 2, tw, th };
}

function solidAt(game, tx, ty) {
  const { grid, tw, th } = game.level.tiles;
  if (tx < 0 || ty < 0 || tx >= tw || ty >= th) return true;
  return grid[ty][tx];
}

// Circle-vs-tile collision, axis separated so the keeper slides along walls.
function moveActor(game, actor, dx, dy, radius = 0.32) {
  const tryMove = (nx, ny) => {
    const corners = [
      [nx - radius, ny - radius], [nx + radius, ny - radius],
      [nx - radius, ny + radius], [nx + radius, ny + radius],
    ];
    return corners.every(([cx, cy]) => !solidAt(game, Math.floor(cx), Math.floor(cy)));
  };
  if (tryMove(actor.x + dx, actor.y)) actor.x += dx;
  if (tryMove(actor.x, actor.y + dy)) actor.y += dy;
}

function burst(game, x, y, color, n = 14) {
  for (let i = 0; i < n; i += 1) {
    const a = Math.random() * Math.PI * 2;
    const sp = 1 + Math.random() * 2.6;
    game.level.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.6, life: 0.7, color });
  }
}

export function update(game, dt) {
  game.now += dt;
  const { level } = game;
  if (!level) return;
  for (const p of level.particles) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 3.2 * dt; p.life -= dt; }
  level.particles = level.particles.filter((p) => p.life > 0);
  if (game.screen !== 'play') return;

  level.time += dt;
  level.player.invuln = Math.max(0, level.player.invuln - dt);
  level.portalCool = Math.max(0, level.portalCool - dt);
  level.trapFlash = Math.max(0, level.trapFlash - dt);

  handlePlayer(game, dt);
  handleWardens(game, dt);
  handlePickups(game);
  markExplored(game);
}

function handlePlayer(game, dt) {
  const { level } = game;
  const p = level.player;
  const v = moveVector();
  const dashing = (keys.has('shift')) && level.stamina > 0.05 && (v.x || v.y);
  level.stamina = Math.max(0, Math.min(1, level.stamina + (dashing ? -dt * 0.55 : dt * 0.4)));
  if (dashing && !level.wasDashing) sfx.dash();
  level.wasDashing = dashing;

  if (v.x || v.y) level.walkPath = [];
  if (mouse.clicked && mouse.x < PANEL_X) {
    const g = boardGeometry(game);
    const tx = Math.floor((mouse.x - g.ox) / g.tile);
    const ty = Math.floor((mouse.y - g.oy) / g.tile);
    const cell = { x: Math.floor(tx / 2), y: Math.floor(ty / 2) };
    if (cell.x >= 0 && cell.y >= 0 && cell.x < level.maze.cols && cell.y < level.maze.rows) {
      const from = playerCell(p);
      const path = findCellPath(level.maze, from.x, from.y, cell.x, cell.y);
      if (path) level.walkPath = path.slice(1).map(cellToTile);
    }
  }

  let mx = v.x; let my = v.y;
  if (!mx && !my && level.walkPath.length) {
    const target = level.walkPath[0];
    const dx = target.x - p.x; const dy = target.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.12) level.walkPath.shift();
    else { mx = dx / d; my = dy / d; }
  }
  const speed = dashing ? DASH_SPEED : PLAYER_SPEED;
  p.moving = Boolean(mx || my);
  if (p.moving) {
    if (mx) p.dir = mx > 0 ? 1 : -1;
    p.walkPhase += dt * (dashing ? 15 : 10);
    moveActor(game, p, mx * speed * dt, my * speed * dt);
    const cell = playerCell(p);
    const key = cell.x + ',' + cell.y;
    if (key !== level.lastCell) {
      level.lastCell = key;
      level.steps += 1;
      if (level.steps % 2 === 0) sfx.step();
    }
  }

  if (pressed.has(' ') || pressed.has('e')) fireCompass(game);
  if (pressed.has('c')) {
    const cell = playerCell(p);
    const k = cell.x + ',' + cell.y;
    if (level.chalk.has(k)) level.chalk.delete(k); else { level.chalk.add(k); sfx.chalk(); }
  }
}

function fireCompass(game) {
  const { level } = game;
  if (level.compassLeft <= 0) { say(game, 'No compass pulses left — trust the map you have drawn.'); return; }
  const from = playerCell(level.player);
  const target = level.hasKey ? level.maze.exit : level.maze.key;
  level.compassPath = findCellPath(level.maze, from.x, from.y, target.x, target.y);
  level.compassUntil = game.now + 3;
  level.compassLeft -= 1;
  sfx.compass();
  say(game, level.hasKey ? 'The compass needle swings toward the gate…' : 'The compass needle swings toward the Sun Key…', 2.5);
}

function handleWardens(game, dt) {
  const { level } = game;
  const p = level.player;
  const pc = playerCell(p);
  for (const w of level.wardens) {
    w.phase += dt * 6;
    w.repath -= dt;
    const wc = playerCell(w);
    if (w.repath <= 0) {
      w.repath = 0.45;
      const dist = cellDistances(level.maze, wc.x, wc.y);
      const toPlayer = dist[pc.y]?.[pc.x] ?? -1;
      w.alert = toPlayer >= 0 && toPlayer <= 6 ? 1 : Math.max(0, w.alert - 0.34);
      let target;
      if (w.alert > 0) target = pc;
      else {
        // Patrol: wander toward a random far cell.
        target = { x: Math.floor(Math.random() * level.maze.cols), y: Math.floor(Math.random() * level.maze.rows) };
      }
      const path = findCellPath(level.maze, wc.x, wc.y, target.x, target.y);
      w.path = path ? path.slice(1).map(cellToTile) : [];
    }
    if (w.path.length) {
      const t = w.path[0];
      const dx = t.x - w.x; const dy = t.y - w.y;
      const d = Math.hypot(dx, dy);
      const speed = WARDEN_SPEED * (w.alert > 0 ? 1.28 : 0.8);
      if (d < 0.1) w.path.shift();
      else moveActor(game, w, (dx / d) * speed * dt, (dy / d) * speed * dt, 0.3);
    }
    if (p.invuln <= 0 && Math.hypot(w.x - p.x, w.y - p.y) < 0.72) {
      level.hearts -= 1;
      sfx.caught();
      burst(game, p.x, p.y, '#ff5964', 20);
      if (level.hearts <= 0) {
        game.screen = 'gameOver';
        sfx.lose();
      } else {
        const home = cellToTile(level.maze.start);
        p.x = home.x; p.y = home.y;
        p.invuln = 2.5;
        level.walkPath = [];
        say(game, 'Caught by a warden! Back to the entrance — ' + level.hearts + ' hearts left.');
      }
    }
  }
}

function handlePickups(game) {
  const { level } = game;
  const p = level.player;
  const pc = playerCell(p);
  const near = (c) => pc.x === c.x && pc.y === c.y;

  for (const gem of level.maze.gems) {
    if (!gem.taken && near(gem)) {
      gem.taken = true;
      level.gemsGot += 1;
      sfx.gem(level.gemsGot);
      const t = cellToTile(gem);
      burst(game, t.x, t.y, '#7bf1a8', 12);
      say(game, 'Gem ' + level.gemsGot + ' of ' + level.maze.gems.length + ' pocketed (+150).', 2);
    }
  }
  if (!level.maze.key.taken && near(level.maze.key)) {
    level.maze.key.taken = true;
    level.hasKey = true;
    sfx.key();
    const t = cellToTile(level.maze.key);
    burst(game, t.x, t.y, '#ffd166', 26);
    say(game, 'Sun Key found! The exit gate is open — run for the glow!');
  }
  for (const trap of level.maze.traps) {
    trap.cool = Math.max(0, trap.cool - 1 / 60);
    if (near(trap) && trap.cool <= 0 && p.invuln <= 0) {
      trap.cool = 2.5;
      level.time += 5;
      level.trapFlash = 0.5;
      sfx.trap();
      burst(game, p.x, p.y, '#e0e1dd', 10);
      say(game, 'Spike trap! +5 seconds on the clock.', 2);
    }
  }
  if (level.portalCool <= 0) {
    for (const portal of level.maze.portals) {
      const dest = near(portal.a) ? portal.b : near(portal.b) ? portal.a : null;
      if (dest) {
        const t = cellToTile(dest);
        burst(game, p.x, p.y, '#c77dff', 18);
        p.x = t.x; p.y = t.y;
        level.portalCool = 1.2;
        level.walkPath = [];
        sfx.portal();
        burst(game, p.x, p.y, '#c77dff', 18);
        say(game, 'The portal folds the maze around you…', 2);
        break;
      }
    }
  }
  if (near(level.maze.exit)) {
    if (!level.hasKey) {
      if (game.now - (level.lockedAt || 0) > 3) {
        level.lockedAt = game.now;
        sfx.locked();
        say(game, 'The gate is locked. It wants the Sun Key first.');
      }
    } else finishLevel(game);
  }
}

function finishLevel(game) {
  const { level } = game;
  const timeBonus = Math.max(0, Math.round((level.def.par - level.time) * 10));
  const score = 1000 + level.gemsGot * 150 + level.hearts * 200 + timeBonus
    + Math.round(exploredPercent(game) * 2);
  const stars = level.time <= level.def.par && level.hearts === 3 ? 3
    : level.time <= level.def.par * 1.6 ? 2 : 1;
  level.finished = { score, stars, timeBonus };
  game.totalScore += score;
  game.totalTime += level.time;
  game.totalGems += level.gemsGot;
  sfx.win();
  game.screen = game.levelIndex >= LEVELS.length - 1 ? 'champion' : 'levelDone';
}

export function handleScreens(game) {
  if (pressed.size || mouse.clicked) ensureAudio();
  if (game.screen === 'title') {
    for (let i = 0; i < LEVELS.length; i += 1) {
      if (pressed.has(String(i + 1))) { game.totalScore = 0; game.totalTime = 0; game.totalGems = 0; startLevel(game, i); return; }
    }
    if (pressed.has('enter') || mouse.clicked) {
      game.totalScore = 0; game.totalTime = 0; game.totalGems = 0;
      startLevel(game, 0);
    }
  } else if (game.screen === 'levelDone') {
    if (pressed.has('enter') || pressed.has(' ') || mouse.clicked) startLevel(game, game.levelIndex + 1);
  } else if (game.screen === 'gameOver') {
    if (pressed.has('enter') || pressed.has('r') || mouse.clicked) startLevel(game, game.levelIndex);
  } else if (game.screen === 'champion') {
    if (pressed.has('enter') || mouse.clicked) { game.screen = 'title'; }
  } else if (game.screen === 'play' && pressed.has('r')) {
    startLevel(game, game.levelIndex);
  }
}
