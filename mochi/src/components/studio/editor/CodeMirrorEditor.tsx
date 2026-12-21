// React CodeMirror 6 Editor for Mochi Studio Luau Scripting

import React, { useRef, useEffect, useState, useMemo } from 'react';
import {
  EditorView,
  lineNumbers,
  highlightActiveLineGutter,
  highlightSpecialChars,
  drawSelection,
  dropCursor,
  highlightActiveLine,
  keymap
} from '@codemirror/view';
import { EditorState, Compartment } from '@codemirror/state';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import {
  bracketMatching,
  foldGutter,
  foldKeymap,
  indentOnInput
} from '@codemirror/language';
import { luauLanguage } from './luauLanguage';
import { luauHover } from './luauHover';
import { closeBrackets, completionKeymap } from '@codemirror/autocomplete';
import { lintKeymap, previousDiagnostic } from '@codemirror/lint';

import { studioThemeExtension } from './cmStudioTheme';
import { useOptionalI18n } from '@/i18n/context';
import { createLuaLinter, jumpToLine } from './luaLinter';
import { luaCompletionsExtension } from './luaCompletions';
import { tokenizeLuaLine, LuaTokenType } from '../luaTokenizer';
import { LuaSyntaxError } from './luaSyntaxChecker';

export interface CodeMirrorEditorProps {
  code: string;
  onCodeChange?: (newCode: string) => void;
  readOnly?: boolean;
  highlightErrorLine?: number | null;
  onJumpToLineRef?: React.MutableRefObject<((line: number, col?: number) => void) | null>;
  onSyntaxError?: (error: LuaSyntaxError | null) => void;
  onCursorChange?: (pos: { line: number; col: number }) => void;
  className?: string;
  fillHeight?: boolean;
  borderless?: boolean;
}

const TOKEN_COLOR_MAP: Record<LuaTokenType, string> = {
  keyword: 'text-studio-violet font-semibold',
  builtin: 'text-studio-info font-semibold',
  string: 'text-studio-success',
  comment: 'text-studio-muted italic',
  number: 'text-studio-warning',
  operator: 'text-studio-muted',
  text: 'text-studio-text'
};

export const CodeMirrorEditor: React.FC<CodeMirrorEditorProps> = ({
  code,
  onCodeChange,
  readOnly = false,
  highlightErrorLine,
  onJumpToLineRef,
  onSyntaxError,
  onCursorChange,
  className = '',
  fillHeight = false,
  borderless = false
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const viewRef = useRef<EditorView | null>(null);
  const onCodeChangeRef = useRef(onCodeChange);
  onCodeChangeRef.current = onCodeChange;
  const onSyntaxErrorRef = useRef(onSyntaxError);
  onSyntaxErrorRef.current = onSyntaxError;
  const onCursorChangeRef = useRef(onCursorChange);
  onCursorChangeRef.current = onCursorChange;
  const isSyncingExternalRef = useRef(false);
  const [mounted, setMounted] = useState(false);

  const studioCopy = useOptionalI18n()?.t.studio;
  const typeMessage = studioCopy?.typeMismatch;
  const fixLabel = studioCopy?.convertLuauLiteral;
  const lintCompartment = useMemo(() => new Compartment(), []);
  const lintExtension = useMemo(() => createLuaLinter((err) => onSyntaxErrorRef.current?.(err), typeMessage, fixLabel), [typeMessage, fixLabel]);
  const readOnlyCompartment = useMemo(() => new Compartment(), []);
  const lines = useMemo(() => (code || '').split('\n'), [code]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!mounted || !containerRef.current) return;

    const startState = EditorState.create({
      doc: code,
      extensions: [
        lineNumbers(),
        highlightActiveLineGutter(),
        highlightSpecialChars(),
        history(),
        foldGutter(),
        drawSelection(),
        dropCursor(),
        EditorState.allowMultipleSelections.of(true),
        indentOnInput(),
        bracketMatching(),
        closeBrackets(),
        highlightActiveLine(),
        luauLanguage,
        luauHover,
        studioThemeExtension,
        lintCompartment.of(lintExtension),
        luaCompletionsExtension,
        readOnlyCompartment.of(EditorState.readOnly.of(readOnly)),
        EditorView.updateListener.of((update) => {
          if (update.docChanged && !isSyncingExternalRef.current && onCodeChangeRef.current) {
            onCodeChangeRef.current(update.state.doc.toString());
          }
          if ((update.selectionSet || update.docChanged) && onCursorChangeRef.current) {
            const head = update.state.selection.main.head;
            const lineInfo = update.state.doc.lineAt(head);
            onCursorChangeRef.current({ line: lineInfo.number, col: head - lineInfo.from + 1 });
          }
        }),
        keymap.of([
          ...defaultKeymap,
          ...historyKeymap,
          ...foldKeymap,
          ...completionKeymap,
          ...lintKeymap,
          { key: 'Shift-F8', run: previousDiagnostic },
          indentWithTab
        ])
      ]
    });

    const view = new EditorView({
      state: startState,
      parent: containerRef.current
    });
    viewRef.current = view;

    return () => {
      view.destroy();
      viewRef.current = null;
    };
  }, [mounted]);

  useEffect(() => {
    const view = viewRef.current;
    if (view && lintCompartment.get(view.state) !== lintExtension) {
      view.dispatch({ effects: lintCompartment.reconfigure(lintExtension) });
    }
  }, [lintCompartment, lintExtension]);

  useEffect(() => {
    if (onJumpToLineRef) {
      onJumpToLineRef.current = (line: number, col = 1) => {
        if (viewRef.current) {
          jumpToLine(viewRef.current, line, col);
        }
      };
    }
    return () => {
      if (onJumpToLineRef) {
        onJumpToLineRef.current = null;
      }
    };
  }, [onJumpToLineRef]);

  useEffect(() => {
    if (viewRef.current && highlightErrorLine && highlightErrorLine > 0) {
      jumpToLine(viewRef.current, highlightErrorLine);
    }
  }, [highlightErrorLine]);

  useEffect(() => {
    const view = viewRef.current;
    if (!view) return;
    const currentDoc = view.state.doc.toString();
    if (code !== currentDoc) {
      isSyncingExternalRef.current = true;
      try {
        view.dispatch({
          changes: { from: 0, to: currentDoc.length, insert: code }
        });
      } finally {
        isSyncingExternalRef.current = false;
      }
    }
  }, [code]);

  useEffect(() => {
    if (viewRef.current) {
      viewRef.current.dispatch({
        effects: readOnlyCompartment.reconfigure(EditorState.readOnly.of(readOnly))
      });
    }
  }, [readOnly, readOnlyCompartment]);

  const heightCls = fillHeight
    ? 'flex-1 min-h-[220px] h-full [&_.cm-editor]:flex-1 [&_.cm-editor]:h-full [&_.cm-scroller]:overflow-auto'
    : 'h-72';
  const frameCls = borderless ? 'bg-studio-bg overflow-hidden' : 'rounded-xl border border-studio-border bg-studio-bg overflow-hidden';

  if (!mounted) {
    return (
      <div className={`relative flex ${frameCls} ${heightCls} ${className}`}>
        <div className="w-11 shrink-0 bg-studio-panel/70 border-e border-studio-border/50 select-none text-studio-muted text-end pe-2.5 py-2.5 font-mono text-[13px] leading-[22px] overflow-hidden">
          {lines.map((_, idx) => (
            <div key={idx} className="h-[22px]">
              {idx + 1}
            </div>
          ))}
        </div>
        <div className="flex-1 p-2.5 font-mono text-[13px] leading-[22px] pointer-events-none overflow-hidden whitespace-pre text-studio-text">
          {lines.map((line, idx) => {
            const tokens = tokenizeLuaLine(line);
            return (
              <div key={idx} className="h-[22px]">
                {tokens.map((tok, tIdx) => (
                  <span key={tIdx} className={TOKEN_COLOR_MAP[tok.type]}>
                    {tok.value}
                  </span>
                ))}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className={`relative flex flex-col ${frameCls} ${heightCls} ${className}`}
    />
  );
};

export default CodeMirrorEditor;
