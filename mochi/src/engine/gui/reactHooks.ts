import { activeRoot } from './reactLuaHelpers';

export function useGuiNode(): unknown {
  const { value } = activeRoot?.claimHook(null) ?? { value: null };
  return value;
}
