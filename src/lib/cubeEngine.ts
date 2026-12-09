export type FaceKey = 'U' | 'D' | 'F' | 'B' | 'R' | 'L';

// GAN Air SM Black-Base WCA Colors (half-bright signature shades)
export const STICKER_COLORS: Record<FaceKey, string> = {
  U: '#F8FAFC',
  D: '#FFE600',
  F: '#00B84D',
  B: '#0047BA',
  R: '#D4001A',
  L: '#FF6A00',
};

export const PLASTIC_COLOR = '#161618';
export const PLASTIC_EDGE = '#0B0B0D';

export interface Sticker {
  nx: number;
  ny: number;
  nz: number;
  color: string;
}

export interface Cubie {
  x: number;
  y: number;
  z: number;
  stickers: Sticker[];
}

export interface ParsedMove {
  token: string;
  face: string;
  turns: 1 | 2 | 3;
}

export type ScrambleParseResult =
  | { ok: true; moves: ParsedMove[] }
  | { ok: false; error: string };

export const DEFAULT_SCRAMBLE =
  "R2 D' F2 U L2 B2 U' F2 D' R' U2 B L' D R' F2 U' B2 L";

export function createSolvedCube(): Cubie[] {
  const list: Cubie[] = [];
  for (let x = -1; x <= 1; x++) {
    for (let y = -1; y <= 1; y++) {
      for (let z = -1; z <= 1; z++) {
        if (x === 0 && y === 0 && z === 0) continue;
        const stickers: Sticker[] = [];
        if (y === 1) stickers.push({ nx: 0, ny: 1, nz: 0, color: STICKER_COLORS.U });
        if (y === -1) stickers.push({ nx: 0, ny: -1, nz: 0, color: STICKER_COLORS.D });
        if (z === 1) stickers.push({ nx: 0, ny: 0, nz: 1, color: STICKER_COLORS.F });
        if (z === -1) stickers.push({ nx: 0, ny: 0, nz: -1, color: STICKER_COLORS.B });
        if (x === 1) stickers.push({ nx: 1, ny: 0, nz: 0, color: STICKER_COLORS.R });
        if (x === -1) stickers.push({ nx: -1, ny: 0, nz: 0, color: STICKER_COLORS.L });
        list.push({ x, y, z, stickers });
      }
    }
  }
  return list;
}

export function rotateVecCW(
  face: FaceKey,
  x: number,
  y: number,
  z: number
): [number, number, number] {
  switch (face) {
    case 'R':
      return [x, z, -y];
    case 'L':
      return [x, -z, y];
    case 'U':
      return [-z, y, x];
    case 'D':
      return [z, y, -x];
    case 'F':
      return [y, -x, z];
    case 'B':
      return [-y, x, z];
  }
}

const ROT_FACE_MAP: Record<string, FaceKey> = {
  R: 'R',
  Rw: 'R',
  r: 'R',
  x: 'R',
  L: 'L',
  Lw: 'L',
  l: 'L',
  M: 'L',
  U: 'U',
  Uw: 'U',
  u: 'U',
  y: 'U',
  D: 'D',
  Dw: 'D',
  d: 'D',
  E: 'D',
  F: 'F',
  Fw: 'F',
  f: 'F',
  S: 'F',
  z: 'F',
  B: 'B',
  Bw: 'B',
  b: 'B',
};

function matchesMoveLayer(moveBase: string, c: Cubie): boolean {
  switch (moveBase) {
    case 'R':
      return c.x === 1;
    case 'Rw':
    case 'r':
      return c.x >= 0;
    case 'L':
      return c.x === -1;
    case 'Lw':
    case 'l':
      return c.x <= 0;
    case 'U':
      return c.y === 1;
    case 'Uw':
    case 'u':
      return c.y >= 0;
    case 'D':
      return c.y === -1;
    case 'Dw':
    case 'd':
      return c.y <= 0;
    case 'F':
      return c.z === 1;
    case 'Fw':
    case 'f':
      return c.z >= 0;
    case 'B':
      return c.z === -1;
    case 'Bw':
    case 'b':
      return c.z <= 0;
    case 'M':
      return c.x === 0;
    case 'E':
      return c.y === 0;
    case 'S':
      return c.z === 0;
    case 'x':
    case 'y':
    case 'z':
      return true;
    default:
      return false;
  }
}

function applyQuarterTurn(cubies: Cubie[], moveBase: string): void {
  const rotFace = ROT_FACE_MAP[moveBase];
  if (!rotFace) return;

  for (let i = 0; i < cubies.length; i++) {
    const c = cubies[i];
    if (!matchesMoveLayer(moveBase, c)) continue;

    const [nx, ny, nz] = rotateVecCW(rotFace, c.x, c.y, c.z);
    c.x = nx;
    c.y = ny;
    c.z = nz;

    for (let j = 0; j < c.stickers.length; j++) {
      const s = c.stickers[j];
      const [snx, sny, snz] = rotateVecCW(rotFace, s.nx, s.ny, s.nz);
      s.nx = snx;
      s.ny = sny;
      s.nz = snz;
    }
  }
}

export function parseScramble(raw: string): ScrambleParseResult {
  const cleaned = raw
    .replace(/[’‘`′＇]/g, "'")
    .replace(/²/g, '2')
    .replace(/[(),[\]]/g, ' ')
    .trim();

  if (!cleaned) return { ok: true, moves: [] };

  const tokens = cleaned.split(/\s+/);
  const moves: ParsedMove[] = [];
  const validRe = /^([UDLRFB]w?|[udlrfbMESxyz])(['2]?)$/;

  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    const m = tok.match(validRe);
    if (!m) {
      return {
        ok: false,
        error: `無法辨識符號「${tok}」，請使用標準 WCA 符號（如 R U R' U' F2）`,
      };
    }
    const face = m[1];
    const mod = m[2];
    const turns: 1 | 2 | 3 = mod === '2' ? 2 : mod === "'" ? 3 : 1;
    moves.push({ token: tok, face, turns });
  }

  return { ok: true, moves };
}

export function applyScramble(moves: ParsedMove[]): Cubie[] {
  const cubies = createSolvedCube();
  for (let i = 0; i < moves.length; i++) {
    const m = moves[i];
    for (let t = 0; t < m.turns; t++) {
      applyQuarterTurn(cubies, m.face);
    }
  }
  return cubies;
}

export function generateRandomScramble(length = 20): string {
  const faces: FaceKey[] = ['U', 'D', 'L', 'R', 'F', 'B'];
  const mods = ['', "'", '2'];
  const axisOf: Record<FaceKey, number> = { U: 0, D: 0, L: 1, R: 1, F: 2, B: 2 };
  const result: string[] = [];
  let lastFace: FaceKey | '' = '';
  let secondLastFace: FaceKey | '' = '';

  while (result.length < length) {
    const f = faces[Math.floor(Math.random() * faces.length)];
    if (f === lastFace) continue;
    if (secondLastFace && axisOf[f] === axisOf[lastFace as FaceKey] && f === secondLastFace) {
      continue;
    }
    const mod = mods[Math.floor(Math.random() * mods.length)];
    result.push(f + mod);
    secondLastFace = lastFace;
    lastFace = f;
  }

  return result.join(' ');
}
