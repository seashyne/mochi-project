// Report Player or World tab backed by D1 /api/v1/reports with accessible post-blur/submit validation

import React, { useEffect, useId, useState } from 'react';
import { Flag, CheckCircle2, AlertCircle, Send, ChevronDown } from 'lucide-react';
import { reportsApi, ReportCategory, ReportTargetType, SubmittedReport } from '../../api/reports';
import type { PlayerPresence } from '../../api/types';
import { useI18n } from '../../i18n/context';

export interface PlayerReportPanelProps {
  peers: PlayerPresence[];
  selfId: string | null;
  gameId?: string;
  roomId?: string;
  initialTarget?: { type: ReportTargetType; userId?: string; username?: string } | null;
}

export const PlayerReportPanel: React.FC<PlayerReportPanelProps> = ({
  peers,
  selfId,
  gameId,
  roomId,
  initialTarget
}) => {
  const { t } = useI18n();
  const baseId = useId();

  const [targetType, setTargetType] = useState<ReportTargetType>(initialTarget?.type ?? 'player');
  const [targetUserId, setTargetUserId] = useState(initialTarget?.userId ?? '');
  const [targetUsername, setTargetUsername] = useState(initialTarget?.username ?? '');
  const [category, setCategory] = useState<ReportCategory>('bug');
  const [description, setDescription] = useState('');
  const [touchedTarget, setTouchedTarget] = useState(false);
  const [touchedDesc, setTouchedDesc] = useState(false);
  const [submittedAttempt, setSubmittedAttempt] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [recentReports, setRecentReports] = useState<SubmittedReport[]>([]);

  useEffect(() => {
    if (!initialTarget) return;
    setTargetType(initialTarget.type);
    setTargetUserId(initialTarget.userId ?? '');
    setTargetUsername(initialTarget.username ?? '');
    if (initialTarget.type === 'player') setCategory('harassment');
  }, [initialTarget]);

  useEffect(() => {
    let active = true;
    reportsApi
      .listMyReports()
      .then((rows) => { if (active) setRecentReports(rows); })
      .catch(() => { /* Guest/offline sessions keep an empty history cleanly */ });
    return () => { active = false; };
  }, []);

  const otherPeers = peers.filter((p) => p.id !== selfId);
  const cleanTarget = targetUsername.trim();
  const cleanDesc = description.trim();
  const targetError =
    targetType === 'player' && (touchedTarget || submittedAttempt) && !cleanTarget
      ? t.pages.reportValidationPlayer
      : null;
  const descError =
    (touchedDesc || submittedAttempt) && cleanDesc.length < 5 ? t.pages.reportValidationDesc : null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittedAttempt(true);
    setStatusMsg(null);
    if ((targetType === 'player' && !cleanTarget) || cleanDesc.length < 5) {
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await reportsApi.submitReport({
        targetType,
        targetUserId: targetType === 'player' ? targetUserId || undefined : undefined,
        targetUsername: targetType === 'player' ? cleanTarget : undefined,
        gameId,
        roomId,
        category,
        description: cleanDesc
      });
      setRecentReports((prev) => [created, ...prev].slice(0, 5));
      setDescription('');
      setTouchedDesc(false);
      setSubmittedAttempt(false);
      setStatusMsg({ kind: 'ok', text: t.pages.reportSubmittedOk });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to submit report';
      setStatusMsg({ kind: 'err', text: msg });
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      <form onSubmit={handleSubmit} noValidate className="p-4 rounded-2xl bg-[color:var(--player-hover)] border border-[color:var(--player-hud-border)] space-y-3.5">
        <fieldset className="space-y-2">
          <legend className="text-xs font-extrabold mochi-hud-text flex items-center gap-2">
            <Flag className="w-3.5 h-3.5 mochi-hud-accent-text" aria-hidden="true" />
            <span>{t.pages.reportTitle}</span>
          </legend>
          <div className="grid grid-cols-2 gap-2">
            {(['player', 'world'] as ReportTargetType[]).map((kind) => (
              <label
                key={kind}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer transition-colors ${
                  targetType === kind
                    ? 'bg-[color:var(--player-active)] border-[color:var(--player-accent)] mochi-hud-text'
                    : 'bg-[color:var(--player-hover)] border-[color:var(--player-hud-border)] mochi-hud-text-sub mochi-hud-hover-strong'
                }`}
              >
                <input
                  type="radio"
                  name="reportTargetType"
                  value={kind}
                  checked={targetType === kind}
                  onChange={() => setTargetType(kind)}
                  className="accent-[var(--player-accent)]"
                />
                <span>{kind === 'player' ? t.pages.reportTargetPlayer : t.pages.reportTargetWorld}</span>
              </label>
            ))}
          </div>
        </fieldset>

        {targetType === 'player' && (
          <div className="space-y-1.5">
            <label htmlFor={`${baseId}-player`} className="block text-xs font-bold mochi-hud-text">
              {t.pages.reportPlayerSelectLabel} <span aria-hidden="true">*</span>
            </label>
            {otherPeers.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {otherPeers.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      setTargetUserId(p.id);
                      setTargetUsername(p.username);
                      setTouchedTarget(false);
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                      targetUsername === p.username
                        ? 'mochi-hud-accent-btn border-transparent'
                        : 'bg-[color:var(--player-hover)] border-[color:var(--player-hud-border)] mochi-hud-text mochi-hud-hover-strong'
                    }`}
                  >
                    {p.username}
                  </button>
                ))}
              </div>
            )}
            <input
              id={`${baseId}-player`}
              type="text"
              required
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={120}
              value={targetUsername}
              aria-invalid={targetError ? 'true' : undefined}
              aria-describedby={targetError ? `${baseId}-player-err` : undefined}
              onBlur={() => setTouchedTarget(true)}
              onChange={(e) => {
                setTargetUsername(e.target.value);
                setTargetUserId('');
              }}
              className="w-full px-3 py-2 rounded-xl bg-[color:var(--mochi-bg)] border border-[color:var(--player-hud-border)] text-xs mochi-hud-text focus:outline-none focus:border-[color:var(--player-accent)]"
            />
            {targetError && (
              <p id={`${baseId}-player-err`} className="text-[11px] text-rose-300">
                {targetError}
              </p>
            )}
          </div>
        )}

        <div className="space-y-1.5">
          <label htmlFor={`${baseId}-category`} className="block text-xs font-bold mochi-hud-text">
            {t.pages.reportCategoryLabel}
          </label>
          <div className="relative">
            <select
              id={`${baseId}-category`}
              value={category}
              onChange={(e) => setCategory(e.target.value as ReportCategory)}
              className="w-full appearance-none pe-9 px-3 py-2.5 rounded-xl bg-[color:var(--mochi-bg)] border border-[color:var(--player-hud-border)] text-xs mochi-hud-text focus:outline-none focus:border-[color:var(--player-accent)]"
            >
              <option value="cheating">{t.pages.reportCatCheating}</option>
              <option value="harassment">{t.pages.reportCatHarassment}</option>
              <option value="inappropriate">{t.pages.reportCatInappropriate}</option>
              <option value="bug">{t.pages.reportCatBug}</option>
              <option value="other">{t.pages.reportCatOther}</option>
            </select>
            <ChevronDown
              className="w-4 h-4 mochi-hud-text-sub pointer-events-none absolute end-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label htmlFor={`${baseId}-desc`} className="text-xs font-bold mochi-hud-text">
              {t.pages.reportDetailsLabel} <span aria-hidden="true">*</span>
            </label>
            <span className="font-mono text-[10px] mochi-hud-text-sub tabular-nums">
              {description.trim().length}/1000
            </span>
          </div>
          <textarea
            id={`${baseId}-desc`}
            rows={3}
            required
            minLength={5}
            maxLength={1000}
            placeholder={t.pages.reportDetailsPlaceholder}
            value={description}
            aria-invalid={descError ? 'true' : undefined}
            aria-describedby={descError ? `${baseId}-desc-err` : undefined}
            onBlur={() => setTouchedDesc(true)}
            onChange={(e) => setDescription(e.target.value)}
            className="w-full px-3 py-2 rounded-xl bg-[color:var(--mochi-bg)] border border-[color:var(--player-hud-border)] text-xs mochi-hud-text placeholder:text-[color:var(--player-hud-text-muted)] resize-y focus:outline-none focus:border-[color:var(--player-accent)]"
          />
          {descError && (
            <p id={`${baseId}-desc-err`} className="text-[11px] text-rose-300">
              {descError}
            </p>
          )}
        </div>

          {statusMsg && (
          <div role="status" aria-live="polite"
            className={`flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold ${
              statusMsg.kind === 'ok'
                ? 'bg-emerald-500/15 text-emerald-200 border border-emerald-500/30'
                : 'bg-rose-500/15 text-rose-200 border border-rose-500/30'
            }`}
          >
            {statusMsg.kind === 'ok'
              ? <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              : <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />}
            <span>{statusMsg.text}</span>
          </div>
        )}

        <button
          type="submit"
          disabled={isSubmitting}
          className="mochi-hud-btn mochi-hud-accent-btn px-4 text-xs font-extrabold shadow-lg disabled:opacity-50"
        >
          <Send className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{isSubmitting ? t.pages.reportSubmittingBtn : t.pages.reportSubmitBtn}</span>
        </button>
      </form>

      {/* Recent User Reports History */}
      <div className="p-3.5 rounded-2xl bg-[color:var(--player-hover)] border border-[color:var(--player-hud-border)] space-y-2">
        <div className="text-[11px] font-bold uppercase tracking-wider mochi-hud-text-sub">
          {t.pages.reportRecentTitle}
        </div>
        {recentReports.length === 0 ? (
          <p className="text-xs mochi-hud-text-sub">{t.pages.reportRecentEmpty}</p>
        ) : (
          <div className="space-y-1.5">
            {recentReports.slice(0, 4).map((rep) => (
              <div
                key={rep.id}
                className="flex items-center justify-between gap-3 px-2.5 py-2 rounded-xl bg-[color:var(--player-hover)] text-xs"
              >
                <div className="min-w-0">
                  <span className="font-bold mochi-hud-text">
                    {rep.targetType === 'player' ? rep.targetUsername : t.pages.reportTargetWorld}
                  </span>
                  <span className="mochi-hud-text-sub"> · {rep.description}</span>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-[color:var(--player-hover)] mochi-hud-text-sub shrink-0">
                  {rep.status}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
