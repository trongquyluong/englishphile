# PR21B execution ledger

## Scope and boundaries

- Branch: `phase2/21b-listening-human-review`.
- All provider work remains isolated to the approved Preview environment. No Production project, database, deployment, account, content, Blob, or environment was accessed or changed by this remediation.
- The existing sole review session remains preserved. This remediation does not create, delete, assign, transition, or otherwise mutate a review session.
- Human-device evidence remains pending human attestation; no Task 7 or Task 8 result has been inferred or entered by automation.

## Task 6 follow-up: detail-page availability

Status: local correction verified; the single explicit Preview deployment attempt failed during build before an application route was produced.

Evidence-supported root cause: the detail-page RSC artifact traced the native image-validation dependency used by evidence upload handling. In the deployed function this caused native module loading to fail before the detail page could render.

Ruling: move only upload-intent issuance from the detail-page Server Action to the existing protected evidence-upload route, retaining feature gating, stored-admin/owner authorization, same-origin validation, parser validation, idempotency, and lifecycle-service enforcement there — the route already owns upload protocol work — cost if wrong: a valid evidence upload could fail closed until corrected.

Ruling: require the browser to accept only a bounded upload-intent DTO whose MIME matches both the submitted request and its evidence-kind allowlist, and map unreadable or malformed successful responses to the existing generic error — preserves fail-closed behavior at the browser boundary — cost if wrong: valid malformed provider/API responses could be rejected rather than trusted.

Ruling: assert the Next runtime artifact itself excludes native `sharp` dependencies from the detail-page trace, including Windows-formatted trace paths — source-tree checks cannot prove serverless function packaging — cost if wrong: platform packaging regression is caught before Preview use.

## Verification record

- Artifact regression: PASS. It builds a credential-free isolated copy, verifies the canonical eight-question pack is readable from each required runtime artifact, and verifies the detail page excludes native evidence dependencies.
- Listening focused suite: PASS before final hardening (32 files; 651 passing tests; 14 configured skips).
- Full suite after final hardening: PASS (133 files; 2,208 passing tests; 22 configured skips).
- Scoped lint (`src` and `scripts`): PASS.
- Independent reviewer: PASS after follow-up review; no authorization, session-mutation, role, or transition finding.
- Repository-wide `typecheck`, `lint`, and `build` remain blocked by an unrelated, untracked duplicate workspace directory that is intentionally untouched. The isolated artifact build above typechecks and builds the application source without that external directory.
- The explicit isolated Preview deployment failed for the same external duplicate workspace directory before application runtime. It has no custom-domain association and was not promoted. No replacement deployment was attempted.

Ruling: add a minimal Vercel upload exclusion for only the external duplicate directory and the separately protected walkthrough file — the failed deployment proves the CLI upload includes the duplicate directory, while neither item belongs in a deployment artifact — cost if wrong: the next authorized Preview build could omit only local, non-application files.

## Next safe action

The next deployment requires a fresh authorization because the one deployment attempt allocated to this correction has been consumed. After that authorization, create one explicit isolated Preview deployment of the corrected source, verify its identity and application output, then require a normal tester-admin sign-in before opening the preserved existing session detail page once. Do not create another session.
