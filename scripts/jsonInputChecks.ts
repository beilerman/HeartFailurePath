/**
 * Checks the JSON input form of generateAndScoreModifications() (services/engine/jsonInput.ts):
 * the same engine output as the three-argument form, and a clear INPUT ERROR (never an exception, never an option) for a document
 * that is not valid JSON or does not have the {"HeartFailurePath": {patient, availableMeds, prices}} shape.
 * Run by `npm run verify` (through verifyScenarios.ts); `npx tsx scripts/jsonInputChecks.ts` runs it alone.
 */
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { SCENARIOS } from '../data/scenarios';
import { MEDICATION_FORMULARY } from '../constants';
import { generateAndScoreModifications, clonePatient } from '../services/simulationService';
import { decodeHeartFailurePathInput, encodeHeartFailurePathInput, firstJsonSyntaxError, type HeartFailurePathInput } from '../services/engine/jsonInput';
import { normalize } from './goldenMaster';
import type { Patient, SimulationOutput } from '../types';

const names = new Set(MEDICATION_FORMULARY.map(m => m.name));
const prices: Record<string, number> = Object.fromEntries([...names].map((n, i) => [n, 5 + (i % 7) * 11]));
const legacy = (p: Patient) => generateAndScoreModifications(p, names, prices);
const sameOutput = (a: SimulationOutput, b: SimulationOutput) => JSON.stringify(normalize(a)) === JSON.stringify(normalize(b));
const jsonSafe = (p: Patient) => !JSON.stringify(p, (_k, v) => (typeof v === 'number' && !Number.isFinite(v) ? '__bad__' : v instanceof Set ? [...v] : v)).includes('__bad__');
const sample = () => SCENARIOS.find(s => s.patient.current_regimen.length >= 2 && s.patient.lvef > 0 && s.patient.lvef < 40 && s.patient.age > 30 && jsonSafe(s.patient))!.patient;
const doc = (p: Patient = sample()) => encodeHeartFailurePathInput(clonePatient(p), names, prices);
/** A deep copy of the document that a check may damage. */
const mutable = (p?: Patient) => JSON.parse(JSON.stringify(doc(p))) as { HeartFailurePath: Record<string, any> };

const here = dirname(fileURLToPath(import.meta.url));
const EXAMPLE = join(here, '..', 'docs', 'batch', 'example-input.json');

export function runJsonInputChecks(): { passed: number; failed: number } {
    let passed = 0, failed = 0;
    const check = (name: string, f: () => void) => {
        try { f(); passed++; console.log(`[PASS] JSON input: ${name}`); } catch (e) { failed++; console.error(`[FAIL] JSON input: ${name}: ${e}`); }
    };
    /** The call must not throw, show no option, and say the given text in an INPUT ERROR line. */
    const rejects = (input: unknown, expected: RegExp, why: string) => {
        let out: SimulationOutput | undefined;
        assert.doesNotThrow(() => { out = generateAndScoreModifications(input as string); }, `${why}: threw`);
        assert.equal(out!.scoredRegimens.length, 0, `${why}: an option was shown`);
        assert.ok(out!.clinicalAlerts.some(a => a.startsWith('INPUT ERROR: ')), `${why}: no INPUT ERROR`);
        assert.ok(out!.clinicalAlerts.some(a => expected.test(a)), `${why}: expected ${expected} in ${JSON.stringify(out!.clinicalAlerts).slice(0, 400)}`);
    };

    // ---- the JSON form gives the engine's answer ---------------------------------------------------------------------------------------------------------------
    check('every JSON-safe scenario: the JSON string, the parsed object and the three-argument call give the same output', () => {
        let compared = 0;
        for (const sc of SCENARIOS) {
            if (!jsonSafe(sc.patient)) continue;
            const expected = legacy(clonePatient(sc.patient));
            const document = doc(sc.patient);
            const text = JSON.stringify(document);
            assert.ok(sameOutput(generateAndScoreModifications(text), expected), `${sc.title}: string form differs`);
            assert.ok(sameOutput(generateAndScoreModifications(document), expected), `${sc.title}: object form differs`);
            compared++;
        }
        assert.ok(compared >= 300, `only ${compared} scenarios compared`);
    });

    check('the same patient with a Set-bearing object (an in-process caller) is read like the arrays', () => {
        const p = sample();
        const withSets = { HeartFailurePath: { patient: { ...doc(p).HeartFailurePath.patient, comorbidities: new Set(p.comorbidities), allergies: new Set(p.allergies) }, availableMeds: names, prices } };
        assert.ok(sameOutput(generateAndScoreModifications(withSets as unknown as HeartFailurePathInput), legacy(clonePatient(p))));
    });

    check('the three-argument form is unchanged (an unusable argument still gives the existing messages)', () => {
        const p = sample();
        const o = generateAndScoreModifications(p, [...names] as unknown as Set<string>, prices);
        assert.ok(o.clinicalAlerts.some(a => /Available medication names must be a set/.test(a)));
        const o2 = generateAndScoreModifications(p, names, [] as unknown as Record<string, number>);
        assert.ok(o2.clinicalAlerts.some(a => /Supply a medication price map/.test(a)));
    });

    check('the caller\'s object is not modified by either form', () => {
        const document = doc();
        const before = JSON.stringify(document);
        generateAndScoreModifications(document);
        assert.equal(JSON.stringify(document), before);
    });

    check('encode then decode keeps every Set, the dose and the exposure record; engine-owned fields are not written', () => {
        const sc = SCENARIOS.find(s => jsonSafe(s.patient) && s.patient.current_regimen.some(r => r.exposure))!;
        const p = clonePatient(sc.patient);
        const text = JSON.stringify(encodeHeartFailurePathInput(p, names, prices));
        assert.ok(!/recorded_medication_exposures|medication_list_incomplete/.test(text));
        const r = decodeHeartFailurePathInput(text);
        assert.ok(r.ok);
        if (!r.ok) return;
        assert.deepEqual([...r.value.patient.comorbidities].sort(), [...p.comorbidities].sort());
        assert.deepEqual([...r.value.patient.volume_status.exam_findings].sort(), [...p.volume_status.exam_findings].sort());
        assert.equal(r.value.patient.current_regimen.length, p.current_regimen.length);
        assert.deepEqual(r.value.patient.current_regimen[0].exposure, p.current_regimen[0].exposure);
        assert.deepEqual([...r.value.availableMeds].sort(), [...names].sort());
        assert.deepEqual(r.value.prices, prices);
    });

    check('a JSON null, and a field left out, both mean "not entered" (the same output)', () => {
        const a = mutable(), b = mutable();
        a.HeartFailurePath.patient.oxygen_saturation = null; a.HeartFailurePath.patient.lvedd = null;
        delete b.HeartFailurePath.patient.oxygen_saturation; delete b.HeartFailurePath.patient.lvedd;
        assert.ok(sameOutput(generateAndScoreModifications(JSON.stringify(a)), generateAndScoreModifications(JSON.stringify(b))));
    });

    check('a drug may be written as "name" or {"name": ...}; a byte-order mark and white space are tolerated', () => {
        const d = mutable(); const first = d.HeartFailurePath.patient.current_regimen[0];
        const expected = generateAndScoreModifications(JSON.stringify(d));
        first.med = { name: first.med };
        assert.ok(sameOutput(generateAndScoreModifications('﻿  \n' + JSON.stringify(d, null, 2) + '\n\n'), expected));
    });

    check('the example input file in docs/batch decodes, runs, and shows options', () => {
        assert.ok(existsSync(EXAMPLE), 'docs/batch/example-input.json is missing');
        const text = readFileSync(EXAMPLE, 'utf8');
        const out = generateAndScoreModifications(text);
        assert.ok(!out.clinicalAlerts.some(a => a.startsWith('INPUT ERROR')), JSON.stringify(out.clinicalAlerts.filter(a => a.startsWith('INPUT ERROR'))));
        assert.ok(out.scoredRegimens.length > 0);
    });

    // ---- JSON syntax -------------------------------------------------------------------------------------------------------------------------------------------
    check('text that is not JSON is refused with the parser\'s reason and the place (never thrown)', () => {
        const good = JSON.stringify(doc());
        for (const [label, text] of [
            ['truncated', good.slice(0, Math.floor(good.length / 2))],
            ['trailing comma', '{"HeartFailurePath": {"patient": {}, },}'],
            ['single quotes', "{'HeartFailurePath': {}}"],
            ['unquoted key', '{HeartFailurePath: {}}'],
            ['a comment', '{"HeartFailurePath": {} /* x */}'],
            ['extra text after the document', good + ' extra'],
            ['not JSON at all', 'patient,age\n61,male'],
            ['NaN written in the file', good.replace(/"sbp":\d+/, '"sbp":NaN')],
        ] as const) rejects(text, /The input is not valid JSON at line \d+, column \d+/, label);
    });

    check('the syntax message locates the error by line and column', () => {
        const o = generateAndScoreModifications('{\n  "HeartFailurePath": {\n    "patient": ,\n  }\n}');
        const alert = o.clinicalAlerts[0];
        assert.ok(/line 3, column 16/.test(alert), alert);   // the "," after "patient":
    });

    check('the syntax scanner agrees with JSON.parse on valid and invalid text, and points at the first fault', () => {
        const valid = ['{}', '[]', '0', '-1.5e+3', '"a\\u00e9\\n"', 'true', 'null', ' { "a" : [ 1 , { "b" : null } ] } ', JSON.stringify(doc())];
        for (const v of valid) assert.equal(firstJsonSyntaxError(v), -1, v.slice(0, 40));
        const invalid: [string, number][] = [['{"a":1,}', 7], ['[1,]', 3], ["{'a':1}", 1], ['{"a" 1}', 5], ['01', 1], ['1.', 1], ['"a', 2], ['"a\nb"', 2], ['tru', 3], ['{"a":1} x', 8], ['[', 1], ['', 0], ['"\\x"', 2], ['NaN', 0]];
        for (const [t, at] of invalid) { assert.throws(() => JSON.parse(t)); assert.equal(firstJsonSyntaxError(t), at, JSON.stringify(t)); }
        let s = 99; const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
        const base = JSON.stringify(doc());
        for (let i = 0; i < 400; i++) {   // the scanner and JSON.parse always give the same verdict
            const at = Math.floor(rnd() * base.length); const t = i % 2 ? base.slice(0, at) : base.slice(0, at) + '}' + base.slice(at + 1);
            let parses = true; try { JSON.parse(t); } catch { parses = false; }
            assert.equal(firstJsonSyntaxError(t) === -1, parses, t.slice(Math.max(0, at - 20), at + 20));
        }
    });

    check('empty, blank and unusable input is refused with a clear message', () => {
        rejects('', /The input is empty/, 'empty string');
        rejects('   \n ', /The input is empty/, 'blank string');
        rejects(undefined, /must be a JSON object with a "HeartFailurePath" field \(found nothing\)/, 'nothing');
        rejects('null', /found null/, 'null');
        rejects('[]', /found an array/, 'array');
        rejects('42', /found a number/, 'number');
        rejects('"text"', /found a string/, 'a JSON string');
        rejects(42, /found a number/, 'a number argument');
    });

    // ---- the shape of the document ---------------------------------------------------------------------------------------------------------------------------
    check('the HeartFailurePath field is required, and a near miss is named', () => {
        rejects('{}', /no "HeartFailurePath" field/, 'empty object');
        rejects(JSON.stringify({ patient: doc().HeartFailurePath.patient }), /no "HeartFailurePath" field/, 'fields not wrapped');
        rejects(JSON.stringify({ heartfailurepath: doc().HeartFailurePath }), /top-level field is "heartfailurepath"; it must be spelled "HeartFailurePath"/, 'wrong case');
        rejects(JSON.stringify({ HeartFailurePath: [] }), /"HeartFailurePath" must be a JSON object.*found an array/, 'array container');
        rejects(JSON.stringify({ HeartFailurePath: null }), /"HeartFailurePath" must be a JSON object.*found null/, 'null container');
    });

    check('patient, availableMeds and prices are each required, and all missing ones are reported together', () => {
        for (const f of ['patient', 'availableMeds', 'prices']) { const d = mutable(); delete d.HeartFailurePath[f]; rejects(JSON.stringify(d), new RegExp(`"HeartFailurePath.${f}" is missing`), `no ${f}`); }
        const d = mutable(); d.HeartFailurePath = {};
        const o = generateAndScoreModifications(JSON.stringify(d));
        assert.equal(o.clinicalAlerts.filter(a => /is missing/.test(a)).length, 3);
    });

    check('an unrecognized field inside HeartFailurePath is refused (a misspelt field cannot be ignored silently)', () => {
        const d = mutable(); d.HeartFailurePath.availableMed = d.HeartFailurePath.availableMeds;
        rejects(JSON.stringify(d), /Unrecognized field in "HeartFailurePath": "availableMed"/, 'typo');
    });

    check('wrong types for patient, availableMeds and prices', () => {
        const d = (f: string, v: unknown) => { const x = mutable(); x.HeartFailurePath[f] = v; return JSON.stringify(x); };
        rejects(d('patient', []), /"patient" must be a JSON object \(found an array\)/, 'patient array');
        rejects(d('patient', 'text'), /"patient" must be a JSON object \(found a string\)/, 'patient string');
        rejects(d('availableMeds', 'Lisinopril'), /"availableMeds" must be a JSON array of drug names \(found a string\)/, 'availableMeds string');
        rejects(d('availableMeds', ['Lisinopril', 5]), /availableMeds entry 2 must be text \(found a number\)/, 'availableMeds number entry');
        rejects(d('availableMeds', { a: 1 }), /"availableMeds" must be a JSON array/, 'availableMeds object');
        rejects(d('prices', []), /"prices" must be a JSON object.*found an array/, 'prices array');
        rejects(d('prices', { Lisinopril: '4' }), /"prices" entries must be non-negative numbers; check "Lisinopril"/, 'price text');
        rejects(d('prices', { Lisinopril: -1 }), /"prices" entries must be non-negative numbers/, 'price negative');
        rejects(d('prices', { Lisinopril: null }), /"prices" entries must be non-negative numbers/, 'price null');
    });

    check('the Set fields must be arrays of text, and the required ones must be present', () => {
        const d = (f: (p: Record<string, any>) => void) => { const x = mutable(); f(x.HeartFailurePath.patient); return JSON.stringify(x); };
        rejects(d(p => { p.comorbidities = 'Gout'; }), /comorbidities must be a JSON array of text entries \(found a string\)/, 'string comorbidities');
        rejects(d(p => { p.allergies = [1]; }), /allergies entry 1 must be text/, 'number allergy');
        rejects(d(p => { p.scope_conditions = {}; }), /scope_conditions must be a JSON array/, 'object scope');
        rejects(d(p => { p.volume_status.exam_findings = 'Edema'; }), /volume_status\.exam_findings must be a JSON array/, 'string findings');
        rejects(d(p => { delete p.comorbidities; }), /comorbidities is required: a JSON array of text entries \(use \[\] for none\)/, 'no comorbidities');
        rejects(d(p => { delete p.allergies; }), /allergies is required/, 'no allergies');
        rejects(d(p => { delete p.volume_status; }), /volume_status is required/, 'no volume_status');
        // optional ones may be left out or empty
        const ok = mutable(); delete ok.HeartFailurePath.patient.external_medications; delete ok.HeartFailurePath.patient.scope_conditions;
        assert.ok(!generateAndScoreModifications(JSON.stringify(ok)).clinicalAlerts.some(a => /must be a JSON array|is required/.test(a)));
    });

    check('current_regimen: required, an array, and each entry names a drug and a dose; every fault is reported', () => {
        const d = (f: (p: Record<string, any>) => void) => { const x = mutable(); f(x.HeartFailurePath.patient); return JSON.stringify(x); };
        rejects(d(p => { delete p.current_regimen; }), /current_regimen is required/, 'no regimen');
        rejects(d(p => { p.current_regimen = 'Lisinopril'; }), /current_regimen must be a JSON array \(found a string\)/, 'string regimen');
        rejects(d(p => { p.current_regimen = [5]; }), /current_regimen entry 1 must be a JSON object/, 'number entry');
        rejects(d(p => { p.current_regimen[0].med = 7; }), /current_regimen entry 1: "med" must be the drug name as text/, 'med number');
        rejects(d(p => { delete p.current_regimen[0].dose; }), /current_regimen entry 1 \(.+\): "dose" must be an object with "strength" and "unit"/, 'no dose');
        const o = generateAndScoreModifications(d(p => { p.current_regimen[0].med = 7; p.current_regimen[1].dose = 'x'; p.allergies = 'x'; }));
        assert.ok(o.clinicalAlerts.filter(a => a.startsWith('INPUT ERROR')).length >= 3, 'all faults are reported together');
    });

    check('what the patient checks of Step 0 already say still applies to a JSON patient (unknown drug, impossible strength, out-of-range value)', () => {
        const d = (f: (p: Record<string, any>) => void) => { const x = mutable(); f(x.HeartFailurePath.patient); return JSON.stringify(x); };
        rejects(d(p => { p.current_regimen[0].med = 'Notadrug'; }), /not a recognized formulary drug/, 'unknown drug');
        rejects(d(p => { p.current_regimen[0].dose.strength = 12345; }), /unsupported strength, unit or dosing frequency/, 'bad strength');
        rejects(d(p => { p.age = 17; }), /Age must be 18–120/, 'age');
        rejects(d(p => { p.bun = 300; }), /BUN must be 2–200/, 'bun');
        rejects(d(p => { p.sbp = '120'; }), /sbp must be numeric or left blank/i, 'text number');
    });

    check('any document, however damaged, returns an output and never throws (500 random corruptions)', () => {
        const good = JSON.stringify(doc());
        let s = 12345;
        const rnd = () => (s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
        const junk = ['', 'null', '[', '}', '"', '{"a":', '1e999', '\u0000', '{"HeartFailurePath":{"patient":{"current_regimen":[[]]}}}'];
        for (let i = 0; i < 500; i++) {
            let text = good;
            const k = Math.floor(rnd() * 3);
            if (k === 0) { const at = Math.floor(rnd() * text.length); text = text.slice(0, at) + junk[Math.floor(rnd() * junk.length)] + text.slice(at + Math.floor(rnd() * 5)); }
            else if (k === 1) text = text.slice(0, Math.floor(rnd() * text.length));
            else { const at = Math.floor(rnd() * text.length); text = text.slice(0, at) + text.charAt(at === 0 ? 1 : at - 1) + text.slice(at); }
            let out: SimulationOutput | undefined;
            assert.doesNotThrow(() => { out = generateAndScoreModifications(text); }, `corruption ${i}: threw on ${text.slice(0, 80)}`);
            assert.ok(out && Array.isArray(out.scoredRegimens) && Array.isArray(out.clinicalAlerts), `corruption ${i}: no output`);
        }
    });

    return { passed, failed };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const result = runJsonInputChecks(); console.log(result); process.exitCode = result.failed ? 1 : 0;
}
