import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { runBatch, formatBatchResults } from "../src/batch.js";
import { ModbusServer } from "../src/server.js";
import { createSensorBank } from "../src/sensor.js";

test("batch script runs mixed transports and captures per-step errors", () => {
  const server = new ModbusServer(createSensorBank());
  const results = runBatch(server, [
    { name: "read temp", functionCode: 4, address: 0, quantity: 2 },
    { name: "fan on", transport: "tcp", functionCode: 5, address: 0, value: true },
    { name: "bad qty", functionCode: 3, address: 0, quantity: 0 },
    { name: "too far", functionCode: 3, address: 15, quantity: 2 },
  ]);
  assert.equal(results[0].decoded.registers[0], 254);
  assert.equal(results[1].ok, true);
  assert.equal(results[2].ok, false);
  assert.equal(results[3].decoded.exceptionCode, 2);
  const text = formatBatchResults(results);
  assert.match(text, /EXCEPTION 2: Illegal Data Address/);
  assert.match(text, /ERROR:/);
});
test("CLI encode/decode/batch/demo smoke tests", () => {
  const run = (...args) => execFileSync("node", ["src/cli.js", ...args], { encoding: "utf8" });
  assert.match(run("encode", "--function", "3", "--address", "0", "--quantity", "10"),
    /01 03 00 00 00 0A C5 CD/);
  assert.match(run("decode", "--hex", "01 03 00 00 00 0A C5 CD"), /FC03 Read Holding Registers/);
  assert.match(run("batch", "examples/transactions.json"), /read temperature/);
  assert.match(run("demo"), /temperature=25\.4 C/);
  assert.match(run("help"), /Usage:/);
});
