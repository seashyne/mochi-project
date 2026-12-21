// Live Account Sessions Strip: shows devices/windows concurrently signed into the same Mochi account.
import React from 'react';
import { Monitor, Laptop, Smartphone, LogOut } from 'lucide-react';
import { useAccountSessionsStore } from '../../store/useAccountSessionsStore';
import { useI18n } from '../../i18n/context';
import { useAuthStore } from '../../store/useAuthStore';
import { UserAvatar } from './UserAvatar';

export interface AccountSessionsStripProps {
  compact?: boolean;
  bare?: boolean;
  tone?: 'portal' | 'studio';
  onStatusMessage?: (msg: string) => void;
}

export const AccountSessionsStrip: React.FC<AccountSessionsStripProps> = ({
  compact = false,
  bare = false,
  tone = 'portal',
  onStatusMessage
}) => {
  const { t } = useI18n();
  const user = useAuthStore((s) => s.user);
  const token = useAuthStore((s) => s.token);
  const sessions = useAccountSessionsStore((s) => s.sessions);
  const revokeSession = useAccountSessionsStore((s) => s.revokeSession);

  if (!user) return null;

  const isStudio = tone === 'studio';
  const boxClass = isStudio
    ? 'bg-studio-panel border border-studio-border text-studio-text'
    : 'bg-[var(--mochi-surface)] border border-[color:var(--mochi-border)] text-[color:var(--mochi-text)]';
  const mutedClass = isStudio ? 'text-studio-muted' : 'text-[color:var(--mochi-text-muted)]';

  const handleRevoke = async (sessionId: string) => {
    const ok = await revokeSession(sessionId, token);
    if (ok && onStatusMessage) {
      onStatusMessage(t.pages.activeDeviceSignOutOk);
    }
  };

  if (sessions.length === 0) {
    return compact ? null : (
      <p className={`text-xs ${mutedClass}`}>{t.pages.activeDeviceEmpty}</p>
    );
  }

  return (
    <div data-testid="account-sessions-strip" className={bare ? '' : `rounded-xl p-2.5 ${boxClass}`}>
      {!bare && (
        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="text-[11px] font-semibold tracking-tight">
            {isStudio ? t.team.activeDevicesHeader : t.pages.activeDevicesTitle}
          </span>
          <span className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full ${isStudio ? 'bg-studio-bg text-studio-muted' : 'bg-[var(--mochi-card)] text-[color:var(--mochi-text-sub)]'}`}>
            {sessions.length}
          </span>
        </div>
      )}
      <div className={compact ? 'space-y-1.5 max-h-40 overflow-y-auto' : 'space-y-2'}>
        {sessions.slice(0, compact ? 4 : 12).map((session) => {
          const SurfaceIcon =
            session.surface === 'studio'
              ? Laptop
              : session.surface === 'mobile'
                ? Smartphone
                : Monitor;
          return (
            <div
              key={session.id}
              data-testid={`account-session-row-${session.id}`}
              className={`flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 ${
                isStudio ? 'bg-studio-bg/80 border border-studio-border/70' : 'bg-[var(--mochi-card)] border border-[color:var(--mochi-border)]'
              }`}
            >
              <div className="flex items-center gap-2 min-w-0">
                <UserAvatar
                  name={user.displayName || user.username}
                  avatarUrl={session.avatarUrl ?? user.avatarUrl}
                  size="xs"
                  online={session.online}
                  tone={tone}
                />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <SurfaceIcon className={`w-3 h-3 shrink-0 ${mutedClass}`} aria-hidden="true" />
                    <span className="text-xs font-medium truncate">{session.deviceLabel}</span>
                    {session.isCurrent && (
                      <span className={`text-[10px] px-1.5 py-0.2 rounded font-semibold shrink-0 ${
                        isStudio ? 'bg-studio-accent/20 text-studio-accent' : 'bg-tone-accent/20 text-tone-hud'
                      }`}>
                        {t.pages.activeDeviceCurrentBadge}
                      </span>
                    )}
                  </div>
                  {!compact && session.ipHint && (
                    <div className={`text-[10px] ${mutedClass}`}>
                      {session.online ? t.pages.activeDeviceOnlineBadge : t.pages.activeDeviceIdleBadge} • {session.ipHint}
                    </div>
                  )}
                </div>
              </div>
              {!session.isCurrent && (
                <button
                  type="button"
                  onClick={() => void handleRevoke(session.id)}
                  aria-label={`${t.pages.activeDeviceSignOutBtn}: ${session.deviceLabel}`}
                  className={`inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-1 rounded-md transition-colors cursor-pointer shrink-0 ${
                    isStudio
                      ? 'text-studio-muted hover:text-studio-text hover:bg-studio-hover border border-studio-border'
                      : 'text-[color:var(--mochi-text-sub)] hover:text-rose-500 hover:bg-rose-500/15 border border-[color:var(--mochi-border)]'
                  }`}
                >
                  <LogOut className="w-3 h-3" aria-hidden="true" />
                  {!compact && <span>{t.pages.activeDeviceSignOutBtn}</span>}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
