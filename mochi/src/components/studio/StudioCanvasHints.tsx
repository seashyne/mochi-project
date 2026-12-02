// Bottom-start viewport keyboard/mouse hint pills for card mode Studio3DCanvas.

import React from 'react';
import { MousePointer, Eye, ZoomIn, Layers } from 'lucide-react';

export const StudioCanvasHints: React.FC = () => (
  <div className="absolute bottom-3 start-3 flex flex-wrap items-center gap-2 pointer-events-none text-[10px] font-mono text-studio-muted">
    <div className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-studio-panel/90 backdrop-blur-md border border-studio-border text-studio-text shadow-sm">
      <MousePointer className="w-3 h-3 text-studio-accent" /><span>Click: Select</span>
    </div>
    <div className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-studio-panel/90 backdrop-blur-md border border-studio-border text-studio-text shadow-sm">
      <Layers className="w-3 h-3 text-studio-violet" /><span>Shift+Click: Multi-select</span>
    </div>
    <div className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-studio-panel/90 backdrop-blur-md border border-studio-border text-studio-text shadow-sm">
      <Eye className="w-3 h-3 text-studio-info" /><span>Drag: Orbit</span>
    </div>
    <div className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-studio-panel/90 backdrop-blur-md border border-studio-border text-studio-text shadow-sm">
      <ZoomIn className="w-3 h-3 text-studio-success" /><span>Wheel: Zoom</span>
    </div>
  </div>
);
