# HeartFailurePath — Cross-Session Memory

The [November 23 project handoff](docs/HANDOFF-2026-11-23.md) records the current local rule set, verified repairs and outstanding decisions. The entries below preserve earlier project work.

## Architecture / Clinical-Safety Decisions

### Round 1 screen fixes (2026-11-19, local)
- Record: CLAUDE.md top note; checks `scripts/verifyScreenExplain.tsx` (ONLY_EXPLAIN=1 runs just them; the full suite takes over two minutes, run it in the background). `why_first` is in `ADDITIVE_KEYS` with `temporary_hold`.
- Existing checks rewritten: selected-option note headings and "started in this option" gap wording; "Expected effect of option N" heading; case label colon instead of em dash; jump-link regex; the visible-label count ignores the print summary.
- Gotchas: engine strings stay unchanged (ranking:diff compares alerts, exclusions and warnings); every clean-up of them is `plainText` at display. The evidence tab cleans file names and underscored identifiers in `components/evidenceMatrix.ts`. Never print an interval whose ends round to one figure (`noInterval`).

### Round 2 engine safety and consistency (2026-11-19, local)
- Record: CLAUDE.md top note; checks `scripts/engineSafetyRound2Checks.ts` (in verify); sweep `scripts/engineRound2Sweep.ts`; evidence rows HF-S1-001 .. HF-S12-001. Rule set 2026-11-19.2.
- Existing checks rewritten (they asserted the old behaviour): Severe Dilation, cold decompensation and washout scenarios (verifyScenarios.ts), third-degree AV block and sick sinus summaries, Jane Smith and African American generator checks (measuredModelChecks.ts), unknown pregnancy checks (age 40; incompleteDataChecks.ts, verifyClinicalUi.tsx), hundred-scenario 012, the fuzz empty-page reasons. Probes of "what the engine can offer" now read every scored candidate (`scoredCandidates`), not the displayed three.
- Gotcha: never `open(f,'w').write(open(f).read())` in a scratch script (it truncates the file); there is no git here to recover from.

### Round 2 readiness, part A (2026-11-19, local; rulings T1-T5, T16, T18, T22-T28)
- Checks `scripts/engineReadinessR2Checks.ts` (in verify), seeded sweep `scripts/engineReadinessR2Sweep.ts` (shards + `--merge`), generator `scripts/r2Generator.ts` (adopted from the engine reviewer), debug `scripts/r2Show.ts`. Alert builders shared by the full path and every stop path live in `services/engine/urgentStates.ts` (T16): never copy an alert into a second path.
- Predicates ignore a value that is not entered (0/blank/NaN): `isAcutelyDecompensated` (NYHA III route needs both weights), `hasHypoperfusion`, `isLowOutputState`, `weightBelowDryWeight`, `isCongestedAboveDryWeight`. Alerts written before the options exist point at "the options below" through `OPTION_PHRASES`; `settleOptionReferences` rewrites them when none is shown.
- Congestion display rule (T23): the loop step goes into a COPY of each plan; a plan shown without it carries `ModificationSet.loop_step_omitted` and a Drug note. Duplicate removals carry `duplicate_cleanup` (never counted or scored as a diuretic change). Duplicate class keep-rule: trial dose fraction, else verified furosemide equivalent, else label-maximum fraction, else formulary order (T2). The S10 baseline is "no change" or the best plan with only mandatory changes (`selection.baselinePlan`, T3). Drug warnings flagged `start_prerequisite` block a start while true.


### Round 6 readiness fixes (2026-11-21, local; rulings V1-V19; rule set 2026-11-21.5)
- Record: CLAUDE.md top note; checks `scripts/engineReadinessR6Checks.ts` (in verify; helpers exported for the sweep), `scripts/verifyR6Ui.tsx` (in verify:ui), sweeps `scripts/engineReadinessR6Sweep.ts` and `scripts/r6ScreenSweep.tsx` (run with `node scripts/r6ScreenSweep.mjs <seed> <count>`).
- A check that fires only because a kidney value is blank is never a stated reason: `contraindicationReasons` re-tests each check with a normal value in place of each blank one. Do not read a blank eGFR as 0 in any new reason text.
- Allergy wording the engine reads as text lives in ONE list (`ALLERGY_TEXT_RULES`, `allergy.ts`); the form, the unmatched note and the readiness list all read it. No drug-name literals in engine files (a verify check fails on a string that equals a drug-name fragment).
- A no-option output goes through `withStop` (simulationService.ts): `forStopPath` rewrites alert sentences, `noMedicationChangeReadiness` the readiness text, adjuncts are dropped. Screen words: no "plan", "recommend", "rank" on a no-option screen, and "option" only in the fixed sentences "This tool proposes no medication option today..." and "No medication option is shown/proposed ..." (round 10 A7; the scope sentence says "no medication option is shown", round 11 B7a) (the sweep scans the whole rendered screen, note and print). On a no-option output the two KCCQ lines (readiness text and missing-data notice) do not mention "eligible decisions" (`noOptionKccqWording`, round 11 C5); an input-error stop still shows an extreme potassium (above 8.0) message (round 11 C8).
- Existing checks rewritten (they asserted behaviour a ruling changed): Y6 AF paragraph (digoxin sentence now only above resting rate 110), the "AF HFrEF Anticoagulation And Rate Control" scenario assertion, the profile-independence check for eligible adjuncts (compares the adjuncts, not the new reason), `panelCasesChecks.ts` case-count bound (44 to 45), C8 rule set identifier.
- Gotcha: a row named "after starting <word>" is read by the W7a sweep as "after starting <drug>"; name a start-or-raise row with a different shape ("after a beta-blocker start or increase").
- Gotcha: the sweeps use flat prices in `runEngine` and tier prices in `run` (lib); a patient found by search must be re-checked on the path the packet uses (`getDrugPrices`).

### Guided entry view (2026-11-15, local, uncommitted)
- Default view is Guided (Start / steps / Results); `?view=form` or the header switch gives the original Full form. Both edit the same App state; only one is mounted, and the form host clears `pendingEntry` on unmount (an unfinished medication/history draft is lost on a view switch by design).
- One implementation of fields: `usePatientFormModel` + `FormSection`. Step panels all stay mounted (hidden) so drafts survive step changes. `.guided-fields` CSS in `index.css` reflows the sidebar sections' `grid-cols-2.gap-4` groups to fit the wide layout.
- Example cards run only after the scenario's pricing tier has loaded (`pricesSettledTier`); `pricesLoading` is cleared in the same batch as the prices, or the run is marked out of date the moment prices arrive.
- Curated examples are keyed by scenario title in `components/guided/demoCases.ts`; card facts are read from the patient. A verify:ui check requires their eGFR/BMI to equal the derived values so opening the form never marks results stale.
- Receipt, screenshots and `browser-checks.mjs`: `docs/guided-entry-2026-11-15/`.

### Repeated medication-transition repair (.8, local)
Latest: **`medication-repair-loop-2026-11-12/README.md`**, rule set **2026-11-12.8**. Repeated review repaired all identified runtime medication-model and interface defects by removing unsupported individual forecasts, adding exposure/course/interval prerequisites and preserving observed physiology. All 32 drugs / 122 dose-frequency entries covered. Gate/build: 442 engine groups, 29 UI groups, 1,032 golden runs, 100/100 + 51/51 audits, red team/pricing and two 5,000-case sweeps pass. Local Chromium workflow and desktop/mobile visuals verified. Ranking changed intentionally (472/1,032 leads); pre-update review and old snapshot retained. No validated untreated-state or longitudinal response model is claimed. Local, uncommitted, unpushed and undeployed; clinical validation remains separate.

The .7 model descriptions below are historical. CHF/hemodynamic functions are audit-only and mutation-tested as disconnected from clinical evaluation. Do not re-enable them or infer treatment response from unchanged observed fields. Proposed snapshots carry assessment_basis=proposed_regimen and cannot be submitted as observed follow-up. Dose increases require actual-use and interval/tolerance review; completed/held entries are excluded from active exposure.

### Medication properties and transition repair (2026-11-12, Codex, local)
- Record: `docs/medication-properties-2026-11-12/README.md`; rule set .7. All 32 drugs / 121 dose-frequency entries inspected; focused fresh primary-source checks, not all labels newly revalidated. Gate/build pass: 423 engine checks, 27 UI groups, golden 1,032, all audits/pricing/fuzz. No commit, push or deployment.
- GlucosePath live source `src_common/patient.cpp` explicitly adds estimated current-drug A1c reduction to measured A1c. HeartFailurePath instead uses observed treated baseline plus marginal changes; do not call its `baseline_*` fields untreated measurements.
- `regimenTransition.ts` canonicalizes net exposure for physiology, preserving original clinical instructions. Identity/self-replacement and swaps versus separate remove/add are invariant. Projected patient must carry resulting regimen; mutable dose records are copied.
- KCCQ bounded 0–100, EF cannot become negative; nonpositive unbounded EF has explicit MODEL LIMIT warning. This is not validation of a zero-EF prediction. Unknown KCCQ stays unknown.
- Open: incompatible trial comparators/instruments, unvalidated effect slopes, asymmetric initiation/withdrawal and combination effects, flat ivabradine/metolazone dose effects, episodic iron/Furoscix, exposure dates/adherence/actual response. Sequential add/remove non-inversion remains in diagnostics; do not force clinical reversibility or invent replacement coefficients.
- All 1,032 existing fixture rankings/sets/orders and eligibility/alerts/matched warnings unchanged before golden refresh. New regressions cover missing identity/split-representation cases. Browser/clinical validation remain open.

### Incomplete-information repair (2026-11-12, Codex, local)
- Record: `docs/incomplete-data-2026-11-12/README.md`; ruleset .6. Gate/build pass with 415 engine checks, 27 UI content groups, golden 1,032, audits/pricing/fuzz. Local only; browser and clinical validation remain open.
- Missing observations are separate from invalid entries. Core-model gaps produce focused safety findings; individual missing medication prerequisites only withhold dependent starts/increases/switches. Apply checks before and after rescue additions. Missing data alone do not stop established medication.
- KCCQ remains measured or unknown; functional scoring averages recorded components only. Unknown BNP/unassessed cost have no weight; remaining weights are rescaled. N/A on screen; scores across different information completeness are not comparable.
- Missing labs and deselected formulary items do not establish class intolerance or exhausted treatment. Exact IV iron dosing waits for hemoglobin. Known urgent BP/K/oxygenation findings remain visible even during unrelated input correction.
- Draft notes carry assessment scope. Real cases never inherit synthetic pregnancy/Hb inputs. All 512 missing-core subsets preserve a known urgent potassium finding.


### Clinical UI adversarial repair (2026-11-12, Codex, local)
- Record: `docs/ui-adversarial-2026-11-12/README.md`. Twenty-three UI content groups pass, including all 344 scenario result states; gate/build pass. Browser control unavailable: visual layout, keyboard behavior, copy/paste and print remain unverified. Local only; no push/merge/deployment.
- New cases are explicit blank drafts independent of samples. Required choices do not inherit clinical facts. Model preference defaults are displayed. Example origin belongs in both results and draft notes.
- Stale/error output must omit old medication cards and note actions, including printable markup. Case identity is part of the input fingerprint. Pending medication/history drafts block analysis and hide prior options until saved or cleared.
- `clinicalPresentation.ts` owns no-change, dose-frequency, cost and observation wording. No-change is a proposal, not a declaration of complete therapy. Unchecked findings mean not recorded. Weight relative to estimated dry weight does not establish euvolemia.
- Actual drug/dose differences and each alternative's own monitoring must be visible without deciphering scores. Model coefficients and scores are unvalidated, not predicted patient outcomes or treatment targets.
- `formValidation.ts` is shared by labels, errors and all run paths. `monthlyMedicationCost` is shared by current-regimen display and engine; golden .5 output remains byte-identical.
- Selected-option note (2026-11-15, local): `planForOption`/`buildChartSummary(c, i)` in `resultsModel.ts`; option 1 note text must stay byte-identical (diffed over all 344 scenarios); selection state lives in `ResultsDisplay` and resets on `runId`; option k>1 monitoring = its own `monitoring_plan` + `deferredTherapyMonitoring(excluded)`, follow-up = `buildFollowUpCalendar(its modification_set)`. Rule set 2026-11-15.1.
- `verify:ui` is in gate/ci/workflow and uses Vite SSR, not a browser. The subsequent incomplete-information review supersedes the KCCQ requirement with an explicit omission/rescaling policy; never impute a measured value. Note preview/copy currently covers option 1 only.

### Systemic adversarial repair (2026-11-12, Codex, local)
- Latest record: `docs/adversarial-systemic-2026-11-12/README.md`, rule set `2026-11-12.5`; 399 verification checks plus golden/audits/build pass. No commit, push, merge or deployment. Browser control unavailable; UI unverified.
- `inputContract.ts` precedes cloning and rejects malformed controls, collections, history and medication identities. Clinical medication functions and dose metadata come from the canonical formulary, never caller-supplied objects. Rhythm options/type/validator share `PATIENT_RHYTHMS`.
- No-change must preserve measured physiology and observed exam. Removed unsupported BNP multipliers and automatic exam clearing; do not infer resolution of crackles or hypoperfusion solely from weight.
- Safety filters precede affordability; cost-first fallback sorts by cost. Coverage insertion preserves the selected lead and reorders only alternatives. Evidence bonus denominator is indicated foundational slots, independent of drug count.
- Only explicitly daily renal caps restrict daily totals; per-dose caps stay per-dose. Negative prices are unavailable, never negative costs.
- Digoxin exposure text requires checking prior adjustment and levels; no unconditional repeated reduction or individualized-dose claim without those inputs. Dose/formulation descriptions are source-linked in the review.
- Golden capture supplies matching patient/price insurance tiers and refuses captured exceptions. Fuzz seeds enumerate consecutive patient seeds: two starts less than the count apart overlap; do not claim they are independent coverage.
- Remaining third-pass decisions and defects are mapped in the latest review, which supersedes older open lists below.

### First handoff repair batch (2026-11-12, Codex, local)
- Record and validation: `docs/repair-2026-11-12/README.md`; rule set `2026-11-12.4`. No push, merge or deployment.
- Third-pass #3/#4/#5 fixed: renal-capped completeness; gentlest eligible daily-dose reduction with both frequencies in summaries; low-potassium conflict identifies the shared drug removal.
- #1 is PARTIAL: no automatic binder when all RAAS/MRA changes reduce/remove therapy (an unchanged sibling does not override this). Flat RAAS potassium projections and their residual penalties remain. DailyMed supports dose-related hyperkalemia risk but not a calibrated individual potassium curve; do not infer one from adverse-event percentages.
- #17 is PARTIAL: ten durable regression groups added, including the prior ARB/angioedema allergy fixes. Remaining third-pass test gaps and unverified UI remain in the review.
- MRA continuation thresholds remain unchanged pending the owner's decision; all other unresolved items stay open.


### Outpatient scope, laboratory prerequisites and ranking toggle (2026-11-11)
Brad's exact reply, the questions it answers, and a proposed implementation plan are recorded in
`docs/clinical-decisions-2026-11-11.md`. This is a documentation-only checkpoint; no code or deployment changed.
- **Scope:** outpatient only, but not restricted to stable patients. Acute escalation boundaries remain to be defined; do not infer new exclusions or relax existing safety gates.
- **Labs:** clinically appropriate prerequisites are supported. No freshness window, numerical threshold or exception rule was supplied. The combined question does not establish an independent decision to machine-enforce binder/MRA sequencing; clarify that separately.
- **Ranking:** add a balance-versus-foundational-priority toggle. Balanced is the proposed default. Affordability and actual ability to execute a regimen matter in both modes; distinguish confirmed impossibility from a preference for lower cost or less burden.
- The four existing `care_priority` weight profiles are not this new toggle. Define its interaction with them, feasibility states and phenotype-specific ordering before coding. Safety, indication, contraindications and required prerequisites must not become optional under either ranking mode.
- **Implemented 2026-11-11** (engine commits `8713147`..`2b39ba6`, UI `656a5e8`, docs after; golden 744 runs, verify Passed 263 at that time; local only, not pushed):
  - **E16 laboratory prerequisite:** blank potassium or renal function withholds new starts (eligibility E16) and dose increases/switches (dropped in `scoreCandidates`) of RAAS inhibitors and MRAs; one `LABS REQUIRED` alert per run. `UNKNOWN_POTASSIUM` (-12) removed; `UNKNOWN_RENAL` stays for SGLT2i only. No freshness window (no lab dates).
  - **Ranking mode (REMOVED 2026-11-20, one ranking now; kept here as history):** `Patient.ranking_mode` (`balanced` default / `foundational_first`), HFrEF/HFimpEF only; order = no severe projected harm vs baseline, then `foundational_coverage` (pillar slots, 1.0 / graded), then Balanced. Changes the lead in 99 of 630 HFrEF/HFimpEF golden runs. Only known fewer-pillar cases: `Jane Smith (Dry & Cold)` commercial and Medicare, where the balanced lead is demoted by rule (a). UI: "Ranking approach" select, results note, "Foundational coverage N%" on cards, mode in the copy-to-chart text; `components/appStatements.ts` holds the labels.
  - **Over budget:** fallback warning reworded ("BUDGET EXCEEDED ... shown for discussion"); UI banner, card badge and "REGIMEN FOR DISCUSSION ONLY" chart heading.
  - **Ramipril renal cap** judged on total daily dose (`facts.renal_cap_is_daily`); arriving above any renal cap is force-reduced one step. Captopril and valsartan caps remain per dose (undecided).
  - **Scope sentence** in the footer and Evidence tab, worded to the gates (hard stops: SBP < 90, K+ >= 6.5, implausible values; K+ 6.0-6.4, low output and pregnancy alert and still list options).
  - **Still open (do not claim otherwise):** binder-then-MRA staged sequencing is no longer offered (E15/E18 stage new starts; the binder is reactive only); no lab-freshness window; no "cannot do" feasibility states beyond the budget (complexity tolerance is a preference); outpatient escalation boundaries unchanged; foundational mode undefined for HFmrEF/HFpEF; a fully dosed single pillar outranks a starting-dose different pillar.

### Aligned with the 2026 ESC guideline (2026-11-11, local branch refactor/glucosepath-alignment, not pushed)
- Phenotype is two-tier: HFrEF = LVEF < 50 (or improved EF, or current >= 50 with a numeric prior < 50), HFpEF = >= 50 and never < 50; HFmrEF removed (`classifyPhenotype`, `isImprovedEF`, `nsMraFillsMraSlot`). HFpEF MRA is a Class I pillar; RAAS in HFpEF is IIb (credit 4, never added/swapped). Foundational-first ranking now applies to LVEF 41-49.
- ESC Supplementary Tables S3-S9 were read (S26 and decompensated-HF tables were not). Data-driven rules: `facts.k_continuation` on RAAS (5.5 reduce / 6.0 stop, MRA first, `yields_to`), `RAAS_EGFR_REVIEW_BELOW` 20 (an ALERT, never a forced stop: ESC S4 describes a FALL from baseline and the tool has no baseline; a stable CKD 4 patient on an ARNI is kept), `facts.hr_continuation` 55 carvedilol / 50 metoprolol+bisoprolol (reduction on heart rate alone), `facts.target_reference_dose` (pregnancy switch by fraction of target, engine policy), `facts.chronic_use_review` (thiazides), binders no bonus, spironolactone target 50 (25 at eGFR <= 45), ARNI start 24/26 below eGFR 60 or with chronic hypotension, loops titrate-not-swap with forced and diuretic-resistance swaps.
- Counts: 298 scenarios, verify Passed 314, golden 894 runs. Per-change effects and the odd results are in `docs/medication-review-2026-11-10/changes-esc2026-*.txt`; evidence rows HF-ESC-001..011 in `docs/evidence-matrix.md`.

### Second pass: primary US text, baseline creatinine, device/AF alerts (2026-11-11, local, not pushed)
- Record: `docs/clinical-decisions-2026-11-11.md` (last section), `changes-final-*.txt`, evidence rows HF-MRA-009, HF-ESC-013, HF-ESC-014, HF-TITR-001. Counts: 333 scenarios, golden 999 runs, verify Passed 353; mistake audit 51/51.
- **Up-titration step cap** (`UP_TITRATION_MAX_DAILY_FACTOR` = 2): `higherDoses` in `candidates.ts` drops tiers above double the current total daily dose, always keeping the adjacent tier. Side effect: a congested patient's loop increase is now a doubling, which often ranks outside the displayed three (loop titrate-ups displayed in 35 scenario x tier runs before, 6 after) - see `changes-final-dose-step-cap.txt`. FIXED the same day by (a) graded below-target credit (`doseProgressToTarget`, HF-SCORE-002) and (b) `ensureCongestionCoverage` (HF-DIU-CONG-001, `changes-final-congestion-coverage.txt`): John Doe shows `Titrate Furosemide 40→80` again as option 3.
- **E15 is now K+ 5.0 or HIGHER** (2022 US 7.3.3 primary text; labels allow exactly 5.0, stricter used); new spironolactone start contraindicated at eGFR <= 30 (`mraStartEgfrCheck`, never removes a current drug); spironolactone/eplerenone cap 25 mg below eGFR 50 (`MRA_HALVE_DOSE_EGFR_BELOW`).
- **Baseline creatinine** (`Patient.baseline_creatinine`, optional; `services/engine/renalChange.ts`): none/reduce/stop. The derived eGFR fall (CKD-EPI from creatinine, age, sex) is an EXTRA trigger, so the effective creatinine trigger is about +35%, stricter than the main text's 50% (chosen on purpose: S4/S5/S8 say eGFR fall 30%). Stop = `creatinineRiseStopCheck` on every RAAS/MRA entry. Blank baseline must stay golden-byte-identical (the monitoring text and the eGFR<20 alert keep their old wording when it is blank).
- **Device/advanced-HF/AF alerts** (gates.ts) are alert-only. Engine-policy numbers: NT-proBNP 4000 (NYHA III-IV), pulse above 100. Cardiac-rehab suppression keeps the OLD severe criteria (`severeAdvancedHF`) so the broader referral markers never silence it. Advanced-HF alert fires in ~10% of scenarios.
- Loop maxima already matched 2022 US Table 12 (no change). ESC device/advanced HF/AF tables and the 2022 US text points are now primary; US class labels were images (still secondary).

### Decisions made from sources (2026-11-11)
Record: `docs/clinical-decisions-2026-11-11.md` (last section), `docs/medication-review-2026-11-10/verified-clinical-decisions-2026-11-11.md`, `esc-2026-reading-notes.md` (2026 ESC guideline, primary; Supplementary tables S3-S9 read), `changes-*` files. Local only, not pushed.
- **Congestion coverage prefers the plain loop step** (`isPlainLoopStep`, safety-clean via `isProjectedSafetyClean`; `changes-final-congestion-plain-step.txt`): 'Bradycardia (HR 48)' option 3 went from `Add ARNI + Add Furosemide` (score 7) to `Add Furosemide 20` (score 0).
- **Binder rescue only beside a current RAAS/MRA** (`keepsCurrentPotassiumRaiser`, 2026-11-11): a candidate with no RAAS/MRA on board gets no binder (31 top picks changed, `changes-final-binder-rescue.txt`); the carvedilol +0.05 K+ effect in constants.ts has NO cited source (unchanged, flagged). Verify has a structural invariant for it.
- **E15 = staged MRA start**: no new MRA above K+ 5.0 with or without a binder; DIAMOND co-start removed (never re-add; it was a trial run-in). **E18 = staged RAAS start (2026-11-11)**: no new ACEi/ARB/ARNI (patient on none) above K+ 5.2 (ESC S4/S5 caution; staging is engine policy; `RAAS_START_K_CAUTION`). The binder rescue (projected K+ > 5.3) is REACTIVE ONLY: it attaches only when every potassium-raising class in the candidate (RAAS pool, MRA) was already on the current regimen; a candidate adding a new one that would need a binder is dropped (`addsNewPotassiumRaisingClass`, scoring.ts). Known consequence: at K+ 5.2 a new ARNI/ACEi projects above 5.3 and is dropped, so a new RAAS start is realistically offered up to about K+ 5.1.
- **eGFR below 20 on a RAAS inhibitor = alert only** (never a stop on the current value; 2026-11-11 correction of an over-reach in 2cdc909).
- **E17 pregnancy beta-blockers**: new starts beta-1-selective only (`facts.beta1_selective`), carvedilol switched with reason (ESC 2026 Class I C). Switch lands at the starting dose.
- **Torsemide = 2 mg furosemide per mg** (TRANSFORM-HF protocol); no unconverted-swap fallback; every standing loop must declare `verified_furosemide_equivalent_per_mg` (verify invariant). Known side effects: equivalent torsemide swaps lead in 9 loop scenarios; "at or above" tier rule overshoots on sparse tiers.
- Potassium 6.0 alert and 6.5 alerts-only stop are engine policy; RAAS contraindicated above 5.4 is policy stricter than any verified source.
- No numeric lab-recency window (none sourced); monitoring timings follow labels/secondary guideline text.
- Method: engine decisions each get a commit, `ranking:diff` saved to `changes-*.txt` (its "BUGS" section is expected for intended eligibility/alert changes), golden regenerated in a separate commit.

### Medication review + source-verified corrections (2026-11-10)
Full record: `docs/medication-review-2026-11-10/` (README = outcome + open items; `verified-*.md` =
sources with URLs; `changes-*.txt` = which recommendations each pass changed). Non-obvious points:
- **Review-from-memory was wrong in places; verification caught it.** E.g. the Entresto label's
  default start is 49/51 (24/26 is the reduced start); the carvedilol label DOES say act at HR<55 —
  by reducing the dose; CLOROTIC tested HCTZ with MORE drug at lower clearance. Never correct the
  engine from a review that did not open the source.
- **Guideline pages (ahajournals/jacc/ESC) return 403 to automated fetch.** DailyMed (incl. its
  JSON/XML API), PubMed E-utilities (efetch) and Europe PMC work. Guideline-only claims stayed unverified.
- **DIAMOND's -0.10 mmol/L is not patiromer's effect** (both arms had RAAS therapy adjusted to
  potassium). Using it made the engine prefer Lokelma (sodium load) — reverted to PEARL-HF -0.45.
  Watch for this class of error: a between-arm difference from a treat-to-target trial.
- **A sweep over every scenario x tier x priority is how the carvedilol-25-mg new start was found**
  after five targeted passes missed it. Run broad invariant sweeps, not only targeted scenarios.
- **Scores are not comparable across this date** (scale change, then pricing/effect corrections).
- **UI:** blank potassium/creatinine map to the engine's 0 = "not entered" sentinel (the form used
  to reject 0, so the missing-potassium sample could not run). Evidence tab renders
  `docs/evidence-matrix.md` via `?raw` — keep its table structure (8 cells per row). The colliding
  HF-ADJ-001..006 in the 2026-11-10 GLP-1 rows were renumbered to HF-ADJ-015..020 on 2026-11-11.
- **Not verified by anyone:** a real print preview, screen-reader behavior.

### GlucosePATH alignment refactor (2026-11-10, behavior-preserving)
Engine restructured to mirror GlucosePATH's shape (numbered exclusions -> enumerate -> factor
scores x one weight table -> printed arithmetic). Structure is in `docs/scoring-architecture.md`
and CLAUDE.md; what is NOT obvious from the code:
- **Golden master was captured BEFORE any refactor** (commit 7c920fc) and never updated; every
  phase was byte-identical against it. It is the proof the refactor changed no clinical output.
- **Same day, intended scoring change (golden regenerated once):** completeness became an 8th
  domain, the scale was divided by 1.3 and rounded to clean weights/penalties, patient-selected
  weight profiles were added. Measured against the pre-refactor baseline: 309/315 top picks
  unchanged; exclusions, alerts and warnings identical in all 315.
- **The completeness tie-break in the sort is load-bearing.** Sorting on unrounded score alone
  was tried and reverted the same day: it led with eplerenone monotherapy (HFmrEF obese), a
  beta-blocker alone (pregnant on GLP-1) and dropped spironolactone in acute NYHA IV on <0.5-pt
  differences. Keep displayed score → completeness → unrounded → cost.
- **Six top picks differ from the pre-change baseline** (near-ties): MRA Boundary (commercial)
  now leads with Furoscix + half-dose ARNI over patiromer-rescued full-dose ARNI; Acute
  Decompensated NYHA IV (medicare) drops spironolactone; HFmrEF Obese (cash) and Pregnant on
  GLP-1 (all tiers) now lead with two-drug regimens instead of monotherapy. Not yet reviewed by Brad.
- **Weight profiles are uncalibrated.** `simplicity_first` can lead with SGLT2i monotherapy
  (Angioedema Hx, Non-Compliant); `outcomes_first` barely differs from Balanced (2/98 scenarios).
- **Not done:** per-patient numeric targets (HF targets are not individualized in guidelines).
- `ExcludedMedication.why` (not `details` — that name collides with followUpCalendar items in
  the golden harness's ADDITIVE_KEYS).
- **Preserved quirk:** after projected SBP<85 zeroes the score, later penalties still apply, so
  `raw_score` can go negative (only affects tie-breaks among display-hidden regimens). Recorded
  as an override in `score_breakdown`; do not "fix" without a golden update.
- **E14 (renal dosing contraindication) is probably unreachable** — E13 catches the same eGFR
  cutoffs first. Kept as belt-and-braces. **E03 uses the 'suspected' free-text tier**, so
  "denies cough" can withhold an ACEi for new starts (pre-existing).
- **`Medication.facts` is plain data** and is in the golden harness's ADDITIVE_KEYS. An agent
  first made it function-valued to hide it from the snapshot — don't do that again.
- Still engine code, not formulary data: adjunct initiation criteria (candidates.ts) and DDI
  warning prose (effects.ts). Moving warnings risks reordering, which changes the −10/warning
  penalty and golden output — convert warnings to structured {code, penalizes, text} first.

### Full verified audit pass (2026-07-05)
Whole-codebase audit; everything below is the CURRENT state (all landed, harnesses green:
verify Passed 106 = 105 scenarios + 1 structural pricing invariant; 100/100 audit; 51/51
mistake; typecheck/build clean — the harness's printed count is authoritative; the tree was
still gaining regression scenarios during the doc pass). Audit harnesses are now npm scripts: `audit:red`,
`audit:mistakes`, `audit:hundred`.

- **Rescue counts toward `max_new_classes_per_visit` — RATIFIED, do not change.** K+ binder /
  IV iron rescue additions consume the visit cap (scenario 'Max New Classes Counts Binder
  Rescue'). It is a patient-facing sequencing limit, not a technical accident.
- **Initiation-vs-continuation pattern** (the `alreadyOn*` carve-out, from SGLT2i/ivabradine)
  now also covers: vericiguat (VICTORIA criteria — NT-proBNP≥1600, NYHA II-IV, recent
  worsening, LVEF<45 — gate INITIATION only; pregnancy still forces removal) and GLP-1
  (BMI≥30 gates initiation only; continuation blocked only by pregnancy/MTC/MEN2 — weight-loss
  success never forces removal).
- **Blank-data sentinel philosophy:** 0/undefined/NaN on a safety-critical field = "not
  entered" — it must never read as SAFE (a blank K+ clearing a hyperkalemia gate) AND never as
  END-STAGE (a blank eGFR force-removing renal-gated meds). Use `valueUnknown()`. Blank renal:
  retain current renal-gated meds, exclude new renal-gated starts pending BMP, -15 + warning on
  RAAS/MRA/SGLT2i intensification, suppress renal-threshold warnings. Blank K+: sentinel is
  preserved through projection math; K+ bands / digoxin K-band / DDI-3 interpolation suppressed.
- **`services/clinicalPredicates.ts`** is the shared module (valueUnknown, hasHistoricalHFrEF,
  hasUnknownHistoricalHFrEF, isIronDeficient, isBlackRace) consumed by BOTH engine and
  formulary — they previously drifted as duplicates. The two intentionally-DIFFERENT
  preserve-quad-for-unknown-history variants stay in their own files; do NOT merge them.
- **Scoring constants are EXPORTED** from simulationService and rendered by ScoreDetailModal
  (BNP_SCORE_TARGET/CRITICAL, NYHA_SCORE_MAP, FUNCTIONAL_STEPS_FULL_CREDIT, VOLUME_SCORING,
  adherenceComplexityThreshold, CONCORDANCE_TABLE, pillarKeyOf) — never re-hardcode display
  copies in components.
- **Loop-curve calibration anchors** (log2 ceiling; the prior sqrt form drifted 40-70% high):
  furosemide `1.5+0.9*log2(d/20)` → ~1.5/2.4/3.3/4.2 kg at 20/40/80/160 mg; torsemide
  `1.8+0.96*log2(d/10)` → ~1.8/2.8/4.0/5.0 kg at 10/20/50/100 mg; bumetanide inherits via
  40:1; Furoscix applies the curve to a 1.15× oral equivalent. GLP-1 + eplerenone chf_effects
  are now dose-scaled (sema d/2.4, tirzepatide d/15, eplerenone d/50, floor 0.25) — a starting
  dose is no longer credited full steady-state benefit.
- New safety gates: baseline K+ ≥ 6.0 = HYPERKALEMIC EMERGENCY alert, ≥ 6.5 = alerts-only
  (parallel to SBP<90), > 8.0 = implausible hard-stop. Pregnancy now also excludes vericiguat
  (boxed warning) + ivabradine + GLP-1; H/ISDN deliberately stays (pregnant-HFrEF RAAS
  alternative). BB UP-titration deferred in ANY decompensation (warm or cold); the forced
  cold-and-wet reduction cuts ONE dose step (~50%), not to the lowest tier.
- `glp1WeightDelta` accumulator: only the GLP-1 portion of a weight delta is tissue loss —
  diuretic fluid loss is never reclassified because a GLP-1 is merely present.
- Procedural warnings ('MANDATORY: 36-hour washout', 'BETA-BLOCKER DISCONTINUATION' taper,
  base 'FUROSCIX SAFETY:') joined NON_PENALIZED_WARNING_MARKERS; 'MRA INITIATION AT BORDERLINE
  K+' and FUROSCIX CKD CAUTION/TRIAGE remain penalized (genuine residual risk).
- Pricing: every formulary med MUST have an explicit DRUG_PRICES entry (structural verify
  invariant); Furoscix was the silent gap (added ~$900 cash); Entresto cash corrected to $600
  (the IRA-negotiated price is Medicare-only, modeled via medicare_copay).
- `clonePatient`: SINGLE implementation in simulationService (also deep-copies dose objects),
  re-exported by data/scenarios.ts — never add a second copy.
- tsconfig: +noUnusedParameters, +noFallthroughCasesInSwitch, -allowJs.
  **noUncheckedIndexedAccess deliberately DEFERRED** (large refactor; adopt intentionally, not
  as a drive-by).
- Tailwind is build-time v3 (tailwind.config.js / postcss.config.js / index.css imported by
  index.tsx); the Play CDN and the aistudiocdn importmap are gone — don't reintroduce either.

### Cost-effectiveness: budget trade-offs maximize health benefit per dollar (2026-06-13)
Ran a budget sweep (4 phenotypes × cash/commercial/medicare × multiple realistic budgets) to
validate that trade-offs maximize health benefit for cost. The cost trade-offs among AFFORDABLE
options were already sound (cheaper-when-equal), but the sweep exposed two issues — both fixed:
- **Eplerenone MRA-monotherapy ranked #1 for de-novo HFrEF at most budgets.** Root cause: the
  special-feature normalization `specialFeatureBonus / regimenLength * 3` (cap +15) AMPLIFIES a
  lone special drug — a single drug with any feature ≥5 pts maxes to +15, while a 2nd pillar
  dilutes it. Eplerenone's "No gynecomastia risk" feature was **10 pts** (fires for any male), so
  a lone eplerenone got +15 overall, beating 2-pillar GDMT. Fix: recalibrated that feature
  **10 → 3 pts** (it's an intra-class tolerability tiebreaker vs spironolactone, NOT an outcome
  benefit — cf. spironolactone TOPCAT 18, A-HeFT 30, FINEARTS 45). De-novo HFrEF now always
  starts ≥2 pillars (Carvedilol+Spironolactone $8 at tight budgets → ARNI+Dapagliflozin as budget
  allows). The `/regimenLength * 3` monotherapy-amplification is a latent systemic bias left in
  place (load-bearing for scoring); watch for it if another tolerability feature is set too high.
- **Cost was not a ranking tiebreaker** ("deliberately NOT" per old comment). Added it as the
  FINAL key in `byScoreThenCompleteness` (after score → completeness → raw_score → `a.cost - b.cost`),
  so it can never override evidence but breaks genuine ties toward the cheaper regimen. Also fixed
  the over-budget fallback: was `results.sort(by cost).slice(0,5)` displayed in pure cost order
  (a 0-pillar diuretic-only could lead); now `.slice(0,5).sort(byScoreThenCompleteness)` so the
  highest-value near-affordable option leads, still with the BUDGET EXCEEDED warning.
- Regression scenarios (now 90): 'De-novo HFrEF Male Multi-Pillar Start', 'De-novo HFrEF Diabetic
  Multi-Pillar Start', 'Over-Budget Value Ordering' + a GLOBAL cost-efficiency invariant in
  verifyScenarios (no displayed pick may be clinically ≥ a cheaper lower-ranked sibling). All
  green: 90/90, 100/100 audit, 51/51 mistake, red-team 0/0/0.
- NOTE: the special-feature `points` are the lever for agent preference. Outcome benefits should
  be large; tolerability/tiebreakers small (≤3-5). Setting a tiebreaker ≥~5 reintroduces the
  monotherapy-amplification bias.

### Documented-intolerance policy unified for new starts AND current regimen (2026-06-12)
100-scenario audit (`scripts/hundredScenarioAudit.ts`) findings 072/073: intolerance logic from
`discontinued_meds` filtered NEW starts only — `analyzeCurrentRegimen` never checked it, so a
patient on Ramipril with documented ACEi cough (or on spironolactone with documented
gynecomastia) kept the offending drug in every recommendation. Fix:
- `deriveIntolerancePolicy(patient)` is the single source of truth (class-attributed keyword
  matching: angioedema, cough, hyperkalemia, gynecomastia, BB bradycardia/bronchospasm, GLP-1 GI).
- `currentMedIntoleranceReason(med, policy)` flags arriving meds; they join
  `contraindicatedCurrentMeds` (blocks keep/titrate-up, enables swap) + a reason map
  (`intolerableCurrentMeds`).
- Forced cleanup (section e) injects a **SWAP to swappable.candidates[0]** instead of a bare
  remove when a tolerated same-group agent exists — otherwise bare "remove ACEi" candidates
  out-rank swaps (removal *raises* projected SBP) and the displayed top-3 silently lose the RAAS
  pillar. Falls back to removal when no alternative (e.g. pregnancy excludes all RAAS).
- Gynecomastia is agent-specific, NOT class-wide: exclude spironolactone + named offender; keep
  eplerenone/finerenone so the MRA pillar survives (was previously excluding all steroidal MRA).
- Deliberately NOT removed from current regimen: existing BB (intolerance defers initiation only;
  abrupt stop = Class III harm) and currently-tolerated GLP-1.
- Knock-on (red-team probe 2): `computeRedundantCurrentMeds` keeper selection is now
  intolerance/contraindication-aware (`isUnkeepable` predicate, required param) — with dual MRA
  where the steroidal is intolerable, the viable nsMRA becomes the keeper instead of both being
  dropped (keeper removed for intolerance + alternative removed as "redundant" = lost pillar).
- Pre-commit multi-agent review found 6 more confirmed bugs in the first cut; all fixed:
  1. Bare "$0 Remove <med>" candidate survived the affordability filter while every swap-carrying
     candidate (ARNI-priced) died → EMPTY regimen displayed as the top pick for a cash-tier
     budget patient. Fix: `removable` skips intolerable meds that have a swap alternative.
  2. Swap candidate list was 3 dose tiers of ONE agent (`safeSlice(3)` over tier-expanded list)
     → no affordable-ARB swap ever generated. Fix: reorder to one starting tier per DISTINCT
     agent first (formulary order preserved within).
  3. "Dual MRA prevention" formulary exclusion keyed on the ARRIVING regimen including a
     steroidal MRA being force-removed → finerenone excluded by the departing drug; MRA pillar
     silently lost when the gynecomastia offender was eplerenone. Fix: `isStayingOnRegimen`
     check (skip intolerable/contraindicated current meds when computing currentHas*MRA).
  4. Free-text `reason_detail` substring matches ("no cough", "angioedema ruled out") could
     force-swap tolerated current therapy. Fix: two evidence tiers — `suspected` (free text)
     blocks new starts only; `confirmed` (structured dropdown reason / comorbidity) is required
     to alter current therapy. UI dropdown values all match the keyword families.
  5. nsMRA gynecomastia offender currently on board wasn't flagged (class check was 'MRA' only).
     Fix: MRA_POOL_CLASSES (registry-derived classesWithFlag('mra')) in all MRA-pool checks.
  6. Intolerance swaps missed the +15 mandatory-swap bonus (simulateModificationEffect keyed on
     med.contraindications only) → bare removal could out-rank the swap. Fix: it now also calls
     currentMedIntoleranceReason. Reason strings are advice-free ("antiandrogenic agent
     avoided", not "switch to eplerenone") so they can't recommend an excluded/offending agent;
     hard contraindication takes label precedence over historical intolerance.
- Regression scenarios in verifyScenarios (now 87): 'ACEi Cough Intolerance on Current ACEi',
  'Gynecomastia on Current Spironolactone', 'Dual MRA With Steroidal Intolerance', 'ACEi Cough
  Intolerance Budget-Constrained', 'Gynecomastia From Eplerenone on Spironolactone', 'Negated
  Free-Text Intolerance Detail'. All harnesses green: 87/87, 100/100 audit, 51/51 mistake,
  red-team 0/0/0.
- KNOWN LIMITATION (accepted): the forced swap target is `swappable.candidates[0]` — first
  agent in formulary declaration order (ARNI for RAAS). Under tight budgets the add-pillar
  candidates carry the ARNI price and can be filtered; the diverse standalone ARB swaps keep the
  output safe, but a budget-aware target choice (needs prices plumbed into
  generateCandidateModifications) would be the deeper fix.
- PITFALL: never round-trip CLAUDE.md/README.md through PS5.1 `Get-Content -Raw | Set-Content`
  — it decodes UTF-8 as CP1252 and writes mojibake. Use the Edit tool for doc text changes.

### Mistake-audit pass — 9 real bugs found & fixed (2026-06-12)
Built `scripts/mistakeAudit.ts` (51 scenarios, meds-on-board, common treatment errors;
standalone QA like redTeam.ts — run `npx tsx scripts/mistakeAudit.ts`). Found and fixed:
1. **Dual same-class therapy not deduped** beyond RAAS/MRA. `computeRedundantCurrentMeds` now
   groups by class GROUP and dedupes ALL one-per-group classes (two BBs, two SGLT2i, two loops →
   keep one, deprescribe rest; non-RAAS/MRA keep = higher dose). `detectInappropriateRegimen`
   emits a generic duplicate-class alert. Redundant meds are excluded from swap SOURCES (a
   duplicate must be removed, not swapped to another same-group agent).
2. **Ivabradine offered before BB maximally tolerated** (SHIFT violation) — eligibility now
   requires `bbAtTarget` (BB at its target dose) OR allBBExcluded, not merely "on a BB".
3. **Lateral BB/MRA/SGLT2i swaps** offered as a dose-escalation mechanism — suppressed
   (`TITRATE_NOT_SWAP_GROUPS`); escalate the existing agent via titrate_up unless it's
   contraindicated. RAAS keeps swaps but **upgrade-only** (ACEi/ARB→ARNI); ARNI→ACEi downgrade
   for "target dose" is blocked. Loop keeps swaps (resistance / Furoscix).
4. **ARNI & H/ISDN never titratable** — `Number('24/26')` / `Number('37.5/20')` = NaN made every
   `> currentStrength` comparison false. Titration now compares dose-ORDER INDEX
   (available_doses are low→high), handling combination strengths.
5. **Titrate-to-target scored BELOW keep** — the informational "Titration Interval" guidance was
   counted in `dangerousWarnings` (−10), so titrating GDMT lost to leaving it sub-target. Added a
   `NON_PENALIZED_WARNING_MARKERS` list (titration cadence, elderly, hepatic, routine monitoring).
   "Binder Required" is deliberately STILL penalized (residual hyperkalemia risk).
6. **getDoseTiers never sampled the target dose** for meds whose target ≠ lowest/middle/highest
   (e.g. carvedilol target 25, sampled tiers were 3.125/12.5/50) — target dose now always included
   as a tier so "titrate to target" is a candidate.
7. **Completeness rewarded presence, not dose** — made dose-aware: a sub-target titratable pillar
   earns graded credit (2026-11-11: 0.6 at the start tier rising to 1.0 at target, `doseProgressToTarget`; 0.6 fallback `SUBTARGET_CREDIT` when no numeric target; new starts score as before); single-dose / at-target / at-max = full. So
   up-titration raises completeness and a starting-dose quad no longer reads as "done".
8. **Euvolemic on high-dose loop** (over-diuresis) not flagged — `detectInappropriateRegimen` now
   emits a LOOP DIURETIC OVER-TREATMENT alert (euvolemic + Furosemide≥120 / Torsemide≥50 /
   Bumetanide≥2), esp. relevant when adding SGLT2i.
9. (audit harness) distinctPicks still dedupes by med-NAME so a pure titration looks identical to
   keep — mitigated because dose-aware completeness now makes the titrate candidate out-SCORE keep
   (becomes topPick); not a separate code change.
All: 51/51 mistake audit + 81 scenarios + 17 red-team probes + typecheck + build green.

### Softness audit + aggressiveness fixes (2026-06-12) — still 81 scenarios
User flagged the engine as too "soft" (e.g. obese patients not recommended GLP-1 even with
unlimited budget). Ran an unconstrained audit (budget 999999, maxNew 4, tol 10, cost_sens 0)
across all scenarios comparing indicated vs displayed therapies. Three real mechanisms found
and fixed:
1. **Composite rewarded SMALLER regimens.** Guideline domain (15% × 20 ≈ +3/pillar) was
   out-weighed by cost/adherence penalties, so partial regimens out-ranked complete ones and
   the 3-slot display dropped the rest. FIX: **GDMT completeness bonus** (`COMPLETENESS_MAX=30`,
   in scoring loop) = `30 × (achievable indicated therapies present / achievable total)`. Slots =
   phenotype pillars (HFrEF: RAAS/BB/MRA/SGLT2i; HFpEF: SGLT2i + MRA) PLUS eligible
   disease-modifying adjuncts derived from `analysis.addableAdjuncts` ∩ {If Inhibitor, sGC
   Stimulator, Vasodilator, GLP-1, IV Iron} (symptomatic loop/thiazide/digoxin excluded).
   "Achievable" = a non-excluded formulary med exists (never penalize for a contraindicated
   therapy). Applied BEFORE the SBP/K+ penalties so safety still disqualifies. Stored as
   `gdmt_completeness` (0-1) on ScoredRegimen.
2. **Projected-SBP ranking penalty too punitive.** Was <90→−60, <95→−30 — made hemodynamically
   inert Digoxin out-rank SGLT2i for de-novo patients near SBP 100 (SGLT2i nudged projSBP to 94
   → −30). FIX: recalibrated to <90→−25, <95→−8 (COPERNICUS ≥85, PIONEER-HF ≥100; projected SBP
   is already the conservative pre-compensation value; hard gates input<90/display<85 unchanged).
3. **Display top-3 dropped complete/important options via 100-cap compression.** FIX:
   completeness-aware ranking `byScoreThenCompleteness` = overall_score, then `gdmt_completeness`,
   then UNCAPPED `raw_score` (preserves evidence/SF differentiation the cap erased). Cost is NOT
   a tiebreaker (must not override evidence). `raw_score` stored on ScoredRegimen.
Also fixed: **H/ISDN was wrongly offered to HFpEF** (the "no RAAS" branch fired for de-novo HFpEF
since RAAS isn't a HFpEF pillar) — now gated to `!isHFpEF` (A-HeFT is HFrEF-only); this freed the
display slot so GLP-1 surfaces for obese HFpEF (#3 = Dapa+Tirzepatide).
Results: warm de-novo HFrEF → SGLT2i leads (was Digoxin); obese HFpEF → GLP-1 surfaced; HFmrEF
→ SGLT2i no longer dropped. Remaining audit "findings" are all clinically correct: BB deferred
in congestion (don't initiate until decongested), SGLT2i deferred when volume-depleted, GLP-1
behind 4 pillars in HFmrEF (in adjunct list). **Finerenone-in-HFpEF assertion CORRECTED** (not
weakened): both finerenone (FINEARTS) and steroidal MRA (TOPCAT) are Class IIb HFpEF adjuncts, so
the test now requires nsMRA be eligible + surfaced (regimen or adjunct list), not strictly
out-rank steroidal — they tie within 0.1 raw because both SF bonuses hit the +15 normalization cap.
KNOWN LIMITATION: the SF normalization cap (+15) flattens finerenone (SF45) vs spironolactone
(SF18) — finerenone can't win on raw score; relies on generation order / surfacing.

### Decompensation under-treatment fix — warm vs cold (2026-06-12) — still 81 scenarios
A standard-of-care audit found the engine was NOT aggressive enough for the DEFAULT patient
(John Doe, LVEF 25 NYHA III, on RAAS+BB+loop, missing MRA+SGLT2i): the sole recommendation was
"reduce Carvedilol, add nothing." Root cause (proven, NOT affordability — confirmed at $5000
budget): `isAcutelyDecompensated` (NYHA IV, or NYHA III + >2kg + ≥2 findings) forced BB
down-titration; the candidate filter (`satisfiesForcedBbDownTitration`) then required EVERY
surviving candidate to reduce/remove the BB, but pillar-ADD candidates kept the BB at full dose
and were all filtered out → only the bare BB cut remained. Two fixes ("Both" option):
1. **Gate narrowed to hypoperfusion** (`analyzeCurrentRegimen`): `forceDownBB` now also requires
   `hasHypoperfusion` = cool extremities OR SBP<90 OR pulse pressure ≤25. Warm-and-wet (John Doe,
   SBP 100) CONTINUES the BB and diureses (ACC/AHA 2022); cold-and-wet still forces the reduction.
   BB *initiation* is still blocked for any decompensation (warm or cold).
2. **Forced reduction injected into add-candidates** (`generateCandidateModifications`, block "f",
   mirrors the contraindicated/redundant force-removal pattern): when `forcedBbDownTitrateNames`
   is non-empty, the BB dose cut is injected into every candidate not already reducing/removing/
   swapping it, so SGLT2i/MRA adds survive ALONGSIDE the cut. SGLT2i is beneficial in acute HF
   (EMPULSE/SOLOIST-WHF) and must not be suppressed.
Results: warm John Doe → #1 "Add Dapagliflozin" (BB continued at target). Cold NYHA IV → "Reduce
Carvedilol + Add SGLT2i + Add MRA". Scenario 'Existing BB Requires Down-Titration' given
'Cool Extremities' (now genuinely cold) + assertion strengthened to require a pillar add survives
the forced cut. De-novo/HFimpEF/A-HeFT paths already reached 4-pillar SoC (audit confirmed).
RESIDUAL: composite score still occasionally floats a degenerate single-drug option to #2 (e.g.
Eplerenone alone) — cosmetic, gaps/adjuncts panels surface everything indicated.

### Tool reframed: checker, not predictor (2026-06-12)
A literature + operationability review concluded the projection-and-ranking layer was the
least defensible, most authoritative-looking part of the engine (false precision from
uncalibrated constants). The tool was reframed as a **deterministic GDMT gap-and-safety
checklist with explicit uncertainty**, not an individual-outcome predictor. Six changes:

1. **CO-compensation out of safety gates** (`simulateModificationEffect`): Frank-Starling
   forward-flow offset is no longer subtracted from `sbpDelta`/`dbpDelta`. Projected SBP read
   by the display floor and penalty gates is now the **conservative pre-compensation value**.
   Compensation is surfaced as a rationale note only — it can never lift a projected SBP across
   a safety threshold.
2. **Iron-deficiency criterion** corrected to ESC 2021/IRONMAN/AFFIRM-AHF via `isIronDeficient()`:
   ferritin <100 (absolute) OR (ferritin 100–300 AND TSAT <20) (functional). TSAT<20 alone with
   ferritin >300/unknown no longer flags. Used in `analyzeCurrentRegimen` + main entry.
   (2026-07-05: moved to the shared `services/clinicalPredicates.ts` module.)
3. **Qualitative projections** per regimen (`buildQualitativeProjections`) — direction-only
   (improve/stable/caution/worsen) for remodeling, congestion, neurohormonal, BP, K+. No decimals.
4. **Trade-off labels** per regimen (`buildTradeOffLabels`) from domain sub-scores — replaces
   composite-score emphasis with cost / pill-burden / evidence chips.
5. **Categorical output** on `SimulationOutput`: `gdmtGaps` (indicated-but-missing pillars for
   phenotype), `missingDataNotices` (inputs not entered → inference withheld, no silent defaults).
6. **STRONG-HF follow-up calendar** (`buildFollowUpCalendar`) — Day7/Wk2/Wk4/Wk6 schedule,
   triggered when a disease-modifying class is initiated/up-titrated. Now a primary deliverable.

UI: `RecommendationCard` leads with Expected Direction + Trade-offs; raw projected numbers and
the composite score moved behind a `<details>` disclosure labeled "not a prediction".
`ResultsDisplay`/`App` render gaps, missing-data notices, and the follow-up calendar.

Note: `projected_patient` numeric fields are still populated (the verify harness reads
`projected_patient.sbp/.potassium/.lvef/.pulse`) — only the clinician-facing **display** is qualitative.

All 71 scenarios still pass; types + build clean. The harness tests internal invariants, NOT
clinical correctness — green CI ≠ clinical validation.

### Real-world robustness: incomplete data, inappropriate regimens, intolerances (2026-06-12)
Added handling for messy clinical reality. Now 77 scenarios (added 6).

- **Critical missing-data layer** (`auditCriticalData`, `valueUnknown`): physiologically-impossible
  0 / undefined treated as "not entered" for safety-critical fields.
  - LVEF unknown → **fail safe**: alerts only, no recs (phenotype undeterminable).
  - Potassium unknown → DATA REQUIRED alert + any RAAS/MRA **initiation/up-titration** gets a
    `POTASSIUM UNKNOWN` warning and −15 caution (the projected-K+ gate is meaningless at K+=0).
  - eGFR/creatinine unknown → DATA REQUIRED alert.
  - NT-proBNP unknown → neurohormonal domain scored neutral 50, not a false 100.
- **Inappropriate arriving-regimen alerts** (`detectInappropriateRegimen`): dual RAAS, dual MRA,
  non-DHP CCB (verapamil/diltiazem) in HFrEF (Class III harm), chronic NSAID in HF → explicit
  deprescribe alerts instead of silent output filtering.
- **Redundant-therapy correction (CLOSED gap, 2026-06-12)**: `computeRedundantCurrentMeds` picks
  the agent to KEEP (RAAS preference ARNI>ACEi>ARB; MRA keep steroidal, drop nsMRA) and the engine
  FORCE-REMOVES the duplicate from every candidate (same injection path as contraindicated meds).
  So a dual-RAAS / dual-MRA arrival now yields a *corrected single-agent regimen* (+ gap-filling),
  not alerts-only. Redundant meds are also blocked from titrate-up/swap and added to `removable`.
  `RegimenAnalysis.redundantCurrentMeds` carries the set. Scenarios: 'Inappropriate Dual RAAS on
  Arrival', 'Inappropriate Dual MRA on Arrival'. Now 78 scenarios.
- **Expanded class-attributed intolerance** (in exclusion block): bradycardia/AV block → defer all
  NEW beta-blockers (existing BB still continued); bronchospasm → avoid Carvedilol (keep β1-selective);
  GLP-1 GI intolerance → exclude GLP-1; sulfa allergy → loop/thiazide cross-reactivity caution alert
  (NOT excluded — ethacrynic acid noted as sulfonamide-free alternative). Matching is class-attributed
  to avoid cross-contamination (same principle as the H3 fix).

Harness note: every scenario title MUST appear in `ASSERTION_TITLE_MARKERS` AND have an assertion
block, else it fails via the orphan-assertion guard.

### Red-team pass — 3 real bugs found & fixed (2026-06-12)
`scripts/redTeam.ts` is a standalone adversarial harness (`npx tsx scripts/redTeam.ts`) — 12 probes,
auto-flags safety violations. Findings:
1. **Abrupt beta-blocker withdrawal** (HIGH): a BB force-removed for a new contraindication was
   dropped with no taper. FIX: any `remove` of a Beta Blocker now pushes a
   `BETA-BLOCKER DISCONTINUATION` taper warning (abrupt withdrawal = Class III harm).
2. **Decompensated HFrEF + contraindicated BB → ZERO regimens** (HIGH, the worst one): an acutely
   decompensated patient (forces BB dose-reduction) whose BB is also contraindicated (e.g. new
   asthma) had every candidate filtered out, because `satisfiesForcedBbDownTitration` required a
   `titrate_down` but the BB was force-`remove`d. FIX: a **removal now satisfies the forced-BB-
   reduction rule** (removal ⊇ down-titration). Patient now gets a proper BB-free regimen.
3. **Incoherent mod list** (MED): "down-titrate AND remove the same drug in one visit." FIX: when
   force-removing a med, strip any titrate/keep mods for that same drug from the candidate.
Plus **input plausibility bounds** (`validatePhysiologicBounds`): LVEF>80, K+>8 or <2, SBP>260,
eGFR>150, HR out of 20-250, Cr>20, BMI out of 10-80 → `IMPLAUSIBLE VALUE` verification alert (catches
unit-confusion / transcription typos that would otherwise drive confident output).
Probes that PASSED clean (good existing behavior): triple-RAAS reduction, pregnancy teratogen removal,
Furoscix blocked under furosemide allergy, MRA+binder at K+5.4/eGFR30, low-SBP HFrEF still offered GDMT.
Now 80 scenarios (added 2 red-team regressions). CAUTION when writing red-team checks: a 0-regimen
result can vacuously pass a check that needs a regimen to inspect — always assert non-empty first.

### Red-team round 2 + asthma granularity + adjunct surfacing (2026-06-12) — now 81 scenarios
Extended `scripts/redTeam.ts` to 16 probes (scoring-gaming, budget $0, race/A-HeFT, qualitative-projection
sanity, dialysis eGFR, mild-asthma BB selection). Two improvements made:
1. **Mild/moderate asthma BB granularity**: added comorbidities `Asthma (Mild/Moderate)` and `COPD` to
   `RELEVANT_COMORBIDITIES`. Non-selective **Carvedilol** is now contraindicated in mild/moderate asthma
   (in addition to severe); β1-selective **Bisoprolol/Metoprolol Succinate** remain available (Bisoprolol
   preferred via special_feature) with an `ASTHMA + BETA-BLOCKER` monitoring warning. Severe asthma still
   excludes ALL BBs. Scenario: 'Mild Asthma BB Selection'.
2. **Eligible-adjuncts surfacing** (`buildEligibleAdjuncts`/`describeAdjunct` → `SimulationOutput.eligibleAdjuncts`):
   criteria-met adjuncts (H/ISDN A-HeFT, ivabradine SHIFT, vericiguat VICTORIA, IV iron, GLP-1, finerenone,
   thiazide) are now surfaced as a labeled list with evidence EVEN IF they don't rank in the top-3 picks.
   Fixes the gap where a Black NYHA III HFrEF patient's A-HeFT H/ISDN indication was silently absent (it was
   eligible/not-excluded but never displayed). Rendered as a violet "Eligible Adjuncts to Consider" panel in
   ResultsDisplay; threaded through App.tsx. gdmtGaps = missing PILLARS; eligibleAdjuncts = met ADD-ONS.
Residual accepted: composite score still occasionally favors a minimal correction as the #1 pick (mitigated
by gaps + adjuncts panels surfacing everything indicated).

### Critique-response hard-gate pass (2026-06-12) — still 81 scenarios
External first-principles critique argued safety/eligibility should CONSTRAIN scoring, not
participate in it. Most of it was already addressed (hard gates, data audits, dedicated
exclusion pass). Three genuine gaps were closed:
1. **Nitrate + PDE5i now an absolute exclusion** (was DDI warning only): H/ISDN
   `contraindications` returns true when Sildenafil/Tadalafil in `external_medications`, so the
   formulary filter drops it AND `detectInappropriateRegimen` emits an `INAPPROPRIATE THERAPY`
   alert that force-removes an arriving nitrate. Scenario 'Nitrate + PDE5 Exposure' flipped from
   "nitrate displays WITH warning" to "nitrate never displays". New global invariant in harness.
2. **Implausible values now HARD-STOP** (was flag-and-proceed): `validatePhysiologicBounds`
   non-empty → return alerts only. LVEF 99 previously classified HFpEF and produced confident
   recs off a typo. 'Implausible Lab Value' assertion now also requires zero regimens.
3. **Projected bradycardia display floor**: HR < 45 added to `displaySafeRegimens` filter +
   NO-DISPLAY-SAFE alert + global harness invariant (matched the existing SBP/K+ floors).
Plus: **K+ binder rescue no longer exempt from the dangerousWarnings penalty** — "Binder
Required" now counts as residual risk, so a rescue-dependent regimen ranks below an equal one
that needs none (mitigates "mitigation erases baseline risk" critique). FAQ/README/CLAUDE.md
safety sections updated. Critiques NOT actioned (judged out of scope / already-handled):
splitting the composite score into a non-compensatory lexicographic model, and building a
structured evidence-strength object model — the trade-off chips + concordance table + gaps/
adjuncts panels already surface dimensions separately; composite is behind a "not a prediction"
disclosure. Reframing to full rule-engine would be a rewrite, logged as residual.

### Declarative framework refactor — Phases A & B (2026-06-12, behavior-preserving)
**Phase A — `DRUG_CLASS_REGISTRY`** (top of simulationService.ts): single source of truth keyed by
drug_class with `{ group, dbpRatio, flags }`. `getMedicationClassGroup`, `getDbpRatio`, `RAAS_CLASSES`,
`DIURETIC_CLASSES`, `VOLUME_SENSITIVE_INTENSIFICATION_CLASSES`, `DISEASE_MODIFYING_CLASSES` all DERIVE
from it (via `classesWithFlag(flag)`). Adding a class = one registry row + formulary entry (was: grep-and-
patch ~80 inline `drug_class === '...'` branches). flags: raas | mra | diuretic | disease-modifying |
volume-sensitive-intensifier. Behavior-preserving — memberships copied exactly.
**Phase B — `CONCORDANCE_TABLE`** (evidence as data): phenotype × pillar → `{ base, targetBonus, recClass,
trials }`. The three former hardcoded phenotype branches in `calculateGuidelineConcordanceScore` are gone —
replaced by one generic pass (`classifyPhenotype` + `pillarsPresentAtTarget`). Points calibrated to exactly
reproduce prior scores (Class I = 20-22, IIb = 8-13); recClass + landmark trials now attached as data.
`describeConcordance()` surfaces "Guideline: <pillar> — Class <X> (<trials>)" into each regimen's rationale.
Adding/restating a pillar or phenotype is now a data edit in the table. Both phases: 81 scenarios + 17
red-team probes + typecheck + build all green. Red-team probe 17 locks evidence-surfacing + concordance
consistency. NOTE: Phase-B recClass labels are metadata only — changing a label does NOT change the score
(points are separate); to change scoring, edit `base`/`targetBonus`.

## Adversarial review 2026-11-12 (record: docs/adversarial-review-2026-11-12.md)
- `npm run fuzz` (scripts/fuzzSweep.ts, in `gate` and `ci`) is the fastest way to find a class of defect: seeded random patients, invariants restated in the
  test (do NOT import engine class lists into it), consistency checks (reorder the regimen, flip ranking mode / care priority, re-enter option 1). Reproduce one
  patient with `randomPatient(seed)`. Every code fails the sweep, including `ADVICE_REVERSED_NEXT_RUN` (it was a watched code until the second pass; 0 reversals in 45,000 patients).
- Recurring root causes to look for first: (1) `Number()` on a combination strength ("24/26") is NaN and silently disables a numeric rule: use
  `comparableDailyDose` for ordering; (2) a rule enforced on "add" but not on swap-in / titrate / rescue / the combination of two changes: put the check on the
  finished candidate (`structuralProblems`) or in eligibility; (3) scoring that penalizes the patient's EXISTING state rewards cutting drugs: charge baseline
  warnings to every option (`baselineDangerWarnings`) and read bands on the lower of projected and entered; (4) anything decided by array order or by the last
  bits of a float sum: sort by name, round projections; (5) a fact declared on one drug of a class (anuria, hypokalemia caution).
- Engine code may hold no drug names (verify invariant): allergy brand names live in `ALLERGY_ALIASES_BY_DRUG` in constants.ts and reach the engine as
  `facts.allergy_aliases`.
- Projected potassium: the renal multiplier now applies to RISES only (`kPair` in effects.ts), so falls are plain size and there IS a low floor (hidden below 3.0 when the option lowers potassium; `minProjectedPotassium`).
- The high potassium display floor is absolute; the SBP and HR floors are baseline-aware (a regimen is hidden only if it worsens the value).
- Open items the owner has not decided are listed at the end of the review record ("Still the owner's call").

## Second pass 2026-11-12 (all 17 open items fixed; table in the review record)
- Fixtures: the form recomputes eGFR/BMI on load, so `data/scenarios.ts` runs every fixture through `reconcileDerivedFields` (shared `derivedFields` in
  clinicalPredicates). Without it the browser runs a different patient than verify checks. Verify asserts every fixture loads unchanged; a new fixture with
  an eGFR or BMI that does not match its creatinine/height is silently rewritten, so author creatinine/height to fit.
- Rescue additions (binder, iron) never discard a candidate: if they break the per-visit limit or the budget the option is scored without them. Discarding
  removed "mandatory changes only" and caused self-reversal.
- Tie-break order (selection.ts): displayed score, coverage, unrounded score, cost, FEWER CHANGES, then alphabetical. "Fewer changes" must stay above
  alphabetical or a pointless dose cut can win a tie.
- One potassium ladder: a RAAS increase is held above 5.2, same as a new start (verify invariant: an increase is never allowed where a start is held).
  A binder in use is not reduced while measured potassium is 5.0 or higher. Both are engine policy, listed as owner's calls.
- Label vs guideline differences are data (`facts.source_differences`), shown on the option and the formulary card. Vericiguat start follows the label (5 mg);
  losartan target is 150 mg (ESC). Add a new difference as data, not as engine text.
- `side_effects` rates are display-only; verify fails if engine code reads them. Do not use them to score.
- Patient cost is capped at the cash price in `getDrugPrices`; `npm run audit:pricing` is in gate and ci. Entresto Medicare table copay 74 stays in the table.
- Intolerance reasons live in one table (`INTOLERANCE_TABLE`); cautions are unpenalized "Intolerance history:" warnings. Every selectable option must be read
  by the engine (verify fails otherwise; `DISPLAY_ONLY_OPTIONS` is empty). Do not re-add CKD or Obesity checkboxes.
- `RULESET_VERSION` (services/rulesetVersion.ts, now 2026-11-12.2) must be bumped whenever engine output changes; it is printed on copied notes.
- scripts/verifyScenarios.ts is near TypeScript's control-flow size limit: put new invariants in scripts/optionInvariants.ts / optionScenarioChecks.ts.
- Gate after this pass: verify 371/0, golden 1032 runs, audit:hundred 100/100, audit:mistakes 51/51, audit:red clean, audit:pricing OK, fuzz no violations.

## Third pass 2026-11-12 (commit fa34d68; handoff: docs/HANDOFF-2026-11-12.md)

- Method that found the most: follow the top option visit after visit with unchanged inputs. A cycle means some state penalty or threshold is escaped by reversing the previous step. The sweep now does this for 30 visits (`OSCILLATION`).
- Recurring root cause, now seen four times (SBP band, HR band, baseline warnings, MAP surcharge): a penalty on the patient's EXISTING state that an option escapes by cutting a drug. Rule: read the lower of projected and entered value, or charge it to every option. The potassium band is the deliberate exception (lowering potassium is the treatment).
- A forced edit must satisfy every other forced-edit filter: the forced beta-blocker reduction filter did not accept a forced switch, which emptied the page. When adding a forced action, check `generateCandidateModifications`' final filter.
- `eligibleDoses` no longer trims by age. Do not reintroduce a count-based ladder cut; a per-drug age cap belongs on the entry with a source.
- Rule E20 and the eGFR-below-20 increase hold are engine policy derived from the ESC "stop and seek advice" text; owner has not reviewed them.
- Alerts are written before options exist. Any alert sentence that says what "the plan" does must go through `reconcilePlanAlerts`.
- Open, in priority order, in the review record: flat RAAS potassium effect (and binders attached to dose reductions), MRA kidney thresholds on continuation, completeness credit vs renal caps, dose-reduction steps and wording.
- Reviewer probe scripts lived in a session scratch directory and were not kept; the review record carries enough detail to reproduce each open item.

## First-principles scoring model (2026-11-16; record: docs/first-principles-model-2026-11-16/README.md)

### Gotchas
- **Rule set 2026-11-18.1 (owner: "implement the recommended changes and run them as one package").** Record: `docs/owner-decisions-2026-11-18/README.md`. Starts are capped at the best dose the patient may be given and increases earn the credit at the dose reached (`planCreditsFor`, `highestAllowedDose`); credit floor = dose / own-trial dose; priors are per outcome and a prior row is distinct by SOURCE plus numbers (never by drug class: that double counted one pooled MRA analysis); beta-blocker death rows are keyed by current rhythm (`population_key`, derived rows carry `source_of` on the pooled row); harm levels now include `classAverage` and `notMeasured` (charges nothing, always shown in words); a harm row can be conditioned on a drug class being in the option (thiazide-type and metolazone creatinine rows need a loop).
- **Prior estimator fixed 2026-11-19 (E13):** the zero-centred estimator now divides by the sum of the weights (death 0.0288 -> 0.0262, hospitalization 0.0935 -> 0.0853, symptoms 12.559 -> 7.280 on the 2026-11-18 tables; 0.0244 / 0.0817 / 6.198 on the final tables). It changed 48 first options on its own.
- **Test only on the reference runs and you will miss things.** The swap bonus and the band penalties changed nothing in 1,032 reference runs and changed first options in 15 and 39 of 6,000 random patients. Any claim that a number is inert needs random patients.
- **The shared check fixture's default rhythm is AFib**, so a check that does not set a rhythm is testing an atrial fibrillation patient (beta-blocker death row 0.79, not 0.64).
- **Reference cases compare numbers to 1e-9, not byte for byte** (`NUMBER_TOLERANCE` in `scripts/goldenMaster.ts`, same precision as `stable` in `selection.ts`). The measured model takes `Math.log`/`Math.exp` of relative risks, and those differ in the last binary digit between this Mac (arm64) and the Linux x64 machine that runs CI: commit 02cf246 passed the whole gate locally and failed CI on four raw scores at the 15th significant digit (Node 22 on the Mac did NOT reproduce it, so it is the processor, not the Node version). Text, structure and key sets are still exact, and a self-check inside the script fails if the tolerance is loosened. A green local gate therefore does not prove CI; check `gh pr checks` after every push.
- Header comments of `scoreModel.ts`, `outcomeBenefit.ts`, `harmBurden.ts`, `selection.ts` and `scoring.ts` and the `WEIGHT_PROFILE_META` descriptions were brought to the six-factor model at the final pass 2026-11-16 (comment/text only; `npm run golden` stayed byte-identical). `harmBurden.ts`'s own `score` field is still `100 - burden`; the side_effects domain uses `sideEffectScore` (burden / 2).
- The notes-resolved files in `docs/harm-evidence-2026-11-15/` describe the table BEFORE merge rulings R7-R9; `data/harmEvidence.json` is current (e.g. loop hypokalemia is now a 6.2 sibling row; ARB syncope and eplerenone gynecomastia are no longer upper bounds).
- Dose anchors carry a `unit` and a check (`measuredModelChecks.ts`) asserts each lies inside its drug's dose range; the digoxin anchor was once 0.125 (mg) against a mcg formulary (found by review, fixed: 125 mcg/day). Keep the check.
- `guideline:report` rewrites `docs/outcome-evidence-2026-11-15/guideline-reproduction.txt` every run. Targets are TARGET MET/MISSED lines, never a failure.
- Congested loop rows apply only when `hasCongestion(patient)`. Loops have no measured dose relation: credit 1 at any dose (the old c0 for an unchanged loop in a congested patient was removed). Keeping a loop in a congested patient must score above removing it (hard check in `measuredModelChecks.ts`); congestion relief by dose is not modelled.
- Unknown patient values are charged as the higher-risk case (`harmBurden.ts`: sex-specific rows, multipliers with ratio above 1); `unknown_assumptions` feeds the drill-down. Never turn this back into "not applied".
- `guideline:report` compares with the frozen `data/golden/guideline-baseline-a6cb28f.json`, not the live golden reference (which was refreshed with the new engine).
- The UI computes three comparisons the engine does not output (symptom change, burden change, "at today's doses" versus current) with engine functions and rebuilds the current regimen from the option's modification set; a UI check asserts the rebuilt regimen equals the patient's for every scenario.
- `SPECIAL_FEATURES` still appears in raw-score ledgers: it carries only the forced-swap +15 (normalized, clamped to 12). Special-feature `points` in `constants.ts` are retired documentation.
- `components/evidenceMatrix.ts` parses `docs/evidence-matrix.md`: a table row must have exactly 8 cells split on " | " (no pipes inside cells) or it becomes a note; `## ` starts a section.
- UI display model file is `components/expectedEffectModel.ts` (not `expectedEffect.ts`: casing collision with `ExpectedEffect.tsx`).

### Decisions worth remembering
- Evidence labels exist so extrapolation is never presented as a finding; "assumed neutral" is a decision, not a result.
- Owner decisions still open are numbered in README section 10 (ordered by estimated influence: titrated valuation, weights, side-effect scale, upper-bound rows, loop rows, shrinkage, class limit, finerenone at LVEF 41-49, KCCQ anchor, c0, safety penalties, swap +15, beta-blocker figure, interval widening, weak harm rows, SOLVD denominator, baseline risk).
- Ruled 2026-11-16: section 10 item 5, in the owner's words "use the Cochrane diuretic figures for congested patients". The engine already did this (no output change). Not covered by that ruling: how the figures are precision-weighted, the neutral rows for non-congested patients, full loop credit at any dose.
- Attribution rule: write "owner ruling" only for something the owner said (the four quotes in README section 1). Decisions Claude made while building are "controller ruling". On 2026-11-16 about 40 labels in `data/outcomeEvidence.json`, code comments and README section 6a had this wrong (including a sentence quoted as the owner's that Claude wrote) and were corrected; sub-agent briefs had passed controller rulings on as owner rulings.

### Round 1 evidence repair (2026-11-19)
- Record: `docs/expert-review-2026-11-19/evidence-status.md` (every row, what it was checked against, first options touched; regenerate with `influence.ts` then `make_evidence_status.py`). Patches were applied from scripts outside the repository; the data files are now the record.
- Never fill a gap from memory: a figure enters a table only if its source text was read (PubMed abstract, PMC full text, DailyMed label, ClinicalTrials.gov results entry). TOPCAT all-cause death 0.91 (0.77-1.08) comes from the ClinicalTrials.gov entry NCT00094302, not the NEJM abstract.
- A table row that is copied across drugs must keep one basis; the prior counts only `trial`, `meta_analysis` and `subgroup` rows with an interval.
- Sodium zirconium cyclosilicate and patiromer no longer share a hospitalization row (the K+ binder sibling check is deliberately relaxed for that outcome).

### Round 7 fixes (2026-11-21, rule set 2026-11-21.6; checks `scripts/engineReadinessR7Checks.ts`, `scripts/verifyR7Ui.tsx`)
- Alert sentences that say what the options do, or that a drug stays, are tested against every displayed option (`reconcilePlanAlerts`, explain.ts). The recurring fault class of rounds 5 to 8 is a sentence that is false of the patient or of the options on the same screen: fix it as a class with a generated check, never as one case.
- Dosing-burden label compares with the regimen now; cost label states the figures; adjunct lines name their drug; staged monitoring rows name the drug the rule holds; one angioedema predicate for the comorbidity, a stopped drug and the allergy box; a typed allergy sentence is read word by word; a started drug is judged on the regimen the option produces.
- Never run `npm run golden:update` without the owner; the controller refreshes the reference after each verified round.

### Round 8 fixes (2026-11-22, rule set 2026-11-22.1; checks `scripts/engineReadinessR8Checks.ts` (sweep `scripts/engineReadinessR8Sweep.ts <mode> <firstSeed> <count> [paths]`), `scripts/verifyR8Ui.tsx`)
- Safety: the round 7 start rule (`startBlockedOnProducedRegimen`, candidates.ts) emptied the screen for a patient taking a GLP-1 drug they are allergic to. A start-only (`indication`) check is not re-applied to a switch inside a class; a forced switch whose replacement cannot be started becomes a plain removal (`forced_reason` on the modification); the rule never empties a list (counterfactual toggle `START_RULE.enabled`, check `x11`); a drug it keeps out of every option is named in the withheld list (rule id E13); ALLERGY CONFLICT is raised on every path (`allergyConflictAlerts`).
- The allergy reader (allergy.ts) splits an entry at every separator and reads each part; combination products (sacubitril/valsartan, hydralazine/isosorbide) are recognised first; a salt or modifier word alone names no drug; swelling of the face, lips, tongue or throat beside an ACE inhibitor, ARB or ARNI is read as angioedema (the token `angioedema` is added to the expanded set); an entry longer than a bare name says how it was read. Negated, tolerated and family-history sentences still exclude (conservative, stated on screen).
- Duplicate clean-up: equal doses say so and name the tie-break. One doses-a-day count (`dosingProfile`, regimenUtils.ts): a single course dose is not a daily dose; the dosing-burden SCORE uses its own complexity figure (effects.ts) and is unchanged. Net loop dose (`loopDoseEffect`): a raise is a rise over everything the patient takes; the clean-up of a duplicate is read as T2 for the other categories.
- A drug the patient takes is never told to be "started" (E15 reason and the staged potassium row); potassium rows and cautions follow the alerts (`K_ON_RAISER_ROW`, `elevatedPotassiumNoRaiserAlerts`); stop-screen "no medication change" wording follows the TEXT of the alerts (`alertTextAdvisesDrugChange`), not a list of headings.
- Gotcha: a test-only toggle (`START_RULE`) exists in candidates.ts for the counterfactual; never set it off outside a check. `planForOption` (resultsModel.ts) takes the deferred monitoring rows from the top plan, not from the excluded list, so a row built for this patient is the one shown beside option 2 or 3.

### Round 10 fixes (2026-11-22, rule set 2026-11-22.3; checks `scripts/engineReadinessR10Checks.ts` (sweep `scripts/engineReadinessR10Sweep.ts <mode> <firstSeed> <count>`), `scripts/verifyR10Ui.tsx`)
- Behaviour: Furoscix alone is not an oral loop for the START rule (`onAnyOralLoopForStart`); a forced loop switch is allowed in the cold state when congestion is recorded; an option with no loop for a congested patient carries a warning with the true cause; the "no oral loop available" note is not shown on an option that starts, switches to or raises a loop.
- Gotcha: the R9 Furoscix co-removal block must act only on an add-on the patient TAKES (`currentRegimen`); applied to a candidate that ADDS Furoscix it turned that candidate into a plain removal and changed budget-fallback option lists (seeds 40121150, 40120013).
- Wording that is now a check: a removal at the lowest dose says it is withheld; no-option alerts say "No medication option is shown / proposed" (HF-PRES-003 in the matrix: the scope-condition, limited-review and print variants carry their own cause sentence instead of the generic one); potassium 5.5 to 5.9 on a renin-angiotensin drug or MRA always has an alert naming the value (`elevatedPotassiumOnRaiserAlerts`); no displayed string says "engine".
- The reference comparison is refreshed by the controller after each round; do not run golden:update in a fixing session.

### Round 9 fixes (2026-11-22, rule set 2026-11-22.2; checks `scripts/engineReadinessR9Checks.ts` (sweep `scripts/engineReadinessR9Sweep.ts <mode> <firstSeed> <count>`, mode `z11`), `scripts/verifyR9Ui.tsx`)
- Safety: a forced removal of the last oral loop diuretic left Furoscix without an oral loop, `structuralProblems` dropped every option, and the screen was empty (an allergy, intolerance or contraindication to a loop diuretic taken with Furoscix). Fixed in `candidates.ts`: the add-on is removed in the same option with the reason stated. The guarantee sweep (`z11`) builds every (drug, allergy / intolerance / contraindication) case with the drugs that depend on it or pair with it (read from `structuralProblems`, no hand list) on random background patients and requires options wherever the entry-free run had options and every option to stop the drug. Other routes to "0 candidate regimens built" found by instrumenting `acceptable()`: only a patient who takes no drug and has every start excluded (no candidate exists at all), reported with a reason alert.
- Text that is generated, not typed: a forced switch's reason is inserted by `reasonBesideSource`; any change line's parenthesis with a parenthesis inside, or over 170 characters, is cut to `shortLineReason`; totals of loop diuretic dose come from `loopTotals`; the no-option sentence is `NO_OPTION_SENTENCE` (whyFirst.ts), and nothing else on such a screen may say a change is not proposed.
- Gotcha: `loopDoseEffect` now compares total oral loop doses strictly (a duplicate clean-up that lowers the total is "lowers", not "unchanged"); R8 sentence checks were rewritten for it.
- Open, report only: Furoscix beside an oral loop is deliberately not a duplicate (gates.ts); a recorded beta-blocker bronchospasm blocks new carvedilol starts only (`currentMedIntoleranceReason` has no bronchospasm branch; the carvedilol label contraindicates bronchospastic disease); the duplicate "Switch" line of seed 30000758 did not reproduce in the engine.

### Round 11 fix pass (2026-11-24, rule set 2026-11-24.1; checks `scripts/engineReadinessR11Checks.ts`, `scripts/verifyR11Ui.tsx`, discard run in `scripts/verifyBrowserSession.mjs`)
- Words and added alerts only (rulings B1 to B7, C1 to C8, controller's, not the owner's); the reference comparison showed no changed first option, option set, order, eligibility or score. Round 11's minor findings 1, 2, 3, 5, 6, 7, 8, 9 fixed; item 4 (cold forced loop replacement is the first eligible loop; panel question 29) and item 10 (engine-only states) stand.
- Gotchas: a held or completed loop record blocks a loop start or raise class-wide (a panel matter), so the note must name that cause (`heldLoopCause`, candidates.ts); a held drug that matches an allergy gets no ALLERGY CONFLICT (it is not current) but its EXPOSURE HISTORY sentence names the allergy; the "Discard the entered case?" prompt (`DiscardConfirm.tsx`, `caseIsTouched`) must not fire for a blank case or an unmodified example.

### Round 12 fixes (2026-11-24, rule set 2026-11-24.2; checks in the "R12 SECTION" of `scripts/engineReadinessR11Checks.ts` and `scripts/verifyR11Ui.tsx`)
- Verdicts: clinical and screen ready, engine not ready on one fault. An exact 50% creatinine rise (0.8 to 1.2) was computed as 49.999999999999986% and failed "50% or more". `assessCreatinineChange` (renalChange.ts) now rounds the rise and the derived eGFR fall to six decimals once (`round6`) and every consumer reads them (D1, the only ruling that can change a band, and only exactly on a threshold).
- Also: potassium is read to one decimal on every engine path (`roundedPotassium`, gates.ts; 8.01 to 8.04 reads as 8.0); an open discard prompt closes on any phase, step, view change; `caseIsTouched` compares an example after the form's own derivations (`withFormDerivations`); "nonsteroidal MRA" replaces "nsMRA" everywhere displayed.

### Round 13 fixes (2026-11-25, rule set 2026-11-25.1; checks in the "R13 SECTION" of `scripts/engineReadinessR11Checks.ts` (`R13_ONLY=1` runs just them) and `scripts/verifyR11Ui.tsx`)
- Verdicts: clinical not ready, engine and screen ready. Current minus dry weight was compared in floating point in about a dozen places (dry 63.0 / current 64.0 read as not congested; 63.4 / 64.4 as more than 1.0 kg above). Fix: `weightDifferenceKg` / `weightAboveDryKg`, `pulsePressureMmHg`, `bunToCreatinineRatio` in `services/clinicalPredicates.ts`, each rounded to six decimals once; `kgText`, `creatinineText` and `pctFigure` print figures that do not contradict their criterion.
- E3: the held-loop clause is printed only when the same patient with the held and completed loop records removed still has no loop step (`loopStepWithoutRecords`, simulationService.ts; one extra engine run, memoised). E6 (controller): the volume score uses the rounded difference for the penalty too and rounds the penalty to six decimals before the integer rounding (693 volume points moved by 1 in 20,000 patients; no overall score changed).

### Round 14 (2026-11-25, rule set 2026-11-25.1): CLEAN, no code change
- All three reviewers ready. Minor findings left unfixed (listed with files in `docs/expert-review-2026-11-19/README.md`): held-loop clause shown when a passing step is not among the three options (5% to 9% of clause outputs), modal volume arithmetic one point off (lines not displayed), MAP and ferric carboxymaltose weight printed rounded, two-decimal potassium and BUN, POOR PERFUSION alert omits BUN/creatinine, fuzz seed 913377 (item 72). New panel question 33 (congested, narrow pulse pressure, up-titration first) is in the README only.
- Rulings of rounds 11 to 13 are the controller's, not the owner's; never call them owner rulings.

### JSON input form (2026-12-06, no output change; checks `scripts/jsonInputChecks.ts`, run by `npm run verify`)
- `generateAndScoreModifications(input)` accepts one JSON string or parsed object `{"HeartFailurePath": {"patient", "availableMeds", "prices"}}`; the three-argument form stays (UI and tests). Both call `scoreModificationsFor` in `simulationService.ts`; the dispatch is on argument count (one argument is JSON, so a one-argument legacy call is no longer valid).
- `services/engine/jsonInput.ts`: `decodeHeartFailurePathInput` (Step 0), `encodeHeartFailurePathInput` (inverse, used by tests and to write files), `firstJsonSyntaxError` (finds the line and column of the first syntax fault; Node's message no longer carries a position).
- Decisions: arrays for Sets (a Set is also accepted from an in-process caller); a drug is `"med": "Name"` (or `{"name"}`) and Step 0 rehydrates it from the formulary; nulls are stripped (JSON has no undefined); the envelope accepts only the three fields; bad input returns `INPUT ERROR` alerts and no option, never throws; `recorded_medication_exposures` and `medication_list_incomplete` are engine-owned and not written or read.
- Not changed: the engine's range and consistency checks stay in `inputContract.ts`/`gates.ts`; `App.tsx` and the scripts still use the three-argument form.
- `docs/batch/example-input.json` is generated from a scenario by the encoder, and a check runs it.

### Shared input bounds and step-0 derived fields (2026-12-06, rule set 2026-12-06.1; checks `scripts/inputBoundsChecks.ts`, run by `npm run verify`)
- Why: numeric limits were written twice (form and engine) and eGFR, BMI and the AFib comorbidity were derived only by the form, so a batch or direct engine call could differ from the same patient entered in the UI.
- `services/engine/inputBounds.ts` is the one table (`INPUT_BOUNDS`, `rangeErrors`, `rangeMessage`, `systolicNotAboveDiastolic`); the form, step 0 and the implausible-value stops (`gates.ts`) read it. 0 means "not entered" for every field. Never write a limit anywhere else.
- `withDerivedFields` (`inputContract.ts`) fills a blank eGFR and BMI and adds the AFib comorbidity in step 0; the form calls it with `overwrite` so edits update the fields. An entered eGFR or BMI is kept by the engine.
- Behaviour changes: SBP 251 to 260, DBP 151 to 200 and creatinine 15 to 20 are newly implausible; the age error says the model is limited to adults; a blank eGFR with a creatinine is derived, so "eGFR not entered" no longer appears there and renal-dependent starts withheld for that reason can be offered; potassium keeps raw-in-form versus rounded-in-engine.
- Test rewrites (none weakened): `r3Generator.ts` (no blank eGFR beside a creatinine; BUN kept within the limit), R6 V10, a `fuzzSweep.ts` invariant (a derivable eGFR counts as known), R4 W6a sample 600 to 1,200 at the same threshold, the version pins in R11 B0 and measuredModelChecks C8.
- `npm run golden`: 87 of 1,032 runs differ, all the AFib comorbidity echoed in `projected_patient.comorbidities` (plus the rule set); refresh only through the controller.
- Not part of the in-app FAQ: that tab lists clinical rules with sources, and this change is input handling.
- `utils/run_all_tests.sh` runs every test and audit from any directory (`--skip-fuzz`, `--stop-on-fail`).

### Durable lesson: computed quantities against round-number thresholds
- A comparison of a COMPUTED quantity (a difference, ratio, percentage or product of entered numbers) against a round-number threshold must be rounded once, where it is computed (six decimals), and every comparison and every printed figure must read it from that one helper. Never subtract two entries or divide in place. Rounds 12 (creatinine rise), 13 (weight difference, pulse pressure, BUN/creatinine ratio) each found a new instance.
- Random patients almost never land exactly on a threshold, so random sweeps and the earlier rounds missed these. Checks must aim generators AT the thresholds (every dry weight in 0.1 steps at offsets 1.0, 1.04, 0.96, 2.0; creatinine pairs exactly 50% apart) and compare against an exact integer-arithmetic oracle, and each oracle must be shown to fail on the old code.
