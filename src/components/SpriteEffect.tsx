import { useEffect, useMemo, useRef, useState } from 'react';

import { getOrLoadSpriteImage } from './sprite-cache.ts';
import { createSpriteSlicePlan, type SpriteGridConfig } from './sprite-slice.ts';

export interface SpriteEffectProps extends SpriteGridConfig {
  /** Sprite sheet 圖片來源 */
  src: string;
  /** 播放幀率（預設 16 FPS） */
  fps?: number;
  /** 顯示尺寸（px），可傳單一數值（正方形）或寬高物件（預設 96） */
  size?: number | { width: number; height: number };
  /** 是否循環播放（預設 false，播完一次後觸發 onComplete） */
  loop?: boolean;
  /** 非循環模式下，播完最後一幀後是否停留在最後一幀（預設 false） */
  holdLastFrame?: boolean;
  /** 是否使用像素風銳利縮放（預設 true） */
  pixelated?: boolean;
  /** 用於在不卸載元件的情況下重設動畫播放進度 */
  resetKey?: string;
  /** 額外樣式類別（例如定位用 absolute） */
  className?: string;
  /** 非循環模式下，播放完最後一幀後的回呼 */
  onComplete?: () => void;
}

/**
 * 通用 Sprite Sheet（精靈圖）幀動畫特效元件。
 * 使用 Canvas 精確裁切單幀並搭配 requestAnimationFrame 驅動，
 * 避免行動端百分比位移造成的邊緣閃爍與非同步解碼空白。
 */
export function SpriteEffect({
  src,
  frames,
  columns,
  rows,
  frameSequence,
  fps = 16,
  size = 96,
  loop = false,
  holdLastFrame = false,
  pixelated = true,
  resetKey,
  className = '',
  onComplete,
}: SpriteEffectProps) {
  const plan = useMemo(
    () => createSpriteSlicePlan({ frames, columns, rows, frameSequence }),
    [frames, columns, rows, frameSequence],
  );
  const totalSteps = plan.sequence.length;
  const sequenceKey = plan.sequence.join(',');
  const signature = `${src}:${plan.cols}:${plan.rows}:${sequenceKey}:${loop}:${holdLastFrame}:${resetKey ?? ''}`;

  const [completedSignature, setCompletedSignature] = useState<string | null>(null);
  const isFinished = !loop && !holdLastFrame && completedSignature === signature;

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  const width = typeof size === 'number' ? size : size.width;
  const height = typeof size === 'number' ? size : size.height;

  useEffect(() => {
    if (totalSteps <= 0 || fps <= 0) {
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) {
      return;
    }

    const dpr =
      typeof window !== 'undefined' ? Math.min(Math.max(window.devicePixelRatio || 1, 1), 3) : 1;
    const targetWidth = Math.max(1, Math.round(width * dpr));
    const targetHeight = Math.max(1, Math.round(height * dpr));
    if (canvas.width !== targetWidth || canvas.height !== targetHeight) {
      canvas.width = targetWidth;
      canvas.height = targetHeight;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return;
    }

    let cancelled = false;
    let rafId: number | null = null;
    let step = 0;
    let elapsed = 0;
    let lastTimestamp: number | null = null;
    let completedNotified = false;
    const frameDuration = 1000 / fps;

    const drawStep = (stepIndex: number) => {
      const { image, status } = getOrLoadSpriteImage(src, () => {
        if (!cancelled) {
          drawStep(step);
        }
      });

      if (!image || status !== 'ready' || image.naturalWidth <= 0 || image.naturalHeight <= 0) {
        return;
      }

      const frameW = image.naturalWidth / plan.cols;
      const frameH = image.naturalHeight / plan.rows;
      const clampedStep = !loop && holdLastFrame ? Math.min(stepIndex, totalSteps - 1) : stepIndex;
      const cellIndex = plan.sequence[clampedStep] ?? 0;
      const col = cellIndex % plan.cols;
      const row = Math.floor(cellIndex / plan.cols);

      ctx.imageSmoothingEnabled = !pixelated;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(
        image,
        col * frameW,
        row * frameH,
        frameW,
        frameH,
        0,
        0,
        canvas.width,
        canvas.height,
      );
    };

    drawStep(0);

    if (!loop && holdLastFrame && totalSteps === 1) {
      completedNotified = true;
      onCompleteRef.current?.();
      return () => {
        cancelled = true;
      };
    }

    const tick = (timestamp: number) => {
      if (cancelled) {
        return;
      }

      if (lastTimestamp === null) {
        lastTimestamp = timestamp;
      } else {
        elapsed += timestamp - lastTimestamp;
        lastTimestamp = timestamp;
      }

      if (elapsed >= frameDuration) {
        const advance = Math.floor(elapsed / frameDuration);
        elapsed %= frameDuration;
        const nextStep = step + advance;

        if (!loop && holdLastFrame && nextStep >= totalSteps - 1) {
          step = totalSteps - 1;
          drawStep(step);
          if (!completedNotified) {
            completedNotified = true;
            onCompleteRef.current?.();
          }
          return;
        }

        if (!loop && nextStep >= totalSteps) {
          if (!completedNotified) {
            completedNotified = true;
            setCompletedSignature(signature);
            onCompleteRef.current?.();
          }
          return;
        }

        step = loop ? nextStep % totalSteps : nextStep;
        drawStep(step);
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      cancelled = true;
      if (rafId !== null) {
        window.cancelAnimationFrame(rafId);
      }
    };
  }, [src, plan, totalSteps, fps, width, height, loop, holdLastFrame, pixelated, signature]);

  if (totalSteps <= 0 || isFinished) {
    return null;
  }

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none block select-none ${className}`}
      style={{
        width,
        height,
        imageRendering: pixelated ? 'pixelated' : 'auto',
      }}
    />
  );
}
