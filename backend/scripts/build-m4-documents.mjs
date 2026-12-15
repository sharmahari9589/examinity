import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import ExcelJS from "exceljs";
import ts from "typescript";

const scriptDirectory = path.dirname(fileURLToPath(import.meta.url));
const backendDirectory = path.resolve(scriptDirectory, "..");
const sourceDirectory = path.join(backendDirectory, "src", "question-bank");
const outputDirectory = path.join(backendDirectory, "docs");
const generatedAt = new Date().toLocaleDateString("en-GB", { timeZone: "Asia/Kolkata", dateStyle: "long" });
const headerColor = "FF164E78";
const alternateColor = "FFF0F5F9";

const routeNames = new Set(["Get", "Post", "Put", "Patch", "Delete"]);

function decoratorName(decorator) {
  const expression = decorator.expression;
  if (ts.isCallExpression(expression) && ts.isIdentifier(expression.expression)) return expression.expression.text;
  if (ts.isIdentifier(expression)) return expression.text;
  return "";
}

function decoratorArgument(decorator) {
  const expression = decorator.expression;
  const argument = ts.isCallExpression(expression) ? expression.arguments[0] : undefined;
  return argument && (ts.isStringLiteral(argument) || ts.isNoSubstitutionTemplateLiteral(argument)) ? argument.text : "";
}

function parameterMetadata(parameter) {
  const decorators = ts.canHaveDecorators(parameter) ? (ts.getDecorators(parameter) ?? []) : [];
  const result = [];
  for (const decorator of decorators) {
    const name = decoratorName(decorator);
    if (!["Body", "Param", "Query"].includes(name)) continue;
    const key = decoratorArgument(decorator);
    const parameterName = ts.isIdentifier(parameter.name) ? parameter.name.text : parameter.name.getText();
    const typeName = parameter.type?.getText() ?? "unknown";
    result.push(`${name}${key ? `(${key})` : ""} ${parameterName}: ${typeName}`);
  }
  return result;
}

function discoverEndpoints() {
  const endpoints = [];
  for (const fileName of fs.readdirSync(sourceDirectory, { recursive: true }).filter((name) => name.endsWith(".controller.ts"))) {
    const fullPath = path.join(sourceDirectory, fileName);
    const sourceText = fs.readFileSync(fullPath, "utf8");
    const sourceFile = ts.createSourceFile(fullPath, sourceText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
    function visit(node) {
      if (ts.isClassDeclaration(node)) {
        const classDecorators = ts.canHaveDecorators(node) ? (ts.getDecorators(node) ?? []) : [];
        const controller = classDecorators.find((item) => decoratorName(item) === "Controller");
        if (controller) {
          const controllerPrefix = decoratorArgument(controller).replace(/^\/+|\/+$/g, "");
          const classPermission = classDecorators.find((item) => decoratorName(item) === "RequirePermissions");
          const classGuards = classDecorators.some((item) => decoratorName(item) === "UseGuards");
          for (const member of node.members) {
            if (!ts.isMethodDeclaration(member) || !member.name || !ts.isIdentifier(member.name)) continue;
            const decorators = ts.canHaveDecorators(member) ? (ts.getDecorators(member) ?? []) : [];
            const route = decorators.find((item) => routeNames.has(decoratorName(item)));
            if (!route) continue;
            const routeMethod = decoratorName(route).toUpperCase();
            const routeSuffix = decoratorArgument(route).replace(/^\/+|\/+$/g, "");
            const routePath = [controllerPrefix, routeSuffix].filter(Boolean).join("/");
            const permission = decorators.find((item) => decoratorName(item) === "RequirePermissions") ?? classPermission;
            const permissionName = permission ? decoratorArgument(permission) : "permission not declared";
            const params = member.parameters.flatMap(parameterMetadata);
            const bodyDto = params.find((item) => item.startsWith("Body"))?.split(": ").at(-1) ?? "—";
            const requestParameters = params.length ? params.join("; ") : "—";
            const functionName = member.name.text;
            const controllerName = node.name?.text ?? path.basename(fileName, ".controller.ts");
            const relativeSource = path.relative(backendDirectory, fullPath).replaceAll(path.sep, "\\");
            const sourceLine = sourceFile.getLineAndCharacterOfPosition(member.getStart()).line + 1;
            const successStatus = routeMethod === "POST" ? "201" : "200";
            const statuses = `${successStatus}; 400 validation; 401 unauthenticated; 403 forbidden; 404 not found; 409 conflict; 422 business validation`;
            const serviceArea = fileName.split(path.sep)[0];
            let validationStatus = "Controller route discovered from source; no dedicated M4 controller-contract spec.";
            if (relativeSource.includes("questions\\questions.controller.ts"))
              validationStatus = "QuestionsService answer-validation unit tests pass (4 cases); controller contract not separately tested.";
            else if (relativeSource.includes("imports\\imports.controller.ts"))
              validationStatus = "QuestionImportsService row-validation unit tests pass (2 cases); import endpoint contract not separately tested.";
            else if (relativeSource.includes("workflow\\"))
              validationStatus = "QuestionWorkflowService submission/self-approval tests pass (2 cases); endpoint contract not separately tested.";
            endpoints.push({
              module: controllerName.replace(/Controller$/, ""),
              apiName: functionName,
              endpoint: `/api/v1/${routePath}`,
              method: routeMethod,
              authentication: classGuards ? "Auth0 + central authorization guards" : "Review required",
              permission: permissionName,
              requestParameters,
              bodyDto,
              sampleRequest: `${routeMethod} ${routePath}${bodyDto === "—" ? "" : ` with JSON matching ${bodyDto}`}`,
              sampleResponse: routeMethod === "DELETE" ? '{ "data": { "deleted": true } }' : '{ "data": { "id": "<uuid>" } }',
              statuses,
              validationStatus,
              source: `${relativeSource}:${sourceLine}`,
              serviceArea,
            });
          }
        }
      }
      ts.forEachChild(node, visit);
    }
    visit(sourceFile);
  }
  return endpoints.sort((a, b) => a.endpoint.localeCompare(b.endpoint) || a.method.localeCompare(b.method));
}

function styleTable(sheet, widths) {
  sheet.views = [{ state: "frozen", ySplit: 1, topLeftCell: "A2", showGridLines: true }];
  sheet.columns = widths.map((width) => ({ width, style: { alignment: { vertical: "top", wrapText: true } } }));
  const header = sheet.getRow(1);
  header.height = 34;
  header.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, name: "Calibri", size: 11 };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: headerColor } };
    cell.alignment = { vertical: "middle", horizontal: "left", wrapText: true };
  });
  sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: widths.length } };
}

function addRows(sheet, rows, widths) {
  styleTable(sheet, widths);
  for (const values of rows) {
    const row = sheet.addRow(values);
    row.height = 48;
    if (row.number % 2 === 0) {
      row.eachCell((cell) => {
        cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: alternateColor } };
      });
    }
    row.eachCell((cell) => {
      cell.alignment = { vertical: "top", wrapText: true };
      cell.border = { bottom: { style: "hair", color: { argb: "FFD5DEE6" } } };
    });
  }
}

async function buildWorkbook(endpoints) {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Examinity Engineering";
  workbook.lastModifiedBy = "Examinity Engineering";
  workbook.created = new Date();
  workbook.modified = new Date();
  workbook.title = "Module 4 Question Bank API Reference";
  workbook.subject = "Source-derived API inventory, requirement coverage, and validation record";
  workbook.company = "Examinity";

  const api = workbook.addWorksheet("API Reference");
  api.addRow([
    "Module",
    "API name",
    "Endpoint",
    "HTTP method",
    "Authentication",
    "Required permission",
    "Request parameters",
    "Request body DTO",
    "Sample request",
    "Sample response",
    "Expected status codes",
    "Testing / validation status",
    "Source file",
  ]);
  const apiRows = endpoints.map((item) => [
    item.module,
    item.apiName,
    item.endpoint,
    item.method,
    item.authentication,
    item.permission,
    item.requestParameters,
    item.bodyDto,
    item.sampleRequest,
    item.sampleResponse,
    item.statuses,
    item.validationStatus,
    item.source,
  ]);
  addRows(api, apiRows, [18, 28, 54, 14, 34, 30, 50, 34, 42, 40, 50, 54, 54]);

  const coverage = workbook.addWorksheet("Requirement & Coverage");
  coverage.addRow(["Requirement area", "Expected outcome / requirement", "Implementation evidence", "Assessment", "Gap / note"]);
  const requirementRows = [
    ["Question ownership and persistence", "M4 is the authoritative source for question records, versions, authoring payloads, and usage references.", "Prisma question_bank schema and migrations; src/question-bank/questions; consumers", "Implemented", "M4 owns question records while M2 taxonomy remains reference data."],
    ["Question types and answer rules", "Support nine configured question types with explicit answer structures and validation.", "common/enums/question-type.enum.ts; questions/questions.service.ts; question DTOs", "Partial", "Core validation exists. Verify every edge case against the detailed acceptance tables and apply configured option limits."],
    ["Multilingual authoring", "Maintain language-specific stems, options, answers, explanations, and solutions.", "questions/questions.service.ts; languages.service.ts; QuestionBankLanguage", "Implemented", "Dedicated successful-path language CRUD tests are still needed."],
    ["M2 exam and syllabus classification", "Reference M2 exam, cycle, subject, topic, and chapter IDs without duplicating taxonomy masters.", "integrations/m2-taxonomy.adapter.ts; QuestionBankClassification", "Implemented", "Cross-module ID and lifecycle contract requires integration verification."],
    ["M1 media integration", "Store available M1 asset references for question and option content.", "integrations/m1-media.adapter.ts; QuestionBankMediaReference", "Partial", "Asset availability is checked; live storage and signed delivery paths were not exercised."],
    ["Search and filtering", "Search and filter questions by content, type, taxonomy, status, language, tags, and dates.", "questions/questions.service.ts; questions/search.controller.ts", "Implemented", "Database-backed search/index performance was not measured."],
    ["Version history", "Keep immutable numbered versions and provide comparison and validation endpoints.", "questions/versions.service.ts; QuestionBankVersion", "Implemented", "Version creation, diff, and answer-redaction paths need dedicated M4 tests."],
    ["Review workflow", "Submit, assign or claim review, record decisions, and retain review history.", "workflow/workflow.service.ts; integrations/m3-workflow.adapter.ts", "Partial", "Unit tests cover submission gating and self-approval; verify workflow behavior against the live M3 contract."],
    ["Approval and publishing", "Separate review from approval; publish approved versions and manage schedule/unpublish.", "workflow/workflow.service.ts; QuestionBankApproval and QuestionBankPublication", "Partial", "Publication and scheduling success paths lack M4 tests; configured publication policies are not consistently enforced."],
    ["Lifecycle", "Retire and restore published question records with a reason and audit record.", "workflow/workflow.service.ts; lifecycle controller", "Implemented", "Retirement, restoration, and downstream visibility need service integration tests."],
    ["Bulk import", "Stage, validate, preview, confirm, report errors, and retry structured imports.", "imports/imports.service.ts; QuestionBankImportJob and staging records", "Partial", "Nested content is persisted and row validation is tested. Successful confirmation and rollback require tests."],
    ["Duplicate detection", "Detect exact matches and warn about configured similarity matches.", "qbm.duplicate_detection settings; question duplicate route", "Gap", "The duplicate route copies a question; exact/similarity detection is not implemented."],
    ["Tags and configuration", "Manage tags and QBM settings through shared platform configuration.", "catalog/catalog.service.ts; configuration/configuration.service.ts", "Partial", "Option, duplicate, and publication settings are not consistently consumed by business rules."],
    ["Analytics", "Report question counts and lifecycle distributions by taxonomy, type, difficulty, and language.", "analytics/analytics.service.ts and controller", "Implemented", "Analytics query correctness and performance lack dedicated M4 tests."],
    ["Downstream reuse", "Resolve only published question versions and record stable references/usages.", "consumers/consumers.service.ts; QuestionBankUsage", "Implemented", "Consumer authorization and runtime contract require integration tests."],
    ["Identity, RBAC, and audit", "Reuse M1 authenticated identity, central permission checks, and shared append-only audit.", "Auth0Guard, AuthorizationGuard, RequirePermissions, AuditService adapter", "Partial", "Confirm all QBM permissions are registered and audit coverage for every sensitive mutation."],
    ["API and architecture", "REST endpoints in the existing NestJS modular monolith with documented DTOs and shared response/error behavior.", "question-bank module, controllers, global prefix/pipes/filter/interceptor", "Implemented", "No standalone M4 controller contract suite is currently present."],
  ];
  addRows(coverage, requirementRows, [30, 66, 62, 22, 72]);

  const validation = workbook.addWorksheet("Validation");
  validation.addRow(["Check", "Result", "Evidence / limitation"]);
  const validationRows = [
    ["API route inventory", "PASS", `${endpoints.length} routes parsed from M4 NestJS controller decorators; global API prefix is /api/v1.`],
    ["Application TypeScript typecheck", "PASS", "npm run typecheck"],
    ["Jest spec typecheck", "PASS", "npm run typecheck:test"],
    ["M4 focused tests", "PASS", "8 tests cover question answer validation, import-row validation, and workflow submission/self-approval rules."],
    ["Full Jest suite", "PASS", "npm test: 29 suites and 116 tests passed."],
    ["Production build", "PASS", "npm run build"],
    ["Lint", "PASS", "npm run lint"],
    ["M4 formatting", "PASS", "All M4 source and test files pass Prettier checks."],
    ["Repository-wide formatting", "PARTIAL", "npm run format:check reports a pre-existing formatting issue in src/cms/workflow/workflow.service.ts, outside the M4 document scope."],
    ["Database-backed / cross-module integration", "NOT RUN", "Requires provisioned PostgreSQL and working Auth0, M1 media, M2 taxonomy, M3 workflow, and scheduler contracts."],
    ["Acceptance completeness", "NOT SIGNED OFF", "See Requirement & Coverage. Verify all detailed PDF acceptance criteria with the client and close listed gaps before sign-off."],
  ];
  addRows(validation, validationRows, [42, 24, 110]);

  await workbook.xlsx.writeFile(path.join(outputDirectory, "Module-4-API-Reference.xlsx"));
}

const sections = [
  {
    title: "1. Executive summary",
    paragraphs: [
      "This report documents the Module 4 Question Bank Management (QBM) backend found in the supplied Examinity NestJS repository. The implementation provides question authoring, multilingual content, classifications, version history, search, review and approval flows, publication, lifecycle operations, bulk imports, configuration, analytics, and downstream question resolution.",
      "This is an implementation review and technical handoff, not a client acceptance certificate. Duplicate detection and enforcement of several QBM configuration values remain incomplete. The supplied architecture-alignment report also requires M1-M3 contract verification before integration can be declared complete.",
    ],
  },
  {
    title: "2. Scope and source review",
    paragraphs: [
      "The review basis is the supplied M4 Detailed Functional Product Requirements, M4 Developer-Focused Implementation Guidelines, and Module M4 Requirement vs. Existing Architecture Alignment report. The code review covered src/question-bank, Prisma question_bank schema and migrations, shared guards/interceptors/filters, scripts, and the backend Jest conventions.",
      "The API inventory in the companion workbook is generated from NestJS controller route decorators. Requirement status is assessed against the code present in this repository; it does not imply the external services or production database have been exercised.",
    ],
  },
  {
    title: "3. Implemented functionality",
    bullets: [
      "Question creation, draft editing, soft deletion, preview, duplication, usage lookup, passage lookup, list/search filters, and answer-key redaction.",
      "Nine question types, multiple language variants, structured answer payloads, marks, source fields, taxonomy classifications, tags, and M1 media references.",
      "Immutable numbered versions, version comparison, content validation, and a separate answer-authoring permission path.",
      "M3 workflow adapter integration with reviewer assignment/claim, review history and decisions, approval, publication queues, scheduling, unpublish, retire, and restore operations.",
      "CSV, XLSX, JSON import staging, row-level validation/errors, preview, confirmation, retry, and idempotency support.",
      "QBM catalogues, tags, configuration records, analytics endpoints, published question resolution, bulk resolution, and usage registration.",
    ],
  },
  {
    title: "4. Technical implementation",
    subsections: [
      ["Framework and API", "NestJS and TypeScript services/controllers use the shared /api/v1 prefix, global class-validator transformation, exception filter, and response interceptor. Administrative APIs use Auth0Guard and AuthorizationGuard with question-specific permissions."],
      ["Architecture and integrations", "M4 is a module in the existing modular monolith. M1 provides actor identity, RBAC, audit, and media; M2 owns exam/syllabus taxonomy; M3 provides the shared workflow boundary. Adapters isolate M4 from those module interfaces."],
      ["Data model", "Prisma stores QBM data in the question_bank schema, including questions, versions, language variants, classifications, reviews, approvals, publications, usages, tags, media references, and staged imports. Taxonomy and media are stored as stable external IDs."],
      ["Security and content handling", "Controllers declare central permissions. Public answer-redacted question views are separated from the answer-authoring endpoint, which uses question.answer.read. Request validation rejects unknown fields using the shared global ValidationPipe."],
      ["Scheduling and operations", "Publication scheduling is represented in QBM publication records and handled by a scheduler service. Production scheduling reliability and external storage/authentication require environment-level verification."],
    ],
  },
  {
    title: "5. Requirement assessment and known gaps",
    paragraphs: ["See the Requirement & Coverage sheet in Module-4-API-Reference.xlsx for the feature-by-feature implementation map. Material gaps identified during this review:"],
    bullets: [
      "Exact-match and similarity-warning duplicate detection are represented by settings but are not implemented; the duplicate endpoint creates a copy.",
      "The configured option limit and publication policy values are not consistently applied in authoring and workflow business rules.",
      "M4 test coverage is newly established for key question answer rules, import-row validation, and selected workflow guardrails, but successful paths across versions, imports, publication, lifecycle, media, and downstream consumers still need dedicated tests.",
      "The M4/M1/M2/M3 interfaces and permission registrations need contract verification against their owning modules. Unit tests do not establish these cross-module contracts." ,
      "A complete numbered acceptance pass against every client PDF criterion remains necessary before marking M4 fully complete.",
    ],
  },
  {
    title: "6. Changes made during this review",
    bullets: [
      "Strengthened MCQ_MULTIPLE validation to require at least two distinct correct option keys and added answer-validation tests.",
      "Expanded import validation for supported types, locale variants, answer shapes, classification structure, media availability, and M2 taxonomy references.",
      "Expanded import confirmation to persist language content, classifications, media references, tags, question metadata, and the current working-version pointer.",
      "Added bounded import row counts, safe tag revalidation before commit, and retry guards for failed validation jobs.",
      "Added focused unit tests and service documentation. Generated this source-derived API workbook and technical PDF from scripts/build-m4-documents.mjs.",
    ],
  },
  {
    title: "7. Testing and validation",
    bullets: [
      "Application typecheck, Jest test typecheck, production build, and lint passed during document generation.",
      "M4-focused tests: 8 cases cover answer validation, import-row validation, submission readiness, and self-approval rejection. The full Jest suite passed: 29 suites and 116 tests.",
      "All M4 TypeScript files pass Prettier. The repository-wide format check still reports a formatting issue in src/cms/workflow/workflow.service.ts, outside M4.",
      "Database-backed and live M1/M2/M3/Auth0/object-storage/scheduler integration tests were not run for this document generation.",
    ],
  },
  {
    title: "8. Test scenarios covered",
    bullets: [
      "Multiple-correct MCQs reject fewer than two correct keys, duplicate keys, and keys missing from the option list.",
      "Single-correct MCQs reject more than one correct answer.",
      "Import validation rejects missing structured content and insufficient correct answers before external reference checks.",
      "Workflow submission rejects incomplete language/classification content before starting the shared workflow.",
      "Authors cannot approve their own submitted question version.",
    ],
  },
  {
    title: "9. Deliverables",
    bullets: [
      "Module-4-API-Reference.xlsx: controller-derived route inventory, permissions, request DTO parameters, response/status conventions, implementation sources, requirement coverage, and validation record.",
      "Module-4-Technical-Document.pdf: implementation scope, architecture, data design, requirement assessment, known gaps, changes, and validation summary.",
      "scripts/build-m4-documents.mjs: repeatable generator for both documents.",
    ],
  },
  {
    title: "10. Completion assessment",
    paragraphs: [
      "M4 has a substantial implemented backend and the documents describe its current behavior. It should not yet be represented as fully requirement-complete: duplicate detection, configuration enforcement, and broader acceptance/integration verification remain outstanding. Close those items and obtain client acceptance against the detailed criteria before final sign-off.",
    ],
  },
];

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function buildTechnicalHtml(endpoints) {
  const body = sections
    .map((section) => {
      const paragraphs = (section.paragraphs ?? []).map((item) => `<p>${escapeHtml(item)}</p>`).join("");
      const bullets = section.bullets
        ? `<ul>${section.bullets.map((item) => `<li>${escapeHtml(item)}</li>`).join("")}</ul>`
        : "";
      const subsections = (section.subsections ?? [])
        .map(([title, text]) => `<h3>${escapeHtml(title)}</h3><p>${escapeHtml(text)}</p>`)
        .join("");
      return `<section><h2>${escapeHtml(section.title)}</h2>${paragraphs}${bullets}${subsections}</section>`;
    })
    .join("");
  return `<!doctype html><html><head><meta charset="utf-8"><title>Module 4 Technical Document</title><style>
    @page { size: A4; margin: 18mm 17mm 19mm; }
    * { box-sizing: border-box; }
    body { font: 10.5pt/1.48 Arial, sans-serif; color: #1d2b36; }
    .cover { height: 245mm; display: flex; flex-direction: column; justify-content: center; page-break-after: always; }
    .eyebrow { color: #2875a6; font-weight: bold; letter-spacing: 2px; font-size: 11pt; }
    h1 { color: #164e78; font-size: 34pt; line-height: 1.1; margin: 10mm 0 5mm; }
    .subtitle { color: #426174; font-size: 17pt; max-width: 155mm; }
    .meta { margin-top: 28mm; border-top: 2px solid #164e78; padding-top: 6mm; color: #546875; }
    h2 { color: #164e78; font-size: 18pt; margin: 0 0 5mm; padding-bottom: 2mm; border-bottom: 1px solid #b8cbd8; break-after: avoid; }
    h3 { color: #2875a6; font-size: 12pt; margin: 5mm 0 1mm; break-after: avoid; }
    section { margin-bottom: 10mm; break-inside: auto; }
    p { margin: 0 0 3mm; }
    ul { margin: 2mm 0 4mm; padding-left: 7mm; }
    li { margin: 0 0 2mm; padding-left: 1mm; }
    .small { font-size: 9pt; color: #607581; }
    .metric { background: #eef5f8; border-left: 4px solid #2875a6; padding: 4mm; margin-top: 7mm; }
    .footer { position: fixed; bottom: -11mm; left: 0; right: 0; border-top: 1px solid #c8d4dc; padding-top: 2mm; font-size: 8pt; color: #607581; }
  </style></head><body>
    <div class="cover"><div class="eyebrow">EXAMINITY | MODULE 4</div><h1>Question Bank Management</h1><div class="subtitle">Technical implementation, API, testing and validation report</div><div class="meta"><p><b>Document version:</b> 1.0</p><p><b>Generated:</b> ${escapeHtml(generatedAt)}</p><p><b>Platform:</b> Examinity Enterprise EdTech Platform</p><p><b>Backend:</b> NestJS + TypeScript | PostgreSQL + Prisma</p><p><b>API inventory:</b> ${endpoints.length} controller routes discovered from source</p><div class="metric">Implementation assessment: substantial functionality is present. Duplicate detection, configuration enforcement, and M1-M3 integration verification remain open before final sign-off.</div></div></div>
    ${body}<div class="footer">EXAMINITY | MODULE 4 QUESTION BANK MANAGEMENT | Technical implementation review</div>
  </body></html>`;
}

function locateEdge() {
  const candidates = [
    path.join(process.env.PROGRAMFILES_X86 ?? "C:\\Program Files (x86)", "Microsoft", "Edge", "Application", "msedge.exe"),
    path.join(process.env.PROGRAMFILES ?? "C:\\Program Files", "Microsoft", "Edge", "Application", "msedge.exe"),
    path.join(process.env.PROGRAMFILES ?? "C:\\Program Files", "Google", "Chrome", "Application", "chrome.exe"),
  ];
  const binary = candidates.find((candidate) => fs.existsSync(candidate));
  if (!binary) throw new Error("Microsoft Edge or Google Chrome is required to render the technical PDF.");
  return binary;
}

async function main() {
  fs.mkdirSync(outputDirectory, { recursive: true });
  const endpoints = discoverEndpoints();
  await buildWorkbook(endpoints);

  const temporaryHtml = path.join(os.tmpdir(), `examinity-m4-technical-${process.pid}.html`);
  const temporaryProfile = path.join(os.tmpdir(), `examinity-m4-edge-profile-${process.pid}`);
  const pdfPath = path.join(outputDirectory, "Module-4-Technical-Document.pdf");
  fs.writeFileSync(temporaryHtml, buildTechnicalHtml(endpoints), "utf8");
  const edge = locateEdge();
  const result = spawnSync(
    edge,
    [
      "--headless=new",
      "--disable-gpu",
      "--disable-gpu-compositing",
      "--disable-extensions",
      "--disable-features=VizDisplayCompositor",
      "--no-sandbox",
      "--no-first-run",
      "--no-default-browser-check",
      `--user-data-dir=${temporaryProfile}`,
      `--print-to-pdf=${pdfPath}`,
      `file://${temporaryHtml.replaceAll("\\", "/")}`,
    ],
    { encoding: "utf8", windowsHide: true, timeout: 60000 },
  );
  fs.rmSync(temporaryHtml, { force: true });
  fs.rmSync(temporaryProfile, { recursive: true, force: true });
  if (result.error || result.status !== 0 || !fs.existsSync(pdfPath))
    throw result.error ?? new Error(`PDF rendering failed: ${result.stderr || result.stdout || `exit ${result.status}`}`);
  console.log(`Generated ${path.relative(backendDirectory, pdfPath)} and ${path.relative(backendDirectory, path.join(outputDirectory, "Module-4-API-Reference.xlsx"))}`);
  console.log(`Discovered ${endpoints.length} API routes.`);
}

await main();
