/**
 * The one table of entry limits for numeric patient inputs, read by BOTH the form (components/patient-form/formValidation.ts) and the engine's input contract
 * (inputContract.ts, "step 0"), so the two can never disagree about what a plausible entry is. Change a limit here and both change.
 *
 * Rules the table implements (the same for both callers):
 *   - A value that is not entered is never an error: undefined, null, NaN and 0 all mean "not entered" (the engine's established blank sentinel, valueUnknown).
 *     A missing observation narrows the decision scope; it never blocks a review.
 *   - A negative value, or one outside [min, max], is an error with one shared message ("Age must be 18–120").
 *   - Non-numbers and non-finite numbers are reported by inputContract itself ("must be numeric", "is not finite"), not here.
 *
 * `stage1` marks the fields whose out-of-range values the engine already reports with a dedicated IMPLAUSIBLE VALUE alert and a safe stop (gates.ts
 * PHYSIOLOGIC_CHECKS, which reads its limits from this table). Step 0 leaves those sides to that alert so its emergency wording is kept; the form still checks both sides.
 */
import type { Patient } from '../../types';

export interface InputBound {
    min: number;
    max: number;
    label: string;
    /** Which side(s) the engine's implausible-value alert (stage 1) already reports. Omitted: step 0 reports both. */
    stage1?: 'above' | 'both';
    /** Added to the message when the value is below the minimum (age: the model is for adults). */
    belowNote?: string;
}

export const INPUT_BOUNDS = {
    age: { min: 18, max: 120, label: 'Age', belowNote: 'This model is limited to adults aged 18 years or older.' },
    height_cm: { min: 100, max: 250, label: 'Height' },
    sbp: { min: 50, max: 250, label: 'SBP', stage1: 'above' },
    dbp: { min: 20, max: 150, label: 'DBP', stage1: 'above' },
    pulse: { min: 20, max: 250, label: 'Pulse', stage1: 'both' },
    lvef: { min: 5, max: 80, label: 'LVEF', stage1: 'above' },
    nt_pro_bnp: { min: 0, max: 50000, label: 'NT-proBNP' },
    kccq_score: { min: 0, max: 100, label: 'KCCQ' },
    potassium: { min: 2.0, max: 8.0, label: 'K+', stage1: 'both' },
    creatinine: { min: 0.2, max: 15, label: 'Creatinine', stage1: 'above' },
    baseline_creatinine: { min: 0.2, max: 15, label: 'Baseline creatinine' },
    bun: { min: 2, max: 200, label: 'BUN' },
    ferritin: { min: 1, max: 2000, label: 'Ferritin' },
    tsat: { min: 1, max: 100, label: 'TSAT' },
    hemoglobin: { min: 3, max: 25, label: 'Hemoglobin' },
    oxygen_saturation: { min: 50, max: 100, label: 'SpO2', stage1: 'above' },
    lvedd: { min: 20, max: 100, label: 'LVEDD' },
    lavi: { min: 10, max: 80, label: 'LAVI' },
    dry_weight_kg: { min: 25, max: 300, label: 'Dry Weight' },
    current_weight_kg: { min: 25, max: 350, label: 'Current Weight' },
    previous_lvef: { min: 5, max: 85, label: 'Prior LVEF' },
    daily_step_count: { min: 0, max: 50000, label: 'Daily Steps' },
    peak_flow_lpm: { min: 50, max: 900, label: 'Peak Flow' },
    max_affordable_cost: { min: 0, max: 100000, label: 'Monthly Budget' },
} as const satisfies Record<string, InputBound>;

export type BoundedField = keyof typeof INPUT_BOUNDS;
export const BOUNDED_FIELDS = Object.keys(INPUT_BOUNDS) as BoundedField[];

export const rangeMessage = (field: BoundedField, side: 'below' | 'above' = 'above'): string => {
    const b: InputBound = INPUT_BOUNDS[field];
    return `${b.label} must be ${b.min}–${b.max}` + (side === 'below' && b.belowNote ? `. ${b.belowNote}` : '');
};

/** The entered value of a bounded field (two live in volume_status). */
export function boundedValue(patient: Patient, field: BoundedField): unknown {
    if (field === 'dry_weight_kg' || field === 'current_weight_kg') return patient?.volume_status?.[field];
    return (patient as unknown as Record<string, unknown>)?.[field];
}

/** Not entered: undefined, null, NaN or 0. */
export const isBlankEntry = (v: unknown): boolean => v === undefined || v === null || (typeof v === 'number' && (Number.isNaN(v) || v === 0));

export interface RangeError { field: BoundedField; message: string; side: 'below' | 'above' | 'negative' }

/**
 * Every bounded field whose entered value is outside its limits.
 *   scope 'form'   : both sides of every field, and negative values (the form shows every problem).
 *   scope 'engine' : step 0 of the engine. Negative values are left to the checks that already read them (the non-negative rules and the blank sentinel), and the
 *                    side of a `stage1` field that the implausible-value alert reports is skipped, so that alert keeps its emergency wording.
 */
export function rangeErrors(patient: Patient, scope: 'form' | 'engine' = 'form'): RangeError[] {
    const out: RangeError[] = [];
    for (const field of BOUNDED_FIELDS) {
        const v = boundedValue(patient, field);
        if (isBlankEntry(v) || typeof v !== 'number' || !Number.isFinite(v)) continue;
        const b: InputBound = INPUT_BOUNDS[field];
        const side = v < 0 ? 'negative' : v < b.min ? 'below' : v > b.max ? 'above' : null;
        if (!side) continue;
        if (scope === 'engine') {
            if (side === 'negative') continue;
            if (b.stage1 === 'both' || (b.stage1 === 'above' && side === 'above')) continue;
        }
        const shown = side === 'negative' ? 'below' : side;
        out.push({ field, message: rangeMessage(field, shown), side: shown });
    }
    return out;
}

/** A systolic pressure that is not above the diastolic one (both entered). One predicate for the form's error and hint. */
export const systolicNotAboveDiastolic = (p: { sbp?: number; dbp?: number }): boolean =>
    typeof p.sbp === 'number' && typeof p.dbp === 'number' && p.sbp > 0 && p.dbp > 0 && p.sbp <= p.dbp;
