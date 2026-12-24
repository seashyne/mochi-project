// Shared empty state card for the Modern Gaming Clean surface system

import React from 'react';
import type { LucideIcon } from 'lucide-react';

export interface PageEmptyProps {
  icon: LucideIcon;
  title: string;
  hint?: string;
  action?: React.ReactNode;
}

export const PageEmpty: React.FC<PageEmptyProps> = ({ icon: Icon, title, hint, action }) => (
  <div className="mochi-empty">
    <div className="w-12 h-12 mx-auto mb-3.5 rounded-2xl bg-[var(--mochi-card)] border border-[color:var(--mochi-border)] flex items-center justify-center text-[color:var(--mochi-text-sub)]">
      <Icon className="w-5 h-5" aria-hidden="true" />
    </div>
    <h3 className="text-[15px] font-bold text-[color:var(--mochi-text)]">{title}</h3>
    {hint && <p className="mochi-page-sub mx-auto mt-1.5 text-[13px]">{hint}</p>}
    {action && <div className="mt-5 flex justify-center">{action}</div>}
  </div>
);

export default PageEmpty;
