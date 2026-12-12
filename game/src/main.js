// main.js — boot, fixed-step loop, canvas scaling, and deterministic
// ?shot= scenes used to take the entry's screenshots of the real game.
import { VIEW_W, VIEW_H } from './config.js';
import { newGame, startLevel, update, handleScreens, playerCell } from './game.js';
import { draw } from './render.js';
import { attachInput, endFrame } from './input.js';
import { findCellPath } from './pathfind.js';
import { cellToTile } from './maze.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || 20261212);

const game = newGame(seed);
startLevel(game, 0);
game.screen = 'title';

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
}
window.addEventListener('resize', resize);
resize();

attachInput(canvas, (e) => {
  const rect = canvas.getBoundingClientRect();
  const scale = Math.min(rect.width / VIEW_W, rect.height / VIEW_H);
  const ox = (rect.width - VIEW_W * scale) / 2;
  const oy = (rect.height - VIEW_H * scale) / 2;
  return { x: (e.clientX - rect.left - ox) / scale, y: (e.clientY - rect.top - oy) / scale };
});

// Walk the keeper along the real solution route so a screenshot shows a
// genuinely explored map, collected gems and a mid-run clock.
function stageRun(levelIndex, fraction, opts = {}) {
  startLevel(game, levelIndex);
  const { level } = game;
  const toKey = findCellPath(level.maze, level.maze.start.x, level.maze.start.y, level.maze.key.x, level.maze.key.y);
  const toExit = findCellPath(level.maze, level.maze.key.x, level.maze.key.y, level.maze.exit.x, level.maze.exit.y);
  const route = [...toKey, ...toExit.slice(1)];
  const upto = Math.max(2, Math.floor(route.length * fraction));
  for (let i = 0; i < upto; i += 1) {
    const t = cellToTile(route[i]);
    level.player.x = t.x; level.player.y = t.y;
    level.steps += 1;
    update(game, 0.001);
  }
  level.time = opts.time ?? level.def.par * fraction;
  if (opts.key) { level.hasKey = true; level.maze.key.taken = true; }
  if (opts.gems) {
    level.maze.gems.slice(0, opts.gems).forEach((g) => { g.taken = true; });
    level.gemsGot = opts.gems;
  }
  if (opts.compass) {
    const from = playerCell(level.player);
    const target = level.hasKey ? level.maze.exit : level.maze.key;
    level.compassPath = findCellPath(level.maze, from.x, from.y, target.x, target.y);
    level.compassUntil = game.now + 99;
    level.compassLeft -= 1;
  }
  if (opts.chalk) {
    route.slice(2, upto - 2).filter((_, i) => i % 6 === 0)
      .forEach((c) => level.chalk.add(c.x + ',' + c.y));
  }
  level.hearts = 3;
  level.player.invuln = 99;
  game.message = opts.message || '';
  game.messageUntil = game.now + 99;
  game.screen = opts.screen || 'play';
}

if (shot === 'title') {
  stageRun(1, 0.35, { gems: 3 });
  game.screen = 'title';
} else if (shot === 'play') {
  // Cover: mid-run in Ember Halls, compass lit, map half drawn.
  stageRun(1, 0.55, {
    gems: 4, compass: true, chalk: true,
    message: 'Compass lit — follow the golden dots to the EXIT gate!',
  });
} else if (shot === 'deep') {
  stageRun(3, 0.62, {
    key: true, gems: 7, chalk: true,
    message: 'Sun Key found! The exit gate is open — run for the glow!',
  });
} else if (shot === 'win') {
  stageRun(2, 0.98, { key: true, gems: 8, time: 131 });
  game.level.finished = { score: 2840, stars: 3, timeBonus: 190 };
  game.totalScore = 7310;
  game.screen = 'levelDone';
}

let last = performance.now();
let acc = 0;
function frame(t) {
  const dt = Math.min(0.1, (t - last) / 1000);
  last = t;
  if (!shot) {
    acc += dt;
    const step = 1 / 60;
    while (acc >= step) {
      handleScreens(game);
      update(game, step);
      endFrame();
      acc -= step;
    }
  } else {
    game.now += dt; // keep glows and pulses alive for the capture
  }
  const scale = Math.min(canvas.width / VIEW_W, canvas.height / VIEW_H);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#0b0e14';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.setTransform(scale, 0, 0, scale, (canvas.width - VIEW_W * scale) / 2, (canvas.height - VIEW_H * scale) / 2);
  draw(ctx, game);
  if (shot) window.__shotReady = true;
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
