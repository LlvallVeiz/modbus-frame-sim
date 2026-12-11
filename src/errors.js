/** Modbus exception codes (Application Protocol V1.1b3, section 7). */
export const EXCEPTION = Object.freeze({
  ILLEGAL_FUNCTION: 0x01,
  ILLEGAL_DATA_ADDRESS: 0x02,
  ILLEGAL_DATA_VALUE: 0x03,
  SERVER_DEVICE_FAILURE: 0x04,
});
export const EXCEPTION_NAMES = Object.freeze({
  1: "Illegal Function", 2: "Illegal Data Address",
  3: "Illegal Data Value", 4: "Server Device Failure",
});
/** An error that maps onto a Modbus exception response on the wire. */
export class ModbusException extends Error {
  constructor(code, message) {
    super(message ?? EXCEPTION_NAMES[code] ?? `Exception ${code}`);
    this.name = "ModbusException"; this.code = code;
  }
}
/** A framing error: bad CRC, truncated frame, bad MBAP. No valid reply exists. */
export class FrameError extends Error {
  constructor(message) { super(message); this.name = "FrameError"; }
}
