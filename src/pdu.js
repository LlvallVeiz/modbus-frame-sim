import { EXCEPTION, FrameError, ModbusException } from "./errors.js";
import { FC, LIMITS, isSupported } from "./function-codes.js";
import { readU16be, u16be } from "./hex.js";
const badValue = (m) => new ModbusException(EXCEPTION.ILLEGAL_DATA_VALUE, m);
const u16 = (v, name) => {
  if (!Number.isInteger(v) || v < 0 || v > 0xffff) throw badValue(`${name} ${v} not 0..65535`);
  return v;
};
function checkQuantity(fc, quantity) {
  const max = fc <= 2 ? LIMITS.READ_BITS_MAX
    : fc === FC.WRITE_MULTIPLE_REGISTERS ? LIMITS.WRITE_REGISTERS_MAX
    : LIMITS.READ_REGISTERS_MAX;
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > max)
    throw badValue(`quantity ${quantity} not 1..${max} for FC${fc}`);
}
/** Encode a request PDU from {functionCode, address, quantity?, value?, values?}. */
export function encodeRequestPdu(req) {
  const fc = req.functionCode;
  if (!isSupported(fc))
    throw new ModbusException(EXCEPTION.ILLEGAL_FUNCTION, `unsupported function ${fc}`);
  const address = u16(req.address, "address");
  if (fc >= 1 && fc <= 4) {
    checkQuantity(fc, req.quantity);
    return Uint8Array.from([fc, ...u16be(address), ...u16be(req.quantity)]);
  }
  if (fc === FC.WRITE_SINGLE_COIL) {
    if (typeof req.value !== "boolean") throw badValue("FC05 value must be boolean");
    return Uint8Array.from([fc, ...u16be(address), ...(req.value ? [0xff, 0x00] : [0x00, 0x00])]);
  }
  if (fc === FC.WRITE_SINGLE_REGISTER)
    return Uint8Array.from([fc, ...u16be(address), ...u16be(u16(req.value, "value"))]);
  // FC16
  const values = req.values ?? [];
  checkQuantity(fc, values.length);
  values.forEach((v) => u16(v, "value"));
  return Uint8Array.from([fc, ...u16be(address), ...u16be(values.length),
    values.length * 2, ...values.flatMap(u16be)]);
}
/** Decode + validate a request PDU. Throws ModbusException / FrameError. */
export function decodeRequestPdu(pdu) {
  if (pdu.length < 1) throw new FrameError("empty PDU");
  const fc = pdu[0];
  if (!isSupported(fc))
    throw new ModbusException(EXCEPTION.ILLEGAL_FUNCTION, `unsupported function ${fc}`);
  if (fc === FC.WRITE_MULTIPLE_REGISTERS) {
    if (pdu.length < 6) throw new FrameError("FC16 PDU too short");
    const address = readU16be(pdu, 1), quantity = readU16be(pdu, 3), byteCount = pdu[5];
    checkQuantity(fc, quantity);
    if (byteCount !== quantity * 2 || pdu.length !== 6 + byteCount)
      throw badValue(`FC16 byte count ${byteCount} inconsistent with quantity ${quantity}`);
    const values = Array.from({ length: quantity }, (_, i) => readU16be(pdu, 6 + i * 2));
    return { functionCode: fc, address, quantity, values };
  }
  if (pdu.length !== 5) throw new FrameError(`FC${fc} request PDU must be 5 bytes, got ${pdu.length}`);
  const address = readU16be(pdu, 1), field = readU16be(pdu, 3);
  if (fc >= 1 && fc <= 4) { checkQuantity(fc, field); return { functionCode: fc, address, quantity: field }; }
  if (fc === FC.WRITE_SINGLE_COIL) {
    if (field !== 0xff00 && field !== 0x0000)
      throw badValue(`FC05 value 0x${field.toString(16)} must be FF00 or 0000`);
    return { functionCode: fc, address, value: field === 0xff00 };
  }
  return { functionCode: fc, address, value: field };
}
export const packBits = (bits) => {
  const out = new Uint8Array(Math.ceil(bits.length / 8));
  bits.forEach((b, i) => { if (b) out[i >> 3] |= 1 << (i & 7); }); // LSB first
  return out;
};
export const unpackBits = (bytes, quantity) =>
  Array.from({ length: quantity }, (_, i) => (bytes[i >> 3] & (1 << (i & 7))) !== 0);
/** Encode a normal response PDU. data: {bits}|{registers}|{address,value}|{address,quantity} */
export function encodeResponsePdu(fc, data) {
  if (fc === 1 || fc === 2) {
    const packed = packBits(data.bits);
    return Uint8Array.from([fc, packed.length, ...packed]);
  }
  if (fc === 3 || fc === 4)
    return Uint8Array.from([fc, data.registers.length * 2, ...data.registers.flatMap(u16be)]);
  if (fc === FC.WRITE_SINGLE_COIL)
    return Uint8Array.from([fc, ...u16be(data.address), ...(data.value ? [0xff, 0x00] : [0, 0])]);
  if (fc === FC.WRITE_SINGLE_REGISTER)
    return Uint8Array.from([fc, ...u16be(data.address), ...u16be(data.value)]);
  if (fc === FC.WRITE_MULTIPLE_REGISTERS)
    return Uint8Array.from([fc, ...u16be(data.address), ...u16be(data.quantity)]);
  throw new ModbusException(EXCEPTION.ILLEGAL_FUNCTION, `unsupported function ${fc}`);
}
export const encodeExceptionPdu = (fc, code) => Uint8Array.from([(fc | 0x80) & 0xff, code]);
export const isExceptionPdu = (pdu) => pdu.length === 2 && (pdu[0] & 0x80) !== 0;
/** Decode a response PDU; pass quantity to trim bit padding for FC01/02. */
export function decodeResponsePdu(pdu, quantity) {
  if (pdu.length < 1) throw new FrameError("empty PDU");
  if (isExceptionPdu(pdu))
    return { functionCode: pdu[0] & 0x7f, exception: true, exceptionCode: pdu[1] };
  const fc = pdu[0];
  if (!isSupported(fc)) throw new FrameError(`unknown response function ${fc}`);
  if (fc === 1 || fc === 2 || fc === 3 || fc === 4) {
    if (pdu.length < 2 || pdu[1] !== pdu.length - 2)
      throw new FrameError(`byte count ${pdu[1]} != payload ${pdu.length - 2}`);
    if (fc <= 2) return { functionCode: fc, bits: unpackBits(pdu.subarray(2), quantity ?? pdu[1] * 8) };
    if (pdu[1] % 2 !== 0) throw new FrameError("register byte count must be even");
    return { functionCode: fc,
      registers: Array.from({ length: pdu[1] / 2 }, (_, i) => readU16be(pdu, 2 + i * 2)) };
  }
  if (pdu.length !== 5) throw new FrameError(`FC${fc} response PDU must be 5 bytes`);
  const address = readU16be(pdu, 1), field = readU16be(pdu, 3);
  if (fc === FC.WRITE_SINGLE_COIL) return { functionCode: fc, address, value: field === 0xff00 };
  if (fc === FC.WRITE_SINGLE_REGISTER) return { functionCode: fc, address, value: field };
  return { functionCode: fc, address, quantity: field };
}
