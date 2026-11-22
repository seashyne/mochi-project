// M24 verification: TextBox / UIStroke / UIGradient / CanvasGroup DOM rendering,
// per-event dispatch (InputBegan, MouseEnter, FocusLost, Changed, GetPropertyChangedSignal),
// TextBox focus tracking, React.Fragment (root & nested), useRef/useMemo/useCallback,
// [React.Event.*] / [React.Change.*], keyed hook paths, and child reordering.

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import React from 'react';
import { renderToString } from 'react-dom/server';
import * as THREE from 'three';
import { GuiTreeOverlay } from '../src/components/player/GuiTreeOverlay';
import { defaultGuiStore } from '../src/engine/gui/guiStore';
import { PhysicsWorld } from '../src/engine/physics';
import { AudioBus } from '../src/engine/runtime/audioBus';
import { GameState } from '../src/engine/runtime/gameState';
import { createPlayerApi, type RuntimeApiDeps } from '../src/engine/runtime/luaNodeApi';
import { RuntimeWorld } from '../src/engine/runtime/objectRegistry';
import { ScriptContext } from '../src/engine/runtime/scriptContext';
import type { RuntimePlayerHandle, RuntimeVec3 } from '../src/engine/runtime/types';
import { OBJECT_TYPE_DEFAULTS, type StudioObject } from '../src/engine/studio/types';

class StubPlayer implements RuntimePlayerHandle {
  readonly id = 'p1';
  readonly name = 'Tester';
  position: RuntimeVec3 = { x: 0, y: 1, z: 0 };
  getPosition(): RuntimeVec3 { return this.position; }
  setPosition(x: number, y: number, z: number): void { this.position = { x, y, z }; }
  setVelocity(): void {}
  applyImpulse(): void {}
  respawn(): void {}
  damage(): void {}
  heal(): void {}
  getHealth(): number { return 100; }
  setHealth(): void {}
  getMaxHealth(): number { return 100; }
}

function makePart(): StudioObject {
  const d = OBJECT_TYPE_DEFAULTS.block;
  return {
    id: 'host_part', name: 'Host', type: 'block',
    position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 },
    scale: { ...d.defaultScale }, color: d.defaultColor, anchored: true
  };
}

describe('M24: 2D GUI & React Engine Upgrade', () => {
  let world: RuntimeWorld;
  let state: GameState;
  let audio: AudioBus;
  let deps: RuntimeApiDeps;
  let logs: string[];
  let contexts: ScriptContext[];

  async function runLua(code: string) {
    const node = world.spawn(makePart());
    const ctx = new ScriptContext({ node, code, deps });
    contexts.push(ctx);
    await ctx.start();
    return ctx;
  }

  beforeEach(() => {
    defaultGuiStore.reset();
    world = new RuntimeWorld(new THREE.Scene(), new PhysicsWorld());
    state = new GameState();
    audio = new AudioBus();
    logs = [];
    contexts = [];
    deps = {
      world, player: new StubPlayer(), audio, state,
      log: (_level, msg) => logs.push(msg),
      setSpawnPoint: () => {},
      getSpawnPoint: () => ({ x: 0, y: 1, z: 0 }),
      getTime: () => 0
    };
    deps.playerApi = createPlayerApi(deps);
  });

  afterEach(() => {
    for (const ctx of contexts) ctx.dispose();
    world.clear();
    audio.dispose();
    state.dispose();
    defaultGuiStore.reset();
  });

  it('renders CanvasGroup, TextBox, UIStroke, and UIGradient (with ColorSequence) to DOM', async () => {
    await runLua(`
      local screen = Instance.new("ScreenGui", player.PlayerGui)
      local group = Instance.new("CanvasGroup", screen)
      group.Name = "FadeGroup"
      group.GroupTransparency = 0.25

      local stroke = Instance.new("UIStroke", group)
      stroke.Color = Color3.fromRGB(255, 0, 0)
      stroke.Thickness = 3

      local grad = Instance.new("UIGradient", group)
      grad.Color = ColorSequence.new(Color3.fromRGB(255, 0, 0), Color3.fromRGB(0, 0, 255))
      grad.Rotation = 45

      local box = Instance.new("TextBox", group)
      box.Name = "NameInput"
      box.PlaceholderText = "Type name..."
      box.Text = "Hero"
    `);

    const html = renderToString(React.createElement(GuiTreeOverlay, { store: defaultGuiStore }));
    expect(html).toContain('data-gui="CanvasGroup"');
    expect(html).toContain('opacity:0.75');
    expect(html).toContain('outline:3px solid rgba(255, 0, 0, 1)');
    expect(html).toContain('linear-gradient(135deg, rgb(255, 0, 0) 0%, rgb(0, 0, 255) 100%)');
    expect(html).toContain('data-gui="TextBox"');
    expect(html).toContain('<input type="text"');
    expect(html).toContain('placeholder="Type name..."');
    expect(html).toContain('value="Hero"');
    expect(html).not.toContain('data-gui="UIStroke"');
    expect(html).not.toContain('data-gui="UIGradient"');
  });

  it('dispatches InputBegan, MouseEnter, FocusLost, Changed, GetPropertyChangedSignal, and tracks TextBox focus', async () => {
    await runLua(`
      local screen = Instance.new("ScreenGui", player.PlayerGui)
      local box = Instance.new("TextBox", screen)
      box.Name = "ChatInput"
      box.Focused:Connect(function() print("FOCUSED") end)
      box.FocusLost:Connect(function(enter) print("LOST:" .. tostring(enter)) end)
      box.Changed:Connect(function(prop) print("CHANGED:" .. prop) end)
      box:GetPropertyChangedSignal("Text"):Connect(function() print("TEXT:" .. box.Text) end)
      box.InputBegan:Connect(function(inp) print("INPUT:" .. inp.UserInputType) end)
      box.MouseEnter:Connect(function() print("ENTER") end)
      box:CaptureFocus()
    `);

    const screen = defaultGuiStore.roots()[0];
    const box = defaultGuiStore.childOfClass(screen.id, 'TextBox')!;
    expect(defaultGuiStore.isTextInputFocused()).toBe(true);
    expect(logs).toContain('FOCUSED');

    defaultGuiStore.update(box.id, { text: 'hello' });
    expect(logs).toContain('CHANGED:Text');
    expect(logs).toContain('TEXT:hello');

    defaultGuiStore.fire(box.id, 'InputBegan', { UserInputType: 'MouseButton1' });
    defaultGuiStore.fire(box.id, 'MouseEnter');
    expect(logs).toContain('INPUT:MouseButton1');
    expect(logs).toContain('ENTER');

    defaultGuiStore.setFocused(null);
    defaultGuiStore.fire(box.id, 'FocusLost', true);
    expect(defaultGuiStore.isTextInputFocused()).toBe(false);
    expect(logs).toContain('LOST:true');
  });

  it('mounts React.Fragment siblings at root and supports [React.Event.*] / [React.Change.*]', async () => {
    await runLua(`
      local App = function()
        local text, setText = React.useState("")
        local submitted, setSubmitted = React.useState("no")
        return React.createElement(React.Fragment, nil,
          React.createElement("TextBox", {
            Name = "Box",
            Text = text,
            [React.Change.Text] = function(rbx) setText(rbx.Text) end,
            [React.Event.FocusLost] = function(rbx, enter)
              if enter then setSubmitted("yes:" .. rbx.Text) end
            end
          }),
          React.createElement("TextLabel", { Name = "Status", Text = submitted })
        )
      end
      React.mount(React.createElement(App), player.PlayerGui)
    `);

    const roots = defaultGuiStore.roots();
    expect(roots.map((n) => n.name)).toEqual(['Box', 'Status']);

    defaultGuiStore.update(roots[0].id, { text: 'Mochi' });
    defaultGuiStore.fire(roots[0].id, 'FocusLost', true);
    expect(defaultGuiStore.roots().find((n) => n.name === 'Status')?.text).toBe('yes:Mochi');
  });

  it('supports useRef (with host ref), useMemo, useCallback, functional setState, and unmount cleanup', async () => {
    await runLua(`
      local memoRuns = 0
      local Child = function(props)
        React.useEffect(function()
          print("MOUNT:" .. props.tag)
          return function() print("CLEANUP:" .. props.tag) end
        end, { props.tag })
        return React.createElement("TextLabel", { Name = "Child", Text = props.tag })
      end
      local App = function()
        local count, setCount = React.useState(function() return 10 end)
        local show, setShow = React.useState(true)
        local renders = React.useRef(0)
        local boxRef = React.useRef(nil)
        renders.current = renders.current + 1
        local doubled = React.useMemo(function()
          memoRuns = memoRuns + 1
          return count * 2
        end, { count })
        local bump = React.useCallback(function()
          setCount(function(prev) return prev + 5 end)
        end, {})
        local toggle = React.useCallback(function()
          setShow(function(prev) return not prev end)
        end, {})
        React.useEffect(function()
          if boxRef.current then print("REF:" .. boxRef.current.Name) end
        end, {})
        return React.createElement("Frame", { Name = "Root", ref = boxRef },
          React.createElement("TextLabel", { Name = "Info", Text = doubled .. ":" .. memoRuns .. ":" .. renders.current }),
          React.createElement("TextButton", { Name = "Inc", [React.Event.Activated] = bump }),
          React.createElement("TextButton", { Name = "Toggle", [React.Event.Activated] = toggle }),
          show and React.createElement(Child, { tag = "A" }) or nil
        )
      end
      React.mount(React.createElement(App), player.PlayerGui)
    `);

    const root = defaultGuiStore.roots().find((n) => n.name === 'Root')!;
    const info = () => defaultGuiStore.childrenOf(root.id).find((n) => n.name === 'Info')!.text;
    const incBtn = defaultGuiStore.childrenOf(root.id).find((n) => n.name === 'Inc')!;
    const toggleBtn = defaultGuiStore.childrenOf(root.id).find((n) => n.name === 'Toggle')!;

    expect(info()).toBe('20:1:1');
    expect(logs).toContain('REF:Root');
    expect(logs).toContain('MOUNT:A');

    defaultGuiStore.fireClick(toggleBtn.id);
    expect(info()).toBe('20:1:2');
    expect(logs).toContain('CLEANUP:A');

    defaultGuiStore.fireClick(incBtn.id);
    expect(info()).toBe('30:2:3');
  });

  it('preserves keyed hook state, GuiNode identity, and child order on reorder, and destroys shrunk unkeyed children', async () => {
    await runLua(`
      local Row = function(props)
        local clicks, setClicks = React.useState(0)
        return React.createElement("TextButton", {
          Name = "Row_" .. props.id,
          Text = props.id .. ":" .. clicks,
          [React.Event.Activated] = function() setClicks(function(c) return c + 1 end) end
        })
      end
      local App = function()
        local flipped, setFlipped = React.useState(false)
        local order = flipped and { "b", "a" } or { "a", "b" }
        local rows = {}
        for i, id in ipairs(order) do
          rows[i] = React.createElement(Row, { key = id, id = id })
        end
        local unkeyed = flipped
          and { React.createElement("TextLabel", { Name = "U1", Text = "only" }) }
          or {
            React.createElement("TextLabel", { Name = "U1", Text = "1" }),
            React.createElement("TextLabel", { Name = "U2", Text = "2" }),
            React.createElement("TextLabel", { Name = "U3", Text = "3" })
          }
        return React.createElement("Frame", { Name = "Container" },
          React.createElement("TextButton", { Name = "Flip", [React.Event.Activated] = function() setFlipped(not flipped) end }),
          React.createElement("Frame", { Name = "KeyedList" }, rows),
          React.createElement("Frame", { Name = "UnkeyedList" }, unkeyed)
        )
      end
      React.mount(React.createElement(App), player.PlayerGui)
    `);

    const container = defaultGuiStore.roots()[0];
    const flipBtn = defaultGuiStore.childrenOf(container.id).find((n) => n.name === 'Flip')!;
    const keyedList = defaultGuiStore.childrenOf(container.id).find((n) => n.name === 'KeyedList')!;
    const unkeyedList = defaultGuiStore.childrenOf(container.id).find((n) => n.name === 'UnkeyedList')!;

    const before = defaultGuiStore.childrenOf(keyedList.id);
    expect(before.map((n) => n.name)).toEqual(['Row_a', 'Row_b']);
    expect(defaultGuiStore.childrenOf(unkeyedList.id)).toHaveLength(3);
    const [rowAId, rowBId] = [before[0].id, before[1].id];

    defaultGuiStore.fireClick(rowAId);
    defaultGuiStore.fireClick(rowAId);
    expect(defaultGuiStore.get(rowAId)!.text).toBe('a:2');

    defaultGuiStore.fireClick(flipBtn.id);
    const after = defaultGuiStore.childrenOf(keyedList.id);
    expect(after.map((n) => n.name)).toEqual(['Row_b', 'Row_a']);
    expect(after[0]).toMatchObject({ id: rowBId, text: 'b:0' });
    expect(after[1]).toMatchObject({ id: rowAId, text: 'a:2' });
    expect(defaultGuiStore.childrenOf(unkeyedList.id).map((n) => n.name)).toEqual(['U1']);
  });
});
