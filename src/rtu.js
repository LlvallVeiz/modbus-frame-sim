import { appendCrc, verifyCrc } from "./crc16.js";
import { FrameError } from "./errors.js";
import { LIMITS } from "./function-codes.js";
const checkUnit = (u) => {
  if (!Number.isInteger(u) || u < 0 || u > 247) throw new FrameError(`unit id ${u} not 0..247`);
};
/** RTU ADU = unit id + PDU + CRC-16/MODBUS (low byte first). */
export function encodeRtu(unitId, pdu) {
  checkUnit(unitId);
  if (pdu.length < 1) throw new FrameError("empty PDU");
  const frame = appendCrc(Uint8Array.from([unitId, ...pdu]));
  if (frame.length > LIMITS.RTU_ADU_MAX) throw new FrameError(`RTU frame ${frame.length} > 256 bytes`);
  return frame;
}
export function decodeRtu(frame) {
  if (frame.length < 4) throw new FrameError(`RTU frame too short: ${frame.length} bytes (min 4)`);
  if (frame.length > LIMITS.RTU_ADU_MAX) throw new FrameError(`RTU frame ${frame.length} > 256 bytes`);
  if (!verifyCrc(frame)) throw new FrameError("CRC mismatch");
  checkUnit(frame[0]);
  return { unitId: frame[0], pdu: frame.slice(1, frame.length - 2),
           crc: frame[frame.length - 2] | (frame[frame.length - 1] << 8) };
}
