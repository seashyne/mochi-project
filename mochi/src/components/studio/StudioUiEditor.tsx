// M32 Visual WYSIWYG 2D UI Editor inside Studio: ScreenGui Frame, TextLabel, TextButton,
// TextBox with snap guides, Scale/Offset toggle, device preview & Lua ScreenGui code export.

import React, { useState } from 'react';
import { Code2, Grid, LayoutTemplate, Monitor, Smartphone } from 'lucide-react';

export interface UiWidgetNode {
  id: string;
  kind: 'Frame' | 'TextLabel' | 'TextButton' | 'TextBox';
  name: string;
  text: string;
  xPct: number;
  yPct: number;
  wPct: number;
  hPct: number;
  color: string;
}

export interface StudioUiEditorProps {
  onApplyLuaUi?: (luaCode: string) => void;
}

const INITIAL_NODES: UiWidgetNode[] = [
  { id: 'ui_1', kind: 'Frame', name: 'TopHudPanel', text: 'Coins', xPct: 30, yPct: 8, wPct: 40, hPct: 14, color: '#00a2ff' },
  { id: 'ui_2', kind: 'TextButton', name: 'ShopBtn', text: 'Open Shop', xPct: 38, yPct: 76, wPct: 24, hPct: 12, color: '#22c55e' }
];

export const StudioUiEditor: React.FC<StudioUiEditorProps> = ({ onApplyLuaUi }) => {
  const [nodes, setNodes] = useState<UiWidgetNode[]>(INITIAL_NODES);
  const [selectedId, setSelectedId] = useState<string>('ui_1');
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [useScale, setUseScale] = useState(true);
  const [snapGrid, setSnapGrid] = useState(true);

  const selected = nodes.find((n) => n.id === selectedId) ?? nodes[0];

  const addWidget = (kind: UiWidgetNode['kind']) => {
    const id = `ui_${Date.now().toString(36)}`;
    const next: UiWidgetNode = {
      id, kind, name: `${kind}_${nodes.length + 1}`,
      text: kind === 'Frame' ? '' : kind,
      xPct: 25, yPct: 35, wPct: 28, hPct: 14, color: '#38bdf8'
    };
    setNodes((prev) => [...prev, next]);
    setSelectedId(id);
  };

  const updateSelected = (patch: Partial<UiWidgetNode>) => {
    if (!selected) return;
    const snap = (val: number) => (snapGrid ? Math.round(val / 5) * 5 : Math.round(val));
    setNodes((prev) =>
      prev.map((n) =>
        n.id === selected.id
          ? {
              ...n,
              ...patch,
              xPct: patch.xPct !== undefined ? Math.max(0, Math.min(90, snap(patch.xPct))) : n.xPct,
              yPct: patch.yPct !== undefined ? Math.max(0, Math.min(90, snap(patch.yPct))) : n.yPct
            }
          : n
      )
    );
  };

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!selected) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const xPct = ((e.clientX - rect.left) / rect.width) * 100 - selected.wPct / 2;
    const yPct = ((e.clientY - rect.top) / rect.height) * 100 - selected.hPct / 2;
    updateSelected({ xPct, yPct });
  };

  const exportLuaSnippet = () => {
    const lines = nodes.map((n) => {
      const pos = useScale
        ? `UDim2.fromScale(${(n.xPct / 100).toFixed(2)}, ${(n.yPct / 100).toFixed(2)})`
        : `UDim2.fromOffset(${Math.round(n.xPct * 12.8)}, ${Math.round(n.yPct * 7.2)})`;
      return `local ${n.name} = Instance.new("${n.kind}")\n${n.name}.Text = "${n.text}"\n${n.name}.Position = ${pos}`;
    });
    const code = `-- Auto-generated StarterGui\n${lines.join('\n')}`;
    onApplyLuaUi?.(code);
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-studio-bg text-studio-text p-4 gap-3 overflow-y-auto">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-studio-border">
        <div className="flex items-center gap-1.5">
          <LayoutTemplate className="w-4 h-4 text-studio-accent" />
          <span className="text-xs font-bold">Visual 2D UI Editor (StarterGui)</span>
          {(['Frame', 'TextLabel', 'TextButton', 'TextBox'] as const).map((k) => (
            <button key={k} type="button" onClick={() => addWidget(k)} className="px-2 py-1 rounded bg-studio-card border border-studio-border text-[10px] font-bold hover:border-studio-accent">
              + {k}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button type="button" onClick={() => setDevice('desktop')} className={`p-1.5 rounded border ${device === 'desktop' ? 'bg-studio-accent/20 border-studio-accent' : 'border-studio-border'}`} title="Desktop 16:9">
            <Monitor className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => setDevice('mobile')} className={`p-1.5 rounded border ${device === 'mobile' ? 'bg-studio-accent/20 border-studio-accent' : 'border-studio-border'}`} title="Mobile 9:16">
            <Smartphone className="w-3.5 h-3.5" />
          </button>
          <button type="button" onClick={() => setUseScale((v) => !v)} className="px-2 py-1 rounded bg-studio-panel border border-studio-border text-[10px] font-mono">
            {useScale ? 'Scale' : 'Offset'}
          </button>
          <button type="button" onClick={() => setSnapGrid((v) => !v)} className={`px-2 py-1 rounded border text-[10px] inline-flex items-center gap-1 ${snapGrid ? 'bg-studio-accent/20 border-studio-accent' : 'border-studio-border'}`}>
            <Grid className="w-3 h-3" /> Snap 5%
          </button>
          {onApplyLuaUi && (
            <button type="button" onClick={exportLuaSnippet} className="px-2.5 py-1 rounded bg-studio-accent text-studio-bg text-[10px] font-bold inline-flex items-center gap-1">
              <Code2 className="w-3 h-3" /> Sync Lua UI
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_240px] gap-4 flex-1 min-h-[260px]">
        <div className="flex items-center justify-center bg-studio-panel rounded-xl border border-studio-border p-4">
          <div
            onClick={handleStageClick}
            className={`relative border border-studio-accent/40 bg-studio-bg overflow-hidden cursor-crosshair shadow-lg ${
              device === 'desktop' ? 'w-full max-w-xl aspect-video' : 'h-80 aspect-[9/16]'
            }`}
            style={snapGrid ? { backgroundImage: 'radial-gradient(circle, rgba(255,255,255,0.08) 1px, transparent 1px)', backgroundSize: '10% 10%' } : undefined}
          >
            {nodes.map((node) => (
              <button
                key={node.id}
                type="button"
                onClick={(ev) => { ev.stopPropagation(); setSelectedId(node.id); }}
                style={{
                  left: `${node.xPct}%`, top: `${node.yPct}%`, width: `${node.wPct}%`, height: `${node.hPct}%`,
                  borderColor: node.color
                }}
                className={`absolute rounded border-2 flex items-center justify-center text-[11px] font-bold bg-studio-card/85 transition-shadow ${
                  selected?.id === node.id ? 'ring-2 ring-studio-accent shadow-md' : ''
                }`}
              >
                <span className="truncate px-1">{node.text || node.name}</span>
              </button>
            ))}
          </div>
        </div>

        {selected && (
          <div className="p-3 rounded-xl bg-studio-panel border border-studio-border space-y-2 text-xs">
            <p className="font-bold text-studio-muted uppercase text-[10px]">Selected {selected.kind}</p>
            <input value={selected.name} onChange={(e) => updateSelected({ name: e.target.value })} className="w-full px-2 py-1 rounded bg-studio-bg border border-studio-border" placeholder="Name" />
            <input value={selected.text} onChange={(e) => updateSelected({ text: e.target.value })} className="w-full px-2 py-1 rounded bg-studio-bg border border-studio-border" placeholder="Text" />
            <div className="grid grid-cols-2 gap-1.5 font-mono text-[10px]">
              <label>X% <input type="number" value={selected.xPct} onChange={(e) => updateSelected({ xPct: Number(e.target.value) })} className="w-full px-1.5 py-0.5 rounded bg-studio-bg border border-studio-border" /></label>
              <label>Y% <input type="number" value={selected.yPct} onChange={(e) => updateSelected({ yPct: Number(e.target.value) })} className="w-full px-1.5 py-0.5 rounded bg-studio-bg border border-studio-border" /></label>
              <label>W% <input type="number" value={selected.wPct} onChange={(e) => updateSelected({ wPct: Number(e.target.value) })} className="w-full px-1.5 py-0.5 rounded bg-studio-bg border border-studio-border" /></label>
              <label>H% <input type="number" value={selected.hPct} onChange={(e) => updateSelected({ hPct: Number(e.target.value) })} className="w-full px-1.5 py-0.5 rounded bg-studio-bg border border-studio-border" /></label>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
