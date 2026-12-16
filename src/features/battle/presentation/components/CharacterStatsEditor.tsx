import type { AttributeType, Character, PlayerSide } from '../../domain/types/character.ts';
import {
  FIELD_INPUT_CLASS,
  FIELD_LABEL_CLASS,
  MUTED_TEXT_CLASS,
  PANEL_CARD_CLASS,
  PANEL_TITLE_CLASS,
} from '../utils/ui-styles.ts';

interface CharacterStatsEditorProps {
  readonly side: PlayerSide;
  readonly label: string;
  readonly character: Character;
  readonly disabled: boolean;
  readonly onChange: (side: PlayerSide, nextCharacter: Character) => void;
}

function parseNonNegativeInt(raw: string): number {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return 0;
  }
  return Math.floor(parsed);
}

function parseInsightLevel(raw: string): number {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return 0;
  }
  return Math.min(10, Math.floor(parsed));
}

function parseCritRate(raw: string): number {
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return 0;
  }
  return Math.min(100, parsed);
}

const RESOURCE_PAIR_FIELDS = [
  { label: 'HP', maxKey: 'hp', initialKey: 'initialHp' },
  { label: 'MP', maxKey: 'mp', initialKey: 'initialMp' },
  { label: 'EP', maxKey: 'ep', initialKey: 'initialEp' },
  { label: 'RP', maxKey: 'rp', initialKey: 'initialRp' },
] as const;

export function CharacterStatsEditor({
  side,
  label,
  character,
  disabled,
  onChange,
}: CharacterStatsEditorProps) {
  const { stats } = character;

  const updateStat = (key: 'generalAtk', value: number) => {
    onChange(side, {
      ...character,
      stats: {
        ...stats,
        [key]: value,
      },
    });
  };

  const updateResourcePair = (
    maxKey: 'hp' | 'mp' | 'ep' | 'rp',
    initialKey: 'initialHp' | 'initialMp' | 'initialEp' | 'initialRp',
    kind: 'current' | 'max',
    value: number,
  ) => {
    const currentMax = stats[maxKey];
    const currentVal = stats[initialKey] ?? currentMax;
    if (kind === 'max') {
      onChange(side, {
        ...character,
        stats: {
          ...stats,
          [maxKey]: value,
          [initialKey]: Math.min(currentVal, value),
        },
      });
      return;
    }
    onChange(side, {
      ...character,
      stats: {
        ...stats,
        [initialKey]: Math.min(value, currentMax),
      },
    });
  };

  const updateElementalAtk = (attr: AttributeType, value: number) => {
    onChange(side, {
      ...character,
      stats: {
        ...stats,
        elementalAtk: {
          ...stats.elementalAtk,
          [attr]: value,
        },
      },
    });
  };

  return (
    <div className={PANEL_CARD_CLASS}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className={PANEL_TITLE_CLASS}>{label} 數值設定</h3>
        <span className={MUTED_TEXT_CLASS}>
          {disabled ? '戰鬥進行中不可更改初始數值' : '第一回合交鋒前可編輯'}
        </span>
      </div>
      <div className="grid grid-cols-4 gap-2.5 max-[640px]:grid-cols-2">
        <label className={FIELD_LABEL_CLASS}>
          角色名稱
          <input
            type="text"
            className={FIELD_INPUT_CLASS}
            value={character.name}
            disabled={disabled}
            onChange={(e) => onChange(side, { ...character, name: e.target.value })}
          />
        </label>
        {RESOURCE_PAIR_FIELDS.map(({ label: resLabel, maxKey, initialKey }) => {
          const maxVal = stats[maxKey];
          const curVal = stats[initialKey] ?? maxVal;
          return (
            <div key={maxKey} className="grid grid-cols-2 gap-1.5">
              <label className={FIELD_LABEL_CLASS}>
                當前 {resLabel}
                <input
                  type="number"
                  className={FIELD_INPUT_CLASS}
                  min={0}
                  max={maxVal}
                  value={curVal}
                  disabled={disabled}
                  onChange={(e) =>
                    updateResourcePair(
                      maxKey,
                      initialKey,
                      'current',
                      parseNonNegativeInt(e.target.value),
                    )
                  }
                />
              </label>
              <label className={FIELD_LABEL_CLASS}>
                MAX {resLabel}
                <input
                  type="number"
                  className={FIELD_INPUT_CLASS}
                  min={0}
                  value={maxVal}
                  disabled={disabled}
                  onChange={(e) =>
                    updateResourcePair(
                      maxKey,
                      initialKey,
                      'max',
                      parseNonNegativeInt(e.target.value),
                    )
                  }
                />
              </label>
            </div>
          );
        })}
        {side === 'playerA' && (
          <label className={FIELD_LABEL_CLASS}>
            猜招能力 (0–10)
            <input
              type="number"
              className={FIELD_INPUT_CLASS}
              min={0}
              max={10}
              value={stats.insight ?? 0}
              disabled={disabled}
              onChange={(e) =>
                onChange(side, {
                  ...character,
                  stats: {
                    ...stats,
                    insight: parseInsightLevel(e.target.value),
                  },
                })
              }
            />
          </label>
        )}
        <label className={FIELD_LABEL_CLASS}>
          暴擊率 (%)
          <input
            type="number"
            className={FIELD_INPUT_CLASS}
            min={0}
            max={100}
            step={1}
            value={stats.critRate ?? 0}
            disabled={disabled}
            onChange={(e) =>
              onChange(side, {
                ...character,
                stats: {
                  ...stats,
                  critRate: parseCritRate(e.target.value),
                },
              })
            }
          />
        </label>
        <label className={FIELD_LABEL_CLASS}>
          通用攻擊力
          <input
            type="number"
            className={FIELD_INPUT_CLASS}
            min={0}
            value={stats.generalAtk}
            disabled={disabled}
            onChange={(e) => updateStat('generalAtk', parseNonNegativeInt(e.target.value))}
          />
        </label>
        <label className={FIELD_LABEL_CLASS}>
          水屬性攻擊力
          <input
            type="number"
            className={FIELD_INPUT_CLASS}
            min={0}
            value={stats.elementalAtk.water}
            disabled={disabled}
            onChange={(e) => updateElementalAtk('water', parseNonNegativeInt(e.target.value))}
          />
        </label>
        <label className={FIELD_LABEL_CLASS}>
          火屬性攻擊力
          <input
            type="number"
            className={FIELD_INPUT_CLASS}
            min={0}
            value={stats.elementalAtk.fire}
            disabled={disabled}
            onChange={(e) => updateElementalAtk('fire', parseNonNegativeInt(e.target.value))}
          />
        </label>
        <label className={FIELD_LABEL_CLASS}>
          土屬性攻擊力
          <input
            type="number"
            className={FIELD_INPUT_CLASS}
            min={0}
            value={stats.elementalAtk.earth}
            disabled={disabled}
            onChange={(e) => updateElementalAtk('earth', parseNonNegativeInt(e.target.value))}
          />
        </label>
      </div>
    </div>
  );
}
