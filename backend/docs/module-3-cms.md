# Module 3: Enterprise CMS and Content Workflow

## Scope and architecture

Module 3 owns editorial content from draft through public delivery. It supports content types, revision history, taxonomy, Module 2 references, media, sources, translations, workflow, publication, SEO, redirects, reports, and public APIs.

Protected routes use `/api/v1/admin/cms` and require a bearer token plus the listed permission. Public delivery routes use `/api/v1/public/content` and expose published data only.

The NestJS implementation is organized under `src/cms` into focused modules: content, revisions, workflow, reviews, verifications, approvals, publishing, content-types, categories, tags, classification, associations, media, sources, translations, SEO, redirects, reporting, and public-content. Controllers own HTTP concerns; services own validation and Prisma access.

## Lifecycle and rules

1. Create content with an active content type and a valid structured editor document (`schemaVersion: 1`, `type: "doc"`). This creates a content item and draft revision.
2. Add category/tag assignments, Module 2 references, media, sources, and SEO as appropriate.
3. Create revisions from a source revision. Editable updates require `expectedVersion`, preventing stale writes.
4. Submission enforces the content type's `requiresCategory`, `requiresExamAssociation`, and `requiresSource` flags.
5. The content type decides whether review, verification, and approval tasks are needed. An assigned task may only be completed by its assignee.
6. An approved revision can publish immediately or on schedule. Unpublishing removes it from public results while retaining publication history.

## Admin API reference

### Content and revisions

| Method           | Route                                                        | Permission                       | Behaviour                                                          |
| ---------------- | ------------------------------------------------------------ | -------------------------------- | ------------------------------------------------------------------ |
| POST             | `/content`                                                   | `cms.content.create`             | Create content and its initial draft revision.                     |
| GET              | `/content`                                                   | `cms.content.read`               | List content; supports paging, search, status, and type.           |
| GET/PATCH/DELETE | `/content/:contentId`                                        | `cms.content.read/update/delete` | Read, update an editable revision, or soft-delete an unused draft. |
| POST             | `/content/:contentId/archive`, `/content/:contentId/restore` | `cms.content.archive/restore`    | Archive or restore content.                                        |
| GET/POST         | `/content/:contentId/revisions`                              | `cms.revision.read/create`       | List revisions or create the next draft revision.                  |
| GET              | `/revisions/:revisionId`                                     | `cms.revision.read`              | Get one revision.                                                  |
| GET              | `/revisions/:revisionId/compare/:otherRevisionId`            | `cms.revision.read`              | Compare revisions.                                                 |

### Content types, taxonomy, and associations

| Method    | Route                                      | Permission                         | Behaviour                                                               |
| --------- | ------------------------------------------ | ---------------------------------- | ----------------------------------------------------------------------- |
| GET/POST  | `/content-types`                           | `cms.content-type.read/manage`     | List or create configurable content types.                              |
| GET/PATCH | `/content-types/:id`                       | `cms.content-type.read/manage`     | Read/update a type; a code is immutable once used.                      |
| POST      | `/content-types/:id/deactivate`            | `cms.content-type.manage`          | Deactivate a type.                                                      |
| GET/POST  | `/categories`                              | `cms.category.read/manage`         | List/create categories.                                                 |
| GET/PATCH | `/categories/:id`                          | `cms.category.read/manage`         | Read/update a category; parent cycles are rejected.                     |
| POST      | `/categories/:id/deactivate`               | `cms.category.manage`              | Deactivate a category.                                                  |
| GET/POST  | `/tags`                                    | `cms.tag.read/manage`              | List/create tags.                                                       |
| PATCH     | `/tags/:id`                                | `cms.tag.manage`                   | Update a tag.                                                           |
| POST      | `/tags/:id/deactivate`                     | `cms.tag.manage`                   | Deactivate a tag.                                                       |
| GET/POST  | `/content/:contentId/categories`           | `cms.category.read/manage`         | Read/replace categories; only one primary category is allowed.          |
| GET/PUT   | `/content/:contentId/tags`                 | `cms.tag.read/manage`              | Read/replace tags; duplicate or inactive tags are rejected.             |
| GET       | `/exam-references`                         | `cms.exam-association.read`        | Search active Module 2 exams and cycles.                                |
| GET/PUT   | `/revisions/:revisionId/exam-associations` | `cms.exam-association.read/manage` | Read/replace validated exam, cycle, stage, paper, and topic references. |

### Media and sources

CMS reuses Module 1 media assets and only stores associations; it does not upload files.

| Method       | Route                                   | Permission               | Behaviour                        |
| ------------ | --------------------------------------- | ------------------------ | -------------------------------- |
| GET          | `/media`                                | `cms.media.read`         | List available media assets.     |
| POST         | `/revisions/:revisionId/media`          | `cms.media.manage`       | Attach media.                    |
| PATCH/DELETE | `/revisions/:revisionId/media/:mediaId` | `cms.media.manage`       | Update or detach an association. |
| GET/POST     | `/revisions/:revisionId/sources`        | `cms.source.read/manage` | Read/add sources.                |
| PATCH/DELETE | `/sources/:sourceId`                    | `cms.source.manage`      | Update/remove a source.          |

Sources have URL, publication/access date, notes, and internal visibility. Internal sources never appear in public output.

### Workflow

| Method | Route                                                                     | Permission                |
| ------ | ------------------------------------------------------------------------- | ------------------------- |
| POST   | `/revisions/:revisionId/submit`                                           | `cms.content.submit`      |
| GET    | `/workflow/tasks`, `/workflow/tasks/:taskId`                              | `cms.workflow.read`       |
| POST   | `/workflow/tasks/:taskId/assign`, `/workflow/tasks/:taskId/reassign`      | `cms.assignment.manage`   |
| GET    | `/reviews/queue`, `/reviews/:taskId`                                      | `cms.review.read`         |
| POST   | `/reviews/:taskId/approve`, `/reviews/:taskId/request-changes`            | `cms.review.manage`       |
| GET    | `/verifications/queue`, `/verifications/:taskId`                          | `cms.verification.read`   |
| POST   | `/verifications/:taskId/verify`, `/verifications/:taskId/request-changes` | `cms.verification.manage` |
| GET    | `/approvals/queue`, `/approvals/:taskId`                                  | `cms.approval.read`       |
| POST   | `/approvals/:taskId/approve`, `/approvals/:taskId/request-changes`        | `cms.approval.manage`     |

Verification source IDs are checked to ensure they belong to the revision being verified.

### External module workflow boundary

M3 exports `ExternalWorkflowService` from `WorkflowModule` for other modules that need M3-owned review state. It accepts a module resource type and ID plus a workflow type, and supports submission, reviewer assignment, decisions, and chronological event history. It does not add an HTTP endpoint; the resource-owning module remains responsible for its API and permission checks. Workflow state, reviewer actions, comments, and M1 audit records are committed through the M3 service. M5 can use resource type `ASSESSMENT_VERSION` and workflow type `ASSESSMENT_REVIEW` without writing directly to the `cms` schema.

### Publishing, translation, SEO, redirects, and reports

| Method       | Route                                                                                          | Permission                                 | Behaviour                                                                           |
| ------------ | ---------------------------------------------------------------------------------------------- | ------------------------------------------ | ----------------------------------------------------------------------------------- |
| POST         | `/revisions/:revisionId/publish`                                                               | `cms.publish`                              | Publish an approved revision.                                                       |
| POST         | `/revisions/:revisionId/schedule`                                                              | `cms.publish.schedule`                     | Schedule publication. Due schedules are processed every 30 seconds.                 |
| POST         | `/scheduled/:scheduleId/cancel`                                                                | `cms.publish.schedule`                     | Cancel a pending schedule.                                                          |
| GET          | `/publishing/queue`, `/publishing/history`                                                     | `cms.publish.read`, `cms.publication.read` | View queue/history.                                                                 |
| POST         | `/content/:contentId/unpublish`                                                                | `cms.unpublish`                            | Unpublish the active revision.                                                      |
| GET/POST     | `/content/:contentId/translations`                                                             | `cms.translation.read/manage`              | List/create translation records. Creation creates a locale-specific draft revision. |
| PATCH        | `/translations/:translationId`                                                                 | `cms.translation.manage`                   | Update translation metadata.                                                        |
| POST         | `/translations/:translationId/mark-outdated`                                                   | `cms.translation.manage`                   | Mark outdated. New source revisions also mark dependent translations outdated.      |
| GET/PUT      | `/revisions/:revisionId/seo`                                                                   | `cms.seo.read/manage`                      | Read/update revision SEO.                                                           |
| GET/POST     | `/redirects`                                                                                   | `cms.redirect.read/manage`                 | List/create redirects.                                                              |
| PATCH/DELETE | `/redirects/:id`                                                                               | `cms.redirect.manage`                      | Update/deactivate redirects. Self-redirects and loops are rejected.                 |
| GET          | `/dashboard`                                                                                   | `cms.dashboard.read`                       | CMS counts, recent publications, overdue tasks, and workflow state.                 |
| GET          | `/reports/content-production`, `/reports/workflow-performance`, `/reports/publication-history` | `cms.report.read`                          | Reporting endpoints.                                                                |

Publishing a replacement revision with a changed slug automatically creates or reactivates a 301 redirect from the previous slug.

## Public content API

| Method | Route                                  | Behaviour                                                                                                                     |
| ------ | -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| GET    | `/api/v1/public/content`               | List published content; supports `page`, `limit`, `locale`, `contentType`, `category`, `tag`, `examId`, `search`, and `sort`. |
| GET    | `/api/v1/public/content/:slug`         | Get published detail with public taxonomy, sources, SEO, media, and Module 2 references.                                      |
| GET    | `/api/v1/public/content/id/:contentId` | Get the active published revision.                                                                                            |
| GET    | `/api/v1/public/content/exams/:examId` | Get published content for an active Module 2 exam.                                                                            |

Public APIs exclude drafts, user IDs, assignments, workflow records, review/approval decisions, and internal source data.

## Persistence and local setup

Module 3 uses the `cms` schema for content identities/revisions, workflow, publications, taxonomy and links, sources, translations, SEO, and redirects. Module 2 records remain owned by the `exam` schema and are validated through the application boundary.

```powershell
corepack pnpm db:deploy
corepack pnpm db:seed
corepack pnpm postman:admin:build
```

The last command rebuilds the Admin QA collection and `postman/Examinity-Modules-API.postman_collection.json`.
