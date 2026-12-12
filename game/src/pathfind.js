// pathfind.js — BFS routes over maze cells: click-to-walk, warden brains,
// and the compass pulse that briefly lights the way to the Sun Key / exit.
import { openNeighbours } from './maze.js';

export function findCellPath(maze, sx, sy, tx, ty) {
  if (sx === tx && sy === ty) return [{ x: sx, y: sy }];
  const prev = new Map();
  const seen = new Set([sx + ',' + sy]);
  const queue = [[sx, sy]];
  for (let i = 0; i < queue.length; i += 1) {
    const [x, y] = queue[i];
    for (const [nx, ny] of openNeighbours(maze, x, y)) {
      const k = nx + ',' + ny;
      if (seen.has(k)) continue;
      seen.add(k); prev.set(k, [x, y]);
      if (nx === tx && ny === ty) {
        const path = [{ x: tx, y: ty }];
        let cur = [tx, ty];
        while (!(cur[0] === sx && cur[1] === sy)) {
          cur = prev.get(cur[0] + ',' + cur[1]);
          path.unshift({ x: cur[0], y: cur[1] });
        }
        return path;
      }
      queue.push([nx, ny]);
    }
  }
  return null;
}
