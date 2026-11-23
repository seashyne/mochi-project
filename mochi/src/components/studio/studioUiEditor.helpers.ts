// Pure layout, drag-resize math, and ScreenGui Luau code generator for StudioUiEditor.

import type { UiWidgetNode } from './StudioUiEditor';

export type ResizeCorner = 'nw' | 'ne' | 'sw' | 'se';

export interface DragSession {
  nodeId: string;
  mode: 'move' | ResizeCorner;
  startClientX: number;
  startClientY: number;
  startX: number;
  startY: number;
  startW: number;
  startH: number;
}

export const INITIAL_UI_NODES: UiWidgetNode[] = [
  { id: 'ui_1', kind: 'Frame', name: 'TopHudPanel', text: 'Coins: 0', xPct: 30, yPct: 6, wPct: 40, hPct: 12, color: '#00a2ff' },
  { id: 'ui_2', kind: 'TextButton', name: 'ShopBtn', text: 'Open Shop', xPct: 38, yPct: 78, wPct: 24, hPct: 12, color: '#22c55e' }
];

export function computeDragPatch(
  drag: DragSession,
  dxPct: number,
  dyPct: number
): Partial<UiWidgetNode> {
  if (drag.mode === 'move') {
    return {
      xPct: drag.startX + dxPct,
      yPct: drag.startY + dyPct
    };
  }
  let nextX = drag.startX;
  let nextY = drag.startY;
  let nextW = drag.startW;
  let nextH = drag.startH;

  if (drag.mode.includes('e')) nextW = Math.max(5, drag.startW + dxPct);
  if (drag.mode.includes('s')) nextH = Math.max(5, drag.startH + dyPct);
  if (drag.mode.includes('w')) {
    const clampedDx = Math.min(drag.startW - 5, dxPct);
    nextX = drag.startX + clampedDx;
    nextW = drag.startW - clampedDx;
  }
  if (drag.mode.includes('n')) {
    const clampedDy = Math.min(drag.startH - 5, dyPct);
    nextY = drag.startY + clampedDy;
    nextH = drag.startH - clampedDy;
  }
  return { xPct: nextX, yPct: nextY, wPct: nextW, hPct: nextH };
}

export function generateStarterGuiLua(nodes: UiWidgetNode[], useScale: boolean): string {
  const header = [
    '-- [BEGIN StudioStarterGui]',
    'local Players = game:GetService("Players")',
    'local playerGui = Players.LocalPlayer and Players.LocalPlayer:FindFirstChild("PlayerGui")',
    'local screenGui = Instance.new("ScreenGui", playerGui)',
    'screenGui.Name = "StudioStarterGui"'
  ];
  const body = nodes.map((n, idx) => {
    const safeVar = n.name.replace(/[^a-zA-Z0-9_]/g, '_') || `Widget_${idx + 1}`;
    const pos = useScale
      ? `UDim2.fromScale(${(n.xPct / 100).toFixed(2)}, ${(n.yPct / 100).toFixed(2)})`
      : `UDim2.fromOffset(${Math.round(n.xPct * 12.8)}, ${Math.round(n.yPct * 7.2)})`;
    const size = useScale
      ? `UDim2.fromScale(${(n.wPct / 100).toFixed(2)}, ${(n.hPct / 100).toFixed(2)})`
      : `UDim2.fromOffset(${Math.round(n.wPct * 12.8)}, ${Math.round(n.hPct * 7.2)})`;
    const lines = [
      `local ${safeVar} = Instance.new("${n.kind}", screenGui)`,
      `${safeVar}.Name = "${n.name}"`,
      `${safeVar}.Position = ${pos}`,
      `${safeVar}.Size = ${size}`,
      `${safeVar}.BackgroundColor3 = Color3.fromHex("${n.color}")`
    ];
    if (n.kind !== 'Frame') {
      lines.push(`${safeVar}.Text = "${n.text.replace(/"/g, '\\"')}"`);
      lines.push(`${safeVar}.TextColor3 = Color3.fromRGB(255, 255, 255)`);
    }
    if (n.kind === 'TextButton') {
      lines.push(`${safeVar}.Activated:Connect(function() print("Clicked ${n.name}") end)`);
    }
    return lines.join('\n');
  });
  return `${header.join('\n')}\n${body.join('\n')}\n-- [END StudioStarterGui]`;
}
