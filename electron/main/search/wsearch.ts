import { exec } from 'child_process';
import fs from 'fs';
import path from 'path';
import os from 'os';

let _available: boolean | null = null;

export function isWSearchAvailable(): boolean {
  if (_available !== null) return _available;
  if (process.platform !== 'win32') { _available = false; return false; }
  try {
    const { execSync } = require('child_process');
    const out = execSync('sc query WSearch', { encoding: 'utf-8', windowsHide: true });
    _available = out.includes('RUNNING');
    return _available as boolean;
  } catch {
    _available = false;
    return false;
  }
}

// Build PowerShell script and encode as base64 for -EncodedCommand (avoids ALL encoding issues)
function encodePsScript(script: string): string {
  // PowerShell expects UTF-16LE for EncodedCommand
  const buf = Buffer.from(script, 'utf-16le');
  return buf.toString('base64');
}

export function searchByNameViaWSearch(query: string, limit = 200): Promise<any[]> {
  return new Promise((resolve) => {
    const outFile = path.join(os.tmpdir(), `ws_out_${Date.now()}.json`);
    const outFileEsc = outFile.replace(/\\/g, '\\\\');

    console.log(`[WSearch] Searching: "${query}"`);

    const qLower = query.toLowerCase();
    const qUpper = query.toUpperCase();

    // Build PowerShell script — all Cyrillic handled via EncodedCommand (UTF-16LE base64)
    const psScript = `
$OutputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$lo = '${qLower.replace(/'/g, "''")}'
$up = '${qUpper.replace(/'/g, "''")}'
$conn = New-Object System.Data.OleDb.OleDbConnection("Provider=Search.CollatorDSO;Extended Properties='Application=Windows';Data Source=localhost")
try {
  $conn.Open()
  $cmd = $conn.CreateCommand()
  $cmd.CommandText = "SELECT System.ItemName, System.ItemPathDisplay, System.Size FROM SystemIndex WHERE (System.ItemName LIKE '%" + $lo + "%' OR System.ItemName LIKE '%" + $up + "%') AND System.ItemType != 'directory' ORDER BY System.ItemName"
  $reader = $cmd.ExecuteReader()
  $results = @()
  $count = 0
  while ($reader.Read()) {
    $count++
    $sz = 0
    try { if ($reader[2] -ne $null -and $reader[2] -ne [DBNull]::Value) { $sz = [int64]$reader[2] } } catch {}
    $results += @{ name = [string]$reader[0]; path = [string]$reader[1]; size = $sz }
  }
  Write-Host "Found: $count"
  $reader.Close()
  $conn.Close()
  $results | ConvertTo-Json -Depth 3 | Out-File -FilePath '${outFileEsc}' -Encoding utf8
} catch {
  Write-Host "ERROR: $($_.Exception.Message)"
}
`.trim();

    const encoded = encodePsScript(psScript);

    const child = exec(`powershell -NoProfile -ExecutionPolicy Bypass -EncodedCommand ${encoded}`, {
      encoding: 'utf-8',
      timeout: 15000,
      windowsHide: true,
    }, (err, stdout, stderr) => {
      if (stdout) console.log(`[WSearch] PS: ${stdout.trim().slice(0, 500)}`);
      if (stderr) console.log(`[WSearch] stderr: ${stderr.trim().slice(0, 300)}`);
      if (err) console.error(`[WSearch] exec:`, err.message?.slice(0, 200));

      if (!fs.existsSync(outFile)) { resolve([]); return; }
      let raw: string;
      try { raw = fs.readFileSync(outFile, 'utf-8').trim(); } catch { resolve([]); return; }
      try { fs.unlinkSync(outFile); } catch {}

      console.log(`[WSearch] Output: ${raw.length} chars`);
      if (!raw || raw === '[]') { resolve([]); return; }

      try {
        let items: any[] = JSON.parse(raw);
        if (!Array.isArray(items)) items = [items];
        console.log(`[WSearch] Got ${items.length} results`);
        resolve(items.slice(0, limit).map((item: any, i: number) => ({
          id: i, path: item.path || '', name: item.name || '',
          extension: path.extname(item.name || ''), size: Number(item.size) || 0,
          modified: 0, relevance: 90, snippet: '',
        })));
      } catch (e) {
        console.error('[WSearch] Parse error:', e);
        resolve([]);
      }
    });

    child.on('error', () => {
      try { fs.unlinkSync(outFile); } catch {}
      resolve([]);
    });
  });
}


