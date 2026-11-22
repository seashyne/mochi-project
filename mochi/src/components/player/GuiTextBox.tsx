// Interactive DOM input component for GUI TextBox nodes.
// Syncs Text edits back into GuiTreeStore, tracks focus for gameProcessed,
// honours ClearTextOnFocus / TextEditable, and fires Focused / FocusLost(enterPressed).

import React, { useRef } from 'react';
import { familyFor } from '../../engine/gui/guiEnums';
import type { GuiTreeStore } from '../../engine/gui/guiStore';
import type { GuiNode } from '../../engine/gui/guiTypes';
import { HUD_FONT_STACK } from './hudFonts';

export interface GuiTextBoxProps {
  node: GuiNode;
  store: GuiTreeStore;
  style: React.CSSProperties;
  min?: number;
  max?: number;
  children?: React.ReactNode;
}

export const GuiTextBox: React.FC<GuiTextBoxProps> = ({
  node,
  store,
  style,
  min,
  max,
  children
}) => {
  const enterPressedRef = useRef(false);
  const clampedSize = Math.min(max ?? 200, Math.max(min ?? 1, node.textSize));
  const textAlign =
    node.xAlign === 'Left' ? 'left' : node.xAlign === 'Right' ? 'right' : 'center';

  return (
    <div style={style} data-gui="TextBox">
      <input
        type="text"
        value={node.text}
        placeholder={node.placeholderText}
        readOnly={!node.textEditable}
        aria-label={node.name}
        onFocus={() => {
          enterPressedRef.current = false;
          store.setFocused(node.id);
          if (node.clearTextOnFocus && node.textEditable && node.text.length > 0) {
            store.update(node.id, { text: '' });
          }
          store.fire(node.id, 'Focused');
        }}
        onChange={(event) => {
          if (!node.textEditable) return;
          store.update(node.id, { text: event.target.value });
        }}
        onKeyDown={(event) => {
          event.stopPropagation();
          if (event.key === 'Enter') {
            enterPressedRef.current = true;
            event.currentTarget.blur();
          }
        }}
        onBlur={() => {
          const submitted = enterPressedRef.current;
          enterPressedRef.current = false;
          if (store.getFocusedId() === node.id) store.setFocused(null);
          store.fire(node.id, 'FocusLost', submitted);
        }}
        style={{
          width: '100%',
          height: '100%',
          background: 'transparent',
          border: 'none',
          outline: 'none',
          padding: '0 6px',
          color: node.textColor,
          fontSize: clampedSize,
          fontFamily: HUD_FONT_STACK[familyFor(node.font)],
          textAlign,
          pointerEvents: 'auto'
        }}
      />
      {children}
    </div>
  );
};
