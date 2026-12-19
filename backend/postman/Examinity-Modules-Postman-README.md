# Examinity Modules Postman collection

## Import and authentication

1. Import `Examinity-Modules-APIolld.postman_collection.json` and `Examinity-Local-Dev.postman_environment.json` into Postman.
2. Select the **Examinity Local Dev (Modules 1-5)** environment.
3. Start the local services in a terminal from `backend` with `corepack pnpm client:demo` and keep that terminal open.
4. Run **00 - Local Auth → Issue local admin API access token**. It requests a short-lived token from the local mock issuer and saves it to `apiAccessToken` automatically. Run it again after the token expires. This is a local mock token, not a real Auth0 token.

For a non-local API, set `baseUrl` and `apiAccessToken` to values for that deployment. The token must target the configured API audience and the user must have the permissions required by each endpoint.

## M5 end-to-end flow

The collection includes a 10-request Module 2 taxonomy bootstrap, 74 Module 4 requests, 27 Module 5 assessment endpoints, and the local token helper.

## Create Module 2 IDs for M4 classifications

After obtaining the admin token, run **Module 2 - Create question classification data** from top to bottom. It creates an active category, authority, exam, cycle, and syllabus tree through the APIs. Each response saves its ID into the selected environment, including `m2ExamId`, `m2CycleId`, `m2SyllabusSubjectId`, and `m2SyllabusTopicId`.

Then run **Module 4 - Question Bank → 01 - Questions and search → Create draft question**. The four classification IDs will already be filled. The bootstrap creates new records each run; the first request generates a fresh `uniqueCode` for unique slugs and cycle code. Keep the requests in order because each depends on the prior captured ID.

Run **Module 5 - Assessment Engine → 01 - Full M5 authoring-to-publication flow** from top to bottom. It creates an assessment with a unique code, captures its IDs, creates a section, finds and maps a published M4 question, validates and previews the assessment, submits it to M3 review, approves it, publishes it, and archives it. The requests capture `assessmentId`, `versionId`, `sectionId`, question IDs, `mappingId`, `workflowId`, and `publicationId` in the selected environment.

The flow requires at least one already-published M4 question with an `en-IN` language version. If **Find a published M4 question** returns an empty list, create the Module 2 IDs with the bootstrap above, then create and publish an M4 question through the Module 4 workflow. M5 assessment creation itself does not require Module 2 IDs.

The last step archives the assessment, so it is terminal. Run the flow again to create a fresh assessment. The other 12 M5 endpoints are in **02 - Other M5 endpoints**; run draft-only and alternate question-selection operations before submitting or publishing a version.

## Environment variables

`baseUrl` and `mockIssuerUrl` default to the local API and mock issuer. `apiAccessToken` is filled by the local token request. Assessment, version, section, mapping, workflow, publication, and Module 2 setup IDs are captured during requests.
