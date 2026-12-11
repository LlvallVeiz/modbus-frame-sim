#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { runBatch, formatBatchResults } from "./batch.js";
import { buildRequest, parseResponse } from "./client.js";
import { fcName } from "./function-codes.js";
import { formatHex, hexDump, parseHex } from "./hex.js";
import { decodeRequestPdu, decodeResponsePdu } from "./pdu.js";
import { decodeRtu } from "./rtu.js";
import { decodeTcp } from "./tcp.js";
import { ModbusServer } from "./server.js";
import { createSensorBank, decodeHumidity, decodeTemperature } from "./sensor.js";
import { transact } from "./client.js";

const HELP = `modbus-frame-sim — Modbus RTU/TCP frame simulator (no dependencies)

Usage:
  node src/cli.js demo
  node src/cli.js encode --function 3 --address 0 --quantity 10 [--transport rtu|tcp] [--unit 1] [--tid 1] [--value V] [--values 1,2,3]
  node src/cli.js decode --hex "01 03 00 00 00 0A C5 CD" [--transport rtu|tcp] [--kind request|response] [--quantity N]
  node src/cli.js batch <script.json>     (alias: serve-sim)
  node src/cli.js help`;
function flags(args) {
  const out = {};
  for (let i = 0; i < args.length; i++)
    if (args[i].startsWith("--")) out[args[i].slice(2)] = args[++i];
  return out;
}
const num = (v, name) => {
  const n = Number(v);
  if (v === undefined || !Number.isFinite(n)) throw new Error(`--${name} needs a number`);
  return n;
};
export function demo() {
  const server = new ModbusServer(createSensorBank());
  const lines = ["=== Modbus frame simulator demo (sensor device, unit 1) ==="];
  const show = (label, transport, req, opts) => {
    const { request, response, decoded } = transact(server, transport, req, opts);
    lines.push(`\n${label} [${transport.toUpperCase()} FC${String(req.functionCode).padStart(2, "0")} ${fcName(req.functionCode)}]`);
    lines.push(`  TX: ${formatHex(request)}`, `  RX: ${formatHex(response)}`);
    return decoded;
  };
  const regs = show("Read temperature+humidity+supply", "rtu", { functionCode: 4, address: 0, quantity: 3 });
  lines.push(`  temperature=${decodeTemperature(regs.registers[0]).toFixed(1)} C humidity=${decodeHumidity(regs.registers[1]).toFixed(1)} %RH supply=${regs.registers[2]} mV`);
  show("Read setpoint+period", "tcp", { functionCode: 3, address: 0, quantity: 2 }, { transactionId: 0x1234 });
  show("Turn fan ON", "rtu", { functionCode: 5, address: 0, value: true });
  show("Set setpoint 24.5 C + period 10 s", "rtu", { functionCode: 16, address: 0, values: [245, 10] });
  show("Read coils", "tcp", { functionCode: 1, address: 0, quantity: 2 }, { transactionId: 7 });
  const bad = show("Read beyond bank (exception demo)", "rtu", { functionCode: 3, address: 14, quantity: 4 });
  lines.push(`  exception ${bad.exceptionCode}: ${bad.exceptionName}`);
  lines.push(`\nServer stats: ${server.transactions} transactions, ${server.exceptions} exceptions`);
  return lines.join("\n");
}
function main(argv) {
  const [cmd, ...rest] = argv;
  const f = flags(rest);
  const transport = f.transport ?? "rtu";
  if (cmd === "demo") return console.log(demo());
  if (cmd === "encode") {
    const fc = num(f.function, "function");
    const req = { functionCode: fc, address: num(f.address ?? 0, "address") };
    if (f.quantity !== undefined) req.quantity = num(f.quantity, "quantity");
    if (f.values !== undefined) req.values = f.values.split(",").map((v) => num(v, "values"));
    if (f.value !== undefined) req.value = fc === 5 ? ["true", "1", "on"].includes(f.value.toLowerCase()) : num(f.value, "value");
    const frame = buildRequest(transport, req,
      { unitId: num(f.unit ?? 1, "unit"), transactionId: num(f.tid ?? 1, "tid") });
    console.log(formatHex(frame)); console.log(hexDump(frame)); return;
  }
  if (cmd === "decode") {
    const frame = parseHex(f.hex ?? "");
    const meta = transport === "tcp" ? decodeTcp(frame) : decodeRtu(frame);
    console.log(`transport=${transport} unit=${meta.unitId}` +
      (transport === "tcp" ? ` transaction=${meta.transactionId} length=${meta.length}` : ` crc=0x${meta.crc.toString(16).toUpperCase().padStart(4, "0")} (valid)`));
    console.log(`pdu: ${formatHex(meta.pdu)}`);
    const decoded = (f.kind ?? "request") === "response"
      ? decodeResponsePdu(meta.pdu, f.quantity ? num(f.quantity, "quantity") : undefined)
      : decodeRequestPdu(meta.pdu);
    console.log(`FC${String(decoded.functionCode).padStart(2, "0")} ${fcName(decoded.functionCode)}`, decoded);
    return;
  }
  if (cmd === "batch" || cmd === "serve-sim") {
    const script = JSON.parse(readFileSync(rest[0], "utf8"));
    const server = new ModbusServer(createSensorBank());
    console.log(formatBatchResults(runBatch(server, script))); return;
  }
  console.log(HELP);
  if (cmd !== undefined && cmd !== "help") process.exitCode = 1;
}
if (import.meta.url === `file://${process.argv[1]}`) {
  try { main(process.argv.slice(2)); }
  catch (err) { console.error(`error: ${err.message}`); process.exitCode = 1; }
}
