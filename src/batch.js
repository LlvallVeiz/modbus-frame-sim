import { transact } from "./client.js";
import { fcName } from "./function-codes.js";
import { formatHex } from "./hex.js";
/**
 * Run a JSON transaction script: [{name, transport, unitId, transactionId,
 * functionCode, address, quantity, value, values}]. Returns result rows;
 * per-transaction errors are captured, not thrown, so a script runs to end.
 */
export function runBatch(server, script) {
  if (!Array.isArray(script)) throw new TypeError("batch script must be a JSON array");
  return script.map((step, i) => {
    const name = step.name ?? `step-${i + 1}`;
    const transport = step.transport ?? "rtu";
    try {
      const { request, response, decoded } = transact(server, transport, step,
        { unitId: step.unitId ?? 1, transactionId: step.transactionId ?? i + 1 });
      return { name, transport, functionCode: step.functionCode, ok: true,
        requestHex: formatHex(request),
        responseHex: response ? formatHex(response) : "(no reply: broadcast/other unit)",
        decoded };
    } catch (err) {
      return { name, transport, functionCode: step.functionCode, ok: false, error: err.message };
    }
  });
}
export function formatBatchResults(results) {
  return results.map((r) => {
    const head = `[${r.transport.toUpperCase()}] ${r.name} — FC${String(r.functionCode).padStart(2, "0")} ${fcName(r.functionCode)}`;
    if (!r.ok) return `${head}\n  ERROR: ${r.error}`;
    let detail = "";
    const d = r.decoded;
    if (d?.exception) detail = `\n  EXCEPTION ${d.exceptionCode}: ${d.exceptionName}`;
    else if (d?.registers) detail = `\n  registers: [${d.registers.join(", ")}]`;
    else if (d?.bits) detail = `\n  bits: [${d.bits.map((b) => (b ? 1 : 0)).join(", ")}]`;
    else if (d) detail = `\n  address=${d.address} ${d.quantity !== undefined ? `quantity=${d.quantity}` : `value=${d.value}`}`;
    return `${head}\n  TX: ${r.requestHex}\n  RX: ${r.responseHex}${detail}`;
  }).join("\n");
}
