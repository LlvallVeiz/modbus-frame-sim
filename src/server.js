import { ModbusException } from "./errors.js";
import { FC } from "./function-codes.js";
import { decodeRequestPdu, encodeExceptionPdu, encodeResponsePdu } from "./pdu.js";
import { RegisterBank } from "./register-bank.js";
import { decodeRtu, encodeRtu } from "./rtu.js";
import { decodeTcp, encodeTcp } from "./tcp.js";
/** Simulated Modbus server (slave) backed by a RegisterBank. */
export class ModbusServer {
  constructor(bank = new RegisterBank(), { unitId = 1 } = {}) {
    this.bank = bank; this.unitId = unitId; this.transactions = 0; this.exceptions = 0;
  }
  /** PDU in -> PDU out. Modbus errors become exception PDUs; framing errors throw. */
  handlePdu(pdu) {
    this.transactions++;
    try {
      const req = decodeRequestPdu(pdu), b = this.bank;
      switch (req.functionCode) {
        case FC.READ_COILS: return encodeResponsePdu(1, { bits: b.readCoils(req.address, req.quantity) });
        case FC.READ_DISCRETE_INPUTS: return encodeResponsePdu(2, { bits: b.readDiscreteInputs(req.address, req.quantity) });
        case FC.READ_HOLDING_REGISTERS: return encodeResponsePdu(3, { registers: b.readHoldingRegisters(req.address, req.quantity) });
        case FC.READ_INPUT_REGISTERS: return encodeResponsePdu(4, { registers: b.readInputRegisters(req.address, req.quantity) });
        case FC.WRITE_SINGLE_COIL:
          b.writeCoil(req.address, req.value);
          return encodeResponsePdu(5, { address: req.address, value: req.value });
        case FC.WRITE_SINGLE_REGISTER:
          b.writeHoldingRegister(req.address, req.value);
          return encodeResponsePdu(6, { address: req.address, value: req.value });
        case FC.WRITE_MULTIPLE_REGISTERS:
          b.writeHoldingRegisters(req.address, req.values);
          return encodeResponsePdu(16, { address: req.address, quantity: req.values.length });
        default: throw new Error("unreachable");
      }
    } catch (err) {
      if (err instanceof ModbusException) {
        this.exceptions++;
        return encodeExceptionPdu(pdu[0] ?? 0, err.code);
      }
      throw err;
    }
  }
  /** RTU frame in -> RTU frame out, or null for broadcast writes (unit 0, no reply). */
  handleRtu(frame) {
    const { unitId, pdu } = decodeRtu(frame);
    if (unitId !== 0 && unitId !== this.unitId) return null; // addressed to another slave
    const response = this.handlePdu(pdu);
    return unitId === 0 ? null : encodeRtu(unitId, response);
  }
  /** TCP frame in -> TCP frame out, echoing transaction + unit id. */
  handleTcp(frame) {
    const { transactionId, unitId, pdu } = decodeTcp(frame);
    return encodeTcp({ transactionId, unitId }, this.handlePdu(pdu));
  }
}
