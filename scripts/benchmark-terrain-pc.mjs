// First run cargo build --release -p mochi-kernel --example terrain_bench --features parallel
// Both targets use the same 64 x 64 ramp, 33-degree rotation and preallocated buffers.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { launchBrowser } from './e2e_studio_prod_helpers.mjs';

const wasm = readFileSync('mochi/public/wasm/mochi_physics_wasm.wasm').toString('base64');
const bin = join(process.env.CARGO_TARGET_DIR ?? 'target', 'release', 'examples',
  process.platform === 'win32' ? 'terrain_bench.exe' : 'terrain_bench');
const browser = await launchBrowser();
try {
  const page = await browser.newPage();
  console.log('Browser', browser.version());
  await page.evaluate(async encoded => {
    const bytes = Uint8Array.from(atob(encoded), v => v.charCodeAt(0));
    const { instance } = await WebAssembly.instantiate(bytes);
    const k = instance.exports;
    k.scratch_reset();
    const m=k.scratch_alloc(4096*4,4), mats=k.scratch_alloc(4096,4);
    const colors=k.scratch_alloc(132,4), mat=k.scratch_alloc(112,8);
    const rotated=k.scratch_alloc(4096*3*4,4), cap=2_000_000, out=k.scratch_alloc(cap*4,4);
    const mem=k.memory.buffer;
    new Uint32Array(mem,m,4096).set(Uint32Array.from({length:4096},(_,i)=>
      2**(4+(Math.floor(i%64/4)+Math.floor(i/256))%16)-1));
    new Uint8Array(mem,mats,4096).fill(0);
    new Float32Array(mem,colors,33).fill(1);
    const s=Math.sin(33*Math.PI/180), c=Math.cos(33*Math.PI/180);
    new Float64Array(mem,mat,14).set([c,0,-s,32*(1-c+s),0,1,0,0,s,0,c,32*(1-s-c),0,32]);
    const time=(f)=>{
      for(let n=0;n<5;n++) f();
      const start=performance.now();
      for(let n=0;n<100;n++) f();
      return (performance.now()-start)/100;
    };
    const mesh=()=>k.volume_mesh(m,mats,colors,64,64,2,2,1,out,cap);
    const rotate=()=>k.rotate_voxels(m,64,64,64,64,mat,rotated);
    window.measure = () => ({
      quads: (mesh() - 4097) / 54, valid: rotate(), mesh: time(mesh), resample: time(rotate)
    });
  }, wasm);
  const samples = [];
  for (let i = 0; i < 5; ++i) {
    const native = execFileSync(bin, [], { encoding: 'utf8' });
    const match = /Native (\d+) quads, mesh ([.\d]+) ms, resample ([.\d]+) ms/.exec(native);
    assert.ok(match, native);
    const web = await page.evaluate(() => window.measure());
    assert.equal(web.valid, 1);
    assert.equal(web.quads, 14736);
    assert.equal(web.quads, Number(match[1]));
    samples.push({ nativeMesh: +match[2], nativeResample: +match[3], webMesh: web.mesh, webResample: web.resample });
  }
  console.table(samples);
  const median = Object.fromEntries(Object.keys(samples[0]).map(key =>
    [key, samples.map(x => x[key]).sort((a,b) => a-b)[2]]));
  console.log('Median of five means, ms per call', median);
} finally {
  await browser.close();
}
