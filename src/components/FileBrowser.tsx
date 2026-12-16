import { FileTable } from './FileTable';
import { FileCardGrid } from './FileCardGrid';
import { NavigationPane } from './NavigationPane';
import { PreviewPanel } from './PreviewPanel';
import { Breadcrumbs } from './Breadcrumbs';
import { ResizablePanel } from './ResizablePanel';
import type { QuickLocation } from '../api/client';
import type { FileEntry, FileMeta } from '../types';

interface FileBrowserProps {
  quickAccess: QuickLocation[];
  drives: FileEntry[];
  currentPath: string;
  entries: FileEntry[];
  selected: Set<string>;
  showRelevance: boolean;
  previewPath: string | null;
  viewMode: 'table' | 'cards';
  sidebarWidth: number;
  previewWidth: number;
  editingPath: string | null;
  onConfirmRename: (newName: string) => void;
  onNavigate: (path: string) => void;
  onSelect: (path: string, multi: boolean) => void;
  onSelectRange?: (paths: string[]) => void;
  onDoubleClick: (entry: FileEntry) => void;
  onContextMenu?: (path: string, x: number, y: number) => void;
  fileMeta?: Record<string, FileMeta>;
  onSidebarResize?: (w: number) => void;
  onPreviewResize?: (w: number) => void;
}

export function FileBrowser({
  quickAccess, drives, currentPath, entries, selected, showRelevance, previewPath, viewMode,
  sidebarWidth, previewWidth, editingPath, onConfirmRename,
  onNavigate, onSelect, onSelectRange, onDoubleClick, onContextMenu, fileMeta,
  onSidebarResize, onPreviewResize,
}: FileBrowserProps) {
  return (
    <div className="flex flex-1 overflow-hidden">
      <ResizablePanel defaultWidth={sidebarWidth} minWidth={150} maxWidth={400} side="left" onResize={onSidebarResize}>
        <div className="h-full overflow-y-auto" style={{ background: 'var(--color-surface-light)' }}>
          <NavigationPane quickAccess={quickAccess} drives={drives} currentPath={currentPath} onNavigate={onNavigate} />
        </div>
      </ResizablePanel>

      <div className="flex-1 flex flex-col overflow-hidden min-w-0">
        <Breadcrumbs currentPath={currentPath} onNavigate={onNavigate} />
        {viewMode === 'cards' ? (
          <FileCardGrid rows={entries} selected={selected} editingPath={editingPath} onConfirmRename={onConfirmRename} onSelect={onSelect} onDoubleClick={onDoubleClick} onContextMenu={onContextMenu} fileMeta={fileMeta} />
        ) : (
          <FileTable rows={entries} selected={selected} showRelevance={showRelevance} editingPath={editingPath} onConfirmRename={onConfirmRename} onSelect={onSelect} onSelectRange={onSelectRange} onDoubleClick={onDoubleClick} onContextMenu={onContextMenu} fileMeta={fileMeta} />
        )}
      </div>

      <ResizablePanel defaultWidth={previewWidth} minWidth={200} maxWidth={500} side="right" onResize={onPreviewResize}>
        <div className="h-full overflow-hidden" style={{ background: 'var(--color-surface)' }}>
          <PreviewPanel filePath={previewPath} />
        </div>
      </ResizablePanel>
    </div>
  );
}
