// Loads the admin-curated shelf and its candidate list; renders an honest empty
// state until an administrator picks something.

import React, { useCallback, useEffect, useState } from 'react';
import { shopApi } from '../../api/shop';
import type { ShopItem } from '../../api/shopTypes';
import type { ClothingTranslations } from '../../i18n/clothingTypes';
import { FeaturedShelf } from './FeaturedShelf';

export interface FeaturedShelfContainerProps {
  token: string | null;
  userRole?: string;
  copy: ClothingTranslations;
  freeLabel: string;
  onCreateOutfit?: () => void;
}

export const FeaturedShelfContainer: React.FC<FeaturedShelfContainerProps> = ({
  token, userRole, copy, freeLabel, onCreateOutfit
}) => {
  const [featured, setFeatured] = useState<ShopItem[]>([]);
  const [candidates, setCandidates] = useState<ShopItem[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [picked, recent] = await Promise.all([
        shopApi.listItems({ featured: true, limit: 8 }),
        userRole === 'admin' ? shopApi.listItems({ sort: 'newest', limit: 12 }) : Promise.resolve([])
      ]);
      setFeatured(picked);
      setCandidates(recent);
    } catch {
      // The shelf is optional; the main catalog keeps working on failure.
    }
  }, [userRole]);

  useEffect(() => { void load(); }, [load]);

  const toggle = async (item: ShopItem, next: boolean) => {
    if (!token) return;
    setBusyId(item.id);
    try {
      await shopApi.setFeatured(item.id, next, token);
      await load();
    } catch {
      // Keep the previous shelf state and let the admin retry.
    } finally {
      setBusyId(null);
    }
  };

  return (
    <FeaturedShelf
      featured={featured}
      candidates={candidates}
      isAdmin={userRole === 'admin'}
      copy={copy}
      freeLabel={freeLabel}
      busyId={busyId}
      onCreateOutfit={onCreateOutfit}
      onToggle={(item, next) => void toggle(item, next)}
    />
  );
};
