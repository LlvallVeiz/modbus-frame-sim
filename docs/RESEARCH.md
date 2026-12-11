# Research notes

## Sources used

1. **MODBUS Application Protocol Specification V1.1b3** (Modbus Organization,
   26 Apr 2012) — function code definitions, PDU formats, data model
   (coils / discrete inputs / holding registers / input registers),
   quantity limits and exception codes.
   https://www.modbus.org/file/secure/modbusprotocolspecification.pdf
2. **MODBUS over Serial Line Specification and Implementation Guide V1.02**
   (Modbus.org, 20 Dec 2006) — RTU framing, addressing rules (0 = broadcast,
   1..247 slaves), CRC generation (Appendix B), max ADU 256 bytes.
   https://www.modbus.org/file/secure/modbusoverserial.pdf
3. **Modbus** (Wikipedia, overview + references to the TCP/IP messaging
   guide) — MBAP header layout, Modbus TCP port 502, ADU = MBAP + PDU.
   https://en.wikipedia.org/wiki/Modbus

## Facts taken from the specifications

| Topic | Specification value | Where used |
|---|---|---|
| CRC-16/MODBUS | poly 0x8005 reflected 0xA001, init 0xFFFF, low byte first | `src/crc16.js` |
| FC01/02 quantity | 1..2000 bits, LSB-first packing | `src/pdu.js` |
| FC03/04 quantity | 1..125 registers, big-endian values | `src/pdu.js` |
| FC05 value | 0xFF00 = ON, 0x0000 = OFF, anything else illegal | `src/pdu.js` |
| FC16 quantity | 1..123 registers + byte count | `src/pdu.js` |
| Exception response | function code + 0x80, then exception code | `src/pdu.js`, `src/server.js` |
| Exception codes | 01 illegal function, 02 illegal data address, 03 illegal data value | `src/errors.js` |
| RTU ADU | unit id + PDU + CRC, max 256 bytes; broadcast = unit 0, no reply | `src/rtu.js`, `src/server.js` |
| TCP ADU | MBAP (tid, protocol id 0, length, unit id) + PDU, max 260 bytes, no CRC | `src/tcp.js` |
| Addressing | protocol addresses are zero-based (40001 = holding register 0) | `src/register-bank.js` |

## Verification vectors

- `01 03 00 00 00 0A` + CRC = `01 03 00 00 00 0A C5 CD` (CRC 0xCDC5,
  transmitted low byte first). Asserted in `test/crc.test.js` and
  `test/rtu-tcp.test.js`.
- CRC of ASCII `123456789` = `0x4B37`, the catalogue check value for
  CRC-16/MODBUS.
- The table-driven CRC is cross-checked against an independent bitwise
  implementation on deterministic pseudo-random buffers in the tests.

## Deliberate scope limits

No serial port / socket I/O, no RTU inter-frame timing (3.5 character
gap), no ASCII mode, no FC15 Write Multiple Coils, no diagnostics
function codes. This is a frame-level simulator for learning and for
testing client code against known bytes.
