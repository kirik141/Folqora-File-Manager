import type { ReactNode } from 'react';

interface TooltipProps {
  label: string;
  children: ReactNode;
  // 'right' keeps the label inside the window when the button sits at the edge.
  align?: 'center' | 'right';
}

// Small label under an icon button, shown on hover, so a lone icon (🗑️, 📜)
// is clear without a guess. Style lives in index.css (.tip-wrap / .tip-label).
export function Tooltip({ label, children, align = 'center' }: TooltipProps) {
  return (
    <span className="tip-wrap">
      {children}
      <span className={`tip-label${align === 'right' ? ' tip-label-right' : ''}`} role="tooltip">{label}</span>
    </span>
  );
}
