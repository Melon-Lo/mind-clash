import type { Skill } from '../domain/types/skill.ts';

/**
 * 招式設定資料（對應規格第八節與第十八節）。
 *
 * TODO（尚未定案規則）：
 * 1. 各招式的 MP 消耗量（mpCost）尚未定案，預設為 0。
 * 2. 各招式成功後的實際效果（effects）尚未定案，保留可擴充設定結構。
 */
export const DEFAULT_SKILLS: readonly Skill[] = [
  {
    id: 'flame',
    name: '火焰',
    sequence: ['AF', 'AF'],
    mpCost: 0, // TODO: 尚未定案招式 MP 消耗量
    effects: [
      {
        type: 'unconfigured',
        note: 'TODO: 火焰招式實際效果尚未定案',
      },
    ],
  },
  {
    id: 'torrent',
    name: '急流',
    sequence: ['AW', 'AW'],
    mpCost: 0, // TODO: 尚未定案招式 MP 消耗量
    effects: [
      {
        type: 'unconfigured',
        note: 'TODO: 急流招式實際效果尚未定案',
      },
    ],
  },
  {
    id: 'thorn',
    name: '荊棘',
    sequence: ['AE', 'AE'],
    mpCost: 0, // TODO: 尚未定案招式 MP 消耗量
    effects: [
      {
        type: 'unconfigured',
        note: 'TODO: 荊棘招式實際效果尚未定案',
      },
    ],
  },
];
