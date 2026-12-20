// M32 Visual WYSIWYG 2D UI Editor inside Studio: ScreenGui Frame, TextLabel, TextButton,
// TextBox with interactive pointer drag-to-move, 4-corner resize handles, snap guides,
// Scale/Offset toggle, device preview & complete runnable Lua ScreenGui code sync.

import React, { useRef, useState } from 'react';
import { Code2, Copy, Grid, LayoutTemplate, Monitor, Smartphone, Trash2 } from 'lucide-react';
import {
  INITIAL_UI_NODES,
  computeDragPatch,
  generateStarterGuiLua,
  type DragSession,
  type ResizeCorner
} from './studioUiEditor.helpers';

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

export const StudioUiEditor: React.FC<StudioUiEditorProps> = ({ onApplyLuaUi }) => {
  const [nodes, setNodes] = useState<UiWidgetNode[]>(INITIAL_UI_NODES);
  const [selectedId, setSelectedId] = useState<string>('ui_1');
  const [device, setDevice] = useState<'desktop' | 'mobile'>('desktop');
  const [useScale, setUseScale] = useState(true);
  const [snapGrid, setSnapGrid] = useState(true);
  const [syncedNotice, setSyncedNotice] = useState<string | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<DragSession | null>(null);

  const selected = nodes.find((n) => n.id === selectedId) ?? nodes[0];
  const snap = (val: number) => (snapGrid ? Math.round(val / 5) * 5 : Math.round(val));

  const addWidget = (kind: UiWidgetNode['kind']) => {
    const id = `ui_${Date.now().toString(36)}_${nodes.length + 1}`;
    const next: UiWidgetNode = {
      id,
      kind,
      name: `${kind}_${nodes.length + 1}`,
      text: kind === 'Frame' ? '' : kind,
      xPct: 25,
      yPct: 35,
      wPct: 28,
      hPct: 14,
      color: '#38bdf8'
    };
    setNodes((prev) => [...prev, next]);
    setSelectedId(id);
  };

  const updateNodeById = (id: string, patch: Partial<UiWidgetNode>) => {
    setNodes((prev) =>
      prev.map((n) => {
        if (n.id !== id) return n;
        const wPct = patch.wPct !== undefined ? Math.max(5, Math.min(100, snap(patch.wPct))) : n.wPct;
        const hPct = patch.hPct !== undefined ? Math.max(5, Math.min(100, snap(patch.hPct))) : n.hPct;
        const xPct = patch.xPct !== undefined ? Math.max(0, Math.min(100 - wPct, snap(patch.xPct))) : n.xPct;
        const yPct = patch.yPct !== undefined ? Math.max(0, Math.min(100 - hPct, snap(patch.yPct))) : n.yPct;
        return { ...n, ...patch, xPct, yPct, wPct, hPct };
      })
    );
  };

  const updateSelected = (patch: Partial<UiWidgetNode>) => {
    if (!selected) return;
    updateNodeById(selected.id, patch);
  };

  const duplicateSelected = () => {
    if (!selected) return;
    const id = `ui_${Date.now().toString(36)}_dup`;
    const copy: UiWidgetNode = {
      ...selected,
      id,
      name: `${selected.name}_Copy`,
      xPct: Math.min(85, selected.xPct + 5),
      yPct: Math.min(85, selected.yPct + 5)
    };
    setNodes((prev) => [...prev, copy]);
    setSelectedId(id);
  };

  const deleteSelected = () => {
    if (!selected) return;
    setNodes((prev) => {
      const next = prev.filter((n) => n.id !== selected.id);
      setSelectedId(next[0]?.id ?? '');
      return next;
    });
  };

  const startDrag = (e: React.PointerEvent, node: UiWidgetNode, mode: 'move' | ResizeCorner) => {
    e.stopPropagation();
    setSelectedId(node.id);
    dragRef.current = {
      nodeId: node.id,
      mode,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startX: node.xPct,
      startY: node.yPct,
      startW: node.wPct,
      startH: node.hPct
    };
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragRef.current;
    const stage = stageRef.current;
    if (!drag || !stage) return;
    const rect = stage.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const dxPct = ((e.clientX - drag.startClientX) / rect.width) * 100;
    const dyPct = ((e.clientY - drag.startClientY) / rect.height) * 100;
    updateNodeById(drag.nodeId, computeDragPatch(drag, dxPct, dyPct));
  };

  const endDrag = () => {
    dragRef.current = null;
  };

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || !selected) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const xPct = ((e.clientX - rect.left) / rect.width) * 100 - selected.wPct / 2;
    const yPct = ((e.clientY - rect.top) / rect.height) * 100 - selected.hPct / 2;
    updateSelected({ xPct, yPct });
  };

  const exportLuaSnippet = () => {
    onApplyLuaUi?.(generateStarterGuiLua(nodes, useScale));
    setSyncedNotice(`Synced ${nodes.length} widgets to main.luau`);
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

      {syncedNotice && <p className="text-[11px] font-mono text-studio-success">{syncedNotice}</p>}

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_250px] gap-4 flex-1 min-h-[260px]">
        <div className="flex items-center justify-center bg-studio-panel rounded-xl border border-studio-border p-4">
          <div
            ref={stageRef}
            data-testid="ui-editor-stage"
            onClick={handleStageClick}
            onPointerMove={handleStagePointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            className={`relative border border-studio-accent/40 bg-studio-bg overflow-hidden cursor-crosshair shadow-lg select-none ${
              device === 'desktop' ? 'w-full max-w-xl aspect-video' : 'h-80 aspect-[9/16]'
            }`}
            style={snapGrid ? { backgroundImage: 'radial-gradient(circle, rgba(255,255,255,0.08) 1px, transparent 1px)', backgroundSize: '10% 10%' } : undefined}
          >
            {nodes.map((node) => {
              const isSelected = selected?.id === node.id;
              return (
                <div
                  key={node.id}
                  role="button"
                  tabIndex={0}
                  data-testid={`ui-widget-${node.id}`}
                  onClick={(ev) => { ev.stopPropagation(); setSelectedId(node.id); }}
                  onPointerDown={(ev) => startDrag(ev, node, 'move')}
                  style={{
                    left: `${node.xPct}%`, top: `${node.yPct}%`, width: `${node.wPct}%`, height: `${node.hPct}%`,
                    borderColor: node.color
                  }}
                  className={`absolute rounded border-2 flex items-center justify-center text-[11px] font-bold bg-studio-card/85 cursor-move transition-studio-transform duration-fast ease-studio-out ${
                    isSelected ? 'ring-2 ring-studio-accent shadow-md z-10' : ''
                  }`}
                >
                  <span className="truncate px-1 pointer-events-none">{node.text || node.name}</span>
                  {isSelected && (
                    <>
                      {(['nw', 'ne', 'sw', 'se'] as ResizeCorner[]).map((corner) => (
                        <span
                          key={corner}
                          data-testid={`ui-resize-${corner}`}
                          onPointerDown={(ev) => startDrag(ev, node, corner)}
                          className={`absolute w-2.5 h-2.5 rounded-full bg-studio-accent border border-studio-bg ${
                            corner === 'nw' ? '-top-1.5 -start-1.5 cursor-nwse-resize' :
                            corner === 'ne' ? '-top-1.5 -end-1.5 cursor-nesw-resize' :
                            corner === 'sw' ? '-bottom-1.5 -start-1.5 cursor-nesw-resize' :
                            '-bottom-1.5 -end-1.5 cursor-nwse-resize'
                          }`}
                        />
                      ))}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {selected && (
          <div className="p-3 rounded-xl bg-studio-panel border border-studio-border space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <p className="font-bold text-studio-muted uppercase text-[10px]">Selected {selected.kind}</p>
              <div className="flex items-center gap-1">
                <button type="button" onClick={duplicateSelected} title="Duplicate widget" className="p-1 rounded bg-studio-card border border-studio-border hover:border-studio-accent">
                  <Copy className="w-3 h-3" />
                </button>
                <button type="button" onClick={deleteSelected} title="Delete widget" className="p-1 rounded bg-studio-card border border-studio-border text-studio-danger hover:border-studio-danger">
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>
            <input value={selected.name} onChange={(e) => updateSelected({ name: e.target.value })} className="w-full px-2 py-1 rounded bg-studio-bg border border-studio-border" placeholder="Name" />
            <input value={selected.text} onChange={(e) => updateSelected({ text: e.target.value })} className="w-full px-2 py-1 rounded bg-studio-bg border border-studio-border" placeholder="Text" />
            <label className="flex items-center justify-between text-[10px] font-mono">
              <span>Accent Color</span>
              <input type="color" value={selected.color} onChange={(e) => updateSelected({ color: e.target.value })} className="h-6 w-12 rounded bg-studio-bg border border-studio-border cursor-pointer" />
            </label>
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
