import { spawn } from 'child_process';
import path from 'path';
import fs from 'fs/promises';

// Path to 7za.exe — resolved relative to node_modules
function get7zaPath(): string {
  return path.join(__dirname, '..', '..', '..', 'node_modules', '7zip-bin', 'win', 'x64', '7za.exe');
}

export interface ArchiveEntry {
  path: string;
  size: number;
  compressedSize: number;
  date: string;
  attributes: string;
  isDirectory: boolean;
}

export interface ArchiveResult {
  ok: boolean;
  output?: string;
  error?: string;
}

// Run 7za with args (array, not string — protection against injection)
async function run7za(args: string[], timeout = 60000): Promise<{ stdout: string; stderr: string; exitCode: number }> {
  return new Promise((resolve) => {
    const proc = spawn(get7zaPath(), args, { timeout, windowsHide: true });
    let stdout = '';
    let stderr = '';
    proc.stdout.on('data', (d: Buffer) => { stdout += d.toString(); });
    proc.stderr.on('data', (d: Buffer) => { stderr += d.toString(); });
    proc.on('close', (code) => resolve({ stdout, stderr, exitCode: code ?? 1 }));
    proc.on('error', () => resolve({ stdout: '', stderr: 'Failed to spawn 7za', exitCode: 1 }));
  });
}

// Create archive
export async function createArchive(
  sources: string[],
  destPath: string,
  options: { format?: string; level?: number; password?: string } = {}
): Promise<ArchiveResult> {
  const args = ['a'];
  if (options.level !== undefined) args.push(`-mx=${options.level}`);
  if (options.password) args.push(`-p${options.password}`);
  args.push(destPath, ...sources);

  const result = await run7za(args, 300000);
  return { ok: result.exitCode === 0, output: result.stdout, error: result.stderr };
}

// Extract archive
export async function extractArchive(
  archivePath: string,
  destDir: string,
  options: { password?: string } = {}
): Promise<ArchiveResult> {
  const args = ['x', archivePath, `-o${destDir}`, '-y'];
  if (options.password) args.push(`-p${options.password}`);

  const result = await run7za(args, 300000);
  return { ok: result.exitCode === 0, output: result.stdout, error: result.stderr };
}

// List archive contents
export async function listArchive(archivePath: string): Promise<ArchiveEntry[]> {
  const result = await run7za(['l', '-slt', archivePath]);
  if (result.exitCode !== 0) return [];

  const entries: ArchiveEntry[] = [];
  const blocks = result.stdout.split(/\r?\n\r?\n/);
  for (const block of blocks) {
    const pathMatch = block.match(/^Path = (.+)$/m);
    const sizeMatch = block.match(/^Size = (\d+)$/m);
    const packedMatch = block.match(/^Packed Size = (\d+)$/m);
    const dateMatch = block.match(/^Modified = (.+)$/m);
    const attrMatch = block.match(/^Attributes = (.+)$/m);
    const isDir = block.includes('IsDir = +');

    if (pathMatch) {
      entries.push({
        path: pathMatch[1],
        size: sizeMatch ? parseInt(sizeMatch[1]) : 0,
        compressedSize: packedMatch ? parseInt(packedMatch[1]) : 0,
        date: dateMatch ? dateMatch[1] : '',
        attributes: attrMatch ? attrMatch[1] : '',
        isDirectory: isDir,
      });
    }
  }
  return entries;
}

// Test archive integrity
export async function testArchive(archivePath: string): Promise<ArchiveResult> {
  const result = await run7za(['t', archivePath]);
  return { ok: result.exitCode === 0, output: result.stdout, error: result.stderr };
}

// Add files to existing archive
export async function addToArchive(
  archivePath: string,
  files: string[]
): Promise<ArchiveResult> {
  const args = ['a', archivePath, ...files];
  const result = await run7za(args, 300000);
  return { ok: result.exitCode === 0, output: result.stdout, error: result.stderr };
}

// Delete entries from archive
export async function deleteFromArchive(
  archivePath: string,
  entries: string[]
): Promise<ArchiveResult> {
  const args = ['d', archivePath, ...entries];
  const result = await run7za(args, 120000);
  return { ok: result.exitCode === 0, output: result.stdout, error: result.stderr };
}

// Check if 7za is available
export async function is7zaAvailable(): Promise<boolean> {
  try {
    const result = await run7za(['--help'], 5000);
    return result.exitCode === 0 || result.stdout.includes('7-Zip');
  } catch { return false; }
}
