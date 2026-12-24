// Generic property grid controls used by the Properties dock. Rows are declared
// as data so services and objects share one renderer.

import React, { useState } from 'react';
import { ChevronDown, ChevronRight } from 'lucide-react';
import type { CustomSkyboxFormat, SkyboxPresetId } from '@/engine/environment/environmentTypes';
import type { SharedFieldKey } from '@/engine/studio/sharedPropertyFields';
import { BufferedTextField, CodeField, SwatchField } from './propertyExtraFields';
import { ScrubAxisInput, ScrubVector3Field } from './ScrubNumberField';
import { SkyboxPickerField } from './SkyboxPickerField';
import { StudioMixedBadge, StudioMixedDash } from './StudioMixedBadge';
import type { CustomSkyboxPatch } from './CustomSkyboxField';

export type PropertyControl =
  | { type: 'number'; value: number; onChange: (value: number) => void; step?: number; min?: number; max?: number; suffix?: string }
  | { type: 'slider'; value: number; onChange: (value: number) => void; min: number; max: number; step: number; format?: (value: number) => string }
  | { type: 'toggle'; value: boolean; onChange: (value: boolean) => void }
  | { type: 'color'; value: string; onChange: (value: string) => void }
  | { type: 'swatches'; value: string; onChange: (value: string) => void; presets: string[] }
  | { type: 'select'; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void }
  | { type: 'text'; value: string; onChange: (value: string) => void }
  | { type: 'code'; value: string; onChange: (value: string) => void; rows?: number; placeholder?: string }
  | { type: 'vector3'; value: { x: number; y: number; z: number }; onChange: (value: { x: number; y: number; z: number }) => void; step?: number; min?: number; max?: number; resetValue?: number }
  | {
      type: 'skybox';
      value: SkyboxPresetId;
      onChange: (value: SkyboxPresetId) => void;
      customSkyboxUrl?: string;
      customSkyboxAccessId?: string;
      customSkyboxFormat?: CustomSkyboxFormat;
      onCustomSkyboxChange?: (patch: CustomSkyboxPatch) => void;
    }
  | { type: 'readonly'; value: string };

export interface PropertyRowDef {
  key: string;
  label: string;
  control: PropertyControl;
  /** Shared fields this row edits. A multi-selection that disagrees on one of them marks the row mixed. */
  sharedKeys?: SharedFieldKey[];
  selectOptionsOverride?: { value: string; label: string }[];
  renderOverride?: () => React.ReactNode;
  extraBelow?: React.ReactNode;
}

export interface PropertyGroupDef {
  title: string;
  rows: PropertyRowDef[];
}

const inputClass =
  'studio-control w-full min-w-0 bg-studio-bg border border-studio-border tabular-nums text-studio-text focus:outline-none focus:border-studio-accent';

export const PropertyControlView: React.FC<{
  control: PropertyControl;
  /** The selection disagrees on this value, so the control shows no definite state. */
  mixed?: boolean;
  mixedTitle?: string;
}> = ({ control, mixed = false, mixedTitle }) => {
  switch (control.type) {
    case 'number':
      return (
        <ScrubAxisInput
          value={control.value}
          onChange={control.onChange}
          step={control.step}
          min={control.min}
          max={control.max}
          decimals={3}
          suffix={control.suffix}
        />
      );
    case 'slider':
      return (
        <div className="flex items-center gap-2">
          <input
            type="range"
            min={control.min}
            max={control.max}
            step={control.step}
            value={control.value}
            style={
              {
                '--control-value': control.value,
                '--attr-min': control.min,
                '--attr-max': control.max
              } as React.CSSProperties
            }
            onChange={(event) => control.onChange(Number(event.target.value))}
            className="studio-slider"
          />
          <span className="px-1.5 py-[1px] rounded bg-studio-bg text-[10px] font-medium tabular-nums text-studio-text min-w-[44px] text-end shrink-0">
            {control.format ? control.format(control.value) : control.value.toFixed(2)}
          </span>
        </div>
      );
    case 'toggle':
      if (mixed) {
        return (
          <button
            type="button"
            onClick={() => control.onChange(!control.value)}
            role="switch"
            aria-checked="mixed"
            title={mixedTitle}
            className="w-8 h-4 rounded-full border border-dashed border-studio-warning/70 bg-studio-bg relative transition-studio-transform duration-fast ease-studio-out"
          >
            <StudioMixedDash title={mixedTitle} />
          </button>
        );
      }
      return (
        <button
          type="button"
          onClick={() => control.onChange(!control.value)}
          className={`w-8 h-4 rounded-full border transition-studio-transform duration-fast ease-studio-out relative ${
            control.value
              ? 'bg-studio-accent/75 border-studio-accent'
              : 'bg-studio-bg border-studio-border'
          }`}
          role="switch"
          aria-checked={control.value}
        >
          <span
            className={`absolute top-[1.5px] w-3 h-3 rounded-full bg-studio-text shadow-sm transition-studio-transform duration-fast ease-studio-out ${
              control.value ? 'start-[16px]' : 'start-[2px]'
            }`}
          />
        </button>
      );
    case 'color':
      return (
        <div className="flex items-center gap-1.5">
          <input
            type="color"
            value={control.value}
            onChange={(event) => control.onChange(event.target.value)}
            className="w-6 h-4 rounded-[3px] bg-transparent border border-studio-border cursor-pointer p-0"
          />
          <span className="text-[10px] font-mono text-studio-muted uppercase">{control.value}</span>
        </div>
      );
    case 'select':
      return (
        <select
          value={control.value}
          onChange={(event) => control.onChange(event.target.value)}
          className={inputClass}
        >
          {control.options.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      );
    case 'text':
      return <BufferedTextField value={control.value} onChange={control.onChange} className={inputClass} />;
    case 'swatches':
      return <SwatchField value={control.value} onChange={control.onChange} presets={control.presets} />;
    case 'code':
      return (
        <CodeField
          value={control.value}
          onChange={control.onChange}
          rows={control.rows}
          placeholder={control.placeholder}
        />
      );
    case 'vector3':
      return (
        <ScrubVector3Field
          value={control.value}
          onChange={control.onChange}
          step={control.step}
          min={control.min}
          max={control.max}
          resetValue={control.resetValue}
        />
      );
    case 'skybox':
      return (
        <SkyboxPickerField
          value={control.value}
          onChange={control.onChange}
          customSkyboxUrl={control.customSkyboxUrl}
          customSkyboxAccessId={control.customSkyboxAccessId}
          customSkyboxFormat={control.customSkyboxFormat}
          onCustomSkyboxChange={control.onCustomSkyboxChange}
        />
      );
    case 'readonly':
    default:
      return <span className="text-[11px] font-mono text-studio-muted truncate">{control.value}</span>;
  }
};

export const PropertyGroupsView: React.FC<{
  groups: PropertyGroupDef[];
  filter?: string;
  /** Shared fields the current multi-selection disagrees on. */
  mixedKeys?: ReadonlySet<SharedFieldKey>;
  /** Localized label for a row whose shared value differs across the selection. */
  mixedLabel?: string;
  /** Localized explanation for the mixed state. */
  mixedTitle?: string;
}> = ({
  groups,
  filter = '',
  mixedKeys,
  mixedLabel = 'Mixed',
  mixedTitle
}) => {
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const needle = filter.trim().toLowerCase();

  return (
    <div className="divide-y divide-studio-border/50">
      {groups.map((group) => {
        const rows = needle
          ? group.rows.filter((row) => row.label.toLowerCase().includes(needle))
          : group.rows;
        if (rows.length === 0) return null;
        const isClosed = !needle && Boolean(collapsed[group.title]);

        return (
          <div key={group.title} className="py-1">
            <button
              type="button"
              onClick={() => setCollapsed((prev) => ({ ...prev, [group.title]: !prev[group.title] }))}
              className="w-full flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider text-studio-muted hover:text-studio-text bg-studio-bg/60 transition-studio-transform duration-fast ease-studio-out"
            >
              {isClosed ? <ChevronRight className="w-3 h-3 shrink-0" /> : <ChevronDown className="w-3 h-3 shrink-0" />}
              <span>{group.title}</span>
            </button>
            {!isClosed &&
              rows.map((row) => {
                const effectiveControl: PropertyControl =
                  row.control.type === 'select' && row.selectOptionsOverride
                    ? { ...row.control, options: row.selectOptionsOverride }
                    : row.control;

                const isMixed = Boolean(
                  row.sharedKeys?.some((field) => mixedKeys?.has(field))
                );

                return effectiveControl.type === 'vector3' ? (
                  <div key={row.key} className="px-3 py-1.5 space-y-1 hover:bg-studio-card/30">
                    <div className="text-xs text-studio-muted font-medium flex items-center gap-1.5">
                      {row.label}
                      {isMixed && <StudioMixedBadge label={mixedLabel} title={mixedTitle} />}
                    </div>
                    {row.renderOverride ? row.renderOverride() : <PropertyControlView control={effectiveControl} mixed={isMixed} mixedTitle={mixedTitle} />}
                    {row.extraBelow}
                  </div>
                ) : (
                  <div key={row.key} className="px-3 py-1.5 hover:bg-studio-card/30">
                    <div className="flex items-center gap-2">
                      <span className="w-[36%] shrink-0 text-xs text-studio-muted truncate" title={row.label}>
                        {row.label}
                      </span>
                      {isMixed && <StudioMixedBadge label={mixedLabel} title={mixedTitle} />}
                      <div className="flex-1 min-w-0">
                        {row.renderOverride ? row.renderOverride() : <PropertyControlView control={effectiveControl} mixed={isMixed} mixedTitle={mixedTitle} />}
                      </div>
                    </div>
                    {row.extraBelow}
                  </div>
                );
              })}
          </div>
        );
      })}
    </div>
  );
};
