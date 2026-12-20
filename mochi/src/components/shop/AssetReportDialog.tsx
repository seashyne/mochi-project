// Player-facing "Report" dialog for a shop item. Submits to
// POST /api/v1/avatar-assets/reports which feeds the Admin Portal queue.

import React, { useState } from 'react';
import { Flag, X } from 'lucide-react';
import type { ShopItem } from '../../api/shopTypes';
import {
  assetReportApi,
  ASSET_REPORT_MIN_DESCRIPTION,
  type AssetReportWhy
} from '../../api/assetReports';

export interface AssetReportDialogLabels {
  title: string;
  intro: string;
  whyLabel: string;
  whyOptions: Record<AssetReportWhy, string>;
  detailsLabel: string;
  placeholder: string;
  submit: string;
  submitting: string;
  cancel: string;
  close: string;
  signIn: string;
  errorShort: string;
  errorGeneric: string;
}

export interface AssetReportDialogProps {
  item: ShopItem | null;
  token: string | null;
  labels: AssetReportDialogLabels;
  openAuth?: () => void;
  onClose: () => void;
  onSubmitted?: (item: ShopItem) => void;
}

const WHY_ORDER: AssetReportWhy[] = ['inappropriate', 'stolen_art', 'spam', 'bug', 'other'];

export const AssetReportDialog: React.FC<AssetReportDialogProps> = ({
  item, token, labels, openAuth, onClose, onSubmitted
}) => {
  const [why, setWhy] = useState<AssetReportWhy>('inappropriate');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!item) return null;

  const submit = async () => {
    const clean = description.trim();
    if (clean.length < ASSET_REPORT_MIN_DESCRIPTION) {
      setError(labels.errorShort);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await assetReportApi.submit({ assetId: item.id, why, description: clean });
      setDescription('');
      onSubmitted?.(item);
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error && err.message ? err.message : labels.errorGeneric);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={labels.title}
      data-testid="asset-report-dialog"
    >
      <div className="w-full max-w-sm bg-[var(--mochi-card)] border border-[color:var(--mochi-border)] rounded-2xl p-5 shadow-2xl space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <Flag className="w-4 h-4 text-[color:var(--mochi-blue)] shrink-0" aria-hidden="true" />
            <h3 className="font-bold text-sm text-[color:var(--mochi-text)] truncate">
              {labels.title}: {item.name}
            </h3>
          </div>
          <button type="button" onClick={onClose} aria-label={labels.close} className="mochi-btn-ghost p-1">
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {!token ? (
          <>
            <p className="text-xs text-[color:var(--mochi-text-sub)]">{labels.signIn}</p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={onClose} className="mochi-btn-secondary px-3 py-1.5 rounded-lg text-xs">
                {labels.cancel}
              </button>
              <button
                type="button"
                onClick={() => { onClose(); openAuth?.(); }}
                className="mochi-btn-primary px-3.5 py-1.5 rounded-lg text-xs font-bold"
              >
                {labels.signIn}
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="text-xs leading-relaxed text-[color:var(--mochi-text-sub)]">{labels.intro}</p>
            <label className="block text-xs font-semibold text-[color:var(--mochi-text)] space-y-1">
              <span>{labels.whyLabel}</span>
              <select
                value={why}
                onChange={(e) => setWhy(e.target.value as AssetReportWhy)}
                className="mochi-input-soft w-full"
                aria-label={labels.whyLabel}
              >
                {WHY_ORDER.map((key) => (
                  <option key={key} value={key}>{labels.whyOptions[key]}</option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-semibold text-[color:var(--mochi-text)] space-y-1">
              <span>{labels.detailsLabel}</span>
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder={labels.placeholder}
                aria-label={labels.detailsLabel}
                maxLength={1000}
                rows={3}
                className="mochi-input-soft w-full resize-none"
              />
            </label>
            {error && (
              <p role="alert" className="text-xs text-rose-600 dark:text-rose-300">{error}</p>
            )}
            <div className="flex justify-end gap-2 pt-1">
              <button type="button" onClick={onClose} className="mochi-btn-secondary px-3 py-1.5 rounded-lg text-xs">
                {labels.cancel}
              </button>
              <button
                type="button"
                onClick={() => void submit()}
                disabled={submitting}
                data-testid="asset-report-submit"
                className="mochi-btn-primary px-3.5 py-1.5 rounded-lg text-xs font-bold disabled:opacity-50"
              >
                {submitting ? labels.submitting : labels.submit}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
