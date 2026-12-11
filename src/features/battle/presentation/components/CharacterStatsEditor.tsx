import type { AttributeType, Character, PlayerSide } from '../../domain/types/character.ts';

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
    <div className="panel-card">
      <div className="row-actions" style={{ justifyContent: 'space-between' }}>
        <h3>{label} 數值設定</h3>
        <span className="muted">
          {disabled ? '戰鬥進行中不可更改初始數值' : '第一回合交鋒前可編輯'}
        </span>
      </div>
      <div className="stats-grid">
        <label className="field-label">
          角色名稱
          <input
            type="text"
            value={character.name}
            disabled={disabled}
            onChange={(e) => onChange(side, { ...character, name: e.target.value })}
          />
        </label>
        <label className="field-label">
          HP（生命值）
          <input
            type="number"
            min={0}
            value={stats.hp}
            disabled={disabled}
            onChange={(e) => updateStat('hp', parseNonNegativeInt(e.target.value))}
          />
        </label>
        <label className="field-label">
          MP（招式資源）
          <input
            type="number"
            min={0}
            value={stats.mp}
            disabled={disabled}
            onChange={(e) => updateStat('mp', parseNonNegativeInt(e.target.value))}
          />
        </label>
        <label className="field-label">
          EP（指令資源）
          <input
            type="number"
            min={0}
            value={stats.ep}
            disabled={disabled}
            onChange={(e) => updateStat('ep', parseNonNegativeInt(e.target.value))}
          />
        </label>
        <label className="field-label">
          RP（特殊資源）
          <input
            type="number"
            min={0}
            value={stats.rp}
            disabled={disabled}
            onChange={(e) => updateStat('rp', parseNonNegativeInt(e.target.value))}
          />
        </label>
        <label className="field-label">
          General ATK
          <input
            type="number"
            min={0}
            value={stats.generalAtk}
            disabled={disabled}
            onChange={(e) => updateStat('generalAtk', parseNonNegativeInt(e.target.value))}
          />
        </label>
        <label className="field-label">
          Water ATK
          <input
            type="number"
            min={0}
            value={stats.elementalAtk.water}
            disabled={disabled}
            onChange={(e) => updateElementalAtk('water', parseNonNegativeInt(e.target.value))}
          />
        </label>
        <label className="field-label">
          Fire ATK
          <input
            type="number"
            min={0}
            value={stats.elementalAtk.fire}
            disabled={disabled}
            onChange={(e) => updateElementalAtk('fire', parseNonNegativeInt(e.target.value))}
          />
        </label>
        <label className="field-label">
          Earth ATK
          <input
            type="number"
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
