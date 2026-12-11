import test from "node:test";
import assert from "node:assert/strict";
import { decodeRtu, encodeRtu } from "../src/rtu.js";
import { decodeTcp, encodeTcp } from "../src/tcp.js";
import { formatHex } from "../src/hex.js";

test("RTU frame = unit + PDU + CRC low-first, round trip", () => {
  const frame = encodeRtu(1, Uint8Array.from([3, 0, 0, 0, 10]));
  assert.equal(formatHex(frame), "01 03 00 00 00 0A C5 CD");
  const decoded = decodeRtu(frame);
  assert.equal(decoded.unitId, 1);
  assert.deepEqual([...decoded.pdu], [3, 0, 0, 0, 10]);
  assert.equal(decoded.crc, 0xcdc5);
});
test("RTU rejects bad CRC, short frames and unit > 247", () => {
  const frame = encodeRtu(1, Uint8Array.from([3, 0, 0, 0, 2]));
  const bad = Uint8Array.from(frame); bad[bad.length - 1] ^= 1;
  assert.throws(() => decodeRtu(bad), /CRC mismatch/);
  assert.throws(() => decodeRtu(Uint8Array.from([1, 3, 0])), /too short/);
  assert.throws(() => encodeRtu(248, Uint8Array.from([3])), /unit id/);
});
test("TCP MBAP header: tid, protocol 0, length = unit+PDU, no CRC", () => {
  const frame = encodeTcp({ transactionId: 0x1234, unitId: 1 }, Uint8Array.from([3, 0, 0, 0, 2]));
  assert.equal(formatHex(frame), "12 34 00 00 00 06 01 03 00 00 00 02");
  const d = decodeTcp(frame);
  assert.equal(d.transactionId, 0x1234); assert.equal(d.unitId, 1); assert.equal(d.length, 6);
  assert.deepEqual([...d.pdu], [3, 0, 0, 0, 2]);
});
test("TCP rejects nonzero protocol id and length mismatch", () => {
  const frame = encodeTcp({ transactionId: 1, unitId: 1 }, Uint8Array.from([3, 0, 0, 0, 2]));
  const badProto = Uint8Array.from(frame); badProto[3] = 1;
  assert.throws(() => decodeTcp(badProto), /protocol id/);
  const badLen = Uint8Array.from(frame); badLen[5] = 9;
  assert.throws(() => decodeTcp(badLen), /MBAP length/);
  assert.throws(() => decodeTcp(frame.subarray(0, 7)), /too short/);
});
