import test from "node:test";
import assert from "node:assert/strict";
import { formatHex, hexDump, parseHex, readU16be, toSigned16, u16be } from "../src/hex.js";

test("format/parse round trip in several spellings", () => {
  const bytes = Uint8Array.from([0x01, 0xab, 0x00, 0xff]);
  assert.equal(formatHex(bytes), "01 AB 00 FF");
  assert.deepEqual(parseHex("01 AB 00 FF"), bytes);
  assert.deepEqual(parseHex("01ab00ff"), bytes);
  assert.deepEqual(parseHex("0x01,0xAB,0x00,0xFF"), bytes);
});
test("parseHex rejects odd/empty input", () => {
  assert.throws(() => parseHex("012"), /invalid hex/);
  assert.throws(() => parseHex(""), /invalid hex/);
});
test("u16 big-endian helpers and signed conversion", () => {
  assert.deepEqual(u16be(0x1234), [0x12, 0x34]);
  assert.equal(readU16be(Uint8Array.from([0x12, 0x34]), 0), 0x1234);
  assert.equal(toSigned16(0xff9c), -100);
  assert.equal(toSigned16(254), 254);
});
test("hexDump shows offset, hex and ASCII gutter", () => {
  const dump = hexDump(Uint8Array.from([0x41, 0x42, 0x00]));
  assert.match(dump, /^0000  41 42 00/);
  assert.match(dump, /\|AB\.\|$/);
});
