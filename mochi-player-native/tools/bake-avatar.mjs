// Rebuild the native rig directly from the web builder. Node is needed only
// when the source artwork changes, never for cargo builds or at runtime.
import { build } from 'esbuild';
import { writeFileSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';

const source = new URL('../../mochi/src/engine/avatar/', import.meta.url);
const bundle = await build({
  stdin: {
    contents: `export { buildHumanoidAvatar } from './avatarBuilder';
      export { Color, Matrix4 } from 'three';`,
    resolveDir: fileURLToPath(source)
  },
  bundle: true, platform: 'node', format: 'esm', write: false
});
const { buildHumanoidAvatar, Color, Matrix4 } = await import(
  'data:text/javascript;base64,' + Buffer.from(bundle.outputFiles[0].contents).toString('base64')
);
const avatar = buildHumanoidAvatar();
const names = ['head', 'torso', 'leftArm', 'rightArm', 'leftLeg', 'rightLeg'];
const parts = names.map(name => avatar.parts[name]);
const materials = names.map(name => avatar.materials[name]);
const styles = {
  hair: ['spikes', 'afro', 'ponytail'], face: ['visor', 'shades', 'smile'],
  shirt: ['decal', 'stripes', 'hoodie', 'vest', 'tee', 'jacket'],
  pants: ['cargo', 'stripe', 'shorts'], hat: ['beanie', 'cap', 'crown', 'halo', 'horns', 'bucket'],
  back: ['wings', 'pack', 'katana'], wrist: ['band', 'cuff'], waist: ['belt', 'sash']
};
const slots = Object.keys(styles);
const pieces = [];
const values = [];
const base = new Map();
function capture(slot, style) {
  avatar.root.updateMatrixWorld(true);
  const visible = new Set();
  for (const [bone, part] of parts.entries()) {
    const local = new Matrix4().makeTranslation(...part.position.toArray().map(n => -n));
    part.traverseVisible(mesh => {
      if (!mesh.isMesh) return;
      visible.add(mesh);
      if (base.has(mesh)) return;
      const start = values.length / 16;
      const geom = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      geom.applyMatrix4(local.clone().multiply(mesh.matrixWorld));
      const { position, normal, color } = geom.attributes;
      const tint = slot ? 6 + slots.indexOf(slot) : materials.indexOf(mesh.material);
      const rgb = new Color();
      for (let i = 0; i < position.count; i++) {
        if (color) rgb.fromBufferAttribute(color, i).convertLinearToSRGB();
        // Same layout as render::Vertex. Avatar UVs select a rigid part and tint.
        values.push(position.getX(i), position.getY(i), position.getZ(i),
          normal.getX(i), normal.getY(i), normal.getZ(i),
          rgb.r, rgb.g, rgb.b, bone, tint, mesh.material.roughness, mesh.material.metalness, 1, 1, -1);
      }
      geom.dispose();
      const piece = { start, end: values.length / 16, slot, style, covers: [] };
      pieces.push(piece);
      if (!slot) base.set(mesh, piece);
    });
  }
  if (slot) {
    for (const [mesh, piece] of base) {
      if (!visible.has(mesh) && !piece.covers.includes(slot)) piece.covers.push(slot);
    }
  }
}
capture();
for (const [slot, variants] of Object.entries(styles)) {
  for (const style of variants) {
    avatar.setAccessories({ [slot]: { style, color: '#ffffff' } });
    capture(slot, style);
  }
}
const header = Buffer.from(JSON.stringify({
  pieces, slots, pivots: parts.map(part => part.position.toArray()),
  colors: materials.map(m => m.color.clone().convertLinearToSRGB().toArray())
}) + '\n');
const vertices = Buffer.alloc(values.length * 4);
values.forEach((value, i) => vertices.writeFloatLE(value, i * 4));
writeFileSync(new URL('../assets/explorer.zlib', import.meta.url),
  deflateSync(Buffer.concat([header, vertices]), { level: 9 }));
avatar.dispose();
console.log('Baked', pieces.length, 'parts and', values.length / 16, 'vertices');
