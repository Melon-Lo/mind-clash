import { useEffect, useRef, useState } from 'react';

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
  /** 額外樣式類別（例如定位用 absolute） */
  className?: string;
  /** 非循環模式下，播放完最後一幀後的回呼 */
  onComplete?: () => void;
}

/**
 * 通用 Sprite Sheet（精靈圖）幀動畫特效元件。
 * 支援單列橫向與多列網格精靈圖，播完後可透過 onComplete 自動卸載。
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
  className = '',
  onComplete,
}: SpriteEffectProps) {
  const plan = createSpriteSlicePlan({ frames, columns, rows, frameSequence });
  const totalSteps = plan.sequence.length;

  const signature = `${src}:${plan.cols}:${plan.rows}:${plan.sequence.join(',')}:${loop}:${holdLastFrame}`;
  const [state, setState] = useState({ signature, step: 0 });
  const step = state.signature === signature ? state.step : 0;

  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    if (totalSteps <= 0 || fps <= 0) {
      return;
    }

    if (!loop && holdLastFrame && step >= totalSteps - 1) {
      onCompleteRef.current?.();
      return;
    }

    if (!loop && step >= totalSteps) {
      onCompleteRef.current?.();
      return;
    }

    const timer = window.setTimeout(() => {
      setState((prev) => {
        const current = prev.signature === signature ? prev.step : 0;
        const next = current + 1;
        return {
          signature,
          step: loop ? next % totalSteps : next,
        };
      });
    }, 1000 / fps);

    return () => window.clearTimeout(timer);
  }, [step, totalSteps, fps, loop, holdLastFrame, signature]);

  if (totalSteps <= 0 || (!loop && !holdLastFrame && step >= totalSteps)) {
    return null;
  }

  const clampedStep = !loop && holdLastFrame ? Math.min(step, totalSteps - 1) : step;
  const cellIndex = plan.sequence[clampedStep] ?? 0;
  const col = cellIndex % plan.cols;
  const row = Math.floor(cellIndex / plan.cols);

  const width = typeof size === 'number' ? size : size.width;
  const height = typeof size === 'number' ? size : size.height;

  return (
    <div
      className={`pointer-events-none select-none overflow-hidden ${className}`}
      style={{ width, height }}
      aria-hidden="true"
    >
      <img
        src={src}
        alt=""
        draggable={false}
        className="max-w-none"
        style={{
          width: `${plan.cols * 100}%`,
          height: `${plan.rows * 100}%`,
          imageRendering: pixelated ? 'pixelated' : 'auto',
          transform: `translate3d(-${(col / plan.cols) * 100}%, -${(row / plan.rows) * 100}%, 0)`,
        }}
      />
    </div>
  );
}
