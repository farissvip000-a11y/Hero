// Minimal ZIP writer (store method, no compression) for the studio
// export package. Pure bytes in/out so tests can verify structure and
// CRC32 without a native zip library (none is bundled; adding one would
// need a native rebuild — the store method is enough for m4a payloads,
// which are already compressed).

export interface ZipEntry {
  name: string;
  data: Uint8Array;
}

const CRC_TABLE: number[] = (() => {
  const table: number[] = [];
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = CRC_TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function u16le(v: number): number[] {
  return [v & 0xff, (v >>> 8) & 0xff];
}
function u32le(v: number): number[] {
  return [v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff];
}

/** UTF-8 encode without TextEncoder dependency (RN Hermes has it, tests may not). */
export function utf8Encode(s: string): Uint8Array {
  const out: number[] = [];
  for (let i = 0; i < s.length; i++) {
    let cp = s.charCodeAt(i);
    if (cp >= 0xd800 && cp <= 0xdbff && i + 1 < s.length) {
      const lo = s.charCodeAt(i + 1);
      if (lo >= 0xdc00 && lo <= 0xdfff) {
        cp = 0x10000 + ((cp - 0xd800) << 10) + (lo - 0xdc00);
        i++;
      }
    }
    if (cp < 0x80) out.push(cp);
    else if (cp < 0x800) out.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    else if (cp < 0x10000) out.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    else out.push(0xf0 | (cp >> 18), 0x80 | ((cp >> 12) & 0x3f), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
  }
  return new Uint8Array(out);
}

/** DOS date/time fields from an ISO timestamp (clamped to 1980+). */
function dosDateTime(iso: string): { time: number; date: number } {
  const d = new Date(iso);
  const year = Math.max(1980, d.getUTCFullYear());
  const date = ((year - 1980) << 9) | ((d.getUTCMonth() + 1) << 5) | d.getUTCDate();
  const time = (d.getUTCHours() << 11) | (d.getUTCMinutes() << 5) | Math.floor(d.getUTCSeconds() / 2);
  return { time, date };
}

export function buildZip(entries: ZipEntry[], nowIso: string): Uint8Array {
  const { time, date } = dosDateTime(nowIso);
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = utf8Encode(entry.name);
    const crc = crc32(entry.data);
    const size = entry.data.length;
    const local = new Uint8Array([
      ...u32le(0x04034b50), // local file header
      ...u16le(20), // version needed
      ...u16le(0x0800), // flags: UTF-8 names
      ...u16le(0), // method: store
      ...u16le(time),
      ...u16le(date),
      ...u32le(crc),
      ...u32le(size),
      ...u32le(size),
      ...u16le(nameBytes.length),
      ...u16le(0), // extra length
      ...nameBytes,
    ]);
    chunks.push(local, entry.data);
    central.push(
      new Uint8Array([
        ...u32le(0x02014b50), // central directory header
        ...u16le(20), // version made by
        ...u16le(20), // version needed
        ...u16le(0x0800),
        ...u16le(0),
        ...u16le(time),
        ...u16le(date),
        ...u32le(crc),
        ...u32le(size),
        ...u32le(size),
        ...u16le(nameBytes.length),
        ...u16le(0), // extra
        ...u16le(0), // comment
        ...u16le(0), // disk number
        ...u16le(0), // internal attrs
        ...u32le(0), // external attrs
        ...u32le(offset),
        ...nameBytes,
      ]),
    );
    offset += local.length + size;
  }

  const centralSize = central.reduce((n, c) => n + c.length, 0);
  const eocd = new Uint8Array([
    ...u32le(0x06054b50),
    ...u16le(0),
    ...u16le(0),
    ...u16le(entries.length),
    ...u16le(entries.length),
    ...u32le(centralSize),
    ...u32le(offset),
    ...u16le(0),
  ]);

  const total = offset + centralSize + eocd.length;
  const out = new Uint8Array(total);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.length;
  }
  for (const c of central) {
    out.set(c, pos);
    pos += c.length;
  }
  out.set(eocd, pos);
  return out;
}

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Chunked base64 for FileSystem.writeAsStringAsync(Base64) on native. */
export function bytesToBase64(bytes: Uint8Array): string {
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += B64[a >> 2];
    out += B64[((a & 3) << 4) | (b >> 4)];
    out += i + 1 < bytes.length ? B64[((b & 15) << 2) | (c >> 6)] : '=';
    out += i + 2 < bytes.length ? B64[c & 63] : '=';
  }
  return out;
}

export function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/[^A-Za-z0-9+/=]/g, '');
  const out: number[] = [];
  for (let i = 0; i < clean.length; i += 4) {
    const a = B64.indexOf(clean[i]);
    const b = B64.indexOf(clean[i + 1]);
    const c = clean[i + 2] === '=' ? -1 : B64.indexOf(clean[i + 2]);
    const d = clean[i + 3] === '=' ? -1 : B64.indexOf(clean[i + 3]);
    out.push(((a << 2) | (b >> 4)) & 0xff);
    if (c >= 0) out.push((((b & 15) << 4) | (c >> 2)) & 0xff);
    if (d >= 0) out.push((((c & 3) << 6) | d) & 0xff);
  }
  return new Uint8Array(out);
}
