import { StreamLanguage, type StringStream, type StreamParser } from '@codemirror/language';
import { tags } from '@lezer/highlight';
import { lua } from '@codemirror/legacy-modes/mode/lua';

type LuaState = { cur: unknown; indentDepth: number };
interface LuauState {
  base: LuaState;
  // Zero marks text. Positive values count braces in an interpolation.
  template: number[];
}

const normal = (lua.startState?.(2) as LuaState).cur;
const luauBuiltins = /^(?:bit32|buffer|vector|task|typeof)(?:\.\w+)*$/;
const types = /^(?:any|unknown|never|number|boolean|string|thread)\b/;

function templateText(stream: StringStream, state: LuauState): string {
  for (let ch = stream.next(); ch !== undefined; ch = stream.next()) {
    if (ch === '\\') stream.next();
    else if (ch === '`') {
      state.template.pop();
      break;
    } else if (ch === '{') {
      state.template[state.template.length - 1] = 1;
      break;
    }
  }
  return 'string';
}

export const luauParser: StreamParser<LuauState> = {
  name: 'luau',
  startState: unit => ({ base: lua.startState?.(unit) as LuaState, template: [] }),
  copyState: state => ({ base: { ...state.base }, template: [...state.template] }),
  token(stream, state) {
    const index = state.template.length - 1;
    if (state.template[index] === 0) return templateText(stream, state);
    if (state.base.cur !== normal) return lua.token(stream, state.base);
    if (stream.eatSpace()) return null;
    if (stream.eat('`')) {
      state.template.push(0);
      return templateText(stream, state);
    }
    if (index >= 0 && stream.eat('}')) {
      state.template[index]--;
      if (state.template[index] === 0) return 'string';
      state.base.indentDepth--;
      return 'brace';
    }
    if (index >= 0 && stream.peek() === '{') state.template[index]++;
    if (stream.match(/^(continue\b|export(?=\s+type\b)|type(?=\s+(?:function\s+)?\w+\s*[<=(:]))/)) {
      return 'keyword';
    }
    if (stream.match(/^(?:0[bB][01_]+|0[xX][0-9a-fA-F_]+)(?![\w.])/)) return 'number';
    const type = stream.match(types, false);
    if (type && type !== true && !/^\s*\(/.test(stream.string.slice(stream.pos + type[0].length))) {
      stream.match(types);
      return 'luauType';
    }
    const style = lua.token(stream, state.base);
    if (style === 'variable' && luauBuiltins.test(stream.current())) return 'builtin';
    return style;
  },
  indent: (state, textAfter, context) => state.template.at(-1) === 0
    ? null
    : lua.indent?.(state.base, textAfter, context) ?? null,
  languageData: { ...lua.languageData, commentTokens: { line: '--', block: { open: '--[[', close: ']]' } } },
  tokenTable: { luauType: tags.typeName }
};

export const luauLanguage = StreamLanguage.define(luauParser);
