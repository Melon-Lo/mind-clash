import { useState } from 'react';

import { createBattleConfig,DEFAULT_BATTLE_CONFIG } from '../../config/battle-config.ts';
import { type BattleConfig,MIN_REQUIRED_COMMAND_SLOTS } from '../../domain/types/battle-config.ts';
import { COMMAND_TYPES, type CommandType } from '../../domain/types/command.ts';

interface BattleConfigEditorProps {
  readonly config: BattleConfig;
  readonly disabled: boolean;
  readonly onChange: (nextConfig: BattleConfig) => void;
}

function parseNonNegativeNumber(raw: string): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) {
    return 0;
  }
  return num;
}

function parseNonNegativeInt(raw: string): number {
  return Math.floor(parseNonNegativeNumber(raw));
}

export function BattleConfigEditor({ config, disabled, onChange }: BattleConfigEditorProps) {
  const [isOpen, setIsOpen] = useState(false);

  const applySampleTestPreset = () => {
    onChange(
      createBattleConfig({
        requiredCommandSlots: 6,
        commandPool: { AW: 2, AF: 2, AE: 2, D: 1, B: 1 },
        damage: {
          baseAttackDamage: { water: 5, fire: 5, earth: 5 },
          defendVsBreakGeneralAtkMultiplier: 2,
        },
        rp: {
          sameAttributeClashLoss: 4,
          attackVsDefendAttackerLoss: 3,
          attackVsDefendDefenderGain: 2,
          defendVsBreakDefenderLoss: 5,
        },
        ep: {
          commandCost: { AW: 1, AF: 1, AE: 1, D: 1, B: 1 },
          attackSuccessRecovery: 1,
          defendVsBreakGain: 3,
        },
        skills: config.skills.map((skill) => ({
          ...skill,
          mpCost: 3,
        })),
      }),
    );
  };

  const resetToUnconfiguredDefaults = () => {
    onChange(DEFAULT_BATTLE_CONFIG);
  };

  return (
    <div className="panel-card">
      <div className="row-actions" style={{ justifyContent: 'space-between' }}>
        <div>
          <h3 style={{ margin: 0 }}>戰鬥規則與尚未定案參數設定（測試用 Config）</h3>
          <span className="muted">
            預設全為尚未定案之 0 / 中性佔位數值；可在此直接調整未定案數值以驗證各種規則
          </span>
        </div>
        <div className="row-actions">
          <button
            type="button"
            className="btn btn-sm"
            disabled={disabled}
            onClick={applySampleTestPreset}
          >
            套用測試範例數值
          </button>
          <button
            type="button"
            className="btn btn-sm"
            disabled={disabled}
            onClick={resetToUnconfiguredDefaults}
          >
            重設為未定案預設值
          </button>
          <button type="button" className="btn btn-sm" onClick={() => setIsOpen((prev) => !prev)}>
            {isOpen ? '收合設定面板' : '展開設定面板'}
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="config-section-grid">
          <div className="config-group">
            <h4>回合固定格數與指令庫上限</h4>
            <div className="config-inputs">
              <label className="field-label">
                固定指令格數 (≥ 6)
                <input
                  type="number"
                  min={MIN_REQUIRED_COMMAND_SLOTS}
                  value={config.requiredCommandSlots}
                  disabled={disabled}
                  onChange={(e) => {
                    const nextSlots = Math.max(
                      MIN_REQUIRED_COMMAND_SLOTS,
                      parseNonNegativeInt(e.target.value),
                    );
                    onChange({
                      ...config,
                      requiredCommandSlots: nextSlots,
                    });
                  }}
                />
              </label>
              {COMMAND_TYPES.map((cmd: CommandType) => (
                <label className="field-label" key={cmd}>
                  指令庫 {cmd} 上限
                  <input
                    type="number"
                    min={0}
                    value={config.commandPool[cmd]}
                    disabled={disabled}
                    onChange={(e) =>
                      onChange({
                        ...config,
                        commandPool: {
                          ...config.commandPool,
                          [cmd]: parseNonNegativeInt(e.target.value),
                        },
                      })
                    }
                  />
                </label>
              ))}
            </div>
          </div>

          <div className="config-group">
            <h4>傷害參數（尚未定案）</h4>
            <div className="config-inputs">
              <label className="field-label">
                水攻擊基礎傷害
                <input
                  type="number"
                  min={0}
                  value={config.damage.baseAttackDamage.water}
                  disabled={disabled}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      damage: {
                        ...config.damage,
                        baseAttackDamage: {
                          ...config.damage.baseAttackDamage,
                          water: parseNonNegativeInt(e.target.value),
                        },
                      },
                    })
                  }
                />
              </label>
              <label className="field-label">
                火攻擊基礎傷害
                <input
                  type="number"
                  min={0}
                  value={config.damage.baseAttackDamage.fire}
                  disabled={disabled}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      damage: {
                        ...config.damage,
                        baseAttackDamage: {
                          ...config.damage.baseAttackDamage,
                          fire: parseNonNegativeInt(e.target.value),
                        },
                      },
                    })
                  }
                />
              </label>
              <label className="field-label">
                地攻擊基礎傷害
                <input
                  type="number"
                  min={0}
                  value={config.damage.baseAttackDamage.earth}
                  disabled={disabled}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      damage: {
                        ...config.damage,
                        baseAttackDamage: {
                          ...config.damage.baseAttackDamage,
                          earth: parseNonNegativeInt(e.target.value),
                        },
                      },
                    })
                  }
                />
              </label>
              <label className="field-label">
                破防 General ATK 倍率
                <input
                  type="number"
                  min={0}
                  step={0.5}
                  value={config.damage.defendVsBreakGeneralAtkMultiplier}
                  disabled={disabled}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      damage: {
                        ...config.damage,
                        defendVsBreakGeneralAtkMultiplier: parseNonNegativeNumber(e.target.value),
                      },
                    })
                  }
                />
              </label>
              <label className="field-label">
                RP=0 受傷倍率（已定案）
                <input type="number" value={config.damage.rpZeroDamageMultiplier} disabled />
              </label>
            </div>
          </div>

          <div className="config-group">
            <h4>RP 增減參數（尚未定案）</h4>
            <div className="config-inputs">
              <label className="field-label">
                同屬性雙方減少 RP
                <input
                  type="number"
                  min={0}
                  value={config.rp.sameAttributeClashLoss}
                  disabled={disabled}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      rp: {
                        ...config.rp,
                        sameAttributeClashLoss: parseNonNegativeInt(e.target.value),
                      },
                    })
                  }
                />
              </label>
              <label className="field-label">
                攻對防：攻擊方減少 RP
                <input
                  type="number"
                  min={0}
                  value={config.rp.attackVsDefendAttackerLoss}
                  disabled={disabled}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      rp: {
                        ...config.rp,
                        attackVsDefendAttackerLoss: parseNonNegativeInt(e.target.value),
                      },
                    })
                  }
                />
              </label>
              <label className="field-label">
                攻對防：防禦方增加 RP
                <input
                  type="number"
                  min={0}
                  value={config.rp.attackVsDefendDefenderGain}
                  disabled={disabled}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      rp: {
                        ...config.rp,
                        attackVsDefendDefenderGain: parseNonNegativeInt(e.target.value),
                      },
                    })
                  }
                />
              </label>
              <label className="field-label">
                防對破：防禦方減少 RP
                <input
                  type="number"
                  min={0}
                  value={config.rp.defendVsBreakDefenderLoss}
                  disabled={disabled}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      rp: {
                        ...config.rp,
                        defendVsBreakDefenderLoss: parseNonNegativeInt(e.target.value),
                      },
                    })
                  }
                />
              </label>
            </div>
          </div>

          <div className="config-group">
            <h4>EP 與招式 MP 參數（尚未定案）</h4>
            <div className="config-inputs">
              {COMMAND_TYPES.map((cmd: CommandType) => (
                <label className="field-label" key={`ep-${cmd}`}>
                  {cmd} 預留 EP 消耗
                  <input
                    type="number"
                    min={0}
                    value={config.ep.commandCost[cmd]}
                    disabled={disabled}
                    onChange={(e) =>
                      onChange({
                        ...config,
                        ep: {
                          ...config.ep,
                          commandCost: {
                            ...config.ep.commandCost,
                            [cmd]: parseNonNegativeInt(e.target.value),
                          },
                        },
                      })
                    }
                  />
                </label>
              ))}
              <label className="field-label">
                攻擊成功回復 EP
                <input
                  type="number"
                  min={0}
                  value={config.ep.attackSuccessRecovery}
                  disabled={disabled}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      ep: {
                        ...config.ep,
                        attackSuccessRecovery: parseNonNegativeInt(e.target.value),
                      },
                    })
                  }
                />
              </label>
              <label className="field-label">
                破防成功獲得 EP
                <input
                  type="number"
                  min={0}
                  value={config.ep.defendVsBreakGain}
                  disabled={disabled}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      ep: {
                        ...config.ep,
                        defendVsBreakGain: parseNonNegativeInt(e.target.value),
                      },
                    })
                  }
                />
              </label>
              {config.skills.map((skill, idx) => (
                <label className="field-label" key={skill.id}>
                  招式「{skill.name}」MP
                  <input
                    type="number"
                    min={0}
                    value={skill.mpCost}
                    disabled={disabled}
                    onChange={(e) => {
                      const nextCost = parseNonNegativeInt(e.target.value);
                      onChange({
                        ...config,
                        skills: config.skills.map((item, i) =>
                          i === idx ? { ...item, mpCost: nextCost } : item,
                        ),
                      });
                    }}
                  />
                </label>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
