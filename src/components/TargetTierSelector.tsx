import { TIERS } from '../core';
import type { TargetTier } from '../core';
import { TIER_LABELS } from '../lib/labels';

// 目標SVの3択（少なめ / 基本形 / 多め）。選択で全日の過不足判定の基準が変わる。
export function TargetTierSelector({
  tier,
  onChange,
}: {
  tier: TargetTier;
  onChange: (tier: TargetTier) => void;
}) {
  return (
    <fieldset className="tier">
      <legend>目標SV（1日のめやす）</legend>
      <div className="tier-options">
        {TIERS.map((t) => (
          <label key={t} className={t === tier ? 'tier-option is-selected' : 'tier-option'}>
            <input
              type="radio"
              name="target-tier"
              value={t}
              checked={t === tier}
              onChange={() => onChange(t)}
            />
            {TIER_LABELS[t]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
