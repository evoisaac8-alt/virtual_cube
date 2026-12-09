import React, { useCallback, useEffect, useState } from 'react';
import { Box, Check, Copy, RefreshCw, Shuffle, View } from 'lucide-react';
import { CubeStage } from './components/CubeStage';
import {
  Cubie,
  DEFAULT_SCRAMBLE,
  applyScramble,
  createSolvedCube,
  generateRandomScramble,
  parseScramble,
} from './lib/cubeEngine';
import { CrossSolution, solveWhiteCross } from './lib/crossSolver';

export default function App() {
  const [scrambleText, setScrambleText] = useState<string>(DEFAULT_SCRAMBLE);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [moveCount, setMoveCount] = useState<number>(0);
  const [cubies, setCubies] = useState<Cubie[]>(() => createSolvedCube());
  const [crossSolution, setCrossSolution] = useState<CrossSolution | null>(null);
  const [copied, setCopied] = useState<boolean>(false);

  const executeScramble = useCallback((rawText: string) => {
    const parsed = parseScramble(rawText);
    if (!parsed.ok) {
      setErrorMsg(parsed.error);
      return false;
    }

    setErrorMsg('');
    const nextCubies = applyScramble(parsed.moves);
    setCubies(nextCubies);
    setMoveCount(parsed.moves.length);
    setCrossSolution(solveWhiteCross(nextCubies));
    setCopied(false);
    return true;
  }, []);

  useEffect(() => {
    executeScramble(DEFAULT_SCRAMBLE);
  }, [executeScramble]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    executeScramble(scrambleText);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      executeScramble(scrambleText);
    }
  };

  const handleRandomScramble = () => {
    const next = generateRandomScramble(20);
    setScrambleText(next);
    executeScramble(next);
  };

  const handleResetSolved = () => {
    setScrambleText('');
    executeScramble('');
  };

  const handleCopySolution = async () => {
    if (!crossSolution || crossSolution.moves.length === 0) return;
    try {
      await navigator.clipboard.writeText(crossSolution.moves.join(' '));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures in restricted environments
    }
  };

  const crossBadgeText =
    crossSolution === null ? '—' : `${crossSolution.moves.length} 步`;

  const crossOrientationDescription =
    crossSolution === null
      ? '無法計算（請確認中心塊朝向）'
      : crossSolution.moves.length === 0
        ? `${crossSolution.ori.name}（${crossSolution.ori.rotHint}）`
        : `${crossSolution.ori.name}（由標準朝向${crossSolution.ori.rotHint}後執行）`;

  const crossFormulaText =
    crossSolution === null
      ? '—'
      : crossSolution.moves.length === 0
        ? '白底十字已完成'
        : crossSolution.moves.join(' ');

  return (
    <div className="min-h-screen lg:h-screen flex flex-col lg:flex-row lg:overflow-hidden bg-mobile-bg text-mobile-text">
      {/* 3D Cube Stage (Top on mobile, Left expansive stage on desktop) */}
      <CubeStage cubies={cubies} />

      {/* Control Panel (Bottom on mobile, Right sidebar on desktop) */}
      <section
        aria-label="打亂控制與白底十字求解面板"
        className="flex-1 lg:flex-none lg:w-[440px] xl:w-[468px] lg:overflow-y-auto bg-mobile-bg text-mobile-text p-4 sm:p-6 flex flex-col justify-between gap-5"
      >
        <div className="flex flex-col gap-4 sm:gap-5">
          {/* Header */}
          <header className="flex items-center justify-between gap-3 pb-3 border-b border-mobile-border">
            <div className="flex items-center gap-2 min-w-0">
              <Box className="w-5 h-5 text-white shrink-0" aria-hidden="true" />
              <h1
                className="text-base font-semibold tracking-tight text-mobile-text truncate"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                3×3 魔術方塊打亂檢視器
              </h1>
            </div>
            <span className="font-mono text-xs font-medium text-mobile-text-muted tabular-nums whitespace-nowrap shrink-0">
              {moveCount} 步
            </span>
          </header>

          {/* Scramble Input Form */}
          <form onSubmit={handleSubmit} className="flex flex-col gap-3" noValidate>
            <label className="flex flex-col gap-1.5 w-full">
              <span className="text-xs font-medium text-mobile-text-muted">
                Scramble 打亂公式（支援 U, D, L, R, F, B 搭配 &apos; 或 2）
              </span>
              <textarea
                id="scramble-input"
                rows={2}
                spellCheck={false}
                autoComplete="off"
                value={scrambleText}
                onChange={(e) => setScrambleText(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="例如：R U R' U' F2 D' L2 B"
                aria-invalid={errorMsg ? 'true' : undefined}
                aria-describedby={errorMsg ? 'scramble-error' : undefined}
                className={`w-full px-3.5 py-2.5 rounded bg-mobile-surface text-mobile-text font-mono text-xs leading-relaxed border placeholder:text-mobile-text-muted focus:outline-none focus:ring-1 transition-colors duration-100 ease-out resize-none ${
                  errorMsg
                    ? 'border-mobile-error focus:border-mobile-error focus:ring-mobile-error'
                    : 'border-mobile-border focus:border-mobile-btn focus:ring-mobile-btn'
                }`}
              />
              {errorMsg && (
                <span
                  id="scramble-error"
                  role="alert"
                  className="text-xs text-mobile-error"
                >
                  {errorMsg}
                </span>
              )}
            </label>

            {/* Primary White Button & Secondary Actions */}
            <div className="flex flex-col gap-2">
              <button
                id="apply-btn"
                type="submit"
                className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-mobile-btn text-on-mobile-btn border border-mobile-btn hover:bg-mobile-btn-hover hover:border-mobile-btn-hover transition-colors duration-100 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mobile-btn focus-visible:ring-offset-2 focus-visible:ring-offset-mobile-bg cursor-pointer whitespace-nowrap"
              >
                <View className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="text-sm font-semibold">生成打亂方塊</span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  id="random-btn"
                  type="button"
                  onClick={handleRandomScramble}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-mobile-surface text-mobile-text border border-mobile-border hover:bg-mobile-surface-hover transition-colors duration-100 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mobile-btn cursor-pointer whitespace-nowrap"
                >
                  <Shuffle className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="text-sm font-semibold">隨機打亂</span>
                </button>

                <button
                  id="solved-btn"
                  type="button"
                  onClick={handleResetSolved}
                  className="min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded bg-mobile-surface text-mobile-text border border-mobile-border hover:bg-mobile-surface-hover transition-colors duration-100 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mobile-btn cursor-pointer whitespace-nowrap"
                >
                  <RefreshCw className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span className="text-sm font-semibold">還原初始</span>
                </button>
              </div>
            </div>
          </form>

          {/* White Cross Optimal Solution Card */}
          <article className="p-4 rounded bg-mobile-surface border border-mobile-border flex flex-col gap-2">
            <header className="flex items-center justify-between gap-2">
              <h2
                className="text-base font-semibold text-mobile-text"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                白底十字最佳解
              </h2>
              <span
                id="cross-step-badge"
                className="inline-flex items-center px-2 py-0.5 rounded bg-mobile-btn text-on-mobile-btn font-mono text-xs font-medium tabular-nums whitespace-nowrap shrink-0"
              >
                {crossBadgeText}
              </span>
            </header>

            <p id="cross-orientation-text" className="text-xs text-mobile-text-muted">
              {crossOrientationDescription}
            </p>

            <div className="pt-2 border-t border-mobile-border flex items-center justify-between gap-3">
              <p
                id="cross-solution-text"
                className="font-mono text-sm font-medium text-white break-words tabular-nums"
              >
                {crossFormulaText}
              </p>

              {crossSolution && crossSolution.moves.length > 0 && (
                <button
                  type="button"
                  onClick={handleCopySolution}
                  aria-label="複製白底十字最佳解公式"
                  className="inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded bg-mobile-bg text-mobile-text-muted hover:text-mobile-text border border-mobile-border hover:bg-mobile-surface-hover transition-colors duration-100 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-mobile-btn cursor-pointer whitespace-nowrap shrink-0 text-xs font-medium"
                >
                  {copied ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-white shrink-0" aria-hidden="true" />
                      <span className="text-white">已複製</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>複製</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </article>
        </div>

        {/* Footer */}
        <footer className="pt-3 border-t border-mobile-border flex items-center justify-between gap-2">
          <span className="text-xs text-mobile-text-muted">WCA 標準配色</span>
          <span className="font-mono text-xs font-medium text-mobile-text-muted">3×3×3</span>
        </footer>
      </section>
    </div>
  );
}
