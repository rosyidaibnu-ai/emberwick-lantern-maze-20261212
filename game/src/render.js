// render.js — all drawing: the fogged maze board, lantern glow, keeper and
// wardens, the minimap that fills as you explore, HUD and overlay screens.
import { VIEW_W, VIEW_H, PANEL_X, LEVELS, formatTime } from './config.js';
import { boardGeometry, exploredPercent, playerCell } from './game.js';

const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';

export function draw(ctx, game) {
  ctx.fillStyle = '#0b0e14';
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  if (!game.level) return;
  drawBoard(ctx, game);
  drawPanel(ctx, game);
  if (game.screen === 'title') drawTitle(ctx, game);
  if (game.screen === 'levelDone') drawLevelDone(ctx, game);
  if (game.screen === 'gameOver') drawGameOver(ctx, game);
  if (game.screen === 'champion') drawChampion(ctx, game);
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawBoard(ctx, game) {
  const { level } = game;
  const pal = level.def.palette;
  const g = boardGeometry(game);
  const { grid, tw, th } = level.tiles;
  const p = level.player;

  // Header strip above the board.
  ctx.fillStyle = '#e8e3d3';
  ctx.font = '700 26px ' + FONT;
  ctx.textAlign = 'left';
  ctx.fillText('🏮 EMBERWICK', 24, 40);
  ctx.font = '600 17px ' + FONT;
  ctx.fillStyle = pal.accent;
  ctx.fillText(level.def.name + ' — ' + level.def.sub, 252, 40);
  ctx.textAlign = 'right';
  ctx.fillStyle = '#e8e3d3';
  ctx.font = '700 20px ' + FONT;
  ctx.fillText('⏱ ' + formatTime(level.time) + '  ·  par ' + formatTime(level.def.par), PANEL_X - 24, 40);

  // Board backdrop + floors and walls.
  ctx.fillStyle = pal.fog;
  roundRect(ctx, g.ox - 8, g.oy - 8, tw * g.tile + 16, th * g.tile + 16, 14);
  ctx.fill();
  for (let ty = 0; ty < th; ty += 1) {
    for (let tx = 0; tx < tw; tx += 1) {
      const x = g.ox + tx * g.tile;
      const y = g.oy + ty * g.tile;
      const cellX = Math.min(level.maze.cols - 1, Math.floor(tx / 2));
      const cellY = Math.min(level.maze.rows - 1, Math.floor(ty / 2));
      const seen = level.explored[cellY][cellX];
      if (grid[ty][tx]) {
        ctx.fillStyle = seen ? pal.wall : shade(pal.wall, 0.66);
        ctx.fillRect(x, y, g.tile + 0.5, g.tile + 0.5);
        if (seen && g.tile > 13) {
          ctx.fillStyle = pal.wallTop;
          ctx.fillRect(x + 1.5, y + 1.5, g.tile - 3, Math.max(2, g.tile * 0.22));
        }
      } else {
        ctx.fillStyle = seen ? ((tx + ty) % 2 ? pal.floor : pal.floorAlt) : shade(pal.floor, 0.78);
        ctx.fillRect(x, y, g.tile + 0.5, g.tile + 0.5);
      }
    }
  }

  const px = (tx) => g.ox + tx * g.tile;
  const py = (ty) => g.oy + ty * g.tile;
  const cellCenter = (c) => [px(c.x * 2 + 1.5), py(c.y * 2 + 1.5)];

  // Chalk marks the player dropped.
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '700 ' + Math.max(11, g.tile * 0.8) + 'px ' + FONT;
  ctx.textAlign = 'center';
  for (const k of level.chalk) {
    const [cx, cy] = k.split(',').map(Number);
    const [x, y] = cellCenter({ x: cx, y: cy });
    ctx.fillText('✕', x, y + g.tile * 0.3);
  }

  // Compass pulse path.
  if (level.compassPath && game.now < level.compassUntil) {
    const fade = Math.min(1, (level.compassUntil - game.now) / 0.8);
    ctx.fillStyle = 'rgba(255,209,102,' + (0.9 * fade) + ')';
    level.compassPath.forEach((c, i) => {
      const [x, y] = cellCenter(c);
      const r = Math.max(2.5, g.tile * 0.16) * (1 + 0.35 * Math.sin(game.now * 6 - i * 0.7));
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    });
  }

  // Portals, traps, gems, key, exit.
  for (const portal of level.maze.portals) {
    for (const end of [portal.a, portal.b]) {
      const [x, y] = cellCenter(end);
      drawPortal(ctx, x, y, g.tile, game.now, portal.hue);
    }
  }
  for (const trap of level.maze.traps) {
    const [x, y] = cellCenter(trap);
    drawTrap(ctx, x, y, g.tile, trap.cool > 0);
  }
  for (const gem of level.maze.gems) {
    if (gem.taken) continue;
    const [x, y] = cellCenter(gem);
    drawGem(ctx, x, y + Math.sin(game.now * 3 + gem.x) * 2, g.tile);
  }
  if (!level.maze.key.taken) {
    const [x, y] = cellCenter(level.maze.key);
    drawKey(ctx, x, y + Math.sin(game.now * 2.6) * 2.5, g.tile, pal.accent);
  }
  const [ex, ey] = cellCenter(level.maze.exit);
  drawExit(ctx, ex, ey, g.tile, level.hasKey, game.now, pal);

  // Entrance marker.
  const [sx, sy] = cellCenter(level.maze.start);
  ctx.fillStyle = 'rgba(232,227,211,0.75)';
  ctx.font = '600 ' + Math.max(10, g.tile * 0.55) + 'px ' + FONT;
  ctx.fillText('START', sx, sy + g.tile * 0.95);

  for (const w of level.wardens) drawWarden(ctx, px(w.x), py(w.y), g.tile, w, game.now);
  drawKeeper(ctx, px(p.x), py(p.y), g.tile, p, game.now);

  // Lantern glow + soft fog vignette around the keeper.
  const glowR = g.tile * 6.2;
  const grad = ctx.createRadialGradient(px(p.x), py(p.y), g.tile * 0.6, px(p.x), py(p.y), glowR);
  grad.addColorStop(0, 'rgba(255,214,120,0.20)');
  grad.addColorStop(0.55, 'rgba(255,190,90,0.07)');
  grad.addColorStop(1, 'rgba(0,0,0,0.16)');
  ctx.fillStyle = grad;
  ctx.fillRect(g.ox - 8, g.oy - 8, tw * g.tile + 16, th * g.tile + 16);

  // Particles.
  for (const part of level.particles) {
    ctx.globalAlpha = Math.max(0, part.life / 0.7);
    ctx.fillStyle = part.color;
    ctx.beginPath();
    ctx.arc(px(part.x), py(part.y), Math.max(2, g.tile * 0.11), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  if (level.trapFlash > 0) {
    ctx.fillStyle = 'rgba(255,70,70,' + level.trapFlash * 0.35 + ')';
    ctx.fillRect(0, 0, PANEL_X, VIEW_H);
  }

  // Message banner.
  if (game.message && game.now < game.messageUntil && game.screen === 'play') {
    ctx.font = '600 18px ' + FONT;
    const w = ctx.measureText(game.message).width + 36;
    ctx.fillStyle = 'rgba(10,13,20,0.82)';
    roundRect(ctx, (PANEL_X - w) / 2, VIEW_H - 52, w, 38, 19);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,209,102,0.5)';
    ctx.stroke();
    ctx.fillStyle = '#f4ecd8';
    ctx.textAlign = 'center';
    ctx.fillText(game.message, PANEL_X / 2, VIEW_H - 27);
  }
}

function shade(hex, f) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * f);
  const g = Math.round(((n >> 8) & 255) * f);
  const b = Math.round((n & 255) * f);
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}

function drawKeeper(ctx, x, y, tile, p, now) {
  const s = tile / 30;
  const bob = p.moving ? Math.abs(Math.sin(p.walkPhase)) * 3 * s : Math.sin(now * 2) * 1.2 * s;
  ctx.save();
  ctx.translate(x, y);
  if (p.invuln > 0 && p.invuln < 2.5 && Math.floor(now * 10) % 2 === 0) ctx.globalAlpha = 0.45;
  // Shadow + cloak.
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath(); ctx.ellipse(0, 13 * s, 11 * s, 4.5 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#b23a48';
  ctx.beginPath();
  ctx.moveTo(-10 * s, 13 * s - bob);
  ctx.quadraticCurveTo(-12 * s, -8 * s - bob, 0, -13 * s - bob);
  ctx.quadraticCurveTo(12 * s, -8 * s - bob, 10 * s, 13 * s - bob);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#8c2b38';
  ctx.fillRect(-10 * s, 9 * s - bob, 20 * s, 4 * s);
  // Hood + face.
  ctx.fillStyle = '#d1495b';
  ctx.beginPath(); ctx.arc(0, -11 * s - bob, 8.5 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2c99b';
  ctx.beginPath(); ctx.arc(0, -9.5 * s - bob, 5.6 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#33231d';
  ctx.beginPath();
  ctx.arc(-2 * s + p.dir * 1.4 * s, -10 * s - bob, 1.1 * s, 0, Math.PI * 2);
  ctx.arc(2 * s + p.dir * 1.4 * s, -10 * s - bob, 1.1 * s, 0, Math.PI * 2);
  ctx.fill();
  // Lantern on a swinging arm.
  const swing = p.moving ? Math.sin(p.walkPhase) * 4 * s : Math.sin(now * 2) * 1.5 * s;
  const lx = p.dir * 14 * s;
  const ly = 2 * s - bob + swing * 0.4;
  ctx.strokeStyle = '#f2c99b';
  ctx.lineWidth = 3 * s;
  ctx.beginPath(); ctx.moveTo(p.dir * 7 * s, -2 * s - bob); ctx.lineTo(lx, ly - 5 * s); ctx.stroke();
  const halo = ctx.createRadialGradient(lx, ly, 1, lx, ly, 22 * s);
  halo.addColorStop(0, 'rgba(255,220,130,0.85)');
  halo.addColorStop(1, 'rgba(255,190,80,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(lx, ly, 22 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#3a2c1c';
  ctx.fillRect(lx - 4.5 * s, ly - 6 * s, 9 * s, 12 * s);
  ctx.fillStyle = '#ffd166';
  ctx.fillRect(lx - 3 * s, ly - 4 * s, 6 * s, 8 * s);
  ctx.restore();
}

function drawWarden(ctx, x, y, tile, w, now) {
  const s = tile / 30;
  const hover = Math.sin(w.phase) * 2.4 * s;
  ctx.save();
  ctx.translate(x, y + hover);
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(0, 14 * s - hover, 10 * s, 4 * s, 0, 0, Math.PI * 2); ctx.fill();
  // Tattered cloak.
  ctx.fillStyle = w.alert > 0 ? '#6b2a52' : '#45407a';
  ctx.beginPath();
  ctx.moveTo(-11 * s, 12 * s);
  for (let i = 0; i <= 4; i += 1) {
    ctx.lineTo((-11 + i * 5.5) * s, (12 + (i % 2 ? 3.5 : 0) + Math.sin(now * 7 + i) * 1.2) * s);
  }
  ctx.quadraticCurveTo(12 * s, -10 * s, 0, -15 * s);
  ctx.quadraticCurveTo(-12 * s, -10 * s, -11 * s, 12 * s);
  ctx.closePath(); ctx.fill();
  // Mask + eyes (red when it has your scent).
  ctx.fillStyle = '#e8e3d3';
  ctx.beginPath(); ctx.ellipse(0, -9 * s, 6.4 * s, 8 * s, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = w.alert > 0 ? '#ff2e4d' : '#7b7fd4';
  ctx.beginPath();
  ctx.arc(-2.6 * s, -10 * s, 1.7 * s, 0, Math.PI * 2);
  ctx.arc(2.6 * s, -10 * s, 1.7 * s, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8a8474';
  ctx.lineWidth = 1.6 * s;
  ctx.beginPath(); ctx.arc(0, -4.5 * s, 2.6 * s, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  if (w.alert > 0) {
    ctx.fillStyle = '#ff2e4d';
    ctx.font = '900 ' + 17 * s + 'px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('!', 0, -20 * s);
  }
  ctx.restore();
}

function drawGem(ctx, x, y, tile) {
  const s = tile / 30;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = 'rgba(123,241,168,0.25)';
  ctx.beginPath(); ctx.arc(0, 0, 11 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#2ec4b6';
  ctx.beginPath();
  ctx.moveTo(0, -9 * s); ctx.lineTo(6.5 * s, -2 * s); ctx.lineTo(0, 10 * s); ctx.lineTo(-6.5 * s, -2 * s);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#b8f7e8';
  ctx.beginPath();
  ctx.moveTo(0, -9 * s); ctx.lineTo(6.5 * s, -2 * s); ctx.lineTo(-6.5 * s, -2 * s);
  ctx.closePath(); ctx.fill();
  ctx.restore();
}

function drawKey(ctx, x, y, tile, accent) {
  const s = tile / 30;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.5);
  const halo = ctx.createRadialGradient(0, 0, 1, 0, 0, 20 * s);
  halo.addColorStop(0, 'rgba(255,209,102,0.75)');
  halo.addColorStop(1, 'rgba(255,209,102,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(0, 0, 20 * s, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 4 * s;
  ctx.beginPath(); ctx.arc(-7 * s, 0, 6 * s, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-1 * s, 0); ctx.lineTo(13 * s, 0); ctx.stroke();
  ctx.lineWidth = 3.4 * s;
  ctx.beginPath();
  ctx.moveTo(8 * s, 0); ctx.lineTo(8 * s, 6 * s);
  ctx.moveTo(13 * s, 0); ctx.lineTo(13 * s, 7.5 * s);
  ctx.stroke();
  ctx.restore();
}

function drawExit(ctx, x, y, tile, open, now, pal) {
  const s = tile / 30;
  const pulse = 1 + Math.sin(now * 3.2) * 0.08;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(pulse, pulse);
  const halo = ctx.createRadialGradient(0, 0, 2, 0, 0, 30 * s);
  halo.addColorStop(0, open ? 'rgba(255,240,170,0.95)' : 'rgba(160,160,190,0.4)');
  halo.addColorStop(1, 'rgba(255,240,170,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(0, 0, 30 * s, 0, Math.PI * 2); ctx.fill();
  // Gate arch.
  ctx.fillStyle = open ? '#fff3b0' : '#9aa3b2';
  ctx.fillRect(-13 * s, -16 * s, 5 * s, 30 * s);
  ctx.fillRect(8 * s, -16 * s, 5 * s, 30 * s);
  ctx.beginPath(); ctx.arc(0, -16 * s, 13 * s, Math.PI, 0); ctx.lineWidth = 5 * s;
  ctx.strokeStyle = open ? '#fff3b0' : '#9aa3b2';
  ctx.stroke();
  ctx.fillStyle = open ? 'rgba(255,248,200,0.92)' : 'rgba(70,76,96,0.9)';
  ctx.fillRect(-8 * s, -14 * s, 16 * s, 28 * s);
  if (!open) {
    ctx.font = '700 ' + 15 * s + 'px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('🔒', 0, 5 * s);
  } else {
    ctx.fillStyle = '#b8860b';
    ctx.font = '900 ' + 13 * s + 'px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText('EXIT', 0, 4 * s);
  }
  ctx.restore();
}

function drawPortal(ctx, x, y, tile, now, hue) {
  const s = tile / 30;
  const colors = ['#c77dff', '#4cc9f0'];
  ctx.save();
  ctx.translate(x, y);
  for (let i = 0; i < 3; i += 1) {
    ctx.strokeStyle = colors[hue % 2];
    ctx.globalAlpha = 0.85 - i * 0.24;
    ctx.lineWidth = 3 * s;
    ctx.beginPath();
    ctx.ellipse(0, 0, (12 - i * 3.4) * s, (15 - i * 4) * s, Math.sin(now * 2.4 + i) * 0.35, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}

function drawTrap(ctx, x, y, tile, sprung) {
  const s = tile / 30;
  ctx.save();
  ctx.translate(x, y);
  ctx.fillStyle = sprung ? '#5a4a42' : '#6e6259';
  ctx.fillRect(-12 * s, 6 * s, 24 * s, 5 * s);
  ctx.fillStyle = sprung ? '#c9c2b8' : '#e8e3d3';
  for (let i = 0; i < 4; i += 1) {
    const bx = (-10.5 + i * 7) * s;
    ctx.beginPath();
    ctx.moveTo(bx, 7 * s);
    ctx.lineTo(bx + 3 * s, (sprung ? -2 : -9) * s);
    ctx.lineTo(bx + 6 * s, 7 * s);
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}

// ---- Right panel: minimap that fills in + run counters + tools ----
function drawPanel(ctx, game) {
  const { level } = game;
  const pal = level.def.palette;
  const x0 = PANEL_X + 18;
  const w = VIEW_W - PANEL_X - 36;
  ctx.fillStyle = '#11161f';
  ctx.fillRect(PANEL_X, 0, VIEW_W - PANEL_X, VIEW_H);
  ctx.strokeStyle = 'rgba(255,209,102,0.35)';
  ctx.beginPath(); ctx.moveTo(PANEL_X + 0.5, 0); ctx.lineTo(PANEL_X + 0.5, VIEW_H); ctx.stroke();

  ctx.textAlign = 'left';
  ctx.fillStyle = '#e8e3d3';
  ctx.font = '700 19px ' + FONT;
  ctx.fillText('🗺  Lantern Map', x0, 36);
  ctx.textAlign = 'right';
  ctx.fillStyle = pal.accent;
  ctx.fillText(exploredPercent(game) + '% drawn', x0 + w, 36);

  drawMinimap(ctx, game, x0, 50, w, 252);

  // Counters: the run is timed and counted.
  let y = 336;
  const rows = [
    ['⏱  Time', formatTime(level.time) + '  / par ' + formatTime(level.def.par)],
    ['👣  Steps', String(level.steps)],
    ['💎  Gems', level.gemsGot + ' / ' + level.maze.gems.length],
    ['🗝  Sun Key', level.hasKey ? 'in your pocket — gate open!' : 'still hidden'],
    ['❤️  Hearts', '♥'.repeat(level.hearts) + '♡'.repeat(Math.max(0, 3 - level.hearts))],
    ['🧭  Compass', '✦'.repeat(level.compassLeft) + '·'.repeat(Math.max(0, level.def.compass - level.compassLeft)) + '  (Space)'],
    ['⭐  Score', String(game.totalScore + level.gemsGot * 150)],
  ];
  ctx.font = '600 17px ' + FONT;
  for (const [label, value] of rows) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#9fb0c3';
    ctx.fillText(label, x0, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#f4ecd8';
    ctx.fillText(value, x0 + w, y);
    y += 27;
  }

  // Dash stamina.
  y += 2;
  ctx.textAlign = 'left';
  ctx.fillStyle = '#9fb0c3';
  ctx.font = '600 15px ' + FONT;
  ctx.fillText('Dash stamina (Shift)', x0, y);
  ctx.fillStyle = '#232c3a';
  roundRect(ctx, x0, y + 8, w, 10, 5); ctx.fill();
  ctx.fillStyle = level.stamina > 0.25 ? '#7bf1a8' : '#ff8fab';
  if (level.stamina > 0.02) { roundRect(ctx, x0, y + 8, w * level.stamina, 10, 5); ctx.fill(); }
  y += 44;

  ctx.fillStyle = pal.accent;
  ctx.font = '700 16px ' + FONT;
  ctx.fillText('Objective', x0, y);
  ctx.fillStyle = '#d8d2c0';
  ctx.font = '500 15px ' + FONT;
  const objective = level.hasKey
    ? 'Reach the glowing EXIT gate before the wardens corner you.'
    : 'Find the Sun Key, pocket gems in dead ends, then escape.';
  wrapText(ctx, objective, x0, y + 22, w, 20);
  y += 78;

  ctx.fillStyle = '#7e8ca3';
  ctx.font = '500 14px ' + FONT;
  const help = [
    'WASD / arrows — walk      Shift — dash',
    'Space — compass pulse     C — chalk mark',
    'Click a corridor — walk there',
    'R — restart level',
  ];
  for (const line of help) { ctx.fillText(line, x0, y); y += 21; }
}

function drawMinimap(ctx, game, x0, y0, w, h) {
  const { level } = game;
  const pal = level.def.palette;
  const { cols, rows } = level.maze;
  const cell = Math.min(w / cols, h / rows);
  const ox = x0 + (w - cols * cell) / 2;
  const oy = y0 + (h - rows * cell) / 2;
  ctx.fillStyle = '#0a0f16';
  roundRect(ctx, x0 - 4, y0 - 4, w + 8, h + 8, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,209,102,0.25)';
  ctx.stroke();

  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      if (!level.explored[y][x]) continue;   // the map fills as you go
      ctx.fillStyle = shade(pal.floorAlt, 1.5);
      ctx.fillRect(ox + x * cell, oy + y * cell, cell, cell);
    }
  }
  // Walls of explored cells.
  ctx.strokeStyle = pal.wallTop;
  ctx.lineWidth = Math.max(1.4, cell * 0.16);
  ctx.beginPath();
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      if (!level.explored[y][x]) continue;
      const px = ox + x * cell; const py = oy + y * cell;
      if (level.maze.wallsV[y][x]) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
      if (level.maze.wallsV[y][x + 1]) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
      if (level.maze.wallsH[y][x]) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
      if (level.maze.wallsH[y + 1][x]) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
    }
  }
  ctx.stroke();

  const dot = (c, color, r = 0.3) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ox + (c.x + 0.5) * cell, oy + (c.y + 0.5) * cell, Math.max(2.4, cell * r), 0, Math.PI * 2);
    ctx.fill();
  };
  for (const gem of level.maze.gems) if (!gem.taken && level.explored[gem.y][gem.x]) dot(gem, '#2ec4b6', 0.2);
  if (!level.maze.key.taken && level.explored[level.maze.key.y][level.maze.key.x]) dot(level.maze.key, '#ffd166', 0.34);
  // The exit is always marked: a way out worth finding.
  const ex = level.maze.exit;
  ctx.fillStyle = level.hasKey ? '#fff3b0' : '#ffd166';
  ctx.font = '900 ' + Math.max(11, cell * 0.95) + 'px ' + FONT;
  ctx.textAlign = 'center';
  ctx.fillText('★', ox + (ex.x + 0.5) * cell, oy + (ex.y + 0.82) * cell);
  for (const wd of level.wardens) {
    const c = playerCell(wd);
    if (level.explored[c.y]?.[c.x]) dot(c, '#ff2e4d', 0.26);
  }
  const pc = playerCell(level.player);
  dot(pc, '#ffffff', 0.3);
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(ox + (pc.x + 0.5) * cell, oy + (pc.y + 0.5) * cell, Math.max(4, cell * 0.42), 0, Math.PI * 2);
  ctx.stroke();
}

function wrapText(ctx, text, x, y, maxW, lineH) {
  const words = text.split(' ');
  let line = '';
  for (const word of words) {
    const trial = line ? line + ' ' + word : word;
    if (ctx.measureText(trial).width > maxW && line) {
      ctx.fillText(line, x, y);
      line = word; y += lineH;
    } else line = trial;
  }
  if (line) ctx.fillText(line, x, y);
}

function overlay(ctx, game, title, lines, footer) {
  ctx.fillStyle = 'rgba(6,8,13,0.68)';
  ctx.fillRect(0, 0, PANEL_X, VIEW_H);
  const cx = PANEL_X / 2;
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd166';
  ctx.font = '900 54px ' + FONT;
  ctx.fillText(title, cx, 218);
  ctx.fillStyle = '#f4ecd8';
  ctx.font = '500 20px ' + FONT;
  lines.forEach((line, i) => ctx.fillText(line, cx, 272 + i * 32));
  ctx.fillStyle = '#7bf1a8';
  ctx.font = '700 21px ' + FONT;
  ctx.fillText(footer, cx, 272 + lines.length * 32 + 34);
}

function drawTitle(ctx, game) {
  ctx.fillStyle = 'rgba(6,8,13,0.62)';
  ctx.fillRect(0, 0, PANEL_X, VIEW_H);
  const cx = PANEL_X / 2;
  ctx.textAlign = 'center';
  ctx.font = '64px ' + FONT;
  ctx.fillText('🏮', cx, 150);
  ctx.fillStyle = '#ffd166';
  ctx.font = '900 72px ' + FONT;
  ctx.fillText('EMBERWICK', cx, 228);
  ctx.fillStyle = '#f4ecd8';
  ctx.font = '600 24px ' + FONT;
  ctx.fillText('The Lantern Maze Run', cx, 266);
  ctx.font = '500 18px ' + FONT;
  ctx.fillStyle = '#d8d2c0';
  const lines = [
    'Five living mazes. One Sun Key in each. Wardens in the dark.',
    'Your lantern draws the map as you walk — dead ends hide gems,',
    'spike traps steal seconds, and a wrong turn can cost a heart.',
  ];
  lines.forEach((l, i) => ctx.fillText(l, cx, 316 + i * 28));
  ctx.font = '600 17px ' + FONT;
  ctx.fillStyle = '#9fb0c3';
  ctx.fillText('WASD / arrows walk · Shift dash · Space compass · C chalk · click to walk', cx, 428);
  ctx.fillStyle = '#7bf1a8';
  ctx.font = '800 24px ' + FONT;
  ctx.fillText('Press ENTER or click to light the lantern', cx, 486);
  ctx.fillStyle = '#7e8ca3';
  ctx.font = '500 15px ' + FONT;
  ctx.fillText('Keys 1–5 jump straight to a level: ' + LEVELS.map((l) => l.name).join(' · '), cx, 528);
}

function drawLevelDone(ctx, game) {
  const { level } = game;
  const f = level.finished || { score: 0, stars: 1, timeBonus: 0 };
  overlay(ctx, game, 'Gate reached! 🎉', [
    level.def.name + ' cleared in ' + formatTime(level.time) + ' (par ' + formatTime(level.def.par) + ')',
    'Steps ' + level.steps + ' · Gems ' + level.gemsGot + '/' + level.maze.gems.length
      + ' · Map ' + exploredPercent(game) + '% drawn · Hearts ' + level.hearts,
    '⭐'.repeat(f.stars) + '☆'.repeat(3 - f.stars) + '   Level score ' + f.score + '   Total ' + game.totalScore,
  ], 'ENTER — next maze: ' + LEVELS[game.levelIndex + 1].name);
}

function drawGameOver(ctx, game) {
  overlay(ctx, game, 'The lantern goes out…', [
    'The wardens of ' + game.level.def.name + ' caught you three times.',
    'Time ' + formatTime(game.level.time) + ' · Steps ' + game.level.steps
      + ' · Map ' + exploredPercent(game) + '% drawn',
  ], 'ENTER — try this maze again');
}

function drawChampion(ctx, game) {
  overlay(ctx, game, '🏆 Lantern Champion!', [
    'All five Emberwick mazes escaped.',
    'Total time ' + formatTime(game.totalTime) + ' · Gems ' + game.totalGems
      + ' · Final score ' + game.totalScore,
  ], 'ENTER — back to the title');
}
