import test from "node:test";
import assert from "node:assert/strict";
import { RegisterBank } from "../src/register-bank.js";

test("read/write all four tables", () => {
  const b = new RegisterBank({ coils: 8, discreteInputs: 8, holdingRegisters: 8, inputRegisters: 8 });
  b.writeCoil(2, true); b.setDiscreteInput(1, true);
  b.writeHoldingRegister(3, 0x1234); b.setInputRegister(0, 254);
  assert.deepEqual(b.readCoils(0, 4), [false, false, true, false]);
  assert.deepEqual(b.readDiscreteInputs(0, 2), [false, true]);
  assert.deepEqual(b.readHoldingRegisters(3, 1), [0x1234]);
  assert.deepEqual(b.readInputRegisters(0, 1), [254]);
});
test("write multiple registers then read back", () => {
  const b = new RegisterBank();
  b.writeHoldingRegisters(10, [1, 2, 65535]);
  assert.deepEqual(b.readHoldingRegisters(10, 3), [1, 2, 65535]);
});
test("out-of-range address raises exception 02, bad value raises 03", () => {
  const b = new RegisterBank({ holdingRegisters: 4 });
  assert.throws(() => b.readHoldingRegisters(3, 2), (e) => e.code === 2);
  assert.throws(() => b.writeHoldingRegister(4, 1), (e) => e.code === 2);
  assert.throws(() => b.writeHoldingRegister(0, 65536), (e) => e.code === 3);
  assert.throws(() => b.readCoils(0, 0), (e) => e.code === 3);
});
test("invalid bank sizes rejected", () => {
  assert.throws(() => new RegisterBank({ coils: 0 }), RangeError);
  assert.throws(() => new RegisterBank({ coils: 65537 }), RangeError);
});
