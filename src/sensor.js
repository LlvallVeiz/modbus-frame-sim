import { RegisterBank } from "./register-bank.js";
/**
 * Example device: temperature/humidity sensor + small controller.
 * Input registers (read-only): 0 = temperature x10 (signed), 1 = humidity x10,
 *   2 = supply voltage mV. Holding: 0 = temp setpoint x10, 1 = sample period s.
 * Coils: 0 = fan, 1 = heater. Discrete inputs: 0 = door open, 1 = alarm.
 */
export const SENSOR_MAP = Object.freeze({
  input: { temperatureX10: 0, humidityX10: 1, supplyMv: 2 },
  holding: { setpointX10: 0, samplePeriodS: 1 },
  coils: { fan: 0, heater: 1 }, discrete: { doorOpen: 0, alarm: 1 },
});
export function createSensorBank({ temperatureC = 25.4, humidityPct = 61.2, supplyMv = 3300 } = {}) {
  const bank = new RegisterBank({ coils: 16, discreteInputs: 16, holdingRegisters: 16, inputRegisters: 16 });
  updateSensor(bank, { temperatureC, humidityPct, supplyMv });
  bank.writeHoldingRegister(SENSOR_MAP.holding.setpointX10, 260); // 26.0 C
  bank.writeHoldingRegister(SENSOR_MAP.holding.samplePeriodS, 5);
  return bank;
}
export function updateSensor(bank, { temperatureC, humidityPct, supplyMv = 3300 }) {
  if (temperatureC < -40 || temperatureC > 85) throw new RangeError("temperature -40..85 C");
  if (humidityPct < 0 || humidityPct > 100) throw new RangeError("humidity 0..100 %RH");
  bank.setInputRegister(0, Math.round(temperatureC * 10) & 0xffff);
  bank.setInputRegister(1, Math.round(humidityPct * 10));
  bank.setInputRegister(2, supplyMv);
  bank.setDiscreteInput(SENSOR_MAP.discrete.alarm, temperatureC >= 30);
}
export const decodeTemperature = (raw) => (raw & 0x8000 ? raw - 0x10000 : raw) / 10;
export const decodeHumidity = (raw) => raw / 10;
