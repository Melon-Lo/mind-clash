import { useEffect, useState } from 'react';

import attack1Src from '@/assets/characters/soldier/attack_1.png';
import attack2Src from '@/assets/characters/soldier/attack_2.png';
import attack3Src from '@/assets/characters/soldier/attact_3.png';
import blockSrc from '@/assets/characters/soldier/block.png';
import deathSrc from '@/assets/characters/soldier/death.png';
import hurtSrc from '@/assets/characters/soldier/hurt.png';
import idleSrc from '@/assets/characters/soldier/idle.png';
import { preloadSpriteImages } from '@/components/sprite-cache.ts';
import { SpriteEffect } from '@/components/SpriteEffect.tsx';

export type SoldierAction =
  'idle' | 'attack_water' | 'attack_fire' | 'attack_earth' | 'block' | 'hurt' | 'death';

interface SoldierSpriteSheetConfig {
  readonly src: string;
  readonly frames: number;
  readonly fps: number;
  readonly loop: boolean;
  readonly holdLastFrame?: boolean;
}

const SOLDIER_SHEETS: Readonly<Record<SoldierAction, SoldierSpriteSheetConfig>> = {
  idle: { src: idleSrc, frames: 14, fps: 10, loop: true },
  attack_water: { src: attack1Src, frames: 8, fps: 14, loop: false },
  attack_fire: { src: attack2Src, frames: 9, fps: 14, loop: false },
  attack_earth: { src: attack3Src, frames: 11, fps: 16, loop: false },
  block: { src: blockSrc, frames: 6, fps: 12, loop: false },
  hurt: { src: hurtSrc, frames: 8, fps: 14, loop: false },
  death: { src: deathSrc, frames: 15, fps: 12, loop: false, holdLastFrame: true },
};

const SOLDIER_SHEET_SRCS = Object.values(SOLDIER_SHEETS).map((sheet) => sheet.src);

interface SoldierSpriteProps {
  /** 目前應播放的角色動作 */
  readonly action: SoldierAction;
  /** 用於區分同一動作連續觸發的識別鍵（例如 `${slotIndex}-${subStep}-${beat}`） */
  readonly actionKey: string;
  /** 是否處於交鋒放大狀態 */
  readonly isClash: boolean;
  /** 角色朝向（預設面向左側；敵方在左側時應設為 'right'） */
  readonly facing?: 'left' | 'right';
  /** 無障礙標籤 */
  readonly ariaLabel?: string;
}

/**
 * 士兵角色精靈動畫元件（單格 112×96，原始素材朝右）。
 * 單次動作播完後會自動切回待機循環；死亡動作則停留在最後一幀。
 */
export function SoldierSprite({
  action,
  actionKey,
  isClash,
  facing = 'left',
  ariaLabel = '我方角色',
}: SoldierSpriteProps) {
  const [completedKey, setCompletedKey] = useState<string | null>(null);

  useEffect(() => {
    preloadSpriteImages(SOLDIER_SHEET_SRCS);
  }, []);

  const isOneShot = action !== 'idle' && action !== 'death';
  const effectiveAction: SoldierAction = isOneShot && completedKey === actionKey ? 'idle' : action;
  const sheet = SOLDIER_SHEETS[effectiveAction];
  const scale = isClash ? 2.2 : 1.8;
  const scaleX = facing === 'left' ? -scale : scale;
  const resetKey =
    effectiveAction === 'idle' ? 'idle' : effectiveAction === 'death' ? 'death' : actionKey;

  return (
    <div
      className="pointer-events-none origin-bottom transition-transform duration-300 will-change-transform"
      style={{ transform: `scaleX(${scaleX}) scaleY(${scale}) translateZ(0)` }}
      aria-label={ariaLabel}
    >
      <SpriteEffect
        resetKey={resetKey}
        src={sheet.src}
        frames={sheet.frames}
        columns={sheet.frames}
        rows={1}
        fps={sheet.fps}
        loop={sheet.loop}
        holdLastFrame={sheet.holdLastFrame}
        size={{ width: 112, height: 96 }}
        onComplete={isOneShot ? () => setCompletedKey(actionKey) : undefined}
      />
    </div>
  );
}
