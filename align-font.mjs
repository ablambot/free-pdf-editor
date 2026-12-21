import { readFileSync, writeFileSync } from "node:fs";

// @pdf-lib/fontkit uses half-word offsets in short TrueType subsets.
// Pad each source glyph to an even length before subsetting so odd byte
// offsets cannot round down into the preceding glyph.
function checksum(bytes) {
  let sum = 0;
  for (let i = 0; i < bytes.length; i += 4)
    sum = (sum + bytes.readUInt32BE(i)) >>> 0;
  return sum;
}
export function copyFont(source, target) {
  const data = readFileSync(source);
  const records = new Map();
  for (let i = 0; i < data.readUInt16BE(4); i++) {
    const pos = 12 + 16 * i,
      offset = data.readUInt32BE(pos + 8),
      length = data.readUInt32BE(pos + 12);
    records.set(data.toString("ascii", pos, pos + 4), { pos, offset, length });
  }
  const head = records.get("head"),
    loca = records.get("loca"),
    glyf = records.get("glyf");
  if (!glyf || data.readInt16BE(head.offset + 50) !== 1)
    return writeFileSync(target, data);
  const count = data.readUInt16BE(records.get("maxp").offset + 4);
  const offsets = Array.from({ length: count + 1 }, (_, i) =>
    data.readUInt32BE(loca.offset + i * 4),
  );
  const glyphs = Buffer.alloc(glyf.length + count);
  let size = 0;
  for (let i = 0; i < count; i++) {
    data.writeUInt32BE(size, loca.offset + i * 4);
    const length = data.copy(
      glyphs,
      size,
      glyf.offset + offsets[i],
      glyf.offset + offsets[i + 1],
    );
    size += length + (length % 2);
  }
  data.writeUInt32BE(size, loca.offset + count * 4);
  const padded = (n) => Math.ceil(n / 4) * 4;
  const delta = padded(size) - padded(glyf.length);
  const output = Buffer.alloc(padded(data.length + delta));
  data.copy(output, 0, 0, glyf.offset);
  glyphs.copy(output, glyf.offset, 0, size);
  data.copy(
    output,
    glyf.offset + padded(size),
    glyf.offset + padded(glyf.length),
  );
  glyf.length = size;
  output.writeUInt32BE(size, glyf.pos + 12);
  for (const table of records.values()) {
    if (table.offset > glyf.offset) table.offset += delta;
    output.writeUInt32BE(table.offset, table.pos + 8);
  }
  output.writeUInt32BE(0, head.offset + 8);
  for (const { pos, offset, length } of [head, loca, glyf]) {
    output.writeUInt32BE(
      checksum(output.subarray(offset, offset + padded(length))),
      pos + 4,
    );
  }
  output.writeUInt32BE((0xb1b0afba - checksum(output)) >>> 0, head.offset + 8);
  writeFileSync(target, output);
}
