import { EXCEPTION, ModbusException } from "./errors.js";
const badAddr = (m) => new ModbusException(EXCEPTION.ILLEGAL_DATA_ADDRESS, m);
const badValue = (m) => new ModbusException(EXCEPTION.ILLEGAL_DATA_VALUE, m);
function checkRange(table, size, address, quantity) {
  if (!Number.isInteger(address) || address < 0 || address > 0xffff)
    throw badValue(`${table}: address ${address} out of range`);
  if (!Number.isInteger(quantity) || quantity < 1)
    throw badValue(`${table}: quantity ${quantity} must be >= 1`);
  if (address + quantity > size)
    throw badAddr(`${table}: ${address}..${address + quantity - 1} exceeds size ${size}`);
}
const checkWord = (v) => {
  if (!Number.isInteger(v) || v < 0 || v > 0xffff) throw badValue(`register value ${v} not 0..65535`);
};
/**
 * The four Modbus data tables. Addresses are zero-based protocol
 * addresses (add 1 / 10001 / 40001 etc. for the classic notation).
 */
export class RegisterBank {
  constructor({ coils = 256, discreteInputs = 256, holdingRegisters = 256, inputRegisters = 256 } = {}) {
    for (const [k, v] of Object.entries({ coils, discreteInputs, holdingRegisters, inputRegisters }))
      if (!Number.isInteger(v) || v < 1 || v > 65536) throw new RangeError(`${k} size must be 1..65536`);
    this.coils = new Uint8Array(coils);
    this.discreteInputs = new Uint8Array(discreteInputs);
    this.holdingRegisters = new Uint16Array(holdingRegisters);
    this.inputRegisters = new Uint16Array(inputRegisters);
  }
  #readBits(table, arr, address, quantity) {
    checkRange(table, arr.length, address, quantity);
    return Array.from(arr.subarray(address, address + quantity), (v) => v !== 0);
  }
  #readRegs(table, arr, address, quantity) {
    checkRange(table, arr.length, address, quantity);
    return [...arr.subarray(address, address + quantity)];
  }
  readCoils(a, q) { return this.#readBits("coils", this.coils, a, q); }
  readDiscreteInputs(a, q) { return this.#readBits("discrete inputs", this.discreteInputs, a, q); }
  readHoldingRegisters(a, q) { return this.#readRegs("holding registers", this.holdingRegisters, a, q); }
  readInputRegisters(a, q) { return this.#readRegs("input registers", this.inputRegisters, a, q); }
  writeCoil(address, on) {
    checkRange("coils", this.coils.length, address, 1);
    this.coils[address] = on ? 1 : 0;
  }
  writeHoldingRegister(address, value) {
    checkRange("holding registers", this.holdingRegisters.length, address, 1);
    checkWord(value); this.holdingRegisters[address] = value;
  }
  writeHoldingRegisters(address, values) {
    checkRange("holding registers", this.holdingRegisters.length, address, values.length);
    values.forEach(checkWord);
    this.holdingRegisters.set(values, address);
  }
  // Direct setters for simulating physical inputs (not wire operations).
  setDiscreteInput(address, on) {
    checkRange("discrete inputs", this.discreteInputs.length, address, 1);
    this.discreteInputs[address] = on ? 1 : 0;
  }
  setInputRegister(address, value) {
    checkRange("input registers", this.inputRegisters.length, address, 1);
    checkWord(value); this.inputRegisters[address] = value;
  }
  snapshot() {
    return {
      coils: [...this.coils], discreteInputs: [...this.discreteInputs],
      holdingRegisters: [...this.holdingRegisters], inputRegisters: [...this.inputRegisters],
    };
  }
}
