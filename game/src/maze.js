// maze.js — procedural maze generation: recursive backtracker, braided loops,
// then far-apart placement of the Sun Key, exit gate, gems, traps and portals.
import { makeRng, shuffle } from './random.js';

// A maze is cols x rows cells. wallsV[y][x] is the wall left of cell (x,y)
// (x in 0..cols); wallsH[y][x] is the wall above cell (x,y) (y in 0..rows).
export function generateMaze(level, seed) {
  const rng = makeRng(seed);
  const { cols, rows } = level;
  const wallsV = Array.from({ length: rows }, () => Array(cols + 1).fill(true));
  const wallsH = Array.from({ length: rows + 1 }, () => Array(cols).fill(true));
  const visited = Array.from({ length: rows }, () => Array(cols).fill(false));

  // Recursive backtracker: carve a perfect maze.
  const stack = [[0, rows - 1]];
  visited[rows - 1][0] = true;
  while (stack.length) {
    const [x, y] = stack[stack.length - 1];
    const options = [];
    if (x > 0 && !visited[y][x - 1]) options.push([-1, 0]);
    if (x < cols - 1 && !visited[y][x + 1]) options.push([1, 0]);
    if (y > 0 && !visited[y - 1][x]) options.push([0, -1]);
    if (y < rows - 1 && !visited[y + 1][x]) options.push([0, 1]);
    if (!options.length) { stack.pop(); continue; }
    const [dx, dy] = options[Math.floor(rng() * options.length)];
    if (dx === 1) wallsV[y][x + 1] = false;
    if (dx === -1) wallsV[y][x] = false;
    if (dy === 1) wallsH[y + 1][x] = false;
    if (dy === -1) wallsH[y][x] = false;
    visited[y + dy][x + dx] = true;
    stack.push([x + dx, y + dy]);
  }

  // Braid: knock out ~14% of remaining inner walls so routes loop and
  // wardens can be dodged instead of every corridor being a dead trap.
  for (let y = 0; y < rows; y += 1) {
    for (let x = 1; x < cols; x += 1) if (wallsV[y][x] && rng() < 0.14) wallsV[y][x] = false;
  }
  for (let y = 1; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) if (wallsH[y][x] && rng() < 0.14) wallsH[y][x] = false;
  }

  const maze = { cols, rows, wallsV, wallsH, rng };
  placeFeatures(maze, level);
  return maze;
}

// Neighbour cells reachable from (x,y) through open walls.
export function openNeighbours(maze, x, y) {
  const out = [];
  if (!maze.wallsV[y][x]) out.push([x - 1, y]);
  if (!maze.wallsV[y][x + 1]) out.push([x + 1, y]);
  if (!maze.wallsH[y][x]) out.push([x, y - 1]);
  if (!maze.wallsH[y + 1][x]) out.push([x, y + 1]);
  return out;
}

// BFS distances (in cells) from a start cell; -1 where unreachable.
export function cellDistances(maze, sx, sy) {
  const dist = Array.from({ length: maze.rows }, () => Array(maze.cols).fill(-1));
  const queue = [[sx, sy]];
  dist[sy][sx] = 0;
  for (let i = 0; i < queue.length; i += 1) {
    const [x, y] = queue[i];
    for (const [nx, ny] of openNeighbours(maze, x, y)) {
      if (dist[ny][nx] === -1) { dist[ny][nx] = dist[y][x] + 1; queue.push([nx, ny]); }
    }
  }
  return dist;
}

function placeFeatures(maze, level) {
  const { cols, rows, rng } = maze;
  const start = { x: 0, y: rows - 1 };
  const fromStart = cellDistances(maze, start.x, start.y);

  // Exit: the farthest cell from the start. Sun Key: far from both.
  let exit = start; let best = -1;
  for (let y = 0; y < rows; y += 1) for (let x = 0; x < cols; x += 1) {
    if (fromStart[y][x] > best) { best = fromStart[y][x]; exit = { x, y }; }
  }
  const fromExit = cellDistances(maze, exit.x, exit.y);
  let key = start; best = -1;
  for (let y = 0; y < rows; y += 1) for (let x = 0; x < cols; x += 1) {
    const score = Math.min(fromStart[y][x], fromExit[y][x]) + fromStart[y][x] * 0.35;
    if (score > best && !(x === exit.x && y === exit.y)) { best = score; key = { x, y }; }
  }

  const taken = new Set([start.x + ',' + start.y, exit.x + ',' + exit.y, key.x + ',' + key.y]);
  const freeCells = [];
  for (let y = 0; y < rows; y += 1) for (let x = 0; x < cols; x += 1) {
    if (!taken.has(x + ',' + y) && fromStart[y][x] > 2) freeCells.push({ x, y, d: fromStart[y][x] });
  }
  shuffle(rng, freeCells);
  // Gems favour dead ends and far corners: exploration should pay.
  const deadEnds = freeCells.filter((c) => openNeighbours(maze, c.x, c.y).length === 1);
  const gemPool = [...deadEnds, ...freeCells.filter((c) => !deadEnds.includes(c))];
  const gems = [];
  for (const c of gemPool) {
    if (gems.length >= level.gems) break;
    if (taken.has(c.x + ',' + c.y)) continue;
    taken.add(c.x + ',' + c.y); gems.push({ x: c.x, y: c.y, taken: false });
  }
  const traps = [];
  for (const c of freeCells) {
    if (traps.length >= level.traps) break;
    if (taken.has(c.x + ',' + c.y) || openNeighbours(maze, c.x, c.y).length < 2) continue;
    taken.add(c.x + ',' + c.y); traps.push({ x: c.x, y: c.y, armed: true, cool: 0 });
  }
  const portals = [];
  const far = freeCells.filter((c) => !taken.has(c.x + ',' + c.y)).sort((a, b) => b.d - a.d);
  for (let i = 0; i < level.portals && far.length > 4; i += 1) {
    const a = far.shift();
    const b = far.pop();
    if (!a || !b) break;
    taken.add(a.x + ',' + a.y); taken.add(b.x + ',' + b.y);
    portals.push({ a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y }, hue: i });
  }
  // Wardens start far from the player, spread across the maze.
  const wardenStarts = [];
  const spread = freeCells.filter((c) => c.d > (cols + rows) * 0.45);
  for (const c of spread) {
    if (wardenStarts.length >= level.wardens) break;
    if (wardenStarts.some((w) => Math.abs(w.x - c.x) + Math.abs(w.y - c.y) < 5)) continue;
    wardenStarts.push({ x: c.x, y: c.y });
  }
  while (wardenStarts.length < level.wardens && spread.length) wardenStarts.push(spread.pop());

  Object.assign(maze, { start, exit, key: { ...key, taken: false }, gems, traps, portals, wardenStarts, solutionLength: fromStart[exit.y][exit.x] });
}

// Tile-grid view: (2*cols+1) x (2*rows+1); true = solid wall tile.
// Cell (x,y) centre is tile (2x+1, 2y+1).
export function buildTileGrid(maze) {
  const tw = maze.cols * 2 + 1;
  const th = maze.rows * 2 + 1;
  const grid = Array.from({ length: th }, () => Array(tw).fill(true));
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      grid[2 * y + 1][2 * x + 1] = false;
      if (!maze.wallsV[y][x + 1]) grid[2 * y + 1][2 * x + 2] = false;
      if (!maze.wallsH[y + 1][x]) grid[2 * y + 2][2 * x + 1] = false;
    }
  }
  return { grid, tw, th };
}

export const cellToTile = (c) => ({ x: c.x * 2 + 1.5, y: c.y * 2 + 1.5 });
