import { useCallback, useState } from 'react';
import type { StudioToolboxTab } from '@/components/studio/shell/StudioToolboxPanel';
import { DEFAULT_PANELS, type StudioPanelName } from '@/components/studio/shell/ribbonTypes';

// Closing the toolbox should never leave a hidden brush or model stamp editing the scene.
export function useStudioPanels(setSculpting: (active: boolean) => void, cancelPlacement: () => void) {
  const [panels, setPanels] = useState<Record<StudioPanelName, boolean>>({ ...DEFAULT_PANELS, output: false });
  const [toolboxTab, setToolboxTab] = useState<StudioToolboxTab>('terrain');

  const togglePanel = useCallback((panel: StudioPanelName) => {
    if (panel === 'toolbox') {
      setSculpting(false);
      cancelPlacement();
    }
    setPanels(prev => ({ ...prev, [panel]: !prev[panel] }));
  }, [setSculpting, cancelPlacement]);

  const openToolboxTab = useCallback((tab: string) => {
    if (tab !== 'terrain') setSculpting(false);
    if (tab !== 'models' && tab !== 'map') cancelPlacement();
    setToolboxTab(tab as StudioToolboxTab);
    setPanels(prev => prev.toolbox ? prev : { ...prev, toolbox: true });
  }, [setSculpting, cancelPlacement]);

  const showOutput = useCallback(() => setPanels(prev => prev.output ? prev : { ...prev, output: true }), []);
  return { panels, showOutput, togglePanel, toolboxTab, openToolboxTab, resetPanels: () => setPanels(DEFAULT_PANELS) };
}
