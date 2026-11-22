// M32 frontend tests: Visual 2D UI Editor, Multi-Client Simulator & Creator Analytics panel.

import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StudioUiEditor } from '../src/components/studio/StudioUiEditor';
import { StudioMultiPlaytest } from '../src/components/studio/StudioMultiPlaytest';
import { StudioAnalyticsPanel } from '../src/components/studio/StudioAnalyticsPanel';

describe('M32 Studio Pro UX Components', () => {
  it('renders WYSIWYG 2D UI Editor, Multi-Client 4-peer simulator, and Analytics Dashboard', () => {
    const uiHtml = renderToStaticMarkup(<StudioUiEditor />);
    expect(uiHtml).toContain('Visual 2D UI Editor');
    expect(uiHtml).toContain('Open Shop');

    const multiHtml = renderToStaticMarkup(<StudioMultiPlaytest clientCount={4} />);
    expect(multiHtml).toContain('Multi-Client Sync (4 Local Peers)');
    expect(multiHtml).toContain('Player_4');

    const analyticsHtml = renderToStaticMarkup(<StudioAnalyticsPanel gameId="neon-obby" token={null} />);
    expect(analyticsHtml).toContain('Creator Analytics');
    expect(analyticsHtml).toContain('Earned MC');
  });
});
