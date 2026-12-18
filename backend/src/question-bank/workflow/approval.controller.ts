import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags, ApiOperation } from "@nestjs/swagger";
import { RequirePermissions } from "../../auth/authorization";
import { AuthorizationGuard } from "../../auth/authorization.guard";
import { Auth0Guard, type AuthenticatedRequest } from "../../auth/auth0.guard";
import { ApprovalDto, ReturnForChangesDto } from "./dto/workflow.dto";
import { QuestionWorkflowService } from "./workflow.service";

@ApiTags("Module 4 Question Bank: approval")
@ApiBearerAuth()
@UseGuards(Auth0Guard, AuthorizationGuard)
@Controller("question-bank")
export class QuestionApprovalController {
  constructor(private readonly service: QuestionWorkflowService) {}

  @ApiOperation({ summary: "Queue" })
  @Get("approval-queue")
  @RequirePermissions("question.approve")
  queue() {
    return this.service.approvalQueue();
  }

  @ApiOperation({ summary: "Approve" })
  @Post("questions/:questionId/approve")
  @RequirePermissions("question.approve")
  approve(@Param("questionId", ParseUUIDPipe) questionId: string, @Body() dto: ApprovalDto, @Req() request: AuthenticatedRequest) {
    return this.service.approve(questionId, dto, request.principal!, request.id ?? "unknown");
  }

  @ApiOperation({ summary: "Return For Changes" })
  @Post("questions/:questionId/return-for-changes")
  @RequirePermissions("question.approve")
  returnForChanges(
    @Param("questionId", ParseUUIDPipe) questionId: string,
    @Body() dto: ReturnForChangesDto,
    @Req() request: AuthenticatedRequest,
  ) {
    return this.service.returnForChanges(questionId, dto, request.principal!, request.id ?? "unknown");
  }
}
