// Style computation, decoration application (UICorner, UIPadding, UIScale, UIStroke,
// UIGradient, CanvasGroup, UIListLayout, UIGridLayout), and DOM pointer event bindings
// for GuiTreeOverlay.

import type React from 'react';
import type { XAlignName, YAlignName } from '../../engine/gui/guiEnums';
import { colorSequenceToLinearGradient, transparencySequenceToMask } from '../../engine/gui/guiSequenceCss';
import type { GuiTreeStore } from '../../engine/gui/guiStore';
import { isCanvasGroupClass, isTextBoxClass, type GuiNode } from '../../engine/gui/guiTypes';
import { rgba, udim2Length, udimLength } from '../../engine/gui/guiValues';

/** How a node sits in its parent: free, in a list run, or filling a grid cell. */
export type Flow = 'none' | 'list' | 'grid';

const JUSTIFY: Record<XAlignName, React.CSSProperties['justifyContent']> = {
  Left: 'flex-start',
  Center: 'center',
  Right: 'flex-end'
};

const ALIGN: Record<YAlignName, React.CSSProperties['alignItems']> = {
  Top: 'flex-start',
  Center: 'center',
  Bottom: 'flex-end'
};

export const OBJECT_FIT: Record<string, React.CSSProperties['objectFit']> = {
  Stretch: 'fill',
  Fit: 'contain',
  Crop: 'cover'
};

export function baseBoxStyle(
  node: GuiNode,
  interactive: boolean,
  isButton: boolean,
  flow: Flow
): React.CSSProperties {
  if (node.className === 'ScreenGui') {
    return { position: 'absolute', inset: 0, zIndex: node.zIndex, pointerEvents: 'none' };
  }

  const style: React.CSSProperties = {
    position: flow === 'none' ? 'absolute' : 'relative',
    width: flow === 'grid' ? '100%' : udim2Length('x', node.size),
    height: flow === 'grid' ? '100%' : udim2Length('y', node.size),
    backgroundColor: rgba(node.background, 1 - node.backgroundTransparency),
    border: node.borderSize > 0 ? `${node.borderSize}px solid rgba(0, 0, 0, 0.45)` : undefined,
    zIndex: node.zIndex,
    display: 'flex',
    justifyContent: JUSTIFY[node.xAlign],
    alignItems: ALIGN[node.yAlign],
    overflow: node.clipsDescendants ? 'hidden' : 'visible',
    pointerEvents: interactive || isTextBoxClass(node.className) ? 'auto' : 'none',
    cursor: isButton ? 'pointer' : isTextBoxClass(node.className) ? 'text' : undefined
  };

  if (flow === 'none') {
    style.left = udim2Length('x', node.position);
    style.top = udim2Length('y', node.position);
    style.transform = `translate(${-node.anchor.x * 100}%, ${-node.anchor.y * 100}%)`;
  }

  if (isCanvasGroupClass(node.className)) {
    style.opacity = Math.max(0, Math.min(1, 1 - node.groupTransparency));
  }

  return style;
}

export function applyGuiDecorations(
  node: GuiNode,
  store: GuiTreeStore,
  style: React.CSSProperties
): { childFlow: Flow; textLimit: GuiNode | undefined } {
  const corner = store.childOfClass(node.id, 'UICorner');
  const padding = store.childOfClass(node.id, 'UIPadding');
  const scaleNode = store.childOfClass(node.id, 'UIScale');
  const aspect = store.childOfClass(node.id, 'UIAspectRatioConstraint');
  const textLimit = store.childOfClass(node.id, 'UITextSizeConstraint');
  const stroke = store.childOfClass(node.id, 'UIStroke');
  const gradient = store.childOfClass(node.id, 'UIGradient');
  const list = store.childOfClass(node.id, 'UIListLayout');
  const grid = store.childOfClass(node.id, 'UIGridLayout');

  if (corner) style.borderRadius = udimLength(corner.cornerRadius);
  if (padding) {
    style.padding = [
      padding.paddingTop,
      padding.paddingRight,
      padding.paddingBottom,
      padding.paddingLeft
    ]
      .map(udimLength)
      .join(' ');
  }
  if (aspect && aspect.aspectRatio > 0) {
    style.aspectRatio = String(aspect.aspectRatio);
    if (aspect.aspectAxis === 'Width') style.height = 'auto';
    else style.width = 'auto';
  }
  if (scaleNode && scaleNode.scale !== 1) {
    style.transformOrigin = `${node.anchor.x * 100}% ${node.anchor.y * 100}%`;
    style.transform = `${style.transform ?? ''} scale(${scaleNode.scale})`.trim();
  }
  if (stroke && stroke.thickness > 0 && stroke.strokeTransparency < 1) {
    style.outline = `${stroke.thickness}px solid ${rgba(stroke.strokeColor, 1 - stroke.strokeTransparency)}`;
  }
  if (gradient) {
    const bgGradient = colorSequenceToLinearGradient(gradient.colorSequence, gradient.rotation);
    if (bgGradient) style.backgroundImage = bgGradient;
    const maskGradient = transparencySequenceToMask(gradient.transparencySequence, gradient.rotation);
    if (maskGradient) {
      style.maskImage = maskGradient;
      style.WebkitMaskImage = maskGradient;
    }
  }
  if (grid) {
    style.display = 'grid';
    style.gridTemplateColumns = `repeat(auto-fill, ${udim2Length('x', grid.cellSize)})`;
    style.gridAutoRows = udim2Length('y', grid.cellSize);
    style.gap = `${udim2Length('y', grid.cellPadding)} ${udim2Length('x', grid.cellPadding)}`;
    style.justifyContent = JUSTIFY[grid.listHAlign];
    style.alignContent = ALIGN[grid.listVAlign];
  } else if (list) {
    const vertical = list.fillDirection !== 'Horizontal';
    style.display = 'flex';
    style.flexDirection = vertical ? 'column' : 'row';
    style.gap = udimLength(list.listPadding);
    style.justifyContent = vertical ? ALIGN[list.listVAlign] : JUSTIFY[list.listHAlign];
    style.alignItems = vertical ? JUSTIFY[list.listHAlign] : ALIGN[list.listVAlign];
  }

  return { childFlow: grid ? 'grid' : list ? 'list' : 'none', textLimit };
}

function makePointerInput(
  event: React.PointerEvent<HTMLElement>,
  fallbackType: 'MouseButton1' | 'MouseMovement'
): Record<string, unknown> {
  const userInputType =
    event.pointerType === 'touch'
      ? 'Touch'
      : fallbackType === 'MouseMovement'
        ? 'MouseMovement'
        : event.button === 2
          ? 'MouseButton2'
          : 'MouseButton1';
  return {
    UserInputType: userInputType,
    Position: { x: event.clientX, y: event.clientY, z: 0 },
    KeyCode: 'Unknown'
  };
}

export function buildGuiPointerHandlers(
  node: GuiNode,
  store: GuiTreeStore,
  isButton: boolean,
  hasListeners: boolean
): Partial<React.HTMLAttributes<HTMLDivElement>> {
  if (!isButton && !hasListeners) return {};
  return {
    onClick: isButton ? () => store.fireClick(node.id) : undefined,
    onPointerDown: (e) => {
      const input = makePointerInput(e, 'MouseButton1');
      store.fire(node.id, 'InputBegan', input);
      if (e.button === 0) store.fire(node.id, 'MouseButton1Down', e.clientX, e.clientY);
    },
    onPointerUp: (e) => {
      const input = makePointerInput(e, 'MouseButton1');
      store.fire(node.id, 'InputEnded', input);
      if (e.button === 0) store.fire(node.id, 'MouseButton1Up', e.clientX, e.clientY);
    },
    onPointerMove: (e) => {
      store.fire(node.id, 'InputChanged', makePointerInput(e, 'MouseMovement'));
    },
    onMouseEnter: (e) => store.fire(node.id, 'MouseEnter', e.clientX, e.clientY),
    onMouseLeave: (e) => store.fire(node.id, 'MouseLeave', e.clientX, e.clientY)
  };
}
