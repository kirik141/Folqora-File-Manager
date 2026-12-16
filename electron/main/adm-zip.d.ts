declare module 'adm-zip' {
  class AdmZip {
    constructor(filePath?: string);
    getEntries(): AdmZip.IZipEntry[];
    getEntry(entryName: string): AdmZip.IZipEntry | null;
    extractAllTo(targetPath: string, overwrite?: boolean): void;
    extractFileTo(entryPath: string, targetPath: string, overwrite?: boolean): void;
    addFile(entryName: string, content: Buffer): void;
    writeZip(targetFileName?: string): void;
  }
  namespace AdmZip {
    interface IZipEntry {
      entryName: string;
      header: { size: number; compressedSize: number; time: number };
      isDirectory: boolean;
      getData(): Buffer;
    }
  }
  export = AdmZip;
}
