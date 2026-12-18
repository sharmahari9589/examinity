import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Query, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags, ApiOperation } from "@nestjs/swagger";
import { RequirePermissions } from "../../auth/authorization";
import { AuthorizationGuard } from "../../auth/authorization.guard";
import { Auth0Guard, type AuthenticatedRequest } from "../../auth/auth0.guard";
import { AssignReviewerDto, ClaimReviewDto, ReviewActionDto, ReviewDecisionDto, ReviewHistoryQueryDto } from "./dto/review.dto";
import { QuestionWorkflowService } from "./workflow.service";

@ApiTags("Module 4 Question Bank: review")
@ApiBearerAuth()
@UseGuards(Auth0Guard, AuthorizationGuard)
@Controller("question-bank")
export class QuestionReviewController {
  constructor(private readonly service: QuestionWorkflowService) {}

  @ApiOperation({ summary: "Queue" })
  @Get("review-queue")
  @RequirePermissions("question.review")
  queue() {
    return this.service.reviewQueue();
  }

  @ApiOperation({ summary: "Assign" })
  @Post("questions/:questionId/assign-reviewer")
  @RequirePermissions("question.assign_reviewer")
  assign(@Param("questionId", ParseUUIDPipe) questionId: string, @Body() dto: AssignReviewerDto, @Req() request: AuthenticatedRequest) {
    return this.service.assignReviewer(questionId, dto, request.principal!, request.id ?? "unknown");
  }

  @ApiOperation({ summary: "Claim" })
  @Post("questions/:questionId/claim-review")
  @RequirePermissions("question.review")
  claim(@Param("questionId", ParseUUIDPipe) questionId: string, @Body() dto: ClaimReviewDto, @Req() request: AuthenticatedRequest) {
    return this.service.claimReview(questionId, dto, request.principal!, request.id ?? "unknown");
  }

  @ApiOperation({ summary: "Review" })
  @Post("questions/:questionId/reviews")
  @RequirePermissions("question.review")
  review(@Param("questionId", ParseUUIDPipe) questionId: string, @Body() dto: ReviewDecisionDto, @Req() request: AuthenticatedRequest) {
    return this.service.review(questionId, dto, request.principal!, request.id ?? "unknown");
  }

  @ApiOperation({ summary: "History" })
  @Get("questions/:questionId/reviews")
  @RequirePermissions("question.read")
  history(@Param("questionId", ParseUUIDPipe) questionId: string, @Query() query: ReviewHistoryQueryDto) {
    return this.service.reviewHistory(questionId, query.version_id);
  }

  @ApiOperation({ summary: "Request Changes" })
  @Post("questions/:questionId/request-changes")
  @RequirePermissions("question.review")
  requestChanges(
    @Param("questionId", ParseUUIDPipe) questionId: string,
    @Body() dto: ReviewActionDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.service.requestReviewChanges(questionId, dto, request.principal!, request.id ?? "unknown");
  }

  @ApiOperation({ summary: "Reject" })
  @Post("questions/:questionId/reject")
  @RequirePermissions("question.review")
  reject(@Param("questionId", ParseUUIDPipe) questionId: string, @Body() dto: ReviewActionDto, @Req() request: AuthenticatedRequest) {
    return this.service.rejectReview(questionId, dto, request.principal!, request.id ?? "unknown");
  }
}
