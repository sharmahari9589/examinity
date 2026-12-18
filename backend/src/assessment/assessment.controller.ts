import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { RequirePermissions } from "../auth/authorization";
import { AuthenticatedRequest, Auth0Guard } from "../auth/auth0.guard";
import { AuthorizationGuard } from "../auth/authorization.guard";
import { AssessmentService } from "./assessment.service";
import {
  AddQuestionsDto,
  AssessmentWorkflowActionDto,
  CreateAssessmentDto,
  CreateSectionDto,
  CreateVersionDto,
  ListAssessmentsDto,
  PublishAssessmentDto,
  QuestionCandidatesDto,
  RandomSelectionDto,
  ReorderSectionsDto,
  SettingsDto,
  SubmitAssessmentReviewDto,
  UpdateAssessmentDto,
  UpdateAssessmentQuestionDto,
  UpdateSectionDto,
} from "./assessment.dto";

/** Authenticated administration API for M5 assessment authoring. */
@ApiTags("Module 5 Assessment Engine")
@ApiBearerAuth()
@UseGuards(Auth0Guard, AuthorizationGuard)
@Controller("admin/assessments")
export class AssessmentController {
  constructor(private readonly service: AssessmentService) {}
  @ApiOperation({ summary: "List", description: "Returns a filtered, paginated list of assessments available to the caller." })
  @Get()
  @RequirePermissions("assessment.read")
  list(@Query() query: ListAssessmentsDto) {
    return this.service.list(query);
  }
  @ApiOperation({ summary: "Create", description: "Creates an assessment with its initial version in DRAFT status." })
  @Post()
  @RequirePermissions("assessment.create")
  create(@Body() dto: CreateAssessmentDto, @Req() r: AuthenticatedRequest) {
    return this.service.create(dto, r.principal!, r.id ?? "unknown");
  }
  @ApiOperation({ summary: "Get", description: "Returns assessment metadata and its version configuration." })
  @Get(":assessmentId")
  @RequirePermissions("assessment.read")
  get(@Param("assessmentId", ParseUUIDPipe) id: string) {
    return this.service.get(id);
  }
  @ApiOperation({ summary: "Update", description: "Updates assessment metadata without mutating versioned configuration." })
  @Patch(":assessmentId")
  @RequirePermissions("assessment.update")
  update(@Param("assessmentId", ParseUUIDPipe) id: string, @Body() dto: UpdateAssessmentDto, @Req() r: AuthenticatedRequest) {
    return this.service.update(id, dto, r.principal!, r.id ?? "unknown");
  }
  @ApiOperation({ summary: "Remove", description: "Soft-deletes a draft assessment while preserving its audit and configuration history." })
  @Delete(":assessmentId")
  @RequirePermissions("assessment.delete")
  remove(@Param("assessmentId", ParseUUIDPipe) id: string, @Req() r: AuthenticatedRequest) {
    return this.service.remove(id, r.principal!, r.id ?? "unknown");
  }
  @ApiOperation({
    summary: "Archive",
    description: "Archives an assessment and cancels pending scheduled publications while preserving history.",
  })
  @Post(":assessmentId/archive")
  @RequirePermissions("assessment.archive")
  archive(@Param("assessmentId", ParseUUIDPipe) id: string, @Req() r: AuthenticatedRequest) {
    return this.service.archive(id, r.principal!, r.id ?? "unknown");
  }
  @ApiOperation({
    summary: "Create Version",
    description: "Creates the next draft version, optionally copying a source version's configuration.",
  })
  @Post(":assessmentId/versions")
  @RequirePermissions("assessment.version.create")
  createVersion(@Param("assessmentId", ParseUUIDPipe) id: string, @Body() dto: CreateVersionDto, @Req() r: AuthenticatedRequest) {
    return this.service.createVersion(id, dto, r.principal!, r.id ?? "unknown");
  }
  @ApiOperation({ summary: "Versions", description: "Returns version history in descending version order." })
  @Get(":assessmentId/versions")
  @RequirePermissions("assessment.read")
  versions(@Param("assessmentId", ParseUUIDPipe) id: string) {
    return this.service.versions(id);
  }
  @ApiOperation({ summary: "Get Version", description: "Returns a version and its section configuration." })
  @Get(":assessmentId/versions/:versionId")
  @RequirePermissions("assessment.read")
  getVersion(@Param("assessmentId", ParseUUIDPipe) id: string, @Param("versionId", ParseUUIDPipe) versionId: string) {
    return this.service.getVersion(id, versionId);
  }
  @ApiOperation({ summary: "Validate", description: "Checks readiness and returns validation findings and question/marks totals." })
  @Post(":assessmentId/versions/:versionId/validate")
  @RequirePermissions("assessment.validate")
  validate(@Param("assessmentId", ParseUUIDPipe) id: string, @Param("versionId", ParseUUIDPipe) versionId: string) {
    return this.service.validateVersion(id, versionId);
  }
  @ApiOperation({ summary: "Preview", description: "Returns a learner-safe preview without answer keys and without creating an attempt." })
  @Get(":assessmentId/versions/:versionId/preview")
  @RequirePermissions("assessment.preview")
  preview(@Param("assessmentId", ParseUUIDPipe) id: string, @Param("versionId", ParseUUIDPipe) versionId: string) {
    return this.service.previewVersion(id, versionId);
  }
  @ApiOperation({ summary: "Submit Review", description: "Validates a draft and starts its M3 assessment review workflow." })
  @Post(":assessmentId/versions/:versionId/submit-review")
  @RequirePermissions("assessment.submit-review")
  submitReview(
    @Param("assessmentId", ParseUUIDPipe) id: string,
    @Param("versionId", ParseUUIDPipe) versionId: string,
    @Body() dto: SubmitAssessmentReviewDto,
    @Req() r: AuthenticatedRequest,
  ) {
    return this.service.submitReview(id, versionId, dto, r.principal!, r.id ?? "unknown");
  }
  /** Applies a review decision; the service checks the action-specific review or approval permission. */
  @ApiOperation({
    summary: "Workflow Action",
    description:
      "Approves, requests changes, or rejects a version through M3. Requires assessment.approve for APPROVE and assessment.review for other decisions.",
  })
  @Post(":assessmentId/versions/:versionId/workflow-action")
  @RequirePermissions("assessment.read")
  workflowAction(
    @Param("assessmentId", ParseUUIDPipe) id: string,
    @Param("versionId", ParseUUIDPipe) versionId: string,
    @Body() dto: AssessmentWorkflowActionDto,
    @Req() r: AuthenticatedRequest,
  ) {
    return this.service.workflowAction(id, versionId, dto, r.principal!, r.id ?? "unknown");
  }
  @ApiOperation({
    summary: "Publish",
    description: "Publishes an approved version immediately or schedules publication for a future time.",
  })
  @Post(":assessmentId/versions/:versionId/publish")
  @RequirePermissions("assessment.publish")
  publish(
    @Param("assessmentId", ParseUUIDPipe) id: string,
    @Param("versionId", ParseUUIDPipe) versionId: string,
    @Body() dto: PublishAssessmentDto,
    @Req() r: AuthenticatedRequest,
  ) {
    return this.service.publish(id, versionId, dto, r.principal!, r.id ?? "unknown");
  }
  @ApiOperation({ summary: "Settings", description: "Updates assessment settings on a draft version; published versions are immutable." })
  @Patch(":assessmentId/versions/:versionId/settings")
  @RequirePermissions("assessment.configure")
  settings(
    @Param("assessmentId", ParseUUIDPipe) id: string,
    @Param("versionId", ParseUUIDPipe) versionId: string,
    @Body() dto: SettingsDto,
    @Req() r: AuthenticatedRequest,
  ) {
    return this.service.updateSettings(id, versionId, dto, r.principal!, r.id ?? "unknown");
  }
  @ApiOperation({
    summary: "Candidates",
    description: "Searches published M4 question versions through the consumer interface; answer keys are excluded.",
  })
  @Get(":assessmentId/versions/:versionId/question-candidates")
  @RequirePermissions("assessment.question.select")
  candidates(
    @Param("assessmentId", ParseUUIDPipe) id: string,
    @Param("versionId", ParseUUIDPipe) versionId: string,
    @Query() query: QuestionCandidatesDto,
  ) {
    return this.service.questionCandidates(id, versionId, query);
  }
  @ApiOperation({
    summary: "Create Section",
    description: "Adds a section to a draft version with fixed or random question selection settings.",
  })
  @Post(":assessmentId/versions/:versionId/sections")
  @RequirePermissions("assessment.configure")
  createSection(
    @Param("assessmentId", ParseUUIDPipe) id: string,
    @Param("versionId", ParseUUIDPipe) versionId: string,
    @Body() dto: CreateSectionDto,
  ) {
    return this.service.createSection(id, versionId, dto);
  }
  @ApiOperation({ summary: "Sections", description: "Returns version sections in display order." })
  @Get(":assessmentId/versions/:versionId/sections")
  @RequirePermissions("assessment.read")
  sections(@Param("assessmentId", ParseUUIDPipe) id: string, @Param("versionId", ParseUUIDPipe) versionId: string) {
    return this.service.sections(id, versionId);
  }
  @ApiOperation({ summary: "Reorder", description: "Reorders every section; the request must include each section ID exactly once." })
  @Patch(":assessmentId/versions/:versionId/sections/reorder")
  @RequirePermissions("assessment.configure")
  reorder(
    @Param("assessmentId", ParseUUIDPipe) id: string,
    @Param("versionId", ParseUUIDPipe) versionId: string,
    @Body() dto: ReorderSectionsDto,
  ) {
    return this.service.reorderSections(id, versionId, dto.sectionIds);
  }
  @ApiOperation({
    summary: "Update Section",
    description: "Updates section configuration on a draft version and validates selection rules and marks.",
  })
  @Patch(":assessmentId/versions/:versionId/sections/:sectionId")
  @RequirePermissions("assessment.configure")
  updateSection(
    @Param("assessmentId", ParseUUIDPipe) id: string,
    @Param("versionId", ParseUUIDPipe) versionId: string,
    @Param("sectionId", ParseUUIDPipe) sectionId: string,
    @Body() dto: UpdateSectionDto,
  ) {
    return this.service.updateSection(id, versionId, sectionId, dto);
  }
  @ApiOperation({ summary: "Remove Section", description: "Removes a section and its question mappings from a draft version." })
  @Delete(":assessmentId/versions/:versionId/sections/:sectionId")
  @RequirePermissions("assessment.configure")
  removeSection(
    @Param("assessmentId", ParseUUIDPipe) id: string,
    @Param("versionId", ParseUUIDPipe) versionId: string,
    @Param("sectionId", ParseUUIDPipe) sectionId: string,
  ) {
    return this.service.removeSection(id, versionId, sectionId);
  }
  @ApiOperation({
    summary: "Add Questions",
    description: "Pins published M4 question versions and stores immutable content and protected answer snapshots.",
  })
  @Post(":assessmentId/versions/:versionId/sections/:sectionId/questions")
  @RequirePermissions("assessment.configure")
  addQuestions(
    @Param("assessmentId", ParseUUIDPipe) id: string,
    @Param("versionId", ParseUUIDPipe) versionId: string,
    @Param("sectionId", ParseUUIDPipe) sectionId: string,
    @Body() dto: AddQuestionsDto,
  ) {
    return this.service.addQuestions(id, versionId, sectionId, dto);
  }
  @ApiOperation({ summary: "List Questions", description: "Returns section question mappings without answer snapshots." })
  @Get(":assessmentId/versions/:versionId/sections/:sectionId/questions")
  @RequirePermissions("assessment.read")
  listQuestions(
    @Param("assessmentId", ParseUUIDPipe) id: string,
    @Param("versionId", ParseUUIDPipe) versionId: string,
    @Param("sectionId", ParseUUIDPipe) sectionId: string,
  ) {
    return this.service.listQuestions(id, versionId, sectionId);
  }
  @ApiOperation({ summary: "Update Question" })
  @Patch(":assessmentId/versions/:versionId/sections/:sectionId/questions/:questionId")
  @ApiOperation({ summary: "Update mapped question", description: "Updates marks, negative marks, or display order for a draft mapping." })
  @RequirePermissions("assessment.configure")
  updateQuestion(
    @Param("assessmentId", ParseUUIDPipe) id: string,
    @Param("versionId", ParseUUIDPipe) versionId: string,
    @Param("sectionId", ParseUUIDPipe) sectionId: string,
    @Param("questionId", ParseUUIDPipe) questionId: string,
    @Body() dto: UpdateAssessmentQuestionDto,
  ) {
    return this.service.updateQuestion(id, versionId, sectionId, questionId, dto);
  }
  @ApiOperation({ summary: "Remove Question" })
  @Delete(":assessmentId/versions/:versionId/sections/:sectionId/questions/:questionId")
  @ApiOperation({ summary: "Remove mapped question", description: "Removes a pinned question mapping from a draft section." })
  @RequirePermissions("assessment.configure")
  removeQuestion(
    @Param("assessmentId", ParseUUIDPipe) id: string,
    @Param("versionId", ParseUUIDPipe) versionId: string,
    @Param("sectionId", ParseUUIDPipe) sectionId: string,
    @Param("questionId", ParseUUIDPipe) questionId: string,
  ) {
    return this.service.removeQuestion(id, versionId, sectionId, questionId);
  }
  @ApiOperation({ summary: "Set Random Selection" })
  @Put(":assessmentId/versions/:versionId/sections/:sectionId/question-selection")
  @ApiOperation({
    summary: "Set random question rules",
    description: "Configures a published-question filter pool and validates it can satisfy the requested count.",
  })
  @RequirePermissions("assessment.configure")
  setRandomSelection(
    @Param("assessmentId", ParseUUIDPipe) id: string,
    @Param("versionId", ParseUUIDPipe) versionId: string,
    @Param("sectionId", ParseUUIDPipe) sectionId: string,
    @Body() dto: RandomSelectionDto,
  ) {
    return this.service.setRandomSelection(id, versionId, sectionId, dto);
  }
  @ApiOperation({ summary: "Randomize Preview" })
  @Post(":assessmentId/versions/:versionId/sections/:sectionId/questions/randomize-preview")
  @ApiOperation({
    summary: "Preview random selection",
    description: "Samples eligible published questions for review without persisting mappings.",
  })
  @RequirePermissions("assessment.question.select")
  randomizePreview(
    @Param("assessmentId", ParseUUIDPipe) id: string,
    @Param("versionId", ParseUUIDPipe) versionId: string,
    @Param("sectionId", ParseUUIDPipe) sectionId: string,
    @Body() dto: RandomSelectionDto,
  ) {
    return this.service.randomizePreview(
      id,
      versionId,
      sectionId,
      dto.questionCount,
      Object.assign(new QuestionCandidatesDto(), dto.filters),
    );
  }
}
