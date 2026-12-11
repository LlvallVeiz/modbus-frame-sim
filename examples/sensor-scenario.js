// Temperature/humidity sensor scenario, end to end over RTU + TCP.
// Run: node examples/sensor-scenario.js
import { ModbusServer, createSensorBank, transact, formatHex,
  decodeTemperature, decodeHumidity, updateSensor } from "../src/index.js";

const bank = createSensorBank({ temperatureC: 25.4, humidityPct: 61.2 });
const server = new ModbusServer(bank);
for (const [label, temp, hum] of [["morning", 25.4, 61.2], ["midday heat", 31.7, 48.0], ["cold night", -2.3, 80.5]]) {
  updateSensor(bank, { temperatureC: temp, humidityPct: hum });
  const r = transact(server, "rtu", { functionCode: 4, address: 0, quantity: 3 });
  const alarm = transact(server, "tcp", { functionCode: 2, address: 1, quantity: 1 });
  console.log(`${label}: TX ${formatHex(r.request)}`);
  console.log(`  RX ${formatHex(r.response)} -> ${decodeTemperature(r.decoded.registers[0]).toFixed(1)} C, ` +
    `${decodeHumidity(r.decoded.registers[1]).toFixed(1)} %RH, alarm=${alarm.decoded.bits[0]}`);
}
// Controller writes: fan on, setpoint 24.5 C.
console.log("fan ON :", formatHex(transact(server, "rtu", { functionCode: 5, address: 0, value: true }).response));
console.log("setpoint:", formatHex(transact(server, "tcp", { functionCode: 6, address: 0, value: 245 }).response));
