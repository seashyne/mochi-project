// Mochi Coins Wallet and Transaction Ledger History Modal

import React, { useCallback, useEffect, useState } from 'react';
import { Coins, X, ArrowUpRight, ArrowDownLeft, Clock } from 'lucide-react';
import { Wallet, CoinLedgerEntry } from '../../api/shopTypes';
import { shopApi } from '../../api/shop';
import { useOptionalI18n } from '../../i18n/context';
import { bundledCatalog } from '../../i18n/registry';
import { WalletTopupPanel } from './WalletTopupPanel';
import { CoinIcon } from '../common/CoinIcon';

export interface WalletModalProps {
  isOpen: boolean;
  onClose: () => void;
  token?: string;
  initialBalance?: number;
  onOpenTopupPage?: () => void;
}

export const WalletModal: React.FC<WalletModalProps> = ({
  isOpen,
  onClose,
  token,
  initialBalance = 0,
  onOpenTopupPage
}) => {
  const i18n = useOptionalI18n();
  const p = (i18n?.t ?? bundledCatalog('en')).pages;
  const w = (i18n?.t ?? bundledCatalog('en')).wallet;
  const [tab, setTab] = useState<'ledger' | 'topup' | 'payout'>('ledger');
  const [wallet, setWallet] = useState<Wallet | null>(null);
  const [ledger, setLedger] = useState<CoinLedgerEntry[]>([]);
  const [loading, setLoading] = useState(false);

  const loadWallet = useCallback(() => {
    setLoading(true);
    Promise.all([
      shopApi.getWallet(token).catch(() => null),
      shopApi.getLedger(token).catch(() => [])
    ]).then(([wRes, lRes]) => {
      if (wRes) setWallet(wRes);
      if (lRes) setLedger(lRes);
      setLoading(false);
    });
  }, [token]);

  useEffect(() => {
    if (isOpen) loadWallet();
  }, [isOpen, loadWallet]);

  if (!isOpen) return null;

  const currentBalance = wallet ? wallet.balance : initialBalance;
  const earnedBalance = wallet ? wallet.earnedBalance : 0;

  return (
    <div
      data-testid="wallet-modal"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-md"
    >
      <div className="mochi-modal-pop relative w-full max-w-md bg-[var(--mochi-panel)] border border-[color:var(--mochi-border-light)] rounded-2xl p-6 shadow-2xl space-y-5">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400">
              <CoinIcon className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[color:var(--mochi-text)]">Mochi Wallet</h2>
              <p className="text-xs text-[color:var(--mochi-text-muted)]">Currency & Economy Ledger</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={w.close}
            className="p-1.5 rounded-lg text-[color:var(--mochi-text-muted)] hover:text-[color:var(--mochi-text)] hover:bg-[var(--mochi-card)] transition-colors"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Balance cards */}
        <div className="grid grid-cols-2 gap-3">
          <div className="p-4 rounded-xl bg-[var(--mochi-surface)] border border-[color:var(--mochi-border)] space-y-1">
            <span className="text-[11px] font-semibold text-[color:var(--mochi-text-muted)] uppercase tracking-wider">
              Total Balance
            </span>
            <div className="flex items-center gap-1.5 text-xl font-black text-amber-500 dark:text-amber-400 font-mono tabular-nums">
              <Coins className="w-5 h-5 text-amber-500 shrink-0" aria-hidden="true" />
              <span>{`${currentBalance.toLocaleString()} MC`}</span>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-[var(--mochi-surface)] border border-[color:var(--mochi-border)] space-y-1">
            <span className="text-[11px] font-semibold text-[color:var(--mochi-text-muted)] uppercase tracking-wider">
              Creator Revenue
            </span>
            <div className="flex items-center gap-1.5 text-xl font-black text-emerald-500 dark:text-emerald-400 font-mono tabular-nums">
              <span>{`${earnedBalance.toLocaleString()} MC`}</span>
            </div>
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1.5 border-b border-[color:var(--mochi-border)] pb-2 text-xs">
          {([
            ['ledger', p.walletBalanceTab],
            ['topup', p.walletTopupTab],
            ['payout', p.walletPayoutTab]
          ] as const).map(([key, label]) => (
            <button key={key} type="button" onClick={() => setTab(key)} data-active={tab === key} className="mochi-tab text-xs">
              {label}
            </button>
          ))}
        </div>

        {tab === 'ledger' ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-[color:var(--mochi-text-muted)]">
              <span className="font-semibold uppercase tracking-wider">{w.recentTransactions}</span>
              <span className="flex items-center gap-1">
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{w.auditLedger}</span>
              </span>
            </div>

            <div className="max-h-48 overflow-y-auto space-y-2 pe-1">
              {loading ? (
                <div className="text-center py-6 text-xs text-[color:var(--mochi-text-muted)]">{w.loadingTx}</div>
              ) : ledger.length === 0 ? (
                <div className="text-center py-6 text-xs text-[color:var(--mochi-text-muted)]">{w.emptyTx}</div>
              ) : (
                ledger.map((entry) => {
                  const isPositive = entry.delta > 0;
                  return (
                    <div
                      key={entry.id}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-[var(--mochi-surface)] border border-[color:var(--mochi-border)] text-xs"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <div
                          className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                            isPositive
                              ? 'bg-emerald-500/15 text-emerald-400'
                              : 'bg-rose-500/15 text-rose-400'
                          }`}
                        >
                          {isPositive ? <ArrowDownLeft className="w-3.5 h-3.5" aria-hidden="true" /> : <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />}
                        </div>
                        <div className="truncate max-w-[180px]">
                          <p className="font-medium text-[color:var(--mochi-text)] truncate">{entry.reason}</p>
                          <p className="text-[10px] text-[color:var(--mochi-text-muted)]">{new Date(entry.createdAt).toLocaleDateString()}</p>
                        </div>
                      </div>
                      <span
                        className={`font-mono font-bold tabular-nums ${
                          isPositive ? 'text-emerald-500 dark:text-emerald-400' : 'text-[color:var(--mochi-text-sub)]'
                        }`}
                      >
                        {isPositive ? `+${entry.delta}` : entry.delta} MC
                      </span>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        ) : (
          <WalletTopupPanel mode={tab} token={token} earnedBalance={earnedBalance} onWalletUpdated={loadWallet} />
        )}

        <div className="space-y-2">
          {onOpenTopupPage && (
            <button
              type="button"
              data-testid="wallet-open-topup-page-btn"
              onClick={() => { onOpenTopupPage(); onClose(); }}
              className="mochi-btn-primary w-full py-2.5 rounded-xl text-xs font-bold"
            >
              {w.openTopupPage}
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="mochi-btn-secondary w-full py-2.5 rounded-xl text-xs font-semibold"
          >
            {w.close}
          </button>
        </div>
      </div>
    </div>
  );
};
