import { FrameError } from "./errors.js";
export const u16be = (v) => [(v >>> 8) & 0xff, v & 0xff];
export const readU16be = (b, off) => ((b[off] << 8) | b[off + 1]) & 0xffff;
export const toSigned16 = (v) => (v & 0x8000 ? v - 0x10000 : v);
export function formatHex(bytes, sep = " ") {
  return [...bytes].map((b) => b.toString(16).toUpperCase().padStart(2, "0")).join(sep);
}
/** Parse "01 03 00 0A", "0103000A", "0x01,0x03" etc. into bytes. */
export function parseHex(text) {
  if (typeof text !== "string") throw new FrameError("hex input must be a string");
  const clean = text.replace(/0x/gi, "").replace(/[^0-9a-fA-F]/g, "");
  if (clean.length === 0 || clean.length % 2 !== 0)
    throw new FrameError(`invalid hex string: ${JSON.stringify(text)}`);
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  return out;
}
/** Classic offset/hex/ASCII dump, 16 bytes per line. */
export function hexDump(bytes) {
  const lines = [];
  for (let off = 0; off < bytes.length; off += 16) {
    const chunk = bytes.subarray(off, off + 16);
    const hex = formatHex(chunk).padEnd(47, " ");
    const ascii = [...chunk].map((b) => (b >= 0x20 && b < 0x7f ? String.fromCharCode(b) : ".")).join("");
    lines.push(`${off.toString(16).toUpperCase().padStart(4, "0")}  ${hex}  |${ascii}|`);
  }
  return lines.join("\n");
}
