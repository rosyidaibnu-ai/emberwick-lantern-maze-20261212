// playtest.mjs — headless checks: every level/seed maze is solvable, the key
// and exit are reachable, features are placed, and wardens exist.
import { LEVELS } from './game/src/config.js';
import { generateMaze, cellDistances } from './game/src/maze.js';
import { findCellPath } from './game/src/pathfind.js';

let pass = 0; let fail = 0;
const check = (name, ok) => { if (ok) { pass += 1; } else { fail += 1; console.log('FAIL', name); } };

for (let li = 0; li < LEVELS.length; li += 1) {
  for (const seed of [1, 42, 20261212, 987654]) {
    const def = LEVELS[li];
    const maze = generateMaze(def, seed + li * 7919);
    const dist = cellDistances(maze, maze.start.x, maze.start.y);
    const allReachable = dist.flat().every((d) => d >= 0);
    check(`L${li + 1} seed${seed} all cells reachable`, allReachable);
    check(`L${li + 1} seed${seed} key reachable`, dist[maze.key.y][maze.key.x] > 4);
    check(`L${li + 1} seed${seed} exit is a real run`, maze.solutionLength >= def.cols);
    check(`L${li + 1} seed${seed} key path exists`,
      Boolean(findCellPath(maze, maze.start.x, maze.start.y, maze.key.x, maze.key.y)));
    check(`L${li + 1} seed${seed} exit path exists`,
      Boolean(findCellPath(maze, maze.key.x, maze.key.y, maze.exit.x, maze.exit.y)));
    check(`L${li + 1} seed${seed} gems placed`, maze.gems.length === def.gems);
    check(`L${li + 1} seed${seed} wardens placed`, maze.wardenStarts.length === def.wardens);
    check(`L${li + 1} seed${seed} portals placed`, maze.portals.length === def.portals);
    check(`L${li + 1} seed${seed} traps placed`, maze.traps.length === def.traps);
    check(`L${li + 1} seed${seed} key != exit`,
      !(maze.key.x === maze.exit.x && maze.key.y === maze.exit.y));
  }
}
console.log(`playtest: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
