import { describe, it, expect } from 'vitest';
import { GuiTreeStore } from '../src/engine/gui/guiStore';

describe('GuiTreeStore events', () => {
  it('supports generic event listeners', () => {
    const store = new GuiTreeStore();
    const node = store.create('Frame', 'TestNode');
    let called = false;
    let receivedArgs: any[] = [];

    const unsubscribe = store.on(node.id, 'MouseEnter', (...args) => {
      called = true;
      receivedArgs = args;
    });

    store.fire(node.id, 'MouseEnter', 'arg1', 'arg2');

    expect(called).toBe(true);
    expect(receivedArgs).toEqual(['arg1', 'arg2']);

    unsubscribe();
    called = false;
    store.fire(node.id, 'MouseEnter');
    expect(called).toBe(false);
  });
});
