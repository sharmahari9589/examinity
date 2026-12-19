# M5 Assessment Engine � Day 1 through Day 5 Delivery

## Scope and source of truth

This delivery follows the M5 Developer Spec / API Inventory build plan for the Day 1 and Day 2 slices. The attached PDFs and DOCX files are product requirements; they do not override repository security, M1�M4 ownership, or runtime conventions. The API Inventory records several Functional-only routes as pending client approval. They are implemented in this first slice to match the requested Day 1/2 list and must be confirmed with the client before treating their contracts as frozen.

## Day 1 � foundation and assessment metadata/version APIs

- Added the `assessment` PostgreSQL schema and Prisma models for assessments, versions, sections, and pinned questions.
- Added authenticated `AssessmentModule`, registered it in `AppModule`, and added M5 permission codes to the shared seed catalogue.
- Added audit actions and audit records for assessment create/update/delete, version creation, and settings updates.
- Added assessment create/list/detail/metadata-update/draft-delete, version-create/list/detail endpoints.
- Initial creation creates draft version 1. Version creation copies configuration and question snapshots from the selected source, and assigns the next version number.
- Draft deletion is a soft delete, retaining the records for audit and future attempt integrity.

## Day 2 � settings, sections, and M4 question selection

- Added draft-only version settings update with positive duration/attempt checks and a valid availability window.
- Added section create/list/update/delete/reorder. Reorder validates the complete ID set and uses a two-phase position update to avoid unique-order collisions.
- Added published M4 candidate search via `QuestionConsumersService`; M5 does not query M4 tables. Candidate responses remove answer keys.
- Added fixed question selection by pinned published M4 version and requested language. Question content is snapshotted, answer keys are stored separately, and answer snapshots are omitted from API output. M4 usage is registered as `ASSESSMENT`.
- Added question list/update/delete, random-selection configuration, and a non-persisting randomization preview.
- All version configuration and question mutations reject non-draft versions.

## API routes delivered

| Method         | Path                                                                                                             | Purpose                                        |
| -------------- | ---------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| POST           | `/api/v1/admin/assessments`                                                                                      | Create assessment and draft v1                 |
| GET            | `/api/v1/admin/assessments`                                                                                      | Search and paginate assessments                |
| GET            | `/api/v1/admin/assessments/{assessmentId}`                                                                       | Assessment and version detail                  |
| PATCH          | `/api/v1/admin/assessments/{assessmentId}`                                                                       | Update metadata                                |
| DELETE         | `/api/v1/admin/assessments/{assessmentId}`                                                                       | Soft-delete a draft                            |
| POST           | `/api/v1/admin/assessments/{assessmentId}/versions`                                                              | Create a draft version                         |
| GET            | `/api/v1/admin/assessments/{assessmentId}/versions`                                                              | List versions                                  |
| GET            | `/api/v1/admin/assessments/{assessmentId}/versions/{versionId}`                                                  | Get version configuration                      |
| PATCH          | `/api/v1/admin/assessments/{assessmentId}/versions/{versionId}/settings`                                         | Configure version settings                     |
| POST / GET     | `/api/v1/admin/assessments/{assessmentId}/versions/{versionId}/sections`                                         | Create/list sections                           |
| PATCH          | `/api/v1/admin/assessments/{assessmentId}/versions/{versionId}/sections/reorder`                                 | Reorder sections                               |
| PATCH / DELETE | `/api/v1/admin/assessments/{assessmentId}/versions/{versionId}/sections/{sectionId}`                             | Update/delete section                          |
| GET            | `/api/v1/admin/assessments/{assessmentId}/versions/{versionId}/question-candidates`                              | Search published M4 question candidates        |
| POST / GET     | `/api/v1/admin/assessments/{assessmentId}/versions/{versionId}/sections/{sectionId}/questions`                   | Pin/list questions                             |
| PATCH / DELETE | `/api/v1/admin/assessments/{assessmentId}/versions/{versionId}/sections/{sectionId}/questions/{questionId}`      | Update grading/order or remove pinned question |
| PUT            | `/api/v1/admin/assessments/{assessmentId}/versions/{versionId}/sections/{sectionId}/question-selection`          | Configure random selection                     |
| POST           | `/api/v1/admin/assessments/{assessmentId}/versions/{versionId}/sections/{sectionId}/questions/randomize-preview` | Preview random selection without persistence   |

## Client contract confirmation

The API Inventory identifies these routes as Functional-only additions awaiting approval: draft delete, version list, section list, question list, per-question grading/order update, and randomization preview. Their implementation is available for review but their names/payloads should not be treated as client-approved until confirmed.

## Integration gates and known follow-up

- M1 shared jobs/outbox infrastructure was not found in this repository. Day 1/2 APIs do not enqueue work, so no parallel M5 queue or outbox was introduced. Connect M5 asynchronous work to the approved M1 mechanism when it is available.
- M2 IDs are stored as references. M2 validation for exam/exam-cycle and taxonomy IDs should be integrated when its exported adapter contract is confirmed; this slice does not create duplicate master data.
- M3 workflow/review/publish lifecycle is outside Day 1/2 and remains a later integration.
- Candidate filtering supports the available M4 published-version fields, language, taxonomy IDs, year, tag name, and text query. M4 does not currently expose every candidate filter listed in the M5 inventory (for example an explicit tag-code contract); confirm mapping before freezing those filter semantics.
- Audit and usage persistence are separate calls around M4 linking; production hardening should make cross-module failure/retry behavior explicit once the shared outbox contract is finalized.

## Verification performed

- `npm run db:generate` � passed.
- `npm run typecheck` � passed.
- `npm run typecheck:test` � passed.
- `npm run build` � passed.
- Added unit cases for missing assessment, draft-only deletion/configuration, complete section reorder, and date-window validation. The Jest suite was not run in this delivery pass.

## Local application

1. Apply the migration with the repository's standard Prisma migration workflow.
2. Regenerate Prisma Client after schema changes.
3. Seed the new permission codes using the shared platform seed.
4. Grant assessment permissions through the existing M1 role/permission administration APIs.

## Day 5 � readiness, preview, review, publication, and archive

### M5 API inventory count

The assessment module exposes **27 admin endpoints** in total: 8 assessment/version APIs, 12 composition APIs, and 7 lifecycle-folder APIs. The lifecycle folder contains the settings endpoint plus the **6 Day 5 APIs (D1–D6)**. All 27 routes are represented in the Swagger document and the M5 Postman collection.

Implemented the Phase 5 D1�D6 lifecycle slice from the API Inventory:

- `POST /api/v1/admin/assessments/{assessmentId}/versions/{versionId}/validate` checks required duration/attempt settings, section configuration, fixed question counts, random-pool availability, and scoring values. It returns grouped errors/warnings and totals.
- `GET /api/v1/admin/assessments/{assessmentId}/versions/{versionId}/preview` returns the authoring version as a learner-safe preview. Answer snapshots are removed and no attempt is created.
- `POST /api/v1/admin/assessments/{assessmentId}/versions/{versionId}/submit-review` requires a valid version and starts the M3 external workflow using resource type `ASSESSMENT_VERSION`.
- `POST /api/v1/admin/assessments/{assessmentId}/versions/{versionId}/workflow-action` applies `APPROVE`, `REQUEST_CHANGES`, or `REJECT` through M3. The caller must have `assessment.approve` for approval or `assessment.review` for other decisions; comments are required for request-changes/reject.
- `POST /api/v1/admin/assessments/{assessmentId}/versions/{versionId}/publish` publishes an approved version immediately or records a future publication. Scheduled publication revalidates and uses a conditional database claim so concurrent app instances cannot publish the same record twice.
- `POST /api/v1/admin/assessments/{assessmentId}/archive` archives the assessment, cancels pending scheduled publication records, and preserves version/publication history.
- Review submission and decisions use M3's external workflow service, including append-only event history, audit records, assigned-reviewer checks, and concurrency checks. Returned versions can be edited and resubmitted.
- Publish requests take only the optional `scheduledAt` field; the version identity comes from the route. Scheduling and immediate publication have distinct audit events. Scheduling a replacement leaves the currently published version live until the replacement is promoted.
- Validation requests are audited with their finding counts. Publish and archive transitions use conditional updates to reject stale requests; archive accepts an optional reason.

Added M5 publication records and lifecycle timestamps to Prisma plus a database migration. Added M5 validation/review/publish/archive permissions and audit action codes. The shared M3 adapter now accepts external resource/workflow types and keeps the existing M4 question workflow call compatible.

The repository has no shared outbox. Publication state and audit history are committed, but the `assessment.published` domain event is not emitted pending the approved M1 outbox contract. The scheduled publisher follows the existing M4 scheduler pattern; operational deployment must ensure the Nest application process serving M5 remains active.
