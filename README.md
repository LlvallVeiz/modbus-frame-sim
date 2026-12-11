# modbus-frame-sim

A from-scratch **Modbus RTU + TCP frame simulator** in pure JavaScript
(Node >= 20, zero dependencies). It builds, parses and answers real wire
frames: CRC-16/MODBUS, MBAP headers, seven function codes, exception
responses and a four-table register bank — plus a CLI, a JSON batch
runner, and a temperature/humidity sensor device to talk to.

## Background

Modbus is the workhorse protocol of industrial automation: PLCs, sensor
modules, VFDs and meters expose coils and registers that a client reads
and writes with function codes. The same PDU travels over two very
different framings — RTU on RS-485 serial (unit id + PDU + CRC) and TCP
on Ethernet (7-byte MBAP header + PDU, no CRC). This project implements
both framings and the application layer between them, following the
official specifications (see `docs/RESEARCH.md`), so every byte can be
inspected, tested against known vectors, and reused to validate client
code before touching real hardware.

Implemented function codes: **01 Read Coils, 02 Read Discrete Inputs,
03 Read Holding Registers, 04 Read Input Registers, 05 Write Single
Coil, 06 Write Single Register, 16 Write Multiple Registers**, with
exception responses **01 Illegal Function, 02 Illegal Data Address,
03 Illegal Data Value**.

## Quick start

```bash
npm test          # node --test suite (31 tests)
npm run demo      # sensor device demo over RTU + TCP
npm run batch     # JSON transaction script against the simulated server
npm run sensor    # temperature/humidity scenario, three conditions
```

No install step: there are no dependencies.

## CLI

```bash
node src/cli.js demo
node src/cli.js encode --function 3 --address 0 --quantity 10
node src/cli.js encode --transport tcp --tid 4660 --function 16 --address 0 --values 245,10
node src/cli.js decode --hex "01 03 00 00 00 0A C5 CD"
node src/cli.js decode --transport tcp --kind response --hex "12 34 00 00 00 07 01 03 04 01 04 00 05"
node src/cli.js batch examples/transactions.json   # alias: serve-sim
```

## Example output (real run)

```text
=== Modbus frame simulator demo (sensor device, unit 1) ===

Read temperature+humidity+supply [RTU FC04 Read Input Registers]
  TX: 01 04 00 00 00 03 B0 0B
  RX: 01 04 06 00 FE 02 64 0C E4 0C 6B
  temperature=25.4 C humidity=61.2 %RH supply=3300 mV

Read setpoint+period [TCP FC03 Read Holding Registers]
  TX: 12 34 00 00 00 06 01 03 00 00 00 02
  RX: 12 34 00 00 00 07 01 03 04 01 04 00 05

Turn fan ON [RTU FC05 Write Single Coil]
  TX: 01 05 00 00 FF 00 8C 3A
  RX: 01 05 00 00 FF 00 8C 3A

Set setpoint 24.5 C + period 10 s [RTU FC16 Write Multiple Registers]
  TX: 01 10 00 00 00 02 04 00 F5 00 0A 63 9A
  RX: 01 10 00 00 00 02 41 C8

Read coils [TCP FC01 Read Coils]
  TX: 00 07 00 00 00 06 01 01 00 00 00 02
  RX: 00 07 00 00 00 04 01 01 01 01

Read beyond bank (exception demo) [RTU FC03 Read Holding Registers]
  TX: 01 03 00 0E 00 04 25 CA
  RX: 01 83 02 C0 F1
  exception 2: Illegal Data Address

Server stats: 6 transactions, 1 exceptions
```

Full captured output of demo + sensor scenario + batch + encode/decode:
[`examples/output.txt`](examples/output.txt).

## Library use

```js
import { ModbusServer, createSensorBank, transact, formatHex } from "./src/index.js";

const server = new ModbusServer(createSensorBank()); // 25.4 C, 61.2 %RH
const { request, response, decoded } =
  transact(server, "rtu", { functionCode: 4, address: 0, quantity: 3 });
console.log(formatHex(request));   // 01 04 00 00 00 03 B0 0B
console.log(decoded.registers);    // [254, 612, 3300]  (x10 scaled)
```

## Project structure

```text
src/
  crc16.js           CRC-16/MODBUS (table + bitwise), append/verify
  hex.js             hex format/parse/dump, u16 big-endian helpers
  errors.js          exception codes, ModbusException, FrameError
  function-codes.js  FC constants, names, quantity/ADU limits
  register-bank.js   coils/discrete/holding/input tables, range checks
  pdu.js             request/response/exception PDU encode+decode
  rtu.js             RTU ADU: unit + PDU + CRC (low byte first)
  tcp.js             TCP ADU: MBAP header + PDU
  server.js          simulated server (PDU/RTU/TCP handlers, broadcast)
  client.js          build requests, parse responses, transact()
  sensor.js          example temp/humidity device + register map
  batch.js           JSON transaction script runner + formatter
  cli.js             demo / encode / decode / batch / help
  index.js           public exports
test/                node --test suites per module (7 files, 31 tests)
examples/            demo.js, sensor-scenario.js, transactions.json, output.txt
docs/                RESEARCH.md (sources), PROTOCOL.md (cheat sheet)
```

## Design decisions

- **PDU vs ADU separation.** `pdu.js` knows nothing about transports;
  `rtu.js`/`tcp.js` only wrap/unwrap. The server core (`handlePdu`) is
  shared, so RTU and TCP behaviour cannot drift apart.
- **Two error types.** `ModbusException` maps to an exception response
  on the wire (illegal function/address/value); `FrameError` means no
  valid reply exists (bad CRC, truncated frame, bad MBAP) and throws.
- **Strict validation.** Quantity limits (2000 bits / 125 read / 123
  write registers), FC05 only accepts FF00/0000, FC16 byte count must
  match quantity, MBAP protocol id must be 0 and length must match.
- **Zero-based protocol addresses**, as on the wire (holding register
  40001 in classic notation = address 0 here).
- **Broadcast semantics:** RTU unit 0 executes writes but never replies;
  frames for other unit ids are ignored, per the serial line spec.
- **CRC twice:** a table-driven implementation for speed and an
  independent bitwise one; tests cross-check them and assert the known
  vector `01 03 00 00 00 0A` -> `... C5 CD` plus check value 0x4B37
  for ASCII `123456789`.

## Limitations

Frame-level simulation only: no serial port or socket I/O, no RTU
inter-frame timing (3.5-character gap), no ASCII mode, no FC15 Write
Multiple Coils or diagnostics codes, single in-process server (no bus
contention). Values are raw 16-bit words; engineering-unit scaling
(x10 temperature etc.) lives in the example device, as on real hardware.

## References

- MODBUS Application Protocol Specification V1.1b3 — https://www.modbus.org/file/secure/modbusprotocolspecification.pdf
- MODBUS over Serial Line Specification and Implementation Guide V1.02 — https://www.modbus.org/file/secure/modbusoverserial.pdf
- Modbus (overview) — https://en.wikipedia.org/wiki/Modbus

Details and the spec-to-code mapping: [`docs/RESEARCH.md`](docs/RESEARCH.md).

## License

MIT — see [LICENSE](LICENSE).
