import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import * as portalIcons from '../src/components/portalIcons';
import { TemplatePreviewGraphic } from '../src/components/studio/TemplatePreviewGraphic';
import { STUDIO_TEMPLATES } from '../src/components/studio/templates/studioTemplates';
import * as chrome from '../src/design-system/studio/icons/StudioChromeIcons';

describe('Navigation artwork', () => {
  it('keeps the portal rail scalable and inherits the current link colour', () => {
    for (const Icon of Object.values(portalIcons)) {
      const svg = renderToStaticMarkup(<Icon aria-hidden="true" size={18} />);
      expect(svg).toContain('viewBox="0 0 24 24"');
      expect(svg).toContain('fill="currentColor"');
      expect(svg).toContain('width="18"');
    }
  });

  it('renders distinct theme-driven navigation icons and template scenes', () => {
    const icons = Object.entries(chrome)
      .filter(([name]) => name.startsWith('IconNav'))
      .map(([, Icon]) => renderToStaticMarkup(<Icon />));
    const scenes = STUDIO_TEMPLATES.map(template =>
      renderToStaticMarkup(<TemplatePreviewGraphic type={template.previewType} />));
    expect(icons.length).toBeGreaterThanOrEqual(10);
    expect(new Set(icons).size).toBe(icons.length);
    expect(new Set(scenes).size).toBeGreaterThanOrEqual(3);
    for (const svg of [...icons, ...scenes]) {
      expect(svg).toContain('aria-hidden="true"');
      expect(svg).toContain('var(--studio-');
      expect(svg).not.toMatch(/#[0-9a-f]{3,6}/i);
    }
  });
});
