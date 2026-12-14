export interface SpriteGridConfig {
  /** 要播放的總幀數（未提供 frameSequence 時使用，依序從第 0 格開始） */
  readonly frames?: number;
  /** 橫向平均切割欄數；單列橫向圖可省略（預設等於 frames） */
  readonly columns?: number;
  /** 縱向平均切割列數；省略時依最大格數自動推算 */
  readonly rows?: number;
  /** 指定要採用的格子索引順序（0-based，索引 = row * columns + col） */
  readonly frameSequence?: readonly number[];
}

export interface SpriteSlicePlan {
  readonly cols: number;
  readonly rows: number;
  readonly sequence: readonly number[];
}

/**
 * 計算精靈圖的欄列平均切割數與實際播放的格子索引序列。
 */
export function createSpriteSlicePlan(config: SpriteGridConfig): SpriteSlicePlan {
  const { frames, columns, rows, frameSequence } = config;
  const cols = Math.max(1, columns ?? frames ?? 1);

  let sequence: readonly number[];
  if (frameSequence) {
    sequence = frameSequence;
  } else {
    const count = Math.max(0, frames ?? cols * Math.max(1, rows ?? 1));
    sequence = Array.from({ length: count }, (_, i) => i);
  }

  const maxIndex = sequence.length > 0 ? Math.max(...sequence) : 0;
  const resolvedRows = Math.max(1, rows ?? Math.floor(maxIndex / cols) + 1);

  return { cols, rows: resolvedRows, sequence };
}
