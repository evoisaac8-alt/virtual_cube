import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Move, RotateCcw } from 'lucide-react';
import { Cubie, PLASTIC_COLOR, PLASTIC_EDGE } from '../lib/cubeEngine';

type Mat3 = [
  number, number, number,
  number, number, number,
  number, number, number
];

function matMul(a: Mat3, b: Mat3): Mat3 {
  const out = [0, 0, 0, 0, 0, 0, 0, 0, 0] as Mat3;
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      out[r * 3 + c] =
        a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
    }
  }
  return out;
}

function rotX(rad: number): Mat3 {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return [1, 0, 0, 0, c, -s, 0, s, c];
}

function rotY(rad: number): Mat3 {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  return [c, 0, s, 0, 1, 0, -s, 0, c];
}

function transformVec(m: Mat3, x: number, y: number, z: number): [number, number, number] {
  return [
    m[0] * x + m[1] * y + m[2] * z,
    m[3] * x + m[4] * y + m[5] * z,
    m[6] * x + m[7] * y + m[8] * z,
  ];
}

function getDefaultRotation(): Mat3 {
  return matMul(rotX(0.48), rotY(-0.62));
}

function shadeHex(hex: string, factor: number): string {
  const num = parseInt(hex.slice(1), 16);
  let r = Math.round(((num >> 16) & 255) * factor);
  let g = Math.round(((num >> 8) & 255) * factor);
  let b = Math.round((num & 255) * factor);
  r = Math.max(0, Math.min(255, r));
  g = Math.max(0, Math.min(255, g));
  b = Math.max(0, Math.min(255, b));
  return `rgb(${r},${g},${b})`;
}

interface FaceDef {
  nx: number;
  ny: number;
  nz: number;
  u: [number, number, number];
  v: [number, number, number];
}

const FACE_DEFS: FaceDef[] = [
  { nx: 1, ny: 0, nz: 0, u: [0, 0, -1], v: [0, 1, 0] },
  { nx: -1, ny: 0, nz: 0, u: [0, 0, 1], v: [0, 1, 0] },
  { nx: 0, ny: 1, nz: 0, u: [1, 0, 0], v: [0, 0, -1] },
  { nx: 0, ny: -1, nz: 0, u: [1, 0, 0], v: [0, 0, 1] },
  { nx: 0, ny: 0, nz: 1, u: [1, 0, 0], v: [0, 1, 0] },
  { nx: 0, ny: 0, nz: -1, u: [-1, 0, 0], v: [0, 1, 0] },
];

function drawRoundedQuad(
  ctx: CanvasRenderingContext2D,
  pts: [number, number, number][],
  fillStyle: string,
  strokeStyle: string | null,
  lineWidth: number,
  cornerRatio = 0.2
) {
  ctx.beginPath();
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];
    const p1x = curr[0] + (prev[0] - curr[0]) * cornerRatio;
    const p1y = curr[1] + (prev[1] - curr[1]) * cornerRatio;
    const p2x = curr[0] + (next[0] - curr[0]) * cornerRatio;
    const p2y = curr[1] + (next[1] - curr[1]) * cornerRatio;
    if (i === 0) {
      ctx.moveTo(p1x, p1y);
    } else {
      ctx.lineTo(p1x, p1y);
    }
    ctx.quadraticCurveTo(curr[0], curr[1], p2x, p2y);
  }
  ctx.closePath();
  ctx.fillStyle = fillStyle;
  ctx.fill();
  if (strokeStyle) {
    ctx.strokeStyle = strokeStyle;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

interface CubeStageProps {
  cubies: Cubie[];
}

export const CubeStage: React.FC<CubeStageProps> = ({ cubies }) => {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cubiesRef = useRef<Cubie[]>(cubies);
  const camRotRef = useRef<Mat3>(getDefaultRotation());
  const camZoomRef = useRef<number>(1.0);
  const velXRef = useRef<number>(0);
  const velYRef = useRef<number>(0);
  const isDraggingRef = useRef<boolean>(false);
  const lastPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchDistRef = useRef<number | null>(null);
  const [isGrabbing, setIsGrabbing] = useState(false);

  cubiesRef.current = cubies;

  const resizeCanvas = useCallback((): boolean => {
    const canvas = canvasRef.current;
    const stage = stageRef.current;
    if (!canvas || !stage) return false;
    const rect = stage.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    const targetW = Math.max(1, Math.floor(rect.width * dpr));
    const targetH = Math.max(1, Math.floor(rect.height * dpr));
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
      return true;
    }
    return false;
  }, []);

  const renderCube = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    resizeCanvas();
    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    const minDim = Math.min(w, h);
    const camDist = 19.0;
    const focal = minDim * 2.85 * camZoomRef.current;
    const cx = w * 0.5;
    const cy = h * 0.5 + minDim * 0.04;
    const cubieHalf = 0.49;
    const stickerHalf = 0.39;
    const camRot = camRotRef.current;

    const project = (wx: number, wy: number, wz: number): [number, number, number] => {
      const [rx, ry, rz] = transformVec(camRot, wx, wy, wz);
      const z = camDist - rz;
      const scale = focal / z;
      return [cx + rx * scale, cy - ry * scale, z];
    };

    const sorted = cubiesRef.current
      .map((c) => {
        const [rx, ry, rz] = transformVec(camRot, c.x, c.y, c.z);
        const dz = camDist - rz;
        const distSq = rx * rx + ry * ry + dz * dz;
        return { c, distSq };
      })
      .sort((a, b) => b.distSq - a.distSq);

    const cornerOffsets: [number, number][] = [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ];

    for (let i = 0; i < sorted.length; i++) {
      const cubie = sorted[i].c;
      const isCenter = Math.abs(cubie.x) + Math.abs(cubie.y) + Math.abs(cubie.z) === 1;

      for (let f = 0; f < FACE_DEFS.length; f++) {
        const fd = FACE_DEFS[f];
        const fcx = cubie.x + fd.nx * cubieHalf;
        const fcy = cubie.y + fd.ny * cubieHalf;
        const fcz = cubie.z + fd.nz * cubieHalf;

        const [rcx, rcy, rcz] = transformVec(camRot, fcx, fcy, fcz);
        const [rnx, rny, rnz] = transformVec(camRot, fd.nx, fd.ny, fd.nz);

        const dot = rcx * rnx + rcy * rny + (rcz - camDist) * rnz;
        if (dot >= 0) continue;

        const corners = cornerOffsets.map(([su, sv]) => {
          const px = fcx + (fd.u[0] * su + fd.v[0] * sv) * cubieHalf;
          const py = fcy + (fd.u[1] * su + fd.v[1] * sv) * cubieHalf;
          const pz = fcz + (fd.u[2] * su + fd.v[2] * sv) * cubieHalf;
          return project(px, py, pz);
        });

        drawRoundedQuad(
          ctx,
          corners,
          PLASTIC_COLOR,
          PLASTIC_EDGE,
          Math.max(1, minDim * 0.002),
          0.1
        );

        let stickerColor: string | null = null;
        for (let s = 0; s < cubie.stickers.length; s++) {
          const st = cubie.stickers[s];
          if (st.nx === fd.nx && st.ny === fd.ny && st.nz === fd.nz) {
            stickerColor = st.color;
            break;
          }
        }

        if (stickerColor) {
          const sCorners = cornerOffsets.map(([su, sv]) => {
            const px = fcx + fd.nx * 0.004 + (fd.u[0] * su + fd.v[0] * sv) * stickerHalf;
            const py = fcy + fd.ny * 0.004 + (fd.u[1] * su + fd.v[1] * sv) * stickerHalf;
            const pz = fcz + fd.nz * 0.004 + (fd.u[2] * su + fd.v[2] * sv) * stickerHalf;
            return project(px, py, pz);
          });

          const light = Math.max(0.78, Math.min(1.04, 0.85 + rnz * 0.13 + rny * 0.07));
          const shaded = shadeHex(stickerColor, light);
          const stickerRound = isCenter ? 0.3 : 0.22;
          drawRoundedQuad(
            ctx,
            sCorners,
            shaded,
            'rgba(0,0,0,0.22)',
            Math.max(0.75, minDim * 0.0014),
            stickerRound
          );
        }
      }
    }
  }, [resizeCanvas]);

  useEffect(() => {
    renderCube();
  }, [cubies, renderCube]);

  useEffect(() => {
    let rafId = 0;
    const tick = () => {
      if (
        !isDraggingRef.current &&
        (Math.abs(velXRef.current) > 0.0002 || Math.abs(velYRef.current) > 0.0002)
      ) {
        camRotRef.current = matMul(rotY(velXRef.current), camRotRef.current);
        camRotRef.current = matMul(rotX(velYRef.current), camRotRef.current);
        velXRef.current *= 0.92;
        velYRef.current *= 0.92;
        renderCube();
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [renderCube]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(() => {
        if (resizeCanvas()) renderCube();
      });
      ro.observe(stage);
    }

    const onResize = () => {
      if (resizeCanvas()) renderCube();
    };
    window.addEventListener('resize', onResize);

    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', onResize);
    };
  }, [renderCube, resizeCanvas]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY > 0 ? 0.94 : 1.06;
      camZoomRef.current = Math.max(0.55, Math.min(1.65, camZoomRef.current * factor));
      renderCube();
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [renderCube]);

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      pinchDistRef.current = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      isDraggingRef.current = false;
      setIsGrabbing(false);
    } else {
      isDraggingRef.current = true;
      setIsGrabbing(true);
      lastPosRef.current = { x: e.clientX, y: e.clientY };
      velXRef.current = 0;
      velYRef.current = 0;
    }

    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      // Ignore pointer capture errors
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      if (pinchDistRef.current && pinchDistRef.current > 0) {
        const factor = dist / pinchDistRef.current;
        camZoomRef.current = Math.max(0.55, Math.min(1.65, camZoomRef.current * factor));
        renderCube();
      }
      pinchDistRef.current = dist;
      return;
    }

    if (!isDraggingRef.current) return;
    const dx = e.clientX - lastPosRef.current.x;
    const dy = e.clientY - lastPosRef.current.y;
    lastPosRef.current = { x: e.clientX, y: e.clientY };

    const sensitivity = 0.0095;
    velXRef.current = dx * sensitivity;
    velYRef.current = dy * sensitivity;
    camRotRef.current = matMul(rotY(velXRef.current), camRotRef.current);
    camRotRef.current = matMul(rotX(velYRef.current), camRotRef.current);
    renderCube();
  };

  const endPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchDistRef.current = null;
    }
    if (activePointersRef.current.size === 1) {
      const [remaining] = Array.from(activePointersRef.current.values());
      lastPosRef.current = { x: remaining.x, y: remaining.y };
      isDraggingRef.current = true;
      setIsGrabbing(true);
    } else if (isDraggingRef.current) {
      isDraggingRef.current = false;
      setIsGrabbing(false);
    }
    try {
      canvasRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore release errors
    }
  };

  const handleResetView = () => {
    camRotRef.current = getDefaultRotation();
    camZoomRef.current = 1.0;
    velXRef.current = 0;
    velYRef.current = 0;
    renderCube();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    const step = 0.14;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      camRotRef.current = matMul(rotY(-step), camRotRef.current);
      renderCube();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      camRotRef.current = matMul(rotY(step), camRotRef.current);
      renderCube();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      camRotRef.current = matMul(rotX(-step), camRotRef.current);
      renderCube();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      camRotRef.current = matMul(rotX(step), camRotRef.current);
      renderCube();
    }
  };

  return (
    <main className="relative bg-stage-bg border-b border-mobile-border lg:border-b-0 lg:border-r flex flex-col h-[340px] sm:h-[380px] lg:h-full lg:flex-1">
      {/* Stage Top Overlay Bar */}
      <div className="absolute top-0 left-0 right-0 z-10 p-4 flex items-center justify-between gap-2 pointer-events-none">
        <div className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded bg-stage-chip border border-stage-border pointer-events-auto">
          <Move className="w-3.5 h-3.5 text-stage-text-muted shrink-0" aria-hidden="true" />
          <span className="text-xs font-medium text-stage-text-muted whitespace-nowrap">
            拖曳旋轉視角
          </span>
        </div>

        <button
          id="reset-view-btn"
          type="button"
          onClick={handleResetView}
          className="pointer-events-auto inline-flex items-center justify-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded bg-stage-bg text-stage-text border border-stage-border hover:bg-stage-hover hover:border-stage-border-hover transition-colors duration-100 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stage-focus cursor-pointer whitespace-nowrap shrink-0"
        >
          <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="text-xs font-medium">重設視角</span>
        </button>
      </div>

      {/* 3D Interactive Canvas */}
      <div ref={stageRef} className="relative flex-1 w-full h-full">
        <canvas
          ref={canvasRef}
          tabIndex={0}
          aria-label="互動式 3×3 魔術方塊 3D 預覽，可拖曳或使用方向鍵旋轉視角，滾輪縮放"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={endPointer}
          onPointerCancel={endPointer}
          onKeyDown={handleKeyDown}
          className={`cube-canvas absolute inset-0 w-full h-full block focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-stage-focus ${
            isGrabbing ? 'cursor-grabbing' : 'cursor-grab'
          }`}
        />
      </div>
    </main>
  );
};
