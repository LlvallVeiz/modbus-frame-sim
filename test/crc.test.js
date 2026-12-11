import test from "node:test";
import assert from "node:assert/strict";
import { appendCrc, crc16Modbus, crc16ModbusBitwise, verifyCrc } from "../src/crc16.js";
import { formatHex } from "../src/hex.js";

test("known vector: 01 03 00 00 00 0A -> CRC bytes C5 CD", () => {
  const frame = appendCrc(Uint8Array.from([0x01, 0x03, 0x00, 0x00, 0x00, 0x0a]));
  assert.equal(formatHex(frame), "01 03 00 00 00 0A C5 CD");
  assert.equal(crc16Modbus([0x01, 0x03, 0, 0, 0, 0x0a]), 0xcdc5);
});
test("catalogue check value for ASCII 123456789 is 0x4B37", () => {
  assert.equal(crc16Modbus(new TextEncoder().encode("123456789")), 0x4b37);
});
test("table implementation matches bitwise on deterministic pseudo-random data", () => {
  let seed = 42;
  const rand = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) & 0xff;
  for (const len of [0, 1, 2, 5, 16, 64, 253]) {
    const data = Uint8Array.from({ length: len }, rand);
    assert.equal(crc16Modbus(data), crc16ModbusBitwise(data), `len ${len}`);
  }
});
test("empty input returns init 0xFFFF; verifyCrc detects corruption", () => {
  assert.equal(crc16Modbus([]), 0xffff);
  const frame = appendCrc(Uint8Array.from([1, 3, 0, 0, 0, 2]));
  assert.ok(verifyCrc(frame));
  const bad = Uint8Array.from(frame); bad[3] ^= 0xff;
  assert.equal(verifyCrc(bad), false);
  assert.equal(verifyCrc(Uint8Array.from([1])), false);
});
