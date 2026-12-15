import flameImg from '@/assets/effects/flame.png';
import sameElementAttackImg from '@/assets/effects/same_element_attack.png';
import thornImg from '@/assets/effects/thorn.png';
import torrentImg from '@/assets/effects/torrent.png';
import type { SpriteGridConfig } from '@/components/sprite-slice.ts';

import type { SkillEvaluationRecord } from '../../domain/types/battle-event.ts';
import type { PlayerSide } from '../../domain/types/character.ts';

/** 特效播放在哪一方的角色身上（相對於施放者） */
export type VfxTargetSide = 'opponent' | 'self';

/** 特效在招式流程的哪個節拍播放 */
export type VfxBeat = 'reveal' | 'impact';

export interface SkillVfxConfig extends SpriteGridConfig {
  /** Sprite sheet 圖片 */
  readonly src: string;
  /** 播放幀率（預設 16 FPS） */
  readonly fps?: number;
  /** 指定顯示尺寸（px）；省略時由舞台依階段自動決定 */
  readonly size?: number;
  /** 特效目標：'opponent'（打在對手身上）或 'self'（播在施放者自己身上） */
  readonly target: VfxTargetSide;
  /** 播放節拍：'impact'（命中時，預設）或 'reveal'（發動特寫時） */
  readonly beat?: VfxBeat;
  /** 額外樣式類別 */
  readonly className?: string;
}

export interface ActiveStageVfx extends SkillVfxConfig {
  readonly key: string;
}

export interface CenterClashVfxConfig extends SpriteGridConfig {
  readonly src: string;
  readonly fps: number;
  readonly size: number;
}

/** 雙方使用同屬性攻擊時，於舞台正中央播放的碰撞特效設定（320×80、8×2 格、共 12 幀） */
export const SAME_ELEMENT_CLASH_VFX: CenterClashVfxConfig = {
  src: sameElementAttackImg,
  frames: 12,
  columns: 8,
  rows: 2,
  fps: 16,
  size: 96,
};

/**
 * 招式 ID 對應的精靈圖特效表。
 * 新增其他招式動畫時，只需在此註冊對應的 skillId 與設定即可。
 */
export const SKILL_VFX_BY_ID: Readonly<Record<string, readonly SkillVfxConfig[]>> = {
  flame: [
    {
      src: flameImg,
      frames: 10,
      fps: 16,
      target: 'opponent',
      beat: 'impact',
    },
  ],
  torrent: [
    {
      src: torrentImg,
      frames: 9,
      fps: 16,
      target: 'opponent',
      beat: 'impact',
    },
  ],
  thorn: [
    {
      src: thornImg,
      columns: 5,
      rows: 4,
      frameSequence: [0, 1, 2, 3, 5, 6, 7, 8, 10, 11, 12, 13, 15, 16, 17, 18],
      fps: 16,
      target: 'opponent',
      beat: 'impact',
    },
  ],
};

function getTargetStageSide(caster: PlayerSide, target: VfxTargetSide): PlayerSide {
  if (target === 'self') {
    return caster;
  }
  return caster === 'playerA' ? 'playerB' : 'playerA';
}

/**
 * 依據雙方本步觸發的招式與當前節拍，計算我方（playerA）與敵方（playerB）角色舞台上應播放的特效清單。
 */
export function resolveActiveStageVfx(params: {
  readonly playerEvaluations: readonly SkillEvaluationRecord[];
  readonly enemyEvaluations: readonly SkillEvaluationRecord[];
  readonly beat: VfxBeat | null;
}): Readonly<Record<PlayerSide, readonly ActiveStageVfx[]>> {
  const { playerEvaluations, enemyEvaluations, beat } = params;
  const stageVfx: Record<PlayerSide, ActiveStageVfx[]> = {
    playerA: [],
    playerB: [],
  };

  if (!beat) {
    return stageVfx;
  }

  const sides: ReadonlyArray<{ side: PlayerSide; evaluations: readonly SkillEvaluationRecord[] }> =
    [
      { side: 'playerA', evaluations: playerEvaluations },
      { side: 'playerB', evaluations: enemyEvaluations },
    ];

  for (const { side, evaluations } of sides) {
    for (const evaluation of evaluations) {
      if (!evaluation.triggered) {
        continue;
      }

      const configs = SKILL_VFX_BY_ID[evaluation.skillId] ?? [];
      configs.forEach((config, index) => {
        if ((config.beat ?? 'impact') !== beat) {
          return;
        }
        const targetSide = getTargetStageSide(side, config.target);
        stageVfx[targetSide].push({
          ...config,
          key: `${side}-${evaluation.skillId}-${index}`,
        });
      });
    }
  }

  return stageVfx;
}
