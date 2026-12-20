// Compact creator UGC .glb accessory uploader with Rust WASM bounds & triangle audit (M31).

import React, { useState } from 'react';
import { CheckCircle2, Upload, X } from 'lucide-react';
import { defaultApiClient } from '../../api/client';
import { auditAccessoryMesh, extractGlbBounds, MAX_UGC_TRIANGLES, SLOT_EXTENT_LIMITS, type UgcAuditResult } from '../../engine/avatar/ugcMeshAudit';
import type { CosmeticSlot } from '../../api/shopTypes';

export interface UploadUgcModalProps {
  isOpen: boolean;
  token: string | null;
  onClose: () => void;
  onPublished: () => void;
}

export const UploadUgcModal: React.FC<UploadUgcModalProps> = ({ isOpen, token, onClose, onPublished }) => {
  const [slot, setSlot] = useState<CosmeticSlot>('hat');
  const [name, setName] = useState('');
  const [price, setPrice] = useState('50');
  const [tris, setTris] = useState(120);
  const [extents, setExtents] = useState<[number, number, number]>([0.55, 0.45, 0.55]);
  const [audit, setAudit] = useState<UgcAuditResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!isOpen) return null;

  const runMeshAudit = (targetSlot: CosmeticSlot, triCount: number, ex: [number, number, number]) => {
    const pos = new Float32Array([0, 0, 0, ex[0], 0, 0, 0, ex[1], ex[2]]);
    const res = auditAccessoryMesh(pos, null, targetSlot, MAX_UGC_TRIANGLES);
    const limit = SLOT_EXTENT_LIMITS[targetSlot] ?? [1.6, 1.6, 1.6];
    const ok = res.valid && triCount <= MAX_UGC_TRIANGLES && ex[0] <= limit[0] && ex[1] <= limit[1] && ex[2] <= limit[2];
    setAudit({ ...res, valid: ok, triangles: triCount, extents: ex });
    setError(ok ? null : `Exceeds ${targetSlot} budget (<= ${MAX_UGC_TRIANGLES} tris, ${limit.join('x')}m)`);
  };

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!name.trim()) setName(file.name.replace(/\.(glb|gltf)$/i, ''));
    const bytes = new Uint8Array(await file.arrayBuffer());
    const parsed = extractGlbBounds(bytes);
    if (!parsed) { setError('Invalid .glb binary'); return; }
    setTris(parsed.triangles);
    setExtents(parsed.extents);
    runMeshAudit(slot, parsed.triangles, parsed.extents);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !name.trim()) return;
    setBusy(true); setError(null);
    try {
      await defaultApiClient.post('/api/v1/avatars/ugc', {
        slot, name: name.trim(), price: Number(price) || 50,
        assetKey: `${slot}_${Date.now()}.glb`, triangleCount: tris, extents
      }, { headers: { Authorization: `Bearer ${token}` } });
      onPublished();
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <form onSubmit={(e) => void handleSubmit(e)} className="w-full max-w-md bg-[var(--mochi-card)] border border-[color:var(--mochi-border)] rounded-2xl p-5 shadow-2xl space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-[color:var(--mochi-text)] flex items-center gap-2"><Upload className="w-4 h-4 text-tone-accent" /> Publish UGC Accessory (.glb)</h3>
          <button type="button" onClick={onClose} className="p-1 text-[color:var(--mochi-text-muted)]"><X className="w-4 h-4" /></button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <select value={slot} onChange={(e) => { const s = e.target.value as CosmeticSlot; setSlot(s); runMeshAudit(s, tris, extents); }} className="mochi-input text-xs">
            <option value="hat">Hat</option><option value="hair">Hair</option><option value="face">Face</option>
            <option value="back">Back</option><option value="shirt">Shirt</option><option value="pants">Pants</option>
          </select>
          <input type="number" min={0} value={price} onChange={(e) => setPrice(e.target.value)} placeholder="MC" className="mochi-input text-xs" />
        </div>
        <input value={name} onChange={(e) => setName(e.target.value)} required placeholder="Item name" className="mochi-input w-full text-xs" />
        <input type="file" accept=".glb" onChange={(e) => void handleFile(e)} className="text-xs text-[color:var(--mochi-text-sub)]" />
        {audit && (
          <p className={`text-xs flex items-center gap-1.5 ${audit.valid ? 'text-emerald-400' : 'text-rose-400'}`}>
            <CheckCircle2 className="w-3.5 h-3.5" /> {audit.triangles} tris · {audit.extents.map((n) => n.toFixed(2)).join('x')}m
          </p>
        )}
        {error && <p className="text-xs text-rose-400">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="mochi-btn-secondary px-3 py-1.5 rounded-xl text-xs font-bold">Cancel</button>
          <button type="submit" disabled={busy || (audit !== null && !audit.valid)} className="mochi-btn-primary px-4 py-1.5 rounded-xl text-xs font-bold">Publish</button>
        </div>
      </form>
    </div>
  );
};
