/**
 * The JSON input contract of the engine (batch mode) and its decoder (part of Step 0).
 *
 * One JSON document carries everything generateAndScoreModifications() needs:
 *
 *   {
 *     "HeartFailurePath": {
 *       "patient":       { ...the Patient, with every Set written as a JSON array... },
 *       "availableMeds": [ "Lisinopril", "Carvedilol", ... ],
 *       "prices":        { "Lisinopril": 4, "Carvedilol": 10, ... }
 *     }
 *   }
 *
 * JSON has no Set, no undefined and no functions, so the document differs from the in-memory call in three ways:
 *   - comorbidities, allergies, external_medications, scope_conditions and volume_status.exam_findings are arrays;
 *   - a current_regimen / recorded entry names its drug ("med": "Lisinopril") and gives the dose as {strength, unit};
 *     Step 0 (inputContract.validateEngineInput) looks the drug and dose up in the formulary, as it always has;
 *   - a field that is not entered is left out (a JSON null is read the same way).
 *
 * decodeHeartFailurePathInput() turns a JSON string, or the object JSON.parse would produce, back into the three
 * values the engine has always taken, and reports every problem it finds as an "INPUT ERROR: ..." line. It never throws.
 * The range and consistency checks of the patient itself stay in inputContract.ts and gates.ts (one place each).
 *
 * encodeHeartFailurePathInput() is the inverse, used to write input files and by the tests.
 */
import type { Patient, RegimenMed } from '../../types';

export const ENVELOPE_KEY = 'HeartFailurePath';
const FIELDS = ['patient', 'availableMeds', 'prices'] as const;

/** Patient fields that are a Set in memory and an array in JSON; `required` ones must be present (the same rule as validateEngineInput). */
const SET_FIELDS: { path: string[]; required: boolean }[] = [
    { path: ['comorbidities'], required: true },
    { path: ['allergies'], required: true },
    { path: ['external_medications'], required: false },
    { path: ['scope_conditions'], required: false },
    { path: ['volume_status', 'exam_findings'], required: true },
];

export interface RegimenMedJson { med: string | { name: string }; dose: { strength: number | string; unit: string }; selected_frequency: string; exposure?: Record<string, unknown> }
export type PatientJson = Omit<Patient, 'comorbidities' | 'allergies' | 'external_medications' | 'scope_conditions' | 'volume_status' | 'current_regimen' | 'recorded_medication_exposures'> & {
    comorbidities: string[]; allergies: string[]; external_medications?: string[]; scope_conditions?: string[];
    volume_status: { dry_weight_kg: number; current_weight_kg: number; exam_findings: string[] };
    current_regimen: RegimenMedJson[];
};
export interface HeartFailurePathInput { HeartFailurePath: { patient: PatientJson; availableMeds: string[]; prices: Record<string, number> } }

export interface DecodedInput { patient: Patient; availableMeds: Set<string>; prices: Record<string, number> }
export type DecodeResult = { ok: true; value: DecodedInput } | { ok: false; errors: string[] };

const isPlainObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v) && !(v instanceof Set) && !(v instanceof Map);
const describe = (v: unknown): string => v === undefined ? 'nothing' : v === null ? 'null' : Array.isArray(v) ? 'an array' : v instanceof Set ? 'a set' : typeof v === 'object' ? 'an object' : `a ${typeof v}`;
const err = (message: string) => `INPUT ERROR: ${message}`;

/** "line L, column C" of a character offset in the text. */
function lineAndColumn(text: string, position: number): string {
    const before = text.slice(0, Math.max(0, Math.min(position, text.length)));
    const line = before.split('\n').length;
    return `line ${line}, column ${position - (before.lastIndexOf('\n') + 1) + 1}`;
}

/**
 * The offset of the first character that is not valid JSON (text.length when the text ends too soon), or -1 when the text is valid.
 * JSON.parse names the problem but not always the place (the message format differs between Node versions), so the place is found here.
 */
export function firstJsonSyntaxError(text: string): number {
    let i = 0;
    const n = text.length;
    class Stop extends Error { constructor(readonly at: number) { super('stop'); } }
    const fail = (at = i): never => { throw new Stop(at); };
    const ws = () => { while (i < n && (text[i] === ' ' || text[i] === '\t' || text[i] === '\n' || text[i] === '\r')) i++; };
    const literal = (word: string) => { for (const ch of word) { if (text[i] !== ch) fail(); i++; } };
    const string = () => {
        i++;   // opening quote
        while (i < n) {
            const c = text[i];
            if (c === '"') { i++; return; }
            if (c < ' ') fail();
            if (c === '\\') {
                i++;
                if (text[i] === 'u') { for (let k = 1; k <= 4; k++) if (!/[0-9a-fA-F]/.test(text[i + k] ?? '')) fail(i + k); i += 5; }
                else if ('"\\/bfnrt'.includes(text[i] ?? '\0')) i++;
                else fail();
            } else i++;
        }
        fail(n);
    };
    const number = () => {
        const m = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(text.slice(i));
        if (!m) { if (text[i] === '-') i++; fail(); }
        i += m![0].length;
    };
    const value = (): void => {
        ws();
        const c = text[i];
        if (c === '{') {
            i++; ws();
            if (text[i] === '}') { i++; return; }
            for (;;) {
                ws(); if (text[i] !== '"') fail(); string(); ws();
                if (text[i] !== ':') fail(); i++; value(); ws();
                if (text[i] === ',') { i++; continue; }
                if (text[i] === '}') { i++; return; }
                fail();
            }
        } else if (c === '[') {
            i++; ws();
            if (text[i] === ']') { i++; return; }
            for (;;) {
                value(); ws();
                if (text[i] === ',') { i++; continue; }
                if (text[i] === ']') { i++; return; }
                fail();
            }
        } else if (c === '"') string();
        else if (c === 't') literal('true');
        else if (c === 'f') literal('false');
        else if (c === 'n') literal('null');
        else if (c === '-' || (c >= '0' && c <= '9')) number();
        else fail();
    };
    try { value(); ws(); if (i < n) fail(); return -1; }
    catch (e) { if (e instanceof Stop) return Math.min(e.at, n); throw e; }
}

/** JSON.parse with a message a person can act on: what is wrong and where. */
function parseJson(text: string): { ok: true; value: unknown } | { ok: false; error: string } {
    const body = text.charCodeAt(0) === 0xFEFF ? text.slice(1) : text;   // a byte-order mark is not part of the JSON text
    if (body.trim() === '') return { ok: false, error: err('The input is empty. Supply a JSON document with a "HeartFailurePath" field.') };
    try {
        return { ok: true, value: JSON.parse(body) };
    } catch (e) {
        const reason = (e instanceof Error ? e.message : String(e)).replace(/\s+/g, ' ');
        const at = firstJsonSyntaxError(body);
        const found = at >= 0 && at < body.length ? ` near ${JSON.stringify(body.slice(at, at + 12))}` : at >= 0 ? ' (the text ends too soon)' : '';
        const where = at >= 0 ? ` at ${lineAndColumn(body, at)}${found}` : '';
        return { ok: false, error: err(`The input is not valid JSON${where}. Parser message: ${reason}`) };
    }
}

/** JSON has no "not entered": a null is read as a field that was left out. Applies to object fields only; an array keeps its entries. */
function withoutNulls(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(withoutNulls);
    if (!isPlainObject(value)) return value;
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) if (v !== null) out[k] = withoutNulls(v);
    return out;
}

/** An array of text entries (or a Set of them, for a caller that already holds one) as a Set; reports what is wrong otherwise. */
function toTextSet(value: unknown, name: string, errors: string[]): Set<string> | undefined {
    const items = value instanceof Set ? [...value] : value;
    if (!Array.isArray(items)) { errors.push(err(`${name} must be a JSON array of text entries (found ${describe(value)}).`)); return undefined; }
    const bad = items.findIndex(v => typeof v !== 'string');
    if (bad >= 0) { errors.push(err(`${name} entry ${bad + 1} must be text (found ${describe(items[bad])}).`)); return undefined; }
    return new Set(items as string[]);
}

/** A regimen entry as the engine expects it: the drug as an object with a name (Step 0 replaces it with the formulary entry). */
function decodeRegimenEntry(entry: unknown, label: string, errors: string[]): RegimenMed | undefined {
    if (!isPlainObject(entry)) { errors.push(err(`${label} must be a JSON object with "med", "dose" and "selected_frequency" (found ${describe(entry)}).`)); return undefined; }
    const name = typeof entry.med === 'string' ? entry.med : isPlainObject(entry.med) && typeof entry.med.name === 'string' ? entry.med.name : undefined;
    if (name === undefined) { errors.push(err(`${label}: "med" must be the drug name as text.`)); return undefined; }
    if (!isPlainObject(entry.dose)) { errors.push(err(`${label} (${name}): "dose" must be an object with "strength" and "unit".`)); return undefined; }
    return { ...entry, med: { name }, dose: entry.dose } as unknown as RegimenMed;
}

/** The patient with its arrays turned back into Sets and its medication entries into the shape Step 0 validates. */
function decodePatient(raw: unknown, errors: string[]): Patient | undefined {
    if (!isPlainObject(raw)) { errors.push(err(`"patient" must be a JSON object (found ${describe(raw)}).`)); return undefined; }
    const before = errors.length;
    const patient = withoutNulls(raw) as Record<string, any>;
    for (const { path, required } of SET_FIELDS) {
        const name = path.join('.');
        let holder: Record<string, any> | undefined = patient;
        for (const key of path.slice(0, -1)) holder = isPlainObject(holder?.[key]) ? holder[key] : undefined;
        const last = path[path.length - 1];
        if (!holder) { if (required) errors.push(err(`${path[0]} is required (an object with ${last}).`)); continue; }
        if (holder[last] === undefined) { if (required) errors.push(err(`${name} is required: a JSON array of text entries (use [] for none).`)); continue; }
        holder[last] = toTextSet(holder[last], name, errors);
    }
    // recorded_medication_exposures is engine-owned (Step 0 rebuilds it), so a file that carries one is not read for it
    if (patient.current_regimen === undefined) errors.push(err('current_regimen is required: a JSON array of the current medications (use [] for none).'));
    else if (!Array.isArray(patient.current_regimen)) errors.push(err(`current_regimen must be a JSON array (found ${describe(patient.current_regimen)}).`));
    else patient.current_regimen = patient.current_regimen.map((e: unknown, i: number) => decodeRegimenEntry(e, `current_regimen entry ${i + 1}`, errors));
    return errors.length > before ? undefined : patient as unknown as Patient;
}

function decodeAvailableMeds(raw: unknown, errors: string[]): Set<string> | undefined {
    if (raw instanceof Set || Array.isArray(raw)) return toTextSet(raw, 'availableMeds', errors);
    errors.push(err(`"availableMeds" must be a JSON array of drug names (found ${describe(raw)}).`));
    return undefined;
}

function decodePrices(raw: unknown, errors: string[]): Record<string, number> | undefined {
    if (!isPlainObject(raw)) { errors.push(err(`"prices" must be a JSON object of drug name to monthly cost, or {} when prices are unavailable (found ${describe(raw)}).`)); return undefined; }
    const bad = Object.entries(raw).filter(([, v]) => typeof v !== 'number' || !Number.isFinite(v) || v < 0);
    if (bad.length) { errors.push(err(`"prices" entries must be non-negative numbers; check ${bad.slice(0, 3).map(([k]) => `"${k}"`).join(', ')}${bad.length > 3 ? ` and ${bad.length - 3} more` : ''}.`)); return undefined; }
    return { ...(raw as Record<string, number>) };
}

/**
 * Decode the engine input: a JSON string, or the parsed object. Every problem found is reported, not just the first.
 * The caller's value is never modified.
 */
export function decodeHeartFailurePathInput(input: unknown): DecodeResult {
    let doc: unknown = input;
    if (typeof input === 'string') {
        const parsed = parseJson(input);
        if (!parsed.ok) return { ok: false, errors: [parsed.error] };
        doc = parsed.value;
    }
    if (!isPlainObject(doc)) return { ok: false, errors: [err(`The input must be a JSON object with a "${ENVELOPE_KEY}" field (found ${describe(doc)}).`)] };
    const envelope = doc[ENVELOPE_KEY];
    if (envelope === undefined) {
        const near = Object.keys(doc).find(k => k.toLowerCase() === ENVELOPE_KEY.toLowerCase());
        return { ok: false, errors: [err(near ? `The top-level field is "${near}"; it must be spelled "${ENVELOPE_KEY}".` : `The input has no "${ENVELOPE_KEY}" field. Wrap the data as {"${ENVELOPE_KEY}": {"patient": {...}, "availableMeds": [...], "prices": {...}}}.`)] };
    }
    if (!isPlainObject(envelope)) return { ok: false, errors: [err(`"${ENVELOPE_KEY}" must be a JSON object with "patient", "availableMeds" and "prices" (found ${describe(envelope)}).`)] };
    const errors: string[] = [];
    const unknown = Object.keys(envelope).filter(k => !(FIELDS as readonly string[]).includes(k));
    if (unknown.length) errors.push(err(`Unrecognized field${unknown.length > 1 ? 's' : ''} in "${ENVELOPE_KEY}": ${unknown.map(k => `"${k}"`).join(', ')}. Expected only ${FIELDS.map(f => `"${f}"`).join(', ')}.`));
    for (const f of FIELDS) if (envelope[f] === undefined || envelope[f] === null) errors.push(err(`"${ENVELOPE_KEY}.${f}" is missing.`));
    const patient = envelope.patient == null ? undefined : decodePatient(envelope.patient, errors);
    const availableMeds = envelope.availableMeds == null ? undefined : decodeAvailableMeds(envelope.availableMeds, errors);
    const prices = envelope.prices == null ? undefined : decodePrices(envelope.prices, errors);
    if (errors.length || !patient || !availableMeds || !prices) return { ok: false, errors: errors.length ? errors : [err('The input could not be read.')] };
    return { ok: true, value: { patient, availableMeds, prices } };
}

/** The JSON-safe form of the three engine arguments (arrays for Sets, drug names for drugs). Sets are written sorted so the file does not depend on entry order. */
export function encodeHeartFailurePathInput(patient: Patient, availableMeds: Iterable<string>, prices: Record<string, number>): HeartFailurePathInput {
    const sorted = (s: Iterable<string> | undefined) => s === undefined ? undefined : [...s].sort();
    const entry = (r: RegimenMed): RegimenMedJson => ({ med: r.med.name, dose: { strength: r.dose.strength, unit: r.dose.unit }, selected_frequency: r.selected_frequency, ...(r.exposure ? { exposure: { ...r.exposure } } : {}) });
    // engine-owned fields (the reconciled exposure record and the incomplete-list flag) are never part of an input file
    const { recorded_medication_exposures: _record, medication_list_incomplete: _flag, comorbidities, allergies, external_medications, scope_conditions, volume_status, current_regimen, ...rest } = patient;
    const json: PatientJson = {
        ...rest,
        comorbidities: sorted(comorbidities)!, allergies: sorted(allergies)!,
        ...(external_medications !== undefined ? { external_medications: sorted(external_medications) } : {}),
        ...(scope_conditions !== undefined ? { scope_conditions: sorted(scope_conditions) } : {}),
        volume_status: { ...volume_status, exam_findings: sorted(volume_status.exam_findings)! },
        current_regimen: current_regimen.map(entry),
    };
    return { HeartFailurePath: { patient: json, availableMeds: sorted(availableMeds)!, prices: { ...prices } } };
}
