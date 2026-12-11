import test from "node:test";
import assert from "node:assert/strict";
import { decodeRequestPdu, decodeResponsePdu, encodeExceptionPdu,
  encodeRequestPdu, encodeResponsePdu, isExceptionPdu, packBits, unpackBits } from "../src/pdu.js";
import { formatHex } from "../src/hex.js";

test("encode/decode read requests FC01-04", () => {
  for (const fc of [1, 2, 3, 4]) {
    const pdu = encodeRequestPdu({ functionCode: fc, address: 0x0102, quantity: 10 });
    assert.equal(formatHex(pdu), `0${fc} 01 02 00 0A`);
    assert.deepEqual(decodeRequestPdu(pdu), { functionCode: fc, address: 0x0102, quantity: 10 });
  }
});
test("FC05 coil ON is FF00, OFF is 0000; other values illegal (03)", () => {
  assert.equal(formatHex(encodeRequestPdu({ functionCode: 5, address: 1, value: true })), "05 00 01 FF 00");
  assert.equal(formatHex(encodeRequestPdu({ functionCode: 5, address: 1, value: false })), "05 00 01 00 00");
  assert.throws(() => decodeRequestPdu(Uint8Array.from([5, 0, 1, 0x12, 0x34])), (e) => e.code === 3);
});
test("FC06 and FC16 encoding incl. byte count", () => {
  assert.equal(formatHex(encodeRequestPdu({ functionCode: 6, address: 2, value: 0xabcd })), "06 00 02 AB CD");
  const pdu = encodeRequestPdu({ functionCode: 16, address: 0, values: [245, 10] });
  assert.equal(formatHex(pdu), "10 00 00 00 02 04 00 F5 00 0A");
  assert.deepEqual(decodeRequestPdu(pdu), { functionCode: 16, address: 0, quantity: 2, values: [245, 10] });
});
test("quantity limits: bits 2000, read regs 125, write regs 123, zero illegal", () => {
  assert.ok(encodeRequestPdu({ functionCode: 1, address: 0, quantity: 2000 }));
  assert.throws(() => encodeRequestPdu({ functionCode: 1, address: 0, quantity: 2001 }), (e) => e.code === 3);
  assert.throws(() => encodeRequestPdu({ functionCode: 3, address: 0, quantity: 126 }), (e) => e.code === 3);
  assert.throws(() => encodeRequestPdu({ functionCode: 16, address: 0, values: Array(124).fill(0) }), (e) => e.code === 3);
  assert.throws(() => decodeRequestPdu(Uint8Array.from([3, 0, 0, 0, 0])), (e) => e.code === 3);
});
test("unknown function raises exception 01; truncated PDU is a frame error", () => {
  assert.throws(() => decodeRequestPdu(Uint8Array.from([0x11, 0, 0, 0, 1])), (e) => e.code === 1);
  assert.throws(() => decodeRequestPdu(Uint8Array.from([3, 0, 0])), /must be 5 bytes/);
  assert.throws(() => decodeRequestPdu(Uint8Array.from([16, 0, 0, 0, 2, 2, 0, 1])), (e) => e.code === 3);
});
test("bit packing is LSB-first with padding trimmed on decode", () => {
  assert.deepEqual([...packBits([true, false, true, false, false, false, false, false, true])], [0x05, 0x01]);
  assert.deepEqual(unpackBits(Uint8Array.from([0x05]), 3), [true, false, true]);
  const resp = encodeResponsePdu(1, { bits: [true, false, true] });
  assert.equal(formatHex(resp), "01 01 05");
  assert.deepEqual(decodeResponsePdu(resp, 3).bits, [true, false, true]);
});
test("register response + exception response decoding", () => {
  const resp = encodeResponsePdu(4, { registers: [254, 612] });
  assert.equal(formatHex(resp), "04 04 00 FE 02 64");
  assert.deepEqual(decodeResponsePdu(resp).registers, [254, 612]);
  const exc = encodeExceptionPdu(3, 2);
  assert.equal(formatHex(exc), "83 02");
  assert.ok(isExceptionPdu(exc));
  assert.deepEqual(decodeResponsePdu(exc), { functionCode: 3, exception: true, exceptionCode: 2 });
  assert.throws(() => decodeResponsePdu(Uint8Array.from([3, 4, 0, 1])), /byte count/);
});
