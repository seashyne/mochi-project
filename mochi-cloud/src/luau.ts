import { tokenizeLuau } from '../../shared/luau/lexer';
import { eraseLuauTypes } from '../../shared/luau/types';

/** The room interpreter parses its own statements after removing type syntax. */
export function eraseServerTypes(source: string): string {
  if (!source.includes(':') && !source.includes('type') && !source.includes('<')) return source;
  return eraseLuauTypes(tokenizeLuau(source)).map(token => token.text).join('');
}
