import { PATIENT_RHYTHMS, type Patient } from '../../types';
import { exposureErrors } from '../../services/engine/medicationExposure';
import { POTASSIUM_ABOVE_8_ACTION } from '../../services/engine/thresholds';
import { INPUT_BOUNDS, rangeErrors, systolicNotAboveDiastolic } from '../../services/engine/inputBounds';

// Missing observations narrow the decision scope; only invalid entered values block a review.
export const REQUIRED_FIELDS: ReadonlySet<string> = new Set();
const REQUIRED_CHOICES: Record<string, readonly string[]> = {
    sex: ['Male','Female'], race: ['White','Black','Asian','Hispanic','Other'],
    nyha_class: ['I','II','III','IV'], rhythm: PATIENT_RHYTHMS, insurance_tier: ['cash','commercial','medicare'],
};
const CHOICE_LABELS: Record<string,string> = { sex:'sex used for renal estimation',race:'self-reported race',nyha_class:'NYHA functional class',rhythm:'rhythm',insurance_tier:'pricing profile' };

export function validatePatientForm(patientData: Patient): Record<string, string> {
    const errors: Record<string, string> = {};
    patientData.current_regimen.forEach((r,i) => {
        const found = exposureErrors(r.exposure);
        if (found.length) errors[`medication_exposure_${i}`] = `${r.med.name}: ${found.join(' ')}`;
    });
    // Every numeric limit comes from the one table the engine's input contract also reads (services/engine/inputBounds.ts).
    for (const e of rangeErrors(patientData, 'form')) errors[e.field] = e.message;
    if (patientData.potassium > INPUT_BOUNDS.potassium.max) {
        errors.potassium = 'Potassium exceeds the supported range. Verify the result and units immediately. ' + POTASSIUM_ABOVE_8_ACTION;
    }
    if (systolicNotAboveDiastolic(patientData)) {
        errors.sbp = 'SBP must be greater than DBP';
        errors.dbp = 'DBP must be lower than SBP';
    }
    for (const [field, choices] of Object.entries(REQUIRED_CHOICES)) {
            const value = patientData[field as keyof Patient];
            if (value !== undefined && !choices.includes(String(value))) errors[field] = `Select ${CHOICE_LABELS[field]}`;
    }
    return errors;
}
