import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags, ApiOperation } from "@nestjs/swagger";
import { RequirePermissions } from "../../auth/authorization";
import { AuthorizationGuard } from "../../auth/authorization.guard";
import { Auth0Guard, type AuthenticatedRequest } from "../../auth/auth0.guard";
import { CancelScheduleDto, PublishQuestionDto, SchedulePublicationDto, UnpublishDto } from "./dto/workflow.dto";
import { QuestionWorkflowService } from "./workflow.service";

@ApiTags("Module 4 Question Bank: publication")
@ApiBearerAuth()
@UseGuards(Auth0Guard, AuthorizationGuard)
@Controller("question-bank")
export class QuestionPublicationController {
  constructor(private readonly service: QuestionWorkflowService) {}

  @ApiOperation({ summary: "Queue" })
  @Get("publication-queue")
  @RequirePermissions("question.publish")
  queue() {
    return this.service.publicationQueue();
  }

  @ApiOperation({ summary: "Published" })
  @Get("published")
  @RequirePermissions("question.read")
  published() {
    return this.service.lifecycleList("PUBLISHED");
  }
  @ApiOperation({ summary: "Scheduled" })
  @Get("scheduled")
  @RequirePermissions("question.read")
  scheduled() {
    return this.service.lifecycleList("SCHEDULED");
  }
  @ApiOperation({ summary: "Retired" })
  @Get("retired")
  @RequirePermissions("question.read")
  retired() {
    return this.service.lifecycleList("RETIRED");
  }

  @ApiOperation({ summary: "Publish" })
  @Post("questions/:questionId/publish")
  @RequirePermissions("question.publish")
  publish(@Param("questionId", ParseUUIDPipe) questionId: string, @Body() dto: PublishQuestionDto, @Req() request: AuthenticatedRequest) {
    return this.service.publish(questionId, dto, request.principal!, request.id ?? "unknown");
  }

  @ApiOperation({ summary: "Schedule" })
  @Post("questions/:questionId/schedule")
  @RequirePermissions("question.schedule")
  schedule(
    @Param("questionId", ParseUUIDPipe) questionId: string,
    @Body() dto: SchedulePublicationDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.service.schedule(questionId, dto, request.principal!, request.id ?? "unknown");
  }

  @ApiOperation({ summary: "Cancel Schedule" })
  @Post("questions/:questionId/cancel-schedule")
  @RequirePermissions("question.schedule")
  cancelSchedule(
    @Param("questionId", ParseUUIDPipe) questionId: string,
    @Body() dto: CancelScheduleDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.service.cancelSchedule(questionId, dto, request.principal!, request.id ?? "unknown");
  }

  @ApiOperation({ summary: "Unpublish" })
  @Post("questions/:questionId/unpublish")
  @RequirePermissions("question.publish")
  unpublish(@Param("questionId", ParseUUIDPipe) questionId: string, @Body() dto: UnpublishDto, @Req() request: AuthenticatedRequest) {
    return this.service.unpublish(questionId, dto, request.principal!, request.id ?? "unknown");
  }
}
