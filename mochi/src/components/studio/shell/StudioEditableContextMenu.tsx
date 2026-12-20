// Studio-styled text edit context menu for <input>, <textarea>, and CodeMirror surfaces
// so creators get Cut/Copy/Paste/Select All without ever leaking the native browser menu.

import React, { useRef } from 'react';
import { ClipboardPaste, Copy, Scissors, TextSelect } from 'lucide-react';
import { clampMenuPosition } from './StudioExplorerServiceMenu';
import { useMenuNavigation } from './useMenuNavigation';

export interface StudioEditableContextMenuProps {
  x: number;
  y: number;
  target: HTMLElement;
  onClose: () => void;
}

const ITEM =
  'w-full flex items-center gap-2 px-2.5 py-1.5 rounded-[5px] text-[11.5px] text-studio-text hover:bg-studio-accent/20 focus:bg-studio-accent/20 focus:outline-none transition-studio-transform duration-fast ease-studio-out text-start';

export function isEditableContextTarget(node: EventTarget | null): HTMLElement | null {
  if (!(node instanceof HTMLElement)) return null;
  if (node instanceof HTMLInputElement || node instanceof HTMLTextAreaElement) return node;
  const cm = node.closest('.cm-content[contenteditable="true"]') as HTMLElement | null;
  if (cm) return cm;
  if (node.isContentEditable) return node;
  return null;
}

function insertTextIntoTarget(target: HTMLElement, text: string): void {
  target.focus();
  if (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement) {
    const start = target.selectionStart ?? target.value.length;
    const end = target.selectionEnd ?? target.value.length;
    const next = target.value.slice(0, start) + text + target.value.slice(end);
    const proto = target instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (setter) setter.call(target, next);
    else target.value = next;
    target.setSelectionRange(start + text.length, start + text.length);
    target.dispatchEvent(new Event('input', { bubbles: true }));
    return;
  }
  document.execCommand?.('insertText', false, text);
}

export const StudioEditableContextMenu: React.FC<StudioEditableContextMenuProps> = ({
  x,
  y,
  target,
  onClose
}) => {
  const rootRef = useRef<HTMLDivElement | null>(null);
  useMenuNavigation(rootRef, onClose);
  const pos = clampMenuPosition(x, y, 184, 152);

  const runExec = (cmd: 'cut' | 'copy' | 'selectAll') => () => {
    target.focus();
    if (cmd === 'selectAll' && (target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement)) {
      target.select();
    } else {
      document.execCommand?.(cmd);
    }
    onClose();
  };

  const runPaste = () => {
    onClose();
    if (typeof navigator !== 'undefined' && navigator.clipboard?.readText) {
      void navigator.clipboard.readText().then((txt) => {
        if (txt) insertTextIntoTarget(target, txt);
      }).catch(() => undefined);
    }
  };

  return (
    <div
      ref={rootRef}
      role="menu"
      data-testid="studio-editable-context-menu"
      aria-label="Text edit actions"
      style={pos}
      onContextMenu={(e) => { e.preventDefault(); e.stopPropagation(); }}
      className="fixed z-50 w-[184px] p-1 rounded-lg bg-studio-panel border border-studio-border/80 shadow-2xl"
    >
      <button type="button" role="menuitem" className={ITEM} onClick={runExec('cut')}>
        <Scissors className="w-3.5 h-3.5 text-studio-muted shrink-0" />
        <span>Cut</span>
        <span className="ms-auto font-mono text-[10px] text-studio-muted">Ctrl+X</span>
      </button>
      <button type="button" role="menuitem" className={ITEM} onClick={runExec('copy')}>
        <Copy className="w-3.5 h-3.5 text-studio-muted shrink-0" />
        <span>Copy</span>
        <span className="ms-auto font-mono text-[10px] text-studio-muted">Ctrl+C</span>
      </button>
      <button type="button" role="menuitem" className={ITEM} onClick={runPaste}>
        <ClipboardPaste className="w-3.5 h-3.5 text-studio-muted shrink-0" />
        <span>Paste</span>
        <span className="ms-auto font-mono text-[10px] text-studio-muted">Ctrl+V</span>
      </button>
      <hr className="my-1 border-studio-border/60" />
      <button type="button" role="menuitem" className={ITEM} onClick={runExec('selectAll')}>
        <TextSelect className="w-3.5 h-3.5 text-studio-muted shrink-0" />
        <span>Select All</span>
        <span className="ms-auto font-mono text-[10px] text-studio-muted">Ctrl+A</span>
      </button>
    </div>
  );
};
