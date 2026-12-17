import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Put, Query, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags } from "@nestjs/swagger";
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
  @Get() @RequirePermissions("assessment.read") list(@Query() query: ListAssessmentsDto) {
    return this.service.list(query);
  }
  @Post() @RequirePermissions("assessment.create") create(@Body() dto: CreateAssessmentDto, @Req() r: AuthenticatedRequest) {
    return this.service.create(dto, r.principal!, r.id ?? "unknown");
  }
  @Get(":assessmentId") @RequirePermissions("assessment.read") get(@Param("assessmentId", ParseUUIDPipe) id: string) {
    return this.service.get(id);
  }
  @Patch(":assessmentId") @RequirePermissions("assessment.update") update(
    @Param("assessmentId", ParseUUIDPipe) id: string,
    @Body() dto: UpdateAssessmentDto,
    @Req() r: AuthenticatedRequest,
  ) {
    return this.service.update(id, dto, r.principal!, r.id ?? "unknown");
  }
  @Delete(":assessmentId") @RequirePermissions("assessment.delete") remove(
    @Param("assessmentId", ParseUUIDPipe) id: string,
    @Req() r: AuthenticatedRequest,
  ) {
    return this.service.remove(id, r.principal!, r.id ?? "unknown");
  }
  @Post(":assessmentId/archive") @RequirePermissions("assessment.archive") archive(
    @Param("assessmentId", ParseUUIDPipe) id: string,
    @Req() r: AuthenticatedRequest,
  ) {
    return this.service.archive(id, r.principal!, r.id ?? "unknown");
  }
  @Post(":assessmentId/versions") @RequirePermissions("assessment.version.create") createVersion(
    @Param("assessmentId", ParseUUIDPipe) id: string,
    @Body() dto: CreateVersionDto,
    @Req() r: AuthenticatedRequest,
  ) {
    return this.service.createVersion(id, dto, r.principal!, r.id ?? "unknown");
  }
  @Get(":assessmentId/versions") @RequirePermissions("assessment.read") versions(@Param("assessmentId", ParseUUIDPipe) id: string) {
    return this.service.versions(id);
  }
  @Get(":assessmentId/versions/:versionId") @RequirePermissions("assessment.read") getVersion(
    @Param("assessmentId", ParseUUIDPipe) id: string,
    @Param("versionId", ParseUUIDPipe) versionId: string,
  ) {
    return this.service.getVersion(id, versionId);
  }
  @Post(":assessmentId/versions/:versionId/validate") @RequirePermissions("assessment.validate") validate(
    @Param("assessmentId", ParseUUIDPipe) id: string,
    @Param("versionId", ParseUUIDPipe) versionId: string,
  ) {
    return this.service.validateVersion(id, versionId);
  }
  @Get(":assessmentId/versions/:versionId/preview") @RequirePermissions("assessment.preview") preview(
    @Param("assessmentId", ParseUUIDPipe) id: string,
    @Param("versionId", ParseUUIDPipe) versionId: string,
  ) {
    return this.service.previewVersion(id, versionId);
  }
  @Post(":assessmentId/versions/:versionId/submit-review") @RequirePermissions("assessment.submit-review") submitReview(
    @Param("assessmentId", ParseUUIDPipe) id: string,
    @Param("versionId", ParseUUIDPipe) versionId: string,
    @Body() dto: SubmitAssessmentReviewDto,
    @Req() r: AuthenticatedRequest,
  ) {
    return this.service.submitReview(id, versionId, dto, r.principal!, r.id ?? "unknown");
  }
  @Post(":assessmentId/versions/:versionId/workflow-action") @RequirePermissions("assessment.read") workflowAction(
    @Param("assessmentId", ParseUUIDPipe) id: string,
    @Param("versionId", ParseUUIDPipe) versionId: string,
    @Body() dto: AssessmentWorkflowActionDto,
    @Req() r: AuthenticatedRequest,
  ) {
    return this.service.workflowAction(id, versionId, dto, r.principal!, r.id ?? "unknown");
  }
  @Post(":assessmentId/versions/:versionId/publish") @RequirePermissions("assessment.publish") publish(
    @Param("assessmentId", ParseUUIDPipe) id: string,
    @Param("versionId", ParseUUIDPipe) versionId: string,
    @Body() dto: PublishAssessmentDto,
    @Req() r: AuthenticatedRequest,
  ) {
    return this.service.publish(id, versionId, dto, r.principal!, r.id ?? "unknown");
  }
  @Patch(":assessmentId/versions/:versionId/settings") @RequirePermissions("assessment.configure") settings(
    @Param("assessmentId", ParseUUIDPipe) id: string,
    @Param("versionId", ParseUUIDPipe) versionId: string,
    @Body() dto: SettingsDto,
    @Req() r: AuthenticatedRequest,
  ) {
    return this.service.updateSettings(id, versionId, dto, r.principal!, r.id ?? "unknown");
  }
  @Get(":assessmentId/versions/:versionId/question-candidates") @RequirePermissions("assessment.question.select") candidates(
    @Param("assessmentId", ParseUUIDPipe) id: string,
    @Param("versionId", ParseUUIDPipe) versionId: string,
    @Query() query: QuestionCandidatesDto,
  ) {
    return this.service.questionCandidates(id, versionId, query);
  }
  @Post(":assessmentId/versions/:versionId/sections") @RequirePermissions("assessment.configure") createSection(
    @Param("assessmentId", ParseUUIDPipe) id: string,
    @Param("versionId", ParseUUIDPipe) versionId: string,
    @Body() dto: CreateSectionDto,
  ) {
    return this.service.createSection(id, versionId, dto);
  }
  @Get(":assessmentId/versions/:versionId/sections") @RequirePermissions("assessment.read") sections(
    @Param("assessmentId", ParseUUIDPipe) id: string,
    @Param("versionId", ParseUUIDPipe) versionId: string,
  ) {
    return this.service.sections(id, versionId);
  }
  @Patch(":assessmentId/versions/:versionId/sections/reorder") @RequirePermissions("assessment.configure") reorder(
    @Param("assessmentId", ParseUUIDPipe) id: string,
    @Param("versionId", ParseUUIDPipe) versionId: string,
    @Body() dto: ReorderSectionsDto,
  ) {
    return this.service.reorderSections(id, versionId, dto.sectionIds);
  }
  @Patch(":assessmentId/versions/:versionId/sections/:sectionId") @RequirePermissions("assessment.configure") updateSection(
    @Param("assessmentId", ParseUUIDPipe) id: string,
    @Param("versionId", ParseUUIDPipe) versionId: string,
    @Param("sectionId", ParseUUIDPipe) sectionId: string,
    @Body() dto: UpdateSectionDto,
  ) {
    return this.service.updateSection(id, versionId, sectionId, dto);
  }
  @Delete(":assessmentId/versions/:versionId/sections/:sectionId") @RequirePermissions("assessment.configure") removeSection(
    @Param("assessmentId", ParseUUIDPipe) id: string,
    @Param("versionId", ParseUUIDPipe) versionId: string,
    @Param("sectionId", ParseUUIDPipe) sectionId: string,
  ) {
    return this.service.removeSection(id, versionId, sectionId);
  }
  @Post(":assessmentId/versions/:versionId/sections/:sectionId/questions") @RequirePermissions("assessment.configure") addQuestions(
    @Param("assessmentId", ParseUUIDPipe) id: string,
    @Param("versionId", ParseUUIDPipe) versionId: string,
    @Param("sectionId", ParseUUIDPipe) sectionId: string,
    @Body() dto: AddQuestionsDto,
  ) {
    return this.service.addQuestions(id, versionId, sectionId, dto);
  }
  @Get(":assessmentId/versions/:versionId/sections/:sectionId/questions") @RequirePermissions("assessment.read") listQuestions(
    @Param("assessmentId", ParseUUIDPipe) id: string,
    @Param("versionId", ParseUUIDPipe) versionId: string,
    @Param("sectionId", ParseUUIDPipe) sectionId: string,
  ) {
    return this.service.listQuestions(id, versionId, sectionId);
  }
  @Patch(":assessmentId/versions/:versionId/sections/:sectionId/questions/:questionId")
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
  @Delete(":assessmentId/versions/:versionId/sections/:sectionId/questions/:questionId")
  @RequirePermissions("assessment.configure")
  removeQuestion(
    @Param("assessmentId", ParseUUIDPipe) id: string,
    @Param("versionId", ParseUUIDPipe) versionId: string,
    @Param("sectionId", ParseUUIDPipe) sectionId: string,
    @Param("questionId", ParseUUIDPipe) questionId: string,
  ) {
    return this.service.removeQuestion(id, versionId, sectionId, questionId);
  }
  @Put(":assessmentId/versions/:versionId/sections/:sectionId/question-selection")
  @RequirePermissions("assessment.configure")
  setRandomSelection(
    @Param("assessmentId", ParseUUIDPipe) id: string,
    @Param("versionId", ParseUUIDPipe) versionId: string,
    @Param("sectionId", ParseUUIDPipe) sectionId: string,
    @Body() dto: RandomSelectionDto,
  ) {
    return this.service.setRandomSelection(id, versionId, sectionId, dto);
  }
  @Post(":assessmentId/versions/:versionId/sections/:sectionId/questions/randomize-preview")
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
