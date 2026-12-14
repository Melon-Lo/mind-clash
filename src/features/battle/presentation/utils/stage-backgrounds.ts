import forestBg from '@/assets/backgrounds/forest.png';

import type { BattleLocationId } from '../../domain/types/battle-config.ts';

export interface StageBackgroundConfig {
  readonly label: string;
  readonly imageSrc: string;
}

/**
 * 戰鬥地點與背景圖片對照表。
 * 新增地點時：先將背景圖放入 src/assets/backgrounds/，於 BATTLE_LOCATION_IDS 加入識別碼，再於此處註冊對應圖片。
 */
export const STAGE_BACKGROUNDS: Readonly<Record<BattleLocationId, StageBackgroundConfig>> = {
  forest: {
    label: '森林',
    imageSrc: forestBg,
  },
};

export function resolveStageBackground(
  location: BattleLocationId = 'forest',
): StageBackgroundConfig {
  return STAGE_BACKGROUNDS[location] ?? STAGE_BACKGROUNDS.forest;
}
