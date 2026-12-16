import fs from 'fs/promises';
import path from 'path';

const TEXT_EXT = new Set([
  '.txt', '.md', '.json', '.xml', '.html', '.htm', '.css', '.js', '.ts', '.jsx', '.tsx',
  '.py', '.java', '.c', '.cpp', '.h', '.cs', '.rb', '.go', '.rs', '.yaml', '.yml',
  '.ini', '.cfg', '.log', '.csv', '.sql', '.sh', '.bat', '.php', '.swift', '.kt',
  '.scala', '.r', '.pl', '.lua', '.dart', '.vue', '.svelte', '.toml', '.env',
  '.gitignore', '.dockerfile', '.makefile', '.cmake', '.gradle', '.properties',
  '.conf', '.config', '.rtf', '.tex', '.bib', '.rst', '.adoc', '.wiki', '.org',
]);

async function extractPdf(filePath: string): Promise<string> {
  try {
    const pdfParse = require('pdf-parse') as (buffer: Buffer) => Promise<{ text: string }>;
    const buf = await fs.readFile(filePath);
    const data = await pdfParse(buf);
    return data.text || '';
  } catch {
    return '';
  }
}

async function extractDocx(filePath: string): Promise<string> {
  try {
    const mammoth = require('mammoth') as { extractRawText: (opts: { buffer: Buffer }) => Promise<{ value: string }> };
    const buf = await fs.readFile(filePath);
    const result = await mammoth.extractRawText({ buffer: buf });
    return result.value || '';
  } catch {
    return '';
  }
}

async function extractXlsx(filePath: string): Promise<string> {
  try {
    const XLSX = require('xlsx');
    const buf = await fs.readFile(filePath);
    const workbook = XLSX.read(buf, { type: 'buffer' });
    const texts: string[] = [];
    for (const sheetName of workbook.SheetNames) {
      const sheet = workbook.Sheets[sheetName];
      const data = XLSX.utils.sheet_to_csv(sheet);
      if (data) texts.push(data);
    }
    return texts.join('\n');
  } catch {
    return '';
  }
}

async function extractOdt(filePath: string): Promise<string> {
  try {
    const AdmZip = require('adm-zip') as typeof import('adm-zip');
    const zip = new AdmZip(filePath);
    const contentEntry = zip.getEntry('content.xml');
    if (contentEntry) {
      const xml = contentEntry.getData().toString('utf-8');
      const textMatches = xml.match(/<text:p[^>]*>([^<]*(?:<[^/][^>]*>[^<]*)*)<\/text:p>/gi);
      if (textMatches) {
        return textMatches.map((m) => m.replace(/<[^>]+>/g, '').trim()).filter(Boolean).join('\n');
      }
    }
  } catch {}
  return '';
}

async function extractDoc(filePath: string): Promise<string> {
  // Old .doc format — try PowerShell Word COM on Windows
  if (process.platform !== 'win32') return '';
  try {
    const { execSync } = require('child_process');
    const escaped = filePath.replace(/'/g, "''");
    const ps = `$w = New-Object -ComObject Word.Application; $w.Visible = $false; $d = $w.Documents.Open('${escaped}'); $t = $d.Content.Text; $d.Close(0); $w.Quit(); [System.Runtime.InteropServices.Marshal]::ReleaseComObject($w) | Out-Null; $t`;
    const result = execSync(`powershell -NoProfile -Command "${ps.replace(/"/g, '\\"')}"`, {
      encoding: 'utf-8',
      timeout: 10000,
      windowsHide: true,
    });
    return result || '';
  } catch { return ''; }
}

async function extractPlainText(filePath: string): Promise<string> {
  try {
    const buf = await fs.readFile(filePath);
    return buf.slice(0, 500_000).toString('utf-8');
  } catch {
    return '';
  }
}

export async function extractText(filePath: string): Promise<string> {
  const ext = path.extname(filePath).toLowerCase();

  if (TEXT_EXT.has(ext)) {
    return extractPlainText(filePath);
  }
  if (ext === '.pdf') return extractPdf(filePath);
  if (ext === '.docx') return extractDocx(filePath);
  if (ext === '.doc') return extractDoc(filePath);
  if (ext === '.xlsx' || ext === '.xls') return extractXlsx(filePath);
  if (ext === '.odt') return extractOdt(filePath);

  return '';
}

export const INDEXABLE_EXT = new Set([
  ...TEXT_EXT,
  '.pdf', '.docx', '.doc', '.odt', '.xlsx', '.xls', '.rtf', '.epub', '.pptx',
]);
