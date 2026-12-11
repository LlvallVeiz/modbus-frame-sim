import { EXCEPTION_NAMES, FrameError } from "./errors.js";
import { decodeResponsePdu, encodeRequestPdu } from "./pdu.js";
import { decodeRtu, encodeRtu } from "./rtu.js";
import { decodeTcp, encodeTcp } from "./tcp.js";
/** Build a request frame. transport: "rtu" | "tcp". */
export function buildRequest(transport, req, { unitId = 1, transactionId = 1 } = {}) {
  const pdu = encodeRequestPdu(req);
  return transport === "tcp" ? encodeTcp({ transactionId, unitId }, pdu) : encodeRtu(unitId, pdu);
}
/** Parse a response frame; quantity trims FC01/02 bit padding. */
export function parseResponse(transport, frame, quantity) {
  const meta = transport === "tcp" ? decodeTcp(frame) : decodeRtu(frame);
  const decoded = decodeResponsePdu(meta.pdu, quantity);
  return { ...meta, ...decoded,
    exceptionName: decoded.exception ? EXCEPTION_NAMES[decoded.exceptionCode] : undefined };
}
/** One simulated round trip against an in-process ModbusServer. */
export function transact(server, transport, req, opts = {}) {
  const request = buildRequest(transport, req, opts);
  const response = transport === "tcp" ? server.handleTcp(request) : server.handleRtu(request);
  if (response === null) return { request, response: null, decoded: null };
  const decoded = parseResponse(transport, response, req.quantity);
  if (decoded.functionCode !== req.functionCode)
    throw new FrameError(`response FC${decoded.functionCode} != request FC${req.functionCode}`);
  return { request, response, decoded };
}
