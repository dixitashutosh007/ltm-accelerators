# Cost IQ methodology governance

> **Assurance level: owner-approved, AI-advised; not independently reviewed.** One person (the methodology owner) approves. ChatGPT gives advisory findings and cannot approve. Claude implements and acts on GitHub with the owner's credentials, so GitHub records cannot show whether the owner or Claude took any step. The owner's decision is a procedural control, not an authenticated one.

This document governs changes to Cost IQ's methodology and to the controls that check them. It is separate from release governance: the Cost IQ release gate (`release.cjs`, the D4 control) and release eligibility are not changed by it. Operating model: Revision 8 of the Phase 2 increment 2A specification, accepted by the owner for the controlled pilot.

## 1. Limits of this assurance level

- There is no independent human review. The decision rules below check that a decision was recorded in the agreed form, under the methodology owner's GitHub account, for the exact content merged. They do not show who was at the keyboard.
- Claude never posts an owner decision, never approves and never merges. This is a working rule Claude follows; GitHub cannot enforce or verify it, because Claude uses the owner's credentials.
- ChatGPT's findings are advice. They are recorded only as the owner supplies them, never written or summarised by Claude.
- Comments can be edited or deleted by anyone with write access. Edits to a decision or advisory comment fail the checks, and the evidence record keeps a SHA-256 of each body so later edits are detectable; deletion cannot be prevented, only detected on re-verification.

## 2. Roles

| Role | Who | What it does |
|---|---|---|
| Methodology owner | `dixitashutosh007`, listed in `governance/cost-iq/methodology-people.json` | Decides; posts the owner decision; merges in the GitHub interface |
| Advisor | ChatGPT (`approves: false`) | Reviews diffs and gives findings; never approves |
| Implementer | Claude | Writes changes, runs tests, opens pull requests; never decides, approves or merges |

## 3. Governed changes

A pull request into `main` is **governed** when it changes (adds, edits, deletes, or renames to or from) any of:

- **Stage 1:** anything under `governance/`, `.github/CODEOWNERS`, `.github/workflows/costiq-methodology-approval.yml` or `scripts/verify-cost-iq-approvals.cjs`.
- **Stage 3 methodology files (classified from 14 Dec 2026):**
  - every file of a version-lock component (`COMPONENTS` in `packages/engine-core/src/accelerators/cost-iq/component-versions.cjs`): the methodology bank, finding calibration and opportunity gates, the indicative, consultant-input, non-cloud, CIO-context, delivery and published-reference libraries, and every engine file, including the shared report model `packages/engine-core/src/report/model.ts`;
  - the files that define the lock: `component-versions.cjs` and `component-versions.lock.json`, so a component cannot be dropped from the lock without a decision;
  - `scripts/check-cost-iq-methodology.cjs` (governed when it is added);
  - anything under `packages/engine-core/src/claims/` and `packages/engine-core/src/report-checks/`;
  - anything under `packages/engine-core/src/accelerators/cost-iq/canon/config/archive/`: every released question bank and the generated index the services load (classified from 19 Dec 2026, owner decision "Govern the archive"). It is classified by folder, so a bank archived at a later release is governed with no change to the verifier.
- **Release authority (classified from 14 Dec 2026, after PR #152's review):** `packages/engine-core/src/accelerators/cost-iq/canon/RELEASE_MANIFEST.json`, which records the release's status, approver, date and decision. It is listed separately from the version-lock files (it is not a lock component). The code that enforces a release (`amplify/functions/_shared/cost-iq-release.ts`) and the client-edition gate (`amplify/functions/_shared/cost-iq-client-editions.ts`) are not classified.

Matching is on exact, case-sensitive repository paths. The verifier lists the version-lock files itself, so its own blob SHA in each evidence record covers the whole classification; the test `packages/engine-core/test/cost-iq-governance-paths.test.ts` fails if that list and the lock's `COMPONENTS` differ, and also checks that the release manifest is governed and that unrelated files (the services, the release and client-edition gate code, the page, other accelerators) and look-alike paths are not classified. The pull request check runs the default branch's copy of the verifier, so a pull request that changes the classification is checked under the classification it replaces. The rest of stage 3 (parameter registry, digests, change records, coverage checks) is still to come (section 10).

Ungoverned pull requests are still audited after merge (section 6).

## 4. Decision evidence (pull request comments)

Decisions live in pull request comments, not in files: a file cannot carry the SHA of the commit that adds it, and the merge SHA exists only after merge.

**Advisory review** (posted by the owner, or transcribed by Claude verbatim from text the owner supplies):

```
COSTIQ-ADVISORY-REVIEW
advisor: ChatGPT (advisory, not an approver)
head: <40-hex SHA reviewed>
source: text supplied by the methodology owner
transcribed-by: <owner | Claude, verbatim>
assurance: owner-approved, AI-advised; not independently reviewed
findings:
- A1: <finding> | disposition: <fixed in <sha> | accepted | rejected: <reason>>
```

Use `- none` when there are no findings.

**Owner decision** (posted by the owner only):

```
COSTIQ-OWNER-DECISION
decision: APPROVE
pr: #<n>
head: <40-hex SHA>
advisory: <advisory comment id>
post-advisory-changes: <none | description>
assurance: owner-approved, AI-advised; not independently reviewed
```

`decision: WITHDRAW` withdraws an earlier approval. `post-advisory-changes` is required when the advisory review was of an earlier commit than the head.

## 5. Decision rules

The `costiq-methodology-approval` workflow checks these on every governed pull request (`pr-check`) and again after merge (`push-audit`).

| Rule | Check |
|---|---|
| D1 | The latest decision's author is an active `methodology-owner` in the roster at the pull request's pre-merge `main` commit, or, while no roster has ever existed on `main`, satisfies the trust anchor (section 7). The decision must come from a user account. |
| D2 | The decision names this pull request and its current head SHA, and was posted after the head commit. The advisory review is of the head, or of an ancestor of it with `post-advisory-changes` described. |
| D3 | Recorded, not checked: the decider and the implementer act on the same account. There is no independent review. |
| D4 | The latest decision governs and must be `APPROVE`; an edited decision comment fails. |
| D5 | Times are GitHub's: the decision comment's `created_at` and the pull request's `merged_at`. The push audit requires the decision's `created_at` to be strictly earlier than `merged_at`, and fails if either is missing or unreadable. The pull request check runs before the merge, when there is no `merged_at`, and does not apply this comparison. |
| D6 | A governed pull request needs D1, D2, D4 and D5 and a valid advisory review, posted from the owner's account, not changed after the decision, with every finding given a disposition. |
| V1 | If `.github/CODEOWNERS` changes, GitHub must report no CODEOWNERS errors at the head. |

Anything missing, malformed, unexpected or unreadable fails. A 403 from the GitHub API fails and names the permission the job may lack. Every check also requires the repository API to report `main` as the default branch, because the pull request check runs the default branch's copy of the workflow; any other answer fails.

## 6. Push audit and the evidence record

`push-audit` runs on every push to `main` and on `workflow_dispatch` (re-verification):

- **execution_sha** is the commit the run executed (GitHub's run `head_sha`); **audited_sha** is the main merge commit being verified. On push they are equal and must match the push; a dispatch may re-verify an older main merge commit (`inputs.sha`), which must be at or before the execution commit.
- The audited commit must be the merge commit of exactly one pull request merged into `main` (none means a direct push, which fails), and its first parent is the pre-merge `main` commit (for a push, also the push's `before`).
- A governed pull request must pass D1 to D6 as of that pre-merge commit and its final head.
- The run writes an evidence record (`evidence-record.json`, kept as a run artifact for 90 days, and the job summary): assurance line; mode (`original` or `reverification`); execution and audited SHAs; run id, attempt, event and URL; the blob SHAs of this workflow and the script at the execution commit, and the pinned actions; pull request number, title, author, base, head and merge SHAs, `merged_at`, `merged_by`; decision and advisory comment ids, times and body SHA-256s; whether D1 used the roster or the anchor; each rule's result. The record states that these fields show what GitHub recorded under the owner's account and do not show that a human, rather than an automated agent using the same credentials, took each step. After 90 days the record can be re-derived by a dispatch on `main`.

**Evidence acceptance.** A record counts only when GitHub's own run metadata shows: `head_branch` is `main`; the workflow path is `.github/workflows/costiq-methodology-approval.yml`; the conclusion is `success`; the run's `head_sha` equals the record's execution SHA; and the run's `run_attempt` equals the record's attempt. The record's mode must be `original` or `reverification`, and both the record and GitHub's run must show the matching event: `push` for `original`, `workflow_dispatch` for `reverification`. `main` must be the default branch. An original audit must audit its own commit; a re-verification's audited commit must be at or before its execution commit; and the verifier blob SHAs in the record must match the files at the execution commit (`verify-cost-iq-approvals.cjs accept`). A re-verification under a later verifier supplements the original record and never replaces it.

## 7. Trust anchor (first roster only)

D1 normally takes its authority from the roster at the pre-merge `main` commit. The pull request that first introduces the roster has no such roster, and its own roster cannot be trusted. For that case only, D1 accepts the decider when **all** of these hold at the pull request's pre-merge `main` commit:

1. the roster does not exist there;
2. the roster has never existed on `main` up to that commit (its history is empty);
3. the pull request introduces the roster;
4. the decider is the repository owner as GitHub reports it (`GET /repos/{owner}/{repo}`), and the owner is a personal account (`type: User`; such an owner always has full rights);
5. the introduced roster lists exactly that login as its single active methodology owner, and every advisor has `approves: false`.

Once any roster commit is on `main`, condition 2 can never hold again for a new pull request, so the anchor cannot be reused; if the roster were deleted, D1 fails closed until a separately approved governance revision restores it. Re-verifying the first pull request later still works, because the conditions are evaluated at that pull request's own pre-merge commit. The anchor is part of D1's normal logic; there is no separate exception path.

## 8. Workflow security

- Every job is read-only: workflow-level permissions are empty; `pr-check` has `contents`, `pull-requests` and `issues` read; `push-audit` adds `actions: read`. No secrets, no environments.
- `pr-check` runs on `pull_request_target` and `issue_comment`, which run this workflow and script from the default branch. Pull request code is never checked out or run; the script reads pull request data through the API, and event data reaches it through the event file and environment only.
- Third-party actions are pinned to commit SHAs (checkout v7.0.1, setup-node v7.2.0, upload-artifact v7.0.2).
- **What is guaranteed:** an audit run that is not this workflow on `main` is never accepted as evidence (section 6), because acceptance uses GitHub's run metadata, which a branch cannot change. The job condition and the script's main-branch check are conveniences: a branch can change its own copy of the workflow.
- **What is not guaranteed:** that a modified workflow on another branch cannot obtain a token with write access. A workflow can request write permissions in its own file; the repository's default token setting is only a default. The boundary is who can push branches. Under this assurance level the only writer is the owner (and Claude with the owner's credentials), who already has write access. If prevention is wanted, a push ruleset restricting changes to `.github/workflows/**` is the setting to consider (availability depends on the plan); setting the default workflow token to read-only is recommended as defence in depth.
- The pull request that introduces this workflow cannot be checked by it, because `pull_request_target` runs the workflow from the base branch, where it does not yet exist. That pull request is checked before merge by running the same script locally against it (read-only), and after merge by the push audit.

**Known issue (14 Dec 2026): `pr-check` does not start on `pull_request_target`.** Every `pull_request_target` run of this workflow, from the first (10 Dec 2026) to run 49211076098 (14 Dec 2026), ended in `startup_failure` with no jobs, no pull request association and no duration, while the same file runs on `push` (every audit) and on `issue_comment` (run 48926548222 ran `pr-check` to success). So the file, its pinned actions and its permissions load; GitHub refuses the event before any job or runner. The reason is shown only as an annotation on the run page, which the implementer cannot read. A likely cause, not confirmed, is GitHub's default policy blocking `pull_request_target` in public repositories unless an Actions event policy allows it. The owner reads the annotation and, if it names that policy, allows `pull_request_target` for this repository in the Actions settings. The trigger is not to be replaced with `pull_request`, which runs the pull request's own copy of the workflow. Until then, a decision comment (`issue_comment`) runs `pr-check`, and the push audit runs after every merge.

## 9. Branch protection (applied by the owner after stage 1 merges)

- Pull requests: rebase merging off (merge commits and squash merging allowed).
- Branch protection on `main`: require a pull request; required approvals 0 (the owner cannot approve their own pull requests); require the CI check "Typecheck, unit tests, repository guards" and, after it first runs, `costiq-methodology-approval / pr-check`; require branches to be up to date; do not allow bypassing, administrators included; block force pushes.

## 10. Stages

1. **Stage 1 (this bootstrap):** the roster, this document, the workflow and the script. Checked before merge by the local dry run; after merge by the push audit, with D1 through the trust anchor.
2. **Stage 2:** a pure merge of `be120f4bf4d3bf5b5db39ee44092d28f067f2260` (the Cost IQ work through Phase 2 increment 1) into `main`.
3. **Stage 3 (increment 2A):** the parameter registry, digests, change records, coverage checks and the remaining specification. Change records carry the `assurance` field. The governed-file classification of stage 3 (section 3) is in place from 14 Dec 2026, and the release manifest is classified as release authority from the same date; the rest is still to come.

Rebase-and-merge has mocked test coverage only: this repository has no rebase-merged pull request to check against.

## 11. Returning to independent human review

Independent review returns only through a separately approved governance revision, reinstating the independent mode of Revision 7. Prerequisites: a real second person with their own GitHub account and accepted write access. That revision adds an `independent-reviewer` to the roster (with the appointment and effective-date model), adds the reviewer to CODEOWNERS, replaces D1 to D6 with the independent approval rules (O1 to O6 and V1), and sets branch protection to require one approval and code-owner review. The first pull request that adds a reviewer has no reviewer at its base, so that revision must define a one-time manual verification for it. Until then, everything stays at the assurance level stated at the top of this document.

## 12. Stage 1 bootstrap record

Filled in by the stage 3 pull request from the stage 1 pull request's record (pull request number, base, head and merge SHAs, decision and advisory comments, local dry-run and push-audit results).
