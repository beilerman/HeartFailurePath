/**
 * Checks the Perindopril formulary entry (constants.ts, rule HF-RAAS-015 in docs/evidence-matrix.md): the 2 mg start for every patient, the 8 mg target, the
 * 4 mg low-dose ceiling for the sacubitril/valsartan start, the cash price by strength, the 8 mg/day cap below eGFR 80, the exclusion below eGFR 30 with its
 * stated reason, and the age-over-70 note. The five scenarios are in data/scenarios.ts ("Perindopril ...").
 * Run by `npm run verify` (through verifyScenarios.ts); `npx tsx scripts/perindoprilChecks.ts` runs it alone.
 */
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { SCENARIOS } from '../data/scenarios';
import { MEDICATION_FORMULARY } from '../constants';
import { generateAndScoreModifications, clonePatient } from '../services/simulationService';
import { DRUG_PRICES } from '../services/pricingService';
import { raasNaiveOrLowDose } from '../services/engine/raasStart';
import type { Patient, RegimenMed, SimulationOutput } from '../types';

const NAME = 'Perindopril';
const names = new Set(MEDICATION_FORMULARY.map(m => m.name));
const prices: Record<string, number> = Object.fromEntries([...names].map(n => [n, 10]));
const med = () => MEDICATION_FORMULARY.find(m => m.name === NAME)!;
const scenario = (title: string) => {
    const s = SCENARIOS.find(x => x.title === title);
    assert.ok(s, `scenario "${title}" exists`);
    return s!.patient;
};
const run = (p: Patient): SimulationOutput => generateAndScoreModifications(clonePatient(p), names, prices);
const takes = (r: { regimen: RegimenMed[] }) => r.regimen.filter(x => x.med.name === NAME);
const changes = (r: { modification_set?: { modifications: any[] } }) => r.modification_set?.modifications ?? [];

export function runPerindoprilChecks(): { passed: number; failed: number } {
    let passed = 0, failed = 0;
    const check = (name: string, f: () => void) => {
        try { f(); passed++; console.log(`[PASS] Perindopril: ${name}`); } catch (e) { failed++; console.error(`[FAIL] Perindopril: ${name}: ${e}`); }
    };

    check('the entry is an ACE inhibitor with strengths 2, 4, 8 and 16 mg once daily, target flagged from 8 mg up', () => {
        const m = med();
        assert.equal(m.drug_class, 'ACEi');
        assert.deepEqual(m.available_doses.map(d => Number(d.strength)), [2, 4, 8, 16]);
        assert.ok(m.available_doses.every(d => d.frequency_options.length === 1 && d.frequency_options[0] === 'qd'), 'once daily only');
        assert.deepEqual(m.available_doses.filter(d => d.is_target_dose).map(d => Number(d.strength)), [8, 16]); // 8 mg is the target; 16 mg is flagged too because a dose above target counts as at target
    });

    check('a new start is 2 mg whatever the age and kidney function (also with kidney function not entered)', () => {
        const base = scenario('Perindopril 8 mg eGFR 95 Counts As Target');
        for (const over of [{ age: 60, egfr: 95 }, { age: 75, egfr: 95 }, { age: 62, egfr: 55 }, { age: 62, egfr: 0, creatinine: 0 }, { age: 0, egfr: 70 }]) {
            assert.equal(med().start_dose_for!({ ...base, ...over } as Patient), 2, JSON.stringify(over));
        }
    });

    check('the low-dose ceiling for the sacubitril/valsartan start is 4 mg a day (2 and 4 mg low, 8 and 16 mg not)', () => {
        assert.equal(med().facts?.low_dose_max_daily_mg, 4);
        const base = scenario('Perindopril 8 mg eGFR 95 Counts As Target');
        const on = (strength: number): Patient => ({ ...base, current_regimen: [{ med: med(), dose: med().available_doses.find(d => Number(d.strength) === strength)!, selected_frequency: 'qd' } as RegimenMed] });
        assert.equal(raasNaiveOrLowDose(on(2)), true);
        assert.equal(raasNaiveOrLowDose(on(4)), true);
        assert.equal(raasNaiveOrLowDose(on(8)), false);
        assert.equal(raasNaiveOrLowDose(on(16)), false);
    });

    check('cash prices are declared for every strength and the price entry has the supplied copays', () => {
        const byDose = med().facts?.cash_price_by_dose as unknown as Record<string, number> | undefined;
        assert.deepEqual(byDose, { '2': 31.54, '4': 25.19, '8': 26.75, '16': 42.95 });
        for (const d of med().available_doses) assert.ok((byDose as Record<string, number>)[String(d.strength)] > 0, `price for ${d.strength} mg`);
        const entry = DRUG_PRICES[NAME];
        assert.ok(entry, 'DRUG_PRICES entry');
        assert.equal(entry.cash, 26.75);
        assert.equal(entry.commercial_copay, 1);
        assert.equal(entry.medicare_copay, 1);
        assert.equal(entry.generic_available, true);
    });

    check('the label contraindications are on the entry: angioedema, aliskiren with diabetes, pregnancy, and eGFR below 30', () => {
        const reasons = (med().contraindication_checks ?? []).map(c => c.reason).join(' | ');
        for (const part of [/angioedema/i, /aliskiren/i, /pregnan|fetal/i, /Creatinine clearance below 30/]) assert.ok(part.test(reasons), `${part} in ${reasons}`);
    });

    check('the allergy box reads the brand names (Aceon, Coversyl)', () => {
        for (const alias of ['aceon', 'coversyl']) {
            const p = { ...scenario('Perindopril 8 mg eGFR 95 Counts As Target'), current_regimen: [] as RegimenMed[], allergies: new Set([alias]) } as Patient;
            const out = run(p);
            assert.ok(out.scoredRegimens.every(r => takes(r).length === 0), `${alias}: Perindopril shown despite the allergy`);
        }
    });

    check('scenario: perindopril 8 mg at eGFR 95 is at target and no option raises it to 16 mg', () => {
        const out = run(scenario('Perindopril 8 mg eGFR 95 Counts As Target'));
        assert.ok(out.scoredRegimens.length > 0, 'an option is shown');
        for (const r of out.scoredRegimens) {
            const up = changes(r).filter(m => m.action === 'titrate_up' && m.target?.med.name === NAME);
            assert.equal(up.length, 0, up.map((m: any) => m.summary).join(' | '));
        }
    });

    check('scenario: at eGFR 25 perindopril is excluded and the reason is stated', () => {
        const out = run(scenario('Perindopril eGFR 25 Excluded With Reason'));
        const ex = out.excludedMedications.find(e => e.name === NAME);
        assert.ok(ex, 'Perindopril is in the excluded list');
        assert.ok((ex!.why ?? []).some(w => /Creatinine clearance below 30/.test(w)) || /Creatinine clearance below 30/.test(`${ex!.reason} ${ex!.reason_detail ?? ''}`), JSON.stringify(ex));
        assert.ok(out.scoredRegimens.every(r => takes(r).length === 0), 'no option contains Perindopril');
    });

    check('scenario: perindopril 16 mg at eGFR 70 is reduced to the 8 mg/day cap and never kept above it', () => {
        const out = run(scenario('Perindopril 16 mg eGFR 70 Reduced To 8 mg Renal Cap'));
        assert.ok(out.scoredRegimens.length > 0, 'an option is shown');
        for (const r of out.scoredRegimens) for (const x of takes(r)) assert.ok(Number(x.dose.strength) <= 8, `an option keeps perindopril ${x.dose.strength} mg`);
        const reductions = out.scoredRegimens.flatMap(r => changes(r).filter(m => m.action === 'titrate_down' && m.source?.med.name === NAME));
        assert.ok(reductions.length > 0, 'a reduction is offered');
        assert.ok(reductions.every((m: any) => /renal maximum|above the maximum/.test(m.summary)), reductions.map((m: any) => m.summary).join(' | '));
    });

    check('scenario: the over-70 note appears at age 72 and not at age 60; the kidney-below-80 note is absent at eGFR 95', () => {
        const old = run(scenario('Perindopril Age 72 Shows The Over-70 Note'));
        const young = run(scenario('Perindopril Age 60 Has No Over-70 Note'));
        const withDrug = (o: SimulationOutput) => o.scoredRegimens.filter(r => takes(r).length > 0);
        assert.ok(withDrug(old).length > 0 && withDrug(young).length > 0, 'an option keeps perindopril');
        assert.ok(withDrug(old).every(r => r.warnings.some(w => /concentrations are about twice those of younger/.test(w))), 'age 72: note missing');
        assert.ok(withDrug(young).every(r => !r.warnings.some(w => /concentrations are about twice those of younger/.test(w))), 'age 60: note shown');
        assert.ok([...withDrug(old), ...withDrug(young)].every(r => !r.warnings.some(w => /below 80 mL\/min/.test(w))), 'kidney note shown at eGFR 95');
    });

    return { passed, failed };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const result = runPerindoprilChecks(); console.log(result); process.exitCode = result.failed ? 1 : 0;
}
