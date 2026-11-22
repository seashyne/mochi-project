export interface VNode {
  type: string | ComponentFn;
  props: Record<string, unknown>;
  children: unknown[];
}

export type ComponentFn = (props: Record<string, unknown>) => unknown;

export interface HostVNode {
  type: string;
  props: Record<string, unknown>;
  children: HostVNode[];
  /** Text children, used when the node has no explicit `Text` prop. */
  text: string;
}

export interface Instance {
  type: string;
  id: string;
  props: Record<string, unknown>;
  children: Instance[];
  handlers: Map<string, () => void>;
}
