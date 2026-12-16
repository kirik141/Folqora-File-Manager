interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  size?: 'sm' | 'md';
}

export function Toggle({ checked, onChange, size = 'md' }: ToggleProps) {
  const dims = size === 'sm'
    ? { track: 'w-8 h-4', dot: 'w-3 h-3', translate: checked ? 'translateX(16px)' : 'translateX(0)' }
    : { track: 'w-10 h-5', dot: 'w-4 h-4', translate: checked ? 'translateX(20px)' : 'translateX(0)' };

  return (
    <div className="relative cursor-pointer" onClick={() => onChange(!checked)}>
      <div
        className={`${dims.track} rounded-full transition-colors`}
        style={{ background: checked ? 'var(--color-accent)' : 'var(--color-surface-lighter)' }}
      />
      <div
        className={`absolute top-0.5 left-0.5 ${dims.dot} bg-white rounded-full transition-transform shadow-sm`}
        style={{ transform: dims.translate, transition: 'transform 0.15s' }}
      />
    </div>
  );
}
