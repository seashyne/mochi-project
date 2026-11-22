// M32 Multi-Client Local Playtest Simulator (2-4 virtual clients syncing leaderstats & RPCs).

import React, { useState } from 'react';
import { Radio, Send, Users } from 'lucide-react';

export interface SimClientPeer {
  id: string;
  name: string;
  x: number;
  z: number;
  coins: number;
  lastRpc: string;
}

export interface StudioMultiPlaytestProps {
  clientCount: number;
  onLog?: (msg: string) => void;
}

export const StudioMultiPlaytest: React.FC<StudioMultiPlaytestProps> = ({ clientCount, onLog }) => {
  const count = Math.max(2, Math.min(4, clientCount));
  const [peers, setPeers] = useState<SimClientPeer[]>(() =>
    Array.from({ length: count }, (_, i) => ({
      id: `sim_${i + 1}`,
      name: `Player_${i + 1}`,
      x: i * 2,
      z: 0,
      coins: i === 0 ? 10 : 0,
      lastRpc: 'Ready'
    }))
  );

  const visible = peers.slice(0, count);

  const broadcastFrom = (senderIdx: number, eventName: string) => {
    setPeers((prev) =>
      prev.map((p, i) => ({
        ...p,
        coins: i === senderIdx ? p.coins + 5 : p.coins,
        x: i === senderIdx ? Number((p.x + 0.8).toFixed(1)) : p.x,
        lastRpc: `${prev[senderIdx]?.name ?? 'P1'} -> ${eventName}`
      }))
    );
    onLog?.(`[MultiClient x${count}] RemoteEvent "${eventName}" replicated from Player_${senderIdx + 1}`);
  };

  return (
    <div className="p-3 bg-studio-bg border-t border-studio-border text-studio-text space-y-2">
      <div className="flex items-center justify-between text-xs font-bold">
        <span className="inline-flex items-center gap-1.5 text-studio-accent">
          <Users className="w-3.5 h-3.5" /> Multi-Client Sync ({count} Local Peers)
        </span>
        <span className="font-mono text-[10px] text-studio-muted">In-Memory Room Bus</span>
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        {visible.map((peer, idx) => (
          <div key={peer.id} className="p-2.5 rounded-lg bg-studio-panel border border-studio-border space-y-1.5 text-[11px]">
            <div className="flex items-center justify-between font-bold">
              <span>{peer.name}</span>
              <span className="font-mono text-studio-accent">{peer.coins} MC</span>
            </div>
            <p className="font-mono text-[10px] text-studio-muted">pos ({peer.x}, 0, {peer.z})</p>
            <p className="text-[10px] text-studio-muted truncate flex items-center gap-1"><Radio className="w-3 h-3 text-studio-success" /> {peer.lastRpc}</p>
            <button
              type="button"
              onClick={() => broadcastFrom(idx, 'SyncTest')}
              className="w-full py-1 rounded bg-studio-accent/20 border border-studio-accent/40 text-[10px] font-bold inline-flex items-center justify-center gap-1"
            >
              <Send className="w-3 h-3" /> Fire Remote
            </button>
          </div>
        ))}
      </div>
    </div>
  );
};
