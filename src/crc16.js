/**
 * CRC-16/MODBUS: polynomial 0x8005 reflected as 0xA001, init 0xFFFF,
 * refin/refout true, xorout 0x0000. Transmitted low byte first in RTU.
 * Check value for ASCII "123456789" is 0x4B37 (CRC catalogue).
 */
export function crc16ModbusBitwise(bytes) {
  let crc = 0xffff;
  for (const byte of bytes) {
    crc ^= byte & 0xff;
    for (let i = 0; i < 8; i++) {
      crc = (crc & 1) !== 0 ? (crc >>> 1) ^ 0xa001 : crc >>> 1;
    }
  }
  return crc & 0xffff;
}
const TABLE = (() => {
  const t = new Uint16Array(256);
  for (let n = 0; n < 256; n++) {
    let crc = n;
    for (let i = 0; i < 8; i++) crc = (crc & 1) ? (crc >>> 1) ^ 0xa001 : crc >>> 1;
    t[n] = crc & 0xffff;
  }
  return t;
})();
export function crc16Modbus(bytes) {
  let crc = 0xffff;
  for (const byte of bytes) crc = (crc >>> 8) ^ TABLE[(crc ^ byte) & 0xff];
  return crc & 0xffff;
}
/** Return a new Uint8Array: data + CRC low byte + CRC high byte. */
export function appendCrc(bytes) {
  const crc = crc16Modbus(bytes);
  const out = new Uint8Array(bytes.length + 2);
  out.set(bytes); out[bytes.length] = crc & 0xff; out[bytes.length + 1] = crc >>> 8;
  return out;
}
/** True when the last two bytes are a valid CRC (low first) of the rest. */
export function verifyCrc(frame) {
  if (frame.length < 2) return false;
  const expected = crc16Modbus(frame.subarray(0, frame.length - 2));
  return frame[frame.length - 2] === (expected & 0xff)
      && frame[frame.length - 1] === (expected >>> 8);
}
