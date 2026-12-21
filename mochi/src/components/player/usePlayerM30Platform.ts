// React hook connecting M30 BillingService, OrderedDataStore, MessagingService,
// and cross-game TeleportService into PlayerViewport runtime & room socket.

import { useEffect, useRef, useState } from 'react';
import { billingApi, globalStoreApi, teleportApi, type GameProduct } from '../../api/platformM30';
import type { RealtimeRoomClient } from '../../api/rooms';
import type { GameRuntime } from '../../engine/runtime';
import { readPendingTeleportData, writePendingTeleportData } from '../../engine/runtime/luaPlatformApi';
import { useAuthStore } from '../../store/useAuthStore';
import { avatarAssetsApi } from '../../api/avatarAssets';
import { resolveAppearance } from '../../engine/avatar/appearanceResolver';
import { STARTER_EMOTES } from '../../engine/avatar/avatarEmotes';
import { loadR6Library, toAvatarEmoteClip } from '../../engine/animation/r6Library';
import { buildPlayerEmotes, type PlayerEmote } from './playerEmotes';
import type { ActiveEmoteRuntime } from './playerFrameStep';

export function usePlayerM30Platform(opts: {
  gameId?: string;
  token: string | null;
  runtimeRef: React.MutableRefObject<GameRuntime | null>;
  roomClient: RealtimeRoomClient | null;
  onTeleport?: (target: { targetGameId: string; shard?: number; accessCode?: string }) => void;
}) {
  const { gameId, token, runtimeRef, roomClient, onTeleport } = opts;
  const ownedPassIdsRef = useRef<Set<string>>(new Set());
  const teleportDataRef = useRef<unknown>(readPendingTeleportData());
  const [promptProduct, setPromptProduct] = useState<GameProduct | null>(null);
  const [buying, setBuying] = useState(false);
  const [purchaseError, setPurchaseError] = useState<string | null>(null);
  const [isEmoteWheelOpen, setIsEmoteWheelOpen] = useState(false);
  const [activeEmoteId, setActiveEmoteId] = useState<string | null>(null);
  const [emoteCatalog, setEmoteCatalog] = useState<PlayerEmote[]>([]);
  const emoteRef = useRef<ActiveEmoteRuntime | null>(null);
  const user = useAuthStore((state) => state.user);

  const openPurchasePrompt = (productId: string) => {
    if (!gameId) return;
    void billingApi.listProducts(gameId, token).then((res) => {
      const match = res?.products?.find((p) => p.id === productId);
      if (match) setPromptProduct(match);
    }).catch(() => {});
  };

  const performTeleport = (req: { targetGameId: string; accessCode?: string | null; data?: unknown }) => {
    writePendingTeleportData(req.data ?? null);
    if (!token) {
      onTeleport?.({ targetGameId: req.targetGameId, accessCode: req.accessCode ?? undefined });
      return;
    }
    void teleportApi
      .createTicket(token, { targetGameId: req.targetGameId, accessCode: req.accessCode ?? null, teleportData: req.data })
      .then((res) => {
        onTeleport?.({
          targetGameId: res.targetGameId || req.targetGameId,
          shard: res.shard ?? undefined,
          accessCode: res.accessCode ?? req.accessCode ?? undefined
        });
      })
      .catch(() => {
        onTeleport?.({ targetGameId: req.targetGameId, accessCode: req.accessCode ?? undefined });
      });
  };

  useEffect(() => {
    ownedPassIdsRef.current.clear();
    teleportDataRef.current = readPendingTeleportData();
    if (!gameId || !token) return;
    void billingApi.getEntitlements(gameId, token).then((res) => {
      if (Array.isArray(res?.ownedPassIds)) {
        ownedPassIdsRef.current = new Set(res.ownedPassIds);
      }
    }).catch(() => {});
  }, [gameId, token]);

  // The appearance manifest already merges pack emotes with individually
  // equipped ones, so the wheel and the rig read one authoritative list.
  useEffect(() => {
    const userId = user?.id;
    if (!userId) {
      setEmoteCatalog([]);
      return;
    }
    let active = true;
    void (async () => {
      const appearance = await resolveAppearance(userId);
      if (!appearance || !active) return;
      const ids = appearance.manifest.emoteIds ?? [];
      const descriptors = ids.length ? await avatarAssetsApi.resolveAssets(ids) : [];
      const entries = await buildPlayerEmotes(descriptors, {
        loadLibrary: loadR6Library, toPlayerClip: toAvatarEmoteClip
      });
      if (active) setEmoteCatalog(entries);
    })().catch(() => { if (active) setEmoteCatalog([]); });
    return () => { active = false; };
  }, [user?.id, token]);

  useEffect(() => {
    const runtime = runtimeRef.current;
    if (!runtime) return;
    runtime.setPlatformBridge({
      getGameId: () => gameId || '',
      getToken: () => token,
      getOwnedPassIds: () => ownedPassIdsRef.current,
      getTeleportData: () => teleportDataRef.current,
      onPromptPurchase: (req) => openPurchasePrompt(req.productId),
      onTeleportRequest: (req) => performTeleport(req),
      onOrderedSet: (store, key, val) => {
        if (gameId && token) void globalStoreApi.setOrderedScore(gameId, store, key, val, token).catch(() => {});
      },
      onOrderedIncrement: (store, key, delta) => {
        if (gameId && token) void globalStoreApi.incrementOrderedScore(gameId, store, key, delta, token).catch(() => {});
      },
      onPublishMessage: (topic, payload) => {
        if (gameId && token) void globalStoreApi.publishMessage(gameId, topic, payload, token).catch(() => {});
      }
    });
  }, [gameId, token, runtimeRef, roomClient]);

  useEffect(() => {
    if (!roomClient) return;
    return roomClient.subscribe((event) => {
      if (event.type !== 'script_rpc') return;
      const data = event.data as { eventName?: string; data?: Record<string, unknown> } | undefined;
      if (!data?.eventName) return;
      if (data.eventName === '__mochi_prompt_purchase' && data.data?.productId) {
        openPurchasePrompt(String(data.data.productId));
      } else if (data.eventName === '__mochi_teleport' && data.data?.targetGameId) {
        performTeleport({
          targetGameId: String(data.data.targetGameId),
          accessCode: data.data.accessCode ? String(data.data.accessCode) : null,
          data: data.data.teleportData
        });
      }
    });
  }, [roomClient, gameId, token]);

  const confirmPurchase = async () => {
    if (!promptProduct || !token) return;
    setBuying(true);
    setPurchaseError(null);
    try {
      const res = await billingApi.buyProduct(promptProduct.id, token);
      ownedPassIdsRef.current = new Set(res.ownedPassIds);
      useAuthStore.getState().updateUser({ coins: res.balance });
      runtimeRef.current?.state.notify(`${promptProduct.name} unlocked`, 3);
      setPromptProduct(null);
    } catch (err) {
      setPurchaseError(err instanceof Error ? err.message : 'Purchase failed');
    } finally {
      setBuying(false);
    }
  };

  return {
    promptProduct, buying, purchaseError, confirmPurchase,
    cancelPurchase: () => { setPromptProduct(null); setPurchaseError(null); },
    isEmoteWheelOpen, activeEmoteId, emoteCatalog, emoteRef,
    toggleEmoteWheel: () => setIsEmoteWheelOpen((prev) => !prev),
    closeEmoteWheel: () => setIsEmoteWheelOpen(false),
    triggerEmote: (id: string) => {
      const entry = emoteCatalog.find((emote) => emote.id === id);
      const starter = STARTER_EMOTES.find((emote) => emote.id === id);
      const motionId = entry?.motionId ?? id;
      setActiveEmoteId(id);
      emoteRef.current = {
        id: motionId,
        elapsed: 0,
        durationSec: entry?.durationSec ?? starter?.durationSec ?? 2,
        clips: entry?.clips
      };
      if (roomClient?.isConnected()) {
        roomClient.send({ type: 'player_emote', timestamp: Date.now(), data: { emoteId: motionId } });
      }
      runtimeRef.current?.state.notify(`Emote: ${entry?.label ?? starter?.label ?? id}`, 2);
    }
  };
}
