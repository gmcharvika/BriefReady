import { ZipReader, Uint8ArrayReader } from "@zip.js/zip.js/index-native.js";

const required = ["[Content_Types].xml", "_rels/.rels", "word/document.xml"];
const mib = 1024 * 1024;
const unsafe =
  "This DOCX exceeds safe archive limits. Export a smaller document or save as UTF-8 TXT.";
const encrypted =
  "Encrypted DOCX files cannot be read. Save an unlocked copy first.";
const invalid =
  "This DOCX is damaged or unsupported. Export a fresh DOCX or UTF-8 TXT copy.";

async function unpack(data: Uint8Array) {
  const archive = new ZipReader(new Uint8ArrayReader(data), {
    useWebWorkers: false,
    strictness: "strict",
    checkSignature: true,
    checkOverlappingEntry: true,
  });
  try {
    let total = 0;
    const seen = new Set<string>();
    const entries = [];
    for await (const e of archive.getEntriesGenerator()) {
      const key = e.filename.toLowerCase();
      if (e.encrypted) throw Error(encrypted);
      if (
        e.symlink ||
        seen.has(key) ||
        key.includes("\\") ||
        /vbaproject|activex|embeddings/.test(key) ||
        (key.endsWith(".bin") &&
          !/^word\/printersettings\/printersettings\d+\.bin$/.test(key)) ||
        ![0, 8].includes(e.compressionMethod)
      )
        throw Error(invalid);
      seen.add(key);
      total += e.uncompressedSize;
      if (
        seen.size > 128 ||
        total > 12 * mib ||
        !Number.isSafeInteger(total) ||
        e.uncompressedSize > 150 * Math.max(1, e.compressedSize) ||
        (required.includes(e.filename) && e.uncompressedSize > mib)
      )
        throw Error(unsafe);
      if (!e.directory) entries.push(e);
    }
    const files = new Map<string, string>();
    let expanded = 0;
    for (const [i, e] of entries.entries()) {
      self.postMessage({
        progress: "Checking DOCX part " + (i + 1) + " of " + entries.length,
      });
      const keep = required.includes(e.filename);
      const bytes = keep ? new Uint8Array(e.uncompressedSize) : null;
      let size = 0;
      // Limit actual output independently of the ZIP directory's claims.
      await e.getData(
        new WritableStream<Uint8Array>({
          write(chunk) {
            expanded += chunk.byteLength;
            if (
              expanded > 12 * mib ||
              size + chunk.byteLength > e.uncompressedSize
            )
              throw Error(unsafe);
            bytes?.set(chunk, size);
            size += chunk.byteLength;
          },
        }),
      );
      if (size !== e.uncompressedSize) throw Error(invalid);
      if (bytes)
        files.set(
          e.filename,
          new TextDecoder("utf-8", { fatal: true }).decode(bytes),
        );
    }
    if (files.size !== required.length) throw Error(invalid);
    self.postMessage({ xml: required.map((k) => files.get(k)) });
  } finally {
    await archive.close();
  }
}
self.onmessage = ({ data }) => {
  unpack(data).catch((error) => {
    const message = error instanceof Error ? error.message : "";
    self.postMessage({
      error:
        message === unsafe
          ? unsafe
          : /encrypt|password/i.test(message)
            ? encrypted
            : invalid,
    });
  });
};
