export const FC = Object.freeze({
  READ_COILS: 0x01, READ_DISCRETE_INPUTS: 0x02,
  READ_HOLDING_REGISTERS: 0x03, READ_INPUT_REGISTERS: 0x04,
  WRITE_SINGLE_COIL: 0x05, WRITE_SINGLE_REGISTER: 0x06,
  WRITE_MULTIPLE_REGISTERS: 0x10,
});
export const FC_NAMES = Object.freeze({
  1: "Read Coils", 2: "Read Discrete Inputs", 3: "Read Holding Registers",
  4: "Read Input Registers", 5: "Write Single Coil",
  6: "Write Single Register", 16: "Write Multiple Registers",
});
/** Quantity limits from the specification (PDU size driven). */
export const LIMITS = Object.freeze({
  READ_BITS_MAX: 2000, READ_REGISTERS_MAX: 125, WRITE_REGISTERS_MAX: 123,
  RTU_ADU_MAX: 256, TCP_ADU_MAX: 260,
});
export const isSupported = (fc) => Object.hasOwn(FC_NAMES, fc);
export const fcName = (fc) => FC_NAMES[fc & 0x7f] ?? `Unknown (0x${fc.toString(16)})`;
