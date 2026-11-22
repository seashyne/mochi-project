import { describe, it, expect, beforeEach } from 'vitest';
import { ReactRoot, Fragment } from '../src/engine/gui/reactLua';
import { GuiTreeStore } from '../src/engine/gui/guiStore';

describe('React Engine Bridge Suite', () => {
  let store: GuiTreeStore;
  let root: ReactRoot;

  beforeEach(() => {
    store = new GuiTreeStore();
    root = new ReactRoot(store, 'root');
  });

  it('Fragment flattens children', async () => {
    const element = {
      type: 'Frame',
      props: {},
      children: [
        { type: Fragment, props: {}, children: ['a', 'b'] },
        'c'
      ]
    };
    
    // @ts-expect-error internal access
    root.render(element);
    
    // @ts-expect-error internal access
    const tree = root.tree;
    expect(tree?.type).toBe('Frame');
    expect(tree?.props.Text).toBe('abc');
  });
});
