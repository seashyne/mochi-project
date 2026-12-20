// Renders projected 3D World UI over the viewport:
// - BillboardGui containers hosting full GuiTreeStore subtrees (or fallback text)
// - Interactive ProximityPrompt cards with keycap badge, hold progress, and keyboard/pointer input

import React, { useEffect, useRef, useState } from 'react';
import { defaultGuiStore, type GuiTreeStore } from '../../engine/gui/guiStore';
import {
  defaultWorldUiStore,
  type ProjectedBillboardGui,
  type ProjectedProximityPrompt,
  type WorldUiStore
} from '../../engine/gui/worldUiStore';
import { GuiNodeView } from './GuiTreeOverlay';

export interface WorldUiOverlayProps {
  store?: WorldUiStore;
  guiStore?: GuiTreeStore;
}

function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof HTMLElement === 'undefined') return false;
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

const BillboardItem: React.FC<{ item: ProjectedBillboardGui; guiStore: GuiTreeStore }> = ({
  item,
  guiStore
}) => {
  const rootNode = item.guiRootId ? guiStore.get(item.guiRootId) : undefined;
  const hasChildren = Boolean(rootNode && guiStore.childrenOf(rootNode.id).length > 0);
  if (!hasChildren && !item.fallbackText) return null;

  return (
    <div
      data-world-ui="billboard"
      data-world-ui-id={item.id}
      className="absolute pointer-events-none"
      style={{
        left: `${item.screenX}px`,
        top: `${item.screenY}px`,
        width: `${item.width}px`,
        height: `${item.height}px`,
        opacity: item.opacity,
        transform: 'translate(-50%, -50%)',
        zIndex: item.alwaysOnTop ? 25 : 15
      }}
    >
      {hasChildren && rootNode ? (
        <GuiNodeView node={rootNode} store={guiStore} flow="none" />
      ) : (
        <div className="w-full h-full flex items-center justify-center">
          <span className="mochi-hud-pill px-2.5 py-1 rounded-lg text-xs font-medium mochi-hud-text truncate">
            {item.fallbackText}
          </span>
        </div>
      )}
    </div>
  );
};

const PromptItem: React.FC<{ prompt: ProjectedProximityPrompt; store: WorldUiStore }> = ({
  prompt,
  store
}) => {
  const pct = Math.round(Math.max(0, Math.min(1, prompt.holdProgress)) * 100);
  return (
    <button
      type="button"
      data-world-ui="proximity_prompt"
      data-world-ui-id={prompt.id}
      onPointerDown={(e) => {
        e.stopPropagation();
        store.beginHoldPrompt(prompt.id);
      }}
      onPointerUp={() => store.endHoldPrompt(prompt.id)}
      onPointerLeave={() => store.endHoldPrompt(prompt.id)}
      onPointerCancel={() => store.endHoldPrompt(prompt.id)}
      style={{
        left: `${prompt.screenX}px`,
        top: `${prompt.screenY}px`,
        transform: 'translate(-50%, -50%)'
      }}
      className="mochi-hud-pill absolute pointer-events-auto z-30 flex items-center gap-2.5 px-3 py-2 rounded-xl text-start mochi-hud-text hover:border-[color:var(--player-accent)] transition-colors select-none cursor-pointer"
    >
      <span className="min-w-[28px] h-7 px-1.5 rounded-md bg-[color:var(--player-hover)] border border-[color:var(--player-hud-border)] flex items-center justify-center text-xs font-mono font-bold mochi-hud-accent-text">
        {prompt.keyLabel}
      </span>
      <span className="flex flex-col min-w-[72px]">
        <span className="text-xs font-semibold leading-tight mochi-hud-text">{prompt.actionText}</span>
        {prompt.objectText ? (
          <span className="text-[10px] leading-tight mochi-hud-text-sub">{prompt.objectText}</span>
        ) : null}
        {prompt.holdDuration > 0 ? (
          <span className="mt-1 h-1 w-full rounded-full bg-[color:var(--player-hover)] overflow-hidden">
            <span
              className="block h-full w-full origin-left bg-[color:var(--player-accent)] transition-studio-transform duration-fast"
              style={{ transform: `scaleX(${pct / 100})` }}
            />
          </span>
        ) : null}
      </span>
    </button>
  );
};

export const WorldUiOverlay: React.FC<WorldUiOverlayProps> = ({
  store = defaultWorldUiStore,
  guiStore = defaultGuiStore
}) => {
  const [, bump] = useState(0);
  const heldPromptRef = useRef<string | null>(null);

  useEffect(() => {
    const unsubWorld = store.subscribe(() => bump((v) => v + 1));
    const unsubGui = guiStore.subscribe(() => bump((v) => v + 1));
    return () => {
      unsubWorld();
      unsubGui();
    };
  }, [store, guiStore]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || isEditableTarget(event.target) || guiStore.isTextInputFocused()) return;
      const prompt = store.findActivePrompt(event.code);
      if (!prompt) return;
      heldPromptRef.current = prompt.id;
      store.beginHoldPrompt(prompt.id);
    };
    const onKeyUp = (event: KeyboardEvent) => {
      const activeId = heldPromptRef.current;
      if (!activeId) return;
      const prompt = store.getPrompts().find((item) => item.id === activeId);
      if (!prompt || prompt.keyboardKeyCode.toLowerCase() === event.code.toLowerCase()) {
        store.endHoldPrompt(activeId);
        heldPromptRef.current = null;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [store, guiStore]);

  const billboards = store.getBillboards();
  const prompts = store.getPrompts();

  return (
    <div className="absolute inset-0 pointer-events-none z-20 overflow-hidden" data-testid="world-ui-overlay">
      {billboards.map((item) => (
        <BillboardItem key={item.id} item={item} guiStore={guiStore} />
      ))}
      {prompts.map((prompt) => (
        <PromptItem key={prompt.id} prompt={prompt} store={store} />
      ))}
    </div>
  );
};
