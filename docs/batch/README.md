# Batch (JSON) input

`generateAndScoreModifications()` accepts one JSON document that carries everything the engine needs. This is the form to use for batch runs: one patient per file.

```json
{
  "HeartFailurePath": {
    "patient":       { "age": 65, "sex": "Male", "comorbidities": ["Gout"], "current_regimen": [ { "med": "Lisinopril", "dose": { "strength": 10, "unit": "mg" }, "selected_frequency": "qd" } ], "...": "..." },
    "availableMeds": ["Lisinopril", "Carvedilol", "Dapagliflozin"],
    "prices":        { "Lisinopril": 4, "Carvedilol": 10, "Dapagliflozin": 60 }
  }
}
```

A complete example is [example-input.json](example-input.json); a test runs it.

## Calling it

```ts
generateAndScoreModifications(jsonText);        // a JSON string
generateAndScoreModifications(parsedObject);    // the object JSON.parse would give
generateAndScoreModifications(patient, meds, prices);   // the in-process form (UI, tests), unchanged
```

All three give the same output for the same patient. The return value is a `SimulationOutput`; write it with `JSON.stringify` to get the output file.

## How the JSON differs from the in-memory patient

- Every `Set` is a JSON array: `comorbidities`, `allergies`, `external_medications`, `scope_conditions`, `volume_status.exam_findings`. `comorbidities`, `allergies`, `volume_status.exam_findings` and `current_regimen` are required (`[]` for none); the other two Sets may be left out.
- A current medication names its drug and dose: `{"med": "Lisinopril", "dose": {"strength": 10, "unit": "mg"}, "selected_frequency": "qd", "exposure": {...}}`. The engine looks the drug and dose up in the formulary, so the strength, unit and frequency must be ones the formulary lists.
- A value that is not entered is left out (a JSON `null` is read the same way). `0` still means "not entered" for the laboratory and vital-sign fields.
- `availableMeds` is an array of drug names; `prices` maps a drug name to its monthly cost (use `{}` when prices are unavailable).
- The top level must be exactly `HeartFailurePath`, and it may contain only `patient`, `availableMeds` and `prices` (a misspelt field is an error, not ignored).

## When the input is wrong

The engine never throws on bad input. It returns a normal `SimulationOutput` with no option and one `INPUT ERROR: ...` alert for each problem found:

- text that is not valid JSON (the alert gives the line and column of the first fault);
- a missing or misspelt `HeartFailurePath`, `patient`, `availableMeds` or `prices`, or a field of the wrong type;
- a patient problem found by Step 0 (an unknown drug, an unlisted strength, a value outside the limits in `services/engine/inputBounds.ts`).

Code: `services/engine/jsonInput.ts` (decoder, encoder, syntax check); tests: `scripts/jsonInputChecks.ts`.
