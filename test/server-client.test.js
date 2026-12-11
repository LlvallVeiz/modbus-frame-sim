import test from "node:test";
import assert from "node:assert/strict";
import { ModbusServer } from "../src/server.js";
import { transact } from "../src/client.js";
import { createSensorBank, decodeHumidity, decodeTemperature, updateSensor } from "../src/sensor.js";
import { encodeRtu } from "../src/rtu.js";
import { formatHex } from "../src/hex.js";

const fresh = () => new ModbusServer(createSensorBank());
test("sensor scenario: FC04 reads 25.4 C / 61.2 %RH / 3300 mV over RTU", () => {
  const { request, response, decoded } = transact(fresh(), "rtu", { functionCode: 4, address: 0, quantity: 3 });
  assert.equal(formatHex(request), "01 04 00 00 00 03 B0 0B");
  assert.deepEqual(decoded.registers, [254, 612, 3300]);
  assert.equal(decodeTemperature(decoded.registers[0]), 25.4);
  assert.equal(decodeHumidity(decoded.registers[1]), 61.2);
  assert.ok(response.length > 0);
});
test("negative temperature round-trips as signed x10", () => {
  const bank = createSensorBank({ temperatureC: -5.5, humidityPct: 40 });
  const { decoded } = transact(new ModbusServer(bank), "tcp", { functionCode: 4, address: 0, quantity: 2 });
  assert.equal(decodeTemperature(decoded.registers[0]), -5.5);
  updateSensor(bank, { temperatureC: 31, humidityPct: 50 });
  const alarm = transact(new ModbusServer(bank), "rtu", { functionCode: 2, address: 1, quantity: 1 });
  assert.deepEqual(alarm.decoded.bits, [true]); // alarm discrete input at >=30 C
});
test("writes FC05/06/16 mutate the bank and echo correctly", () => {
  const s = fresh();
  transact(s, "rtu", { functionCode: 5, address: 0, value: true });
  assert.deepEqual(transact(s, "rtu", { functionCode: 1, address: 0, quantity: 2 }).decoded.bits, [true, false]);
  transact(s, "tcp", { functionCode: 6, address: 0, value: 245 });
  transact(s, "rtu", { functionCode: 16, address: 0, values: [240, 10] });
  assert.deepEqual(transact(s, "rtu", { functionCode: 3, address: 0, quantity: 2 }).decoded.registers, [240, 10]);
});
test("exceptions: 01 illegal function, 02 illegal address, 03 illegal value", () => {
  const s = fresh();
  const raw = (pdu) => s.handlePdu(Uint8Array.from(pdu));
  assert.deepEqual([...raw([0x11, 0, 0, 0, 1])], [0x91, 1]);
  assert.deepEqual([...raw([3, 0, 14, 0, 4])], [0x83, 2]);
  assert.deepEqual([...raw([3, 0, 0, 0, 0])], [0x83, 3]);
  assert.equal(s.exceptions, 3);
});
test("RTU broadcast (unit 0) executes but never replies; other unit ignored", () => {
  const s = fresh();
  const write = encodeRtu(0, Uint8Array.from([5, 0, 1, 0xff, 0x00]));
  assert.equal(s.handleRtu(write), null);
  assert.deepEqual(s.bank.readCoils(1, 1), [true]);
  const foreign = encodeRtu(9, Uint8Array.from([3, 0, 0, 0, 1]));
  assert.equal(s.handleRtu(foreign), null);
});
test("TCP echoes transaction id", () => {
  const { decoded } = transact(fresh(), "tcp", { functionCode: 3, address: 0, quantity: 2 },
    { transactionId: 0xbeef });
  assert.equal(decoded.transactionId, 0xbeef);
  assert.deepEqual(decoded.registers, [260, 5]);
});
