import { Cubie, FaceKey, STICKER_COLORS, rotateVecCW } from './cubeEngine';

export interface CrossOrientation {
  name: string;
  rotHint: string;
  map: Record<FaceKey, FaceKey>;
}

export interface CrossSolution {
  ori: CrossOrientation;
  moves: string[];
  score: number;
  bCount: number;
}

const SOLVER_FACES: FaceKey[] = ['U', 'D', 'L', 'R', 'F', 'B'];
const SOLVER_MODS = ['', "'", '2'] as const;

interface SolverMove {
  face: FaceKey;
  faceIdx: number;
  axis: number;
  turns: 1 | 2 | 3;
  label: string;
}

const SOLVER_MOVES: SolverMove[] = [];
for (let fi = 0; fi < SOLVER_FACES.length; fi++) {
  for (let mi = 0; mi < 3; mi++) {
    SOLVER_MOVES.push({
      face: SOLVER_FACES[fi],
      faceIdx: fi,
      axis: fi >> 1,
      turns: mi === 2 ? 2 : mi === 1 ? 3 : 1,
      label: SOLVER_FACES[fi] + SOLVER_MODS[mi],
    });
  }
}

interface EdgeState {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
}

const EDGE_STATES: EdgeState[] = [];
const EDGE_STATE_MAP = new Map<string, number>();

for (let x = -1; x <= 1; x++) {
  for (let y = -1; y <= 1; y++) {
    for (let z = -1; z <= 1; z++) {
      if (Math.abs(x) + Math.abs(y) + Math.abs(z) !== 2) continue;
      const normals: [number, number, number][] = [];
      if (x !== 0) normals.push([x, 0, 0]);
      if (y !== 0) normals.push([0, y, 0]);
      if (z !== 0) normals.push([0, 0, z]);
      for (let k = 0; k < normals.length; k++) {
        const [nx, ny, nz] = normals[k];
        const idx = EDGE_STATES.length;
        EDGE_STATES.push({ x, y, z, nx, ny, nz });
        EDGE_STATE_MAP.set(`${x},${y},${z}|${nx},${ny},${nz}`, idx);
      }
    }
  }
}

function edgeKey(
  x: number,
  y: number,
  z: number,
  nx: number,
  ny: number,
  nz: number
): number {
  return EDGE_STATE_MAP.get(`${x},${y},${z}|${nx},${ny},${nz}`) ?? -1;
}

const EDGE_MOVE: Int8Array[] = Array.from({ length: 24 }, () => new Int8Array(18));
for (let s = 0; s < 24; s++) {
  const st = EDGE_STATES[s];
  for (let m = 0; m < 18; m++) {
    const mv = SOLVER_MOVES[m];
    let { x, y, z, nx, ny, nz } = st;
    const match =
      (mv.face === 'R' && x === 1) ||
      (mv.face === 'L' && x === -1) ||
      (mv.face === 'U' && y === 1) ||
      (mv.face === 'D' && y === -1) ||
      (mv.face === 'F' && z === 1) ||
      (mv.face === 'B' && z === -1);
    if (match) {
      for (let t = 0; t < mv.turns; t++) {
        [x, y, z] = rotateVecCW(mv.face, x, y, z);
        [nx, ny, nz] = rotateVecCW(mv.face, nx, ny, nz);
      }
    }
    EDGE_MOVE[s][m] = edgeKey(x, y, z, nx, ny, nz);
  }
}

const CROSS_GOALS = [
  edgeKey(0, -1, 1, 0, -1, 0),
  edgeKey(1, -1, 0, 0, -1, 0),
  edgeKey(0, -1, -1, 0, -1, 0),
  edgeKey(-1, -1, 0, 0, -1, 0),
];

function buildPairDist(gA: number, gB: number): Int8Array {
  const dist = new Int8Array(24 * 24).fill(-1);
  const queue = new Int16Array(24 * 24);
  let head = 0;
  let tail = 0;
  const start = gA * 24 + gB;
  dist[start] = 0;
  queue[tail++] = start;

  while (head < tail) {
    const cur = queue[head++];
    const d = dist[cur];
    const a = (cur / 24) | 0;
    const b = cur % 24;
    for (let m = 0; m < 18; m++) {
      const na = EDGE_MOVE[a][m];
      const nb = EDGE_MOVE[b][m];
      const nxt = na * 24 + nb;
      if (dist[nxt] === -1) {
        dist[nxt] = d + 1;
        queue[tail++] = nxt;
      }
    }
  }
  return dist;
}

const DIST_PAIR_A = buildPairDist(CROSS_GOALS[0], CROSS_GOALS[1]);
const DIST_PAIR_B = buildPairDist(CROSS_GOALS[2], CROSS_GOALS[3]);

function getZ2WhiteCrossStates(cubies: Cubie[]): [number, number, number, number] {
  const states: [number, number, number, number] = [-1, -1, -1, -1];
  const colorToSlot = new Map<string, number>([
    [STICKER_COLORS.F, 0],
    [STICKER_COLORS.L, 1],
    [STICKER_COLORS.B, 2],
    [STICKER_COLORS.R, 3],
  ]);

  for (let i = 0; i < cubies.length; i++) {
    const c = cubies[i];
    if (c.stickers.length !== 2) continue;
    let whiteSt = null;
    let otherSt = null;
    for (let j = 0; j < 2; j++) {
      if (c.stickers[j].color === STICKER_COLORS.U) whiteSt = c.stickers[j];
      else otherSt = c.stickers[j];
    }
    if (!whiteSt || !otherSt) continue;
    const slot = colorToSlot.get(otherSt.color);
    if (slot === undefined) continue;
    states[slot] = edgeKey(-c.x, -c.y, c.z, -whiteSt.nx, -whiteSt.ny, whiteSt.nz);
  }
  return states;
}

export const CROSS_ORIENTATIONS: CrossOrientation[] = [
  {
    name: '白底綠前',
    rotHint: '翻轉 z2',
    map: { U: 'U', D: 'D', F: 'F', R: 'R', B: 'B', L: 'L' },
  },
  {
    name: '白底橘前',
    rotHint: '翻轉 z2 y',
    map: { U: 'U', D: 'D', R: 'F', B: 'R', L: 'B', F: 'L' },
  },
  {
    name: '白底藍前',
    rotHint: '翻轉 z2 y2',
    map: { U: 'U', D: 'D', B: 'F', L: 'R', F: 'B', R: 'L' },
  },
  {
    name: '白底紅前',
    rotHint: "翻轉 z2 y'",
    map: { U: 'U', D: 'D', L: 'F', F: 'R', R: 'B', B: 'L' },
  },
];

function pickBestErgonomicOrientation(rawMoves: string[]): CrossSolution {
  let best: CrossSolution | null = null;
  for (let oi = 0; oi < CROSS_ORIENTATIONS.length; oi++) {
    const ori = CROSS_ORIENTATIONS[oi];
    let bCount = 0;
    let lCount = 0;
    const mapped = rawMoves.map((tok) => {
      const face = tok[0] as FaceKey;
      const newFace = ori.map[face];
      if (newFace === 'B') bCount++;
      else if (newFace === 'L') lCount++;
      return newFace + tok.slice(1);
    });
    const score = bCount * 1000 + lCount * 10 + oi;
    if (!best || score < best.score) {
      best = { score, bCount, ori, moves: mapped };
    }
  }
  return best!;
}

export function solveWhiteCross(cubies: Cubie[]): CrossSolution | null {
  const [s0, s1, s2, s3] = getZ2WhiteCrossStates(cubies);
  if (s0 < 0 || s1 < 0 || s2 < 0 || s3 < 0) return null;

  const [g0, g1, g2, g3] = CROSS_GOALS;
  if (s0 === g0 && s1 === g1 && s2 === g2 && s3 === g3) {
    return { ori: CROSS_ORIENTATIONS[0], moves: [], score: 0, bCount: 0 };
  }

  const path: string[] = [];
  let bestOverall: CrossSolution | null = null;
  let foundCount = 0;

  function dfs(
    e0: number,
    e1: number,
    e2: number,
    e3: number,
    g: number,
    bound: number,
    lastFace: number,
    lastAxis: number
  ) {
    if (foundCount >= 32) return;
    if (bestOverall && bestOverall.score < 10) return;

    const h = Math.max(DIST_PAIR_A[e0 * 24 + e1], DIST_PAIR_B[e2 * 24 + e3]);
    if (g + h > bound) return;
    if (e0 === g0 && e1 === g1 && e2 === g2 && e3 === g3) {
      foundCount++;
      const candidate = pickBestErgonomicOrientation(path);
      if (!bestOverall || candidate.score < bestOverall.score) {
        bestOverall = candidate;
      }
      return;
    }

    for (let m = 0; m < 18; m++) {
      const mv = SOLVER_MOVES[m];
      if (mv.faceIdx === lastFace) continue;
      if (mv.axis === lastAxis && mv.faceIdx < lastFace) continue;

      const ne0 = EDGE_MOVE[e0][m];
      const ne1 = EDGE_MOVE[e1][m];
      const ne2 = EDGE_MOVE[e2][m];
      const ne3 = EDGE_MOVE[e3][m];

      path.push(mv.label);
      dfs(ne0, ne1, ne2, ne3, g + 1, bound, mv.faceIdx, mv.axis);
      path.pop();
      if (foundCount >= 32 || (bestOverall && bestOverall.score < 10)) return;
    }
  }

  let bound = Math.max(DIST_PAIR_A[s0 * 24 + s1], DIST_PAIR_B[s2 * 24 + s3]);
  while (bound <= 8) {
    dfs(s0, s1, s2, s3, 0, bound, -1, -1);
    if (bestOverall) return bestOverall;
    bound++;
  }
  return null;
}
