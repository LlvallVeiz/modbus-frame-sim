import { FrameError } from "./errors.js";
import { LIMITS } from "./function-codes.js";
import { readU16be, u16be } from "./hex.js";
/**
 * Modbus TCP ADU = MBAP header (7 bytes) + PDU.
 * MBAP: transaction id (2), protocol id (2, always 0),
 * length (2, bytes following = unit id + PDU), unit id (1). No CRC.
 */
export function encodeTcp({ transactionId = 1, unitId = 1 }, pdu) {
  if (!Number.isInteger(transactionId) || transactionId < 0 || transactionId > 0xffff)
    throw new FrameError(`transaction id ${transactionId} not 0..65535`);
  if (!Number.isInteger(unitId) || unitId < 0 || unitId > 255)
    throw new FrameError(`unit id ${unitId} not 0..255`);
  if (pdu.length < 1) throw new FrameError("empty PDU");
  const frame = Uint8Array.from([...u16be(transactionId), 0, 0,
    ...u16be(pdu.length + 1), unitId, ...pdu]);
  if (frame.length > LIMITS.TCP_ADU_MAX) throw new FrameError(`TCP frame ${frame.length} > 260 bytes`);
  return frame;
}
export function decodeTcp(frame) {
  if (frame.length < 8) throw new FrameError(`TCP frame too short: ${frame.length} bytes (min 8)`);
  if (frame.length > LIMITS.TCP_ADU_MAX) throw new FrameError(`TCP frame ${frame.length} > 260 bytes`);
  const transactionId = readU16be(frame, 0), protocolId = readU16be(frame, 2);
  const length = readU16be(frame, 4), unitId = frame[6];
  if (protocolId !== 0) throw new FrameError(`protocol id ${protocolId} != 0 (not Modbus TCP)`);
  if (length !== frame.length - 6)
    throw new FrameError(`MBAP length ${length} != actual ${frame.length - 6}`);
  if (length < 2) throw new FrameError("MBAP length must cover unit id + PDU");
  return { transactionId, protocolId, length, unitId, pdu: frame.slice(7) };
}
