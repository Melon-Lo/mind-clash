import type { Skill } from '../domain/types/skill.ts';

/**
 * 招式設定資料：定義招式識別碼、顯示名稱、所需連續指令序列、MP/EP 消耗量與成功觸發後的效果清單。
 */
export const DEFAULT_SKILLS: readonly Skill[] = [
  // 攻擊類
  {
    id: 'torrent',
    name: '急流',
    sequence: ['AW', 'AW'],
    mpCost: 1,
    effects: [
      {
        type: 'bonus_damage',
        amount: 10,
        bonusAttributes: ['water'],
      },
    ],
  },
  {
    id: 'flame',
    name: '火焰',
    sequence: ['AF', 'AF'],
    mpCost: 1,
    effects: [
      {
        type: 'bonus_damage',
        amount: 10,
        bonusAttributes: ['fire'],
      },
    ],
  },
  {
    id: 'thorn',
    name: '荊棘',
    sequence: ['AE', 'AE'],
    mpCost: 1,
    effects: [
      {
        type: 'bonus_damage',
        amount: 10,
        bonusAttributes: ['earth'],
      },
    ],
  },
  {
    id: 'steam',
    name: '蒸氣',
    sequence: ['AW', 'AF'],
    mpCost: 1,
    effects: [
      {
        type: 'bonus_damage',
        amount: 8,
        bonusAttributes: ['water', 'fire'],
      },
    ],
  },
  {
    id: 'lava',
    name: '熔岩',
    sequence: ['AF', 'AE'],
    mpCost: 1,
    effects: [
      {
        type: 'bonus_damage',
        amount: 8,
        bonusAttributes: ['fire', 'earth'],
      },
    ],
  },
  {
    id: 'mud',
    name: '泥沼',
    sequence: ['AE', 'AW'],
    mpCost: 1,
    effects: [
      {
        type: 'bonus_damage',
        amount: 8,
        bonusAttributes: ['earth', 'water'],
      },
    ],
  },
  // 輔助類
  {
    id: 'bastion',
    name: '壁壘',
    sequence: ['D', 'AE'],
    mpCost: 2,
    effects: [
      {
        type: 'restore_rp',
        amount: 5,
      },
    ],
  },
  {
    id: 'poise',
    name: '蓄勢',
    sequence: ['D', 'AF'],
    mpCost: 2,
    effects: [
      {
        type: 'restore_ep',
        amount: 5,
      },
    ],
  },
  {
    id: 'serenity',
    name: '靜心',
    sequence: ['D', 'AW'],
    mpCost: 0,
    epCost: 2,
    effects: [
      {
        type: 'restore_mp',
        amount: 5,
      },
    ],
  },
  {
    id: 'rain',
    name: '甘霖',
    sequence: ['AW', 'D'],
    mpCost: 3,
    effects: [
      {
        type: 'restore_hp',
        amount: 30,
      },
    ],
  },
  {
    id: 'mind_eye',
    name: '心眼',
    sequence: ['B', 'D'],
    mpCost: 3,
    effects: [
      {
        type: 'grant_mind_eye',
      },
    ],
  },
];
