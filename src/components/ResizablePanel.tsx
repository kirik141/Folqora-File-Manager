import { useState, useRef, useCallback, useEffect, type ReactNode } from 'react';

interface ResizablePanelProps {
  children: ReactNode;
  defaultWidth: number;
  minWidth?: number;
  maxWidth?: number;
  onResize?: (width: number) => void;
  side: 'left' | 'right';
  className?: string;
}

export function ResizablePanel({ children, defaultWidth, minWidth = 150, maxWidth = 500, onResize, side, className }: ResizablePanelProps) {
  const [width, setWidth] = useState(defaultWidth);
  const [dragging, setDragging] = useState(false);
  const startX = useRef(0);
  const startWidth = useRef(0);

  useEffect(() => { setWidth(defaultWidth); }, [defaultWidth]);

  const onMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    setDragging(true);
    startX.current = e.clientX;
    startWidth.current = width;
  }, [width]);

  useEffect(() => {
    if (!dragging) return;
    const onMouseMove = (e: MouseEvent) => {
      const diff = side === 'left' ? e.clientX - startX.current : startX.current - e.clientX;
      const newWidth = Math.min(maxWidth, Math.max(minWidth, startWidth.current + diff));
      setWidth(newWidth);
      onResize?.(newWidth);
    };
    const onMouseUp = () => setDragging(false);
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
    return () => { document.removeEventListener('mousemove', onMouseMove); document.removeEventListener('mouseup', onMouseUp); };
  }, [dragging, side, minWidth, maxWidth, onResize]);

  return (
    <div className={`shrink-0 overflow-hidden relative ${className || ''}`} style={{ width }}>
      {children}
      <div
        className={`absolute top-0 ${side === 'left' ? 'right-0' : 'left-0'} w-1 h-full cursor-col-resize z-10 transition-colors ${dragging ? '' : 'hover:bg-[var(--color-accent)]'}`}
        style={{ background: dragging ? 'var(--color-accent)' : 'transparent' }}
        onMouseDown={onMouseDown}
      />
    </div>
  );
}
