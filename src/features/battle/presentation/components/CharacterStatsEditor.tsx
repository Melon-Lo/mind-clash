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

export function CharacterStatsEditor({
  side,
  label,
  character,
  disabled,
  onChange,
}: CharacterStatsEditorProps) {
  const { stats } = character;

  const updateStat = (key: 'hp' | 'mp' | 'ep' | 'rp' | 'generalAtk', value: number) => {
    onChange(side, {
      ...character,
      stats: {
        ...stats,
        [key]: value,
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
        <label className={FIELD_LABEL_CLASS}>
          HP
          <input
            type="number"
            className={FIELD_INPUT_CLASS}
            min={0}
            value={stats.hp}
            disabled={disabled}
            onChange={(e) => updateStat('hp', parseNonNegativeInt(e.target.value))}
          />
        </label>
        <label className={FIELD_LABEL_CLASS}>
          MP
          <input
            type="number"
            className={FIELD_INPUT_CLASS}
            min={0}
            value={stats.mp}
            disabled={disabled}
            onChange={(e) => updateStat('mp', parseNonNegativeInt(e.target.value))}
          />
        </label>
        <label className={FIELD_LABEL_CLASS}>
          EP
          <input
            type="number"
            className={FIELD_INPUT_CLASS}
            min={0}
            value={stats.ep}
            disabled={disabled}
            onChange={(e) => updateStat('ep', parseNonNegativeInt(e.target.value))}
          />
        </label>
        <label className={FIELD_LABEL_CLASS}>
          RP
          <input
            type="number"
            className={FIELD_INPUT_CLASS}
            min={0}
            value={stats.rp}
            disabled={disabled}
            onChange={(e) => updateStat('rp', parseNonNegativeInt(e.target.value))}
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
