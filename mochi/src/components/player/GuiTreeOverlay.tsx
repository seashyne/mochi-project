// Renders the script-built GUI tree over the viewport.
//
// Every node is absolutely positioned against its parent's box (UDim2), unless a
// UIListLayout or UIGridLayout on the parent flows children in order.
// Physical `left`/`top` is deliberate so authored game HUD layouts never flip in RTL.

import React, { useEffect, useState } from 'react';
import { defaultGuiStore, GuiTreeStore } from '../../engine/gui/guiStore';
import {
  isButtonClass,
  isDecorationClass,
  isImageClass,
  isScrollingClass,
  isTextBoxClass,
  isTextClass,
  type GuiNode
} from '../../engine/gui/guiTypes';
import { GuiText } from './GuiScaledText';
import { GuiScrollingFrame } from './GuiScrollingFrame';
import { GuiTextBox } from './GuiTextBox';
import {
  applyGuiDecorations,
  baseBoxStyle,
  buildGuiPointerHandlers,
  OBJECT_FIT,
  type Flow
} from './guiOverlayStyles';

export function GuiNodeView({
  node,
  store,
  flow
}: {
  node: GuiNode;
  store: GuiTreeStore;
  flow: Flow;
}): React.ReactElement | null {
  if (!node.visible || isDecorationClass(node.className)) return null;

  const isButton = isButtonClass(node.className);
  const hasListeners = store.hasPointerListeners(node.id);
  const style = baseBoxStyle(node, isButton || hasListeners, isButton, flow);
  const { childFlow, textLimit } = applyGuiDecorations(node, store, style);

  const childrenNodes = store.arrangedChildrenOf(node.id).map((child) => (
    <GuiNodeView key={child.id} node={child} store={store} flow={childFlow} />
  ));

  if (isTextBoxClass(node.className)) {
    return (
      <GuiTextBox
        node={node}
        store={store}
        style={style}
        min={textLimit?.minTextSize}
        max={textLimit?.maxTextSize}
      >
        {childrenNodes}
      </GuiTextBox>
    );
  }

  const inner = (
    <>
      {isImageClass(node.className) && node.image ? (
        <>
          <img
            src={node.image}
            alt=""
            style={{
              width: '100%',
              height: '100%',
              objectFit: OBJECT_FIT[node.imageScaleType],
              pointerEvents: 'none'
            }}
          />
          {node.imageColor !== '#ffffff' ? (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                backgroundColor: node.imageColor,
                mixBlendMode: 'multiply',
                pointerEvents: 'none'
              }}
            />
          ) : null}
        </>
      ) : null}
      {isTextClass(node.className) && node.text ? (
        <GuiText node={node} min={textLimit?.minTextSize} max={textLimit?.maxTextSize} />
      ) : null}
      {childrenNodes}
    </>
  );

  if (isScrollingClass(node.className)) {
    return (
      <GuiScrollingFrame node={node} store={store} style={style}>
        {inner}
      </GuiScrollingFrame>
    );
  }

  const pointerHandlers = buildGuiPointerHandlers(node, store, isButton, hasListeners);

  return (
    <div style={style} {...pointerHandlers} data-gui={node.className}>
      {inner}
    </div>
  );
}

export interface GuiTreeOverlayProps {
  store?: GuiTreeStore;
}

export const GuiTreeOverlay: React.FC<GuiTreeOverlayProps> = ({ store = defaultGuiStore }) => {
  const [, bump] = useState(0);

  useEffect(() => {
    store.reset();
    return store.subscribe(() => bump((value) => value + 1));
  }, [store]);

  return (
    <div className="absolute inset-0 pointer-events-none z-10 overflow-hidden">
      {store.roots().map((node) => (
        <GuiNodeView key={node.id} node={node} store={store} flow="none" />
      ))}
    </div>
  );
};
