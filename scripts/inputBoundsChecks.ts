/**
 * Checks that the form and the engine apply the SAME entry rules (services/engine/inputBounds.ts) and the SAME derived values (inputContract.withDerivedFields).
 * Run by `npm run verify` (through verifyScenarios.ts); `npx tsx scripts/inputBoundsChecks.ts` runs it alone.
 */
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { SCENARIOS } from '../data/scenarios';
import { MEDICATION_FORMULARY } from '../constants';
import { generateAndScoreModifications, clonePatient } from '../services/simulationService';
import { validateEngineInput, withDerivedFields, withDerivedEgfrBmi } from '../services/engine/inputContract';
import { INPUT_BOUNDS, BOUNDED_FIELDS, rangeMessage, rangeErrors, boundedValue, type BoundedField } from '../services/engine/inputBounds';
import { validatePhysiologicBounds } from '../services/engine/gates';
import { validatePatientForm } from '../components/patient-form/formValidation';
import { withFormDerivations, blankPatient } from '../components/patient-form/patientDraft';
import { derivedFields } from '../services/clinicalPredicates';
import { POTASSIUM_ABOVE_8_ACTION } from '../services/engine/thresholds';
import type { Patient } from '../types';

const names = new Set(MEDICATION_FORMULARY.map(m => m.name));
const prices = Object.fromEntries([...names].map(n => [n, 10]));
const run = (p: Patient) => generateAndScoreModifications(p, names, prices);
const base = (): Patient => withFormDerivations(clonePatient(SCENARIOS.find(s => s.patient.current_regimen.length > 0 && s.patient.lvef > 0 && s.patient.lvef < 40 && s.patient.age > 30)!.patient));
const set = (p: Patient, f: BoundedField, v: number | undefined): Patient => {
    if (f === 'sbp') p.dbp = 40; else if (f === 'dbp') p.sbp = 250; // keep the pressure order valid so only the limit under test can fail
    if (f === 'dry_weight_kg' || f === 'current_weight_kg') p.volume_status[f] = v as number; else (p as unknown as Record<string, unknown>)[f] = v;
    return p;
};
const inputErrors = (p: Patient) => validateEngineInput(p, 'review').errors;
const engineOutput = (p: Patient) => { const o = run(p); return { alerts: o.clinicalAlerts, options: o.scoredRegimens.length }; };
const nextDown = (v: number) => (Number.isInteger(v) ? v - 1 : Math.round((v - 0.1) * 10) / 10);
const nextUp = (v: number) => (Number.isInteger(v) ? v + 1 : Math.round((v + 0.1) * 10) / 10);

export function runInputBoundsChecks(): { passed: number; failed: number } {
    let passed = 0, failed = 0;
    const check = (name: string, f: () => void) => {
        try { f(); passed++; console.log(`[PASS] Input bounds: ${name}`); } catch (e) { failed++; console.error(`[FAIL] Input bounds: ${name}: ${e}`); }
    };

    check('the base patient passes both the form and step 0 with no error', () => {
        const p = base();
        assert.deepEqual(validatePatientForm(p), {});
        assert.deepEqual(inputErrors(p), []);
    });

    check('every bounded field is a real patient field and a limit pair makes sense', () => {
        const p = blankPatient();
        for (const f of BOUNDED_FIELDS) {
            const b = INPUT_BOUNDS[f]; assert.ok(b.min < b.max, f);
            const known = f === 'dry_weight_kg' || f === 'current_weight_kg' ? f in p.volume_status : f in p;
            assert.ok(known, `${f} is not a field of the blank patient`);
        }
    });

    for (const f of BOUNDED_FIELDS) {
        const b = INPUT_BOUNDS[f];
        const stage1: string | undefined = (b as { stage1?: string }).stage1;
        check(`${f}: the form and step 0 accept blank (undefined, 0, NaN) and the limits themselves, and agree on the message outside them`, () => {
            for (const v of [undefined, 0, NaN, b.min, b.max, (b.min + b.max) / 2]) {
                const p = set(base(), f, v as number | undefined);
                assert.equal(validatePatientForm(p)[f], undefined, `form flagged ${f}=${v}`);
                assert.ok(!inputErrors(p).some(e => e.includes(rangeMessage(f))), `step 0 flagged ${f}=${v}`);
            }
            for (const [v, side] of [[nextDown(b.min), 'below'], [nextUp(b.max), 'above']] as const) {
                if (v === 0) continue; // 0 is "not entered" (nt-pro-bnp, daily steps, KCCQ and the budget have a lower limit of 0)
                if (v < 0) { assert.equal(validatePatientForm(set(base(), f, v))[f], rangeMessage(f, 'below')); continue; } // a negative value: the form says so; the engine reads it through its own non-negative and blank rules
                const p = set(base(), f, v);
                const form = validatePatientForm(p)[f];
                assert.ok(form, `form accepted ${f}=${v}`);
                if (!(f === 'potassium' && side === 'above')) assert.equal(form, rangeMessage(f, side)); else assert.ok(form.includes(POTASSIUM_ABOVE_8_ACTION));
                const reportedByStage1 = stage1 === 'both' || (stage1 === 'above' && side === 'above');
                if (reportedByStage1) {
                    // Step 0 leaves this side to the engine's implausible-value alert, which stops the review with its own wording.
                    assert.ok(!inputErrors(p).some(e => e.includes(rangeMessage(f))), `step 0 reported ${f}=${v} that stage 1 reports`);
                    const out = engineOutput(p);
                    assert.ok(out.alerts.some(a => a.startsWith('IMPLAUSIBLE VALUE')), `no implausible-value alert for ${f}=${v}`);
                    assert.equal(out.options, 0);
                } else {
                    assert.ok(inputErrors(p).includes(`INPUT ERROR: ${rangeMessage(f, side)}`), `step 0 accepted ${f}=${v}: ${inputErrors(p).join(' | ')}`);
                    const out = engineOutput(p);
                    assert.equal(out.options, 0, `an out-of-range ${f} still produced options`);
                    assert.ok(out.alerts.some(a => a.includes(rangeMessage(f, side))), `the run did not say ${f} is out of range`);
                }
            }
        });
    }

    check('the engine\'s implausible-value alert reads its limits from the table (the limit itself passes, one step beyond is flagged)', () => {
        for (const f of ['lvef', 'sbp', 'dbp', 'pulse', 'creatinine', 'oxygen_saturation', 'potassium'] as const) {
            const b = INPUT_BOUNDS[f];
            const atLimit = set(base(), f, b.max), beyond = set(base(), f, nextUp(b.max));
            assert.equal(validatePhysiologicBounds(atLimit).length, 0, `${f}=${b.max} flagged`);
            assert.ok(validatePhysiologicBounds(beyond).length > 0, `${f}=${nextUp(b.max)} not flagged`);
        }
        for (const f of ['pulse', 'potassium'] as const) {
            const b = INPUT_BOUNDS[f];
            assert.equal(validatePhysiologicBounds(set(base(), f, b.min)).length, 0, `${f}=${b.min} flagged`);
            assert.ok(validatePhysiologicBounds(set(base(), f, nextDown(b.min))).length > 0, `${f} below its limit not flagged`);
        }
    });

    check('negative entries are an error in the form; in the engine the established blank rules read them (never silently accepted as a value)', () => {
        const p = set(base(), 'age', -5);
        assert.equal(validatePatientForm(p).age, rangeMessage('age', 'below'));
        assert.ok(inputErrors(p).length > 0);
    });

    check('systolic not above diastolic is an error in the form and stops the engine', () => {
        const p = base(); p.sbp = 70; p.dbp = 80;
        const f = validatePatientForm(p); assert.ok(f.sbp && f.dbp);
        const out = engineOutput(p); assert.equal(out.options, 0); assert.ok(out.alerts.some(a => /Systolic BP must/.test(a)));
    });

    check('rangeErrors scope "engine" is a subset of scope "form"', () => {
        for (const f of BOUNDED_FIELDS) for (const v of [-1, nextDown(INPUT_BOUNDS[f].min), nextUp(INPUT_BOUNDS[f].max)]) {
            const p = set(base(), f, v);
            const form = new Set(rangeErrors(p, 'form').map(e => e.field));
            for (const e of rangeErrors(p, 'engine')) assert.ok(form.has(e.field), `${f}=${v}`);
            assert.equal(boundedValue(p, f), v);
        }
    });

    // ---- derived fields: one implementation, the same result wherever it is applied ----
    check('eGFR and BMI left blank are derived by the engine exactly as the form derives them', () => {
        const withValues = base();
        const blank = clonePatient(withValues); blank.egfr = 0; blank.bmi = 0;
        const d = derivedFields(withValues as never);
        const filled = withDerivedFields(blank);
        assert.equal(filled.egfr, d.egfr); assert.equal(filled.bmi, d.bmi);
        assert.deepEqual(withDerivedFields(blank), withFormDerivations(blank));
    });

    check('the engine gives the same output for a patient with blank eGFR/BMI as for the same patient with them filled in', () => {
        for (const sc of SCENARIOS.slice(0, 60)) {
            const full = withFormDerivations(clonePatient(sc.patient)), blank = clonePatient(full); blank.egfr = 0; blank.bmi = 0;
            assert.equal(JSON.stringify(run(blank), (_k, v) => (v instanceof Set ? [...v] : v)), JSON.stringify(run(full), (_k, v) => (v instanceof Set ? [...v] : v)), sc.title);
        }
    });

    check('a supplied eGFR or BMI is kept by the engine; the form path always replaces it', () => {
        const p = base(); p.egfr = 33; p.bmi = 21.5;
        const kept = withDerivedFields(p);
        assert.equal(kept.egfr, 33); assert.equal(kept.bmi, 21.5);
        const replaced = withDerivedFields(p, { overwrite: true }), d = derivedFields(p as never);
        assert.equal(replaced.egfr, d.egfr); assert.equal(replaced.bmi, d.bmi);
    });

    check('rhythm AFib records the atrial fibrillation history in the engine path and the form path; it is idempotent and leaves the input untouched', () => {
        const p = base(); p.rhythm = 'AFib'; p.comorbidities = new Set([...p.comorbidities].filter(c => c !== 'Atrial Fibrillation'));
        const before = [...p.comorbidities];
        const q = withDerivedFields(p);
        assert.ok(q.comorbidities.has('Atrial Fibrillation')); assert.deepEqual([...p.comorbidities], before);
        assert.equal(withDerivedFields(q), q);
        assert.deepEqual(withFormDerivations(p).comorbidities, q.comorbidities);
        const sinus = base(); sinus.rhythm = 'Sinus'; assert.equal(withDerivedFields(sinus).comorbidities.has('Atrial Fibrillation'), sinus.comorbidities.has('Atrial Fibrillation'));
    });

    check('derivation is idempotent', () => {
        for (const sc of SCENARIOS.slice(0, 40)) {
            const once = withDerivedFields(clonePatient(sc.patient)), twice = withDerivedFields(once);
            assert.equal(twice, once, sc.title);
        }
    });

    check('derivation never throws or returns NaN for malformed or blank input', () => {
        for (const bad of [null, undefined, {}, { creatinine: 'x', age: 50, sex: 'Male', volume_status: {} }, blankPatient()] as unknown[]) {
            const r = withDerivedEgfrBmi(bad as Patient, true) as Patient | undefined | null;
            if (r && typeof r === 'object') { for (const k of ['egfr', 'bmi'] as const) if (k in r) assert.ok(!Number.isNaN((r as Patient)[k]), k); }
        }
        assert.doesNotThrow(() => withDerivedFields({} as Patient));
        assert.doesNotThrow(() => run({} as Patient));
    });

    return { passed, failed };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const result = runInputBoundsChecks(); console.log(result); process.exitCode = result.failed ? 1 : 0;
}
