// Value type constructors exposed as Lua globals (`Vector3`, `UDim2`, `Vector2`, `UDim`, `Color3`).

export function createLuaValueConstructors(): Record<string, unknown> {
  return {
    Vector3: {
      new: (x: unknown, y: unknown, z: unknown) => ({
        x: Number(x) || 0,
        y: Number(y) || 0,
        z: Number(z) || 0
      }),
      zero: { x: 0, y: 0, z: 0 },
      one: { x: 1, y: 1, z: 1 }
    },
    UDim2: {
      new: (xScale: unknown, xOffset: unknown, yScale: unknown, yOffset: unknown) => ({
        xScale: Number(xScale) || 0,
        xOffset: Number(xOffset) || 0,
        yScale: Number(yScale) || 0,
        yOffset: Number(yOffset) || 0
      }),
      fromScale: (xScale: unknown, yScale: unknown) => ({
        xScale: Number(xScale) || 0,
        xOffset: 0,
        yScale: Number(yScale) || 0,
        yOffset: 0
      }),
      fromOffset: (xOffset: unknown, yOffset: unknown) => ({
        xScale: 0,
        xOffset: Number(xOffset) || 0,
        yScale: 0,
        yOffset: Number(yOffset) || 0
      })
    },
    Vector2: {
      new: (x: unknown, y: unknown) => ({ x: Number(x) || 0, y: Number(y) || 0 })
    },
    UDim: {
      new: (scale: unknown, offset: unknown) => ({
        scale: Number(scale) || 0,
        offset: Number(offset) || 0
      })
    },
    Color3: {
      new: (r: unknown, g: unknown, b: unknown) => ({
        r: Number(r) || 0,
        g: Number(g) || 0,
        b: Number(b) || 0
      }),
      fromRGB: (r: unknown, g: unknown, b: unknown) => ({
        r: (Number(r) || 0) / 255,
        g: (Number(g) || 0) / 255,
        b: (Number(b) || 0) / 255
      })
    }
  };
}
