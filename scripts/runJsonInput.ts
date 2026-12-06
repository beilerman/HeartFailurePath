/**
 * Run one JSON input file (see docs/batch/README.md) through the engine and print the result.
 * Usage: npx tsx scripts/runJsonInput.ts <file.json> [--full] [--trials=N]
 *   default     prints a summary: how many options, the alerts, and the first line of each option
 *   --full      prints the whole SimulationOutput as JSON
 *   --trials=N  calls the engine N times on the same input and reports the response time instead of the result
 * Exit status: 0 = the engine accepted the input (a clinical safety stop is still 0); 1 = the input was rejected (one or more
 * "INPUT ERROR" alerts: bad JSON, a missing or mistyped field, or a patient value Step 0 refuses); 2 = the file could not be read or the command line was wrong.
 * Normally started through utils/run_usecase.sh.
 */
import { readFileSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { generateAndScoreModifications } from '../services/simulationService';

const args = process.argv.slice(2);
const full = args.includes('--full');
const file = args.find(a => !a.startsWith('--'));
const trialsArg = args.find(a => a.startsWith('--trials='));
const trials = trialsArg === undefined ? 0 : Number(trialsArg.slice('--trials='.length));
if (!file) { console.error('Usage: runJsonInput.ts <file.json> [--full] [--trials=N]'); process.exit(2); }
if (trialsArg !== undefined && (!Number.isInteger(trials) || trials < 1)) { console.error(`--trials must be a whole number of 1 or more (got "${trialsArg.slice(9)}")`); process.exit(2); }

let text: string;
try { text = readFileSync(file, 'utf8'); } catch (e) { console.error(`Cannot read ${file}: ${(e as Error).message}`); process.exit(2); }

/** The p-th percentile (0-100) of an ascending list, nearest-rank. */
const percentile = (sorted: number[], p: number) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil(p / 100 * sorted.length) - 1))];
/** True when the engine refused the input itself (as opposed to reaching a clinical result). */
const inputRejected = (alerts: string[]) => alerts.some(a => a.startsWith('INPUT ERROR'));
const ms = (v: number) => v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2);

if (trials > 0) {
    // Each trial is one complete call with the JSON text: decode, validate, rank and explain. Nothing is cached between calls.
    const times: number[] = [];
    let last = generateAndScoreModifications(text);   // the first call also loads and warms the code, so it is reported on its own
    for (let i = 0; i < trials; i++) {
        const t0 = performance.now();
        last = generateAndScoreModifications(text);
        times.push(performance.now() - t0);
    }
    const sorted = [...times].sort((a, b) => a - b);
    const total = times.reduce((a, b) => a + b, 0);
    const mean = total / trials;
    const sd = Math.sqrt(times.reduce((a, t) => a + (t - mean) ** 2, 0) / trials);
    console.log(`File:        ${file}`);
    console.log(`Result:      ${last.scoredRegimens.length} option(s), ${last.clinicalAlerts.length} alert(s)`);
    console.log(`Trials:      ${trials} (after one untimed warm-up call)`);
    console.log(`Average:     ${ms(mean)} ms per call   (std dev ${ms(sd)} ms)`);
    console.log(`Median:      ${ms(percentile(sorted, 50))} ms`);
    console.log(`95th pct:    ${ms(percentile(sorted, 95))} ms`);
    console.log(`Fastest:     ${ms(sorted[0])} ms`);
    console.log(`Slowest:     ${ms(sorted[sorted.length - 1])} ms`);
    console.log(`Throughput:  ${(1000 / mean).toFixed(1)} calls per second (one at a time, one process)`);
    console.log(`Total time:  ${ms(total)} ms`);
    process.exit(inputRejected(last.clinicalAlerts) ? 1 : 0);
}

const out = generateAndScoreModifications(text);
if (full) {
    console.log(JSON.stringify(out, (_k, v) => (v instanceof Set ? [...v] : typeof v === 'function' ? undefined : v), 2));
} else {
    console.log(JSON.stringify({
        file,
        options: out.scoredRegimens.length,
        optionSummaries: out.scoredRegimens.map((r, i) => ({ option: i + 1, changes: r.modification_set?.modifications.map(m => m.summary) ?? [] })),
        alerts: out.clinicalAlerts,
    }, null, 2));
}
process.exit(inputRejected(out.clinicalAlerts) ? 1 : 0);
