import type { Skill } from '../domain/types/skill.ts';

/**
 * 招式設定資料：定義招式識別碼、顯示名稱、所需連續指令序列、MP 消耗量與成功觸發後的效果清單。
 */
export const DEFAULT_SKILLS: readonly Skill[] = [
  {
    id: 'flame',
    name: '火焰',
    sequence: ['AF', 'AF'],
    mpCost: 2,
    effects: [
      {
        type: 'bonus_damage',
        amount: 5,
      },
    ],
  },
  {
    id: 'torrent',
    name: '急流',
    sequence: ['AW', 'AW'],
    mpCost: 2,
    effects: [
      {
        type: 'bonus_damage',
        amount: 5,
      },
    ],
  },
  {
    id: 'thorn',
    name: '荊棘',
    sequence: ['AE', 'AE'],
    mpCost: 2,
    effects: [
      {
        type: 'bonus_damage',
        amount: 5,
      },
    ],
  },
];
