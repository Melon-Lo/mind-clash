import { useState } from 'react';

import { createBattleConfig, DEFAULT_BATTLE_CONFIG } from '../../config/battle-config.ts';
import {
  BATTLE_LOCATION_IDS,
  type BattleConfig,
  type BattleLocationId,
  MIN_REQUIRED_COMMAND_SLOTS,
} from '../../domain/types/battle-config.ts';
import { COMMAND_TYPES, type CommandType } from '../../domain/types/command.ts';
import { STAGE_BACKGROUNDS } from '../utils/stage-backgrounds.ts';
import {
  BTN_SM_CLASS,
  COMMAND_COLOR_CLASSES,
  FIELD_INPUT_CLASS,
  FIELD_LABEL_CLASS,
  MUTED_TEXT_CLASS,
  PANEL_CARD_CLASS,
} from '../utils/ui-styles.ts';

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

  const resetToDefaultConfig = () => {
    onChange(DEFAULT_BATTLE_CONFIG);
  };

  return (
    <div className={PANEL_CARD_CLASS}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="m-0 text-base text-fg-heading">戰鬥規則與參數設定（測試用 Config）</h3>
          <span className={MUTED_TEXT_CLASS}>
            可在此直接調整各項戰鬥數值、資源消耗與互動參數進行測試
          </span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={BTN_SM_CLASS}
            disabled={disabled}
            onClick={applySampleTestPreset}
          >
            套用測試範例數值
          </button>
          <button
            type="button"
            className={BTN_SM_CLASS}
            disabled={disabled}
            onClick={resetToDefaultConfig}
          >
            回復預設設定
          </button>
          <button type="button" className={BTN_SM_CLASS} onClick={() => setIsOpen((prev) => !prev)}>
            {isOpen ? '收合設定面板' : '展開設定面板'}
          </button>
        </div>
      </div>

      {isOpen && (
        <div className="mt-3 grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-3">
          <div className="rounded-lg border border-border bg-code-bg p-2.5">
            <h4 className="mt-0 mb-2 text-[13px] text-fg-heading">回合固定格數與指令庫上限</h4>
            <div className="grid grid-cols-2 gap-2">
              <label className={FIELD_LABEL_CLASS}>
                戰鬥地點
                <select
                  className={FIELD_INPUT_CLASS}
                  value={config.location ?? 'forest'}
                  disabled={disabled}
                  onChange={(e) => {
                    onChange({
                      ...config,
                      location: e.target.value as BattleLocationId,
                    });
                  }}
                >
                  {BATTLE_LOCATION_IDS.map((locId) => (
                    <option key={locId} value={locId}>
                      {STAGE_BACKGROUNDS[locId].label}
                    </option>
                  ))}
                </select>
              </label>
              <label className={FIELD_LABEL_CLASS}>
                固定指令格數 (≥ 6)
                <input
                  type="number"
                  className={FIELD_INPUT_CLASS}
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
                <label className={FIELD_LABEL_CLASS} key={cmd}>
                  <span className="inline-flex items-center gap-1">
                    指令庫
                    <span
                      className={`inline-block rounded border px-1 font-mono text-[11px] ${COMMAND_COLOR_CLASSES[cmd]}`}
                    >
                      {cmd}
                    </span>
                    上限
                  </span>
                  <input
                    type="number"
                    className={FIELD_INPUT_CLASS}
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

          <div className="rounded-lg border border-border bg-code-bg p-2.5">
            <h4 className="mt-0 mb-2 text-[13px] text-fg-heading">傷害參數</h4>
            <div className="grid grid-cols-2 gap-2">
              <label className={FIELD_LABEL_CLASS}>
                水攻擊基礎傷害
                <input
                  type="number"
                  className={FIELD_INPUT_CLASS}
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
              <label className={FIELD_LABEL_CLASS}>
                火攻擊基礎傷害
                <input
                  type="number"
                  className={FIELD_INPUT_CLASS}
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
              <label className={FIELD_LABEL_CLASS}>
                地攻擊基礎傷害
                <input
                  type="number"
                  className={FIELD_INPUT_CLASS}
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
              <label className={FIELD_LABEL_CLASS}>
                破防 General ATK 倍率
                <input
                  type="number"
                  className={FIELD_INPUT_CLASS}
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
              <label className={FIELD_LABEL_CLASS}>
                RP=0 受傷倍率
                <input
                  type="number"
                  className={FIELD_INPUT_CLASS}
                  min={1}
                  step={0.1}
                  value={config.damage.rpZeroDamageMultiplier}
                  disabled={disabled}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      damage: {
                        ...config.damage,
                        rpZeroDamageMultiplier: Math.max(1, parseNonNegativeNumber(e.target.value)),
                      },
                    })
                  }
                />
              </label>
              <label className={FIELD_LABEL_CLASS}>
                暴擊傷害倍率
                <input
                  type="number"
                  className={FIELD_INPUT_CLASS}
                  min={1}
                  step={0.1}
                  value={config.damage.critDamageMultiplier}
                  disabled={disabled}
                  onChange={(e) =>
                    onChange({
                      ...config,
                      damage: {
                        ...config.damage,
                        critDamageMultiplier: Math.max(1, parseNonNegativeNumber(e.target.value)),
                      },
                    })
                  }
                />
              </label>
            </div>
          </div>

          <div className="rounded-lg border border-border bg-code-bg p-2.5">
            <h4 className="mt-0 mb-2 text-[13px] text-fg-heading">RP 增減參數</h4>
            <div className="grid grid-cols-2 gap-2">
              <label className={FIELD_LABEL_CLASS}>
                同屬性雙方減少 RP
                <input
                  type="number"
                  className={FIELD_INPUT_CLASS}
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
              <label className={FIELD_LABEL_CLASS}>
                攻對防：攻擊方減少 RP
                <input
                  type="number"
                  className={FIELD_INPUT_CLASS}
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
              <label className={FIELD_LABEL_CLASS}>
                攻對防：防禦方增加 RP
                <input
                  type="number"
                  className={FIELD_INPUT_CLASS}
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
              <label className={FIELD_LABEL_CLASS}>
                防對破：防禦方減少 RP
                <input
                  type="number"
                  className={FIELD_INPUT_CLASS}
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

          <div className="rounded-lg border border-border bg-code-bg p-2.5">
            <h4 className="mt-0 mb-2 text-[13px] text-fg-heading">EP 與招式 MP 參數</h4>
            <div className="grid grid-cols-2 gap-2">
              {COMMAND_TYPES.map((cmd: CommandType) => (
                <label className={FIELD_LABEL_CLASS} key={`ep-${cmd}`}>
                  <span className="inline-flex items-center gap-1">
                    <span
                      className={`inline-block rounded border px-1 font-mono text-[11px] ${COMMAND_COLOR_CLASSES[cmd]}`}
                    >
                      {cmd}
                    </span>
                    預留 EP 消耗
                  </span>
                  <input
                    type="number"
                    className={FIELD_INPUT_CLASS}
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
              <label className={FIELD_LABEL_CLASS}>
                攻擊成功回復 EP
                <input
                  type="number"
                  className={FIELD_INPUT_CLASS}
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
              <label className={FIELD_LABEL_CLASS}>
                破防成功獲得 EP
                <input
                  type="number"
                  className={FIELD_INPUT_CLASS}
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
                <label className={FIELD_LABEL_CLASS} key={skill.id}>
                  招式「{skill.name}」MP
                  <input
                    type="number"
                    className={FIELD_INPUT_CLASS}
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
