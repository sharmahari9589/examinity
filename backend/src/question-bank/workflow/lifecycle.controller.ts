import { Body, Controller, Param, ParseUUIDPipe, Post, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags, ApiOperation } from "@nestjs/swagger";
import { RequirePermissions } from "../../auth/authorization";
import { AuthorizationGuard } from "../../auth/authorization.guard";
import { Auth0Guard, type AuthenticatedRequest } from "../../auth/auth0.guard";
import { LifecycleReasonDto, SubmitQuestionDto } from "./dto/workflow.dto";
import { QuestionWorkflowService } from "./workflow.service";

@ApiTags("Module 4 Question Bank: lifecycle")
@ApiBearerAuth()
@UseGuards(Auth0Guard, AuthorizationGuard)
@Controller("question-bank/questions/:questionId")
export class QuestionLifecycleController {
  constructor(private readonly service: QuestionWorkflowService) {}

  @ApiOperation({ summary: "Submit" })
  @Post("submit")
  @RequirePermissions("question.submit")
  submit(@Param("questionId", ParseUUIDPipe) questionId: string, @Body() dto: SubmitQuestionDto, @Req() request: AuthenticatedRequest) {
    return this.service.submit(questionId, dto, request.principal!, request.id ?? "unknown");
  }

  @ApiOperation({ summary: "Retire" })
  @Post("retire")
  @RequirePermissions("question.retire")
  retire(@Param("questionId", ParseUUIDPipe) questionId: string, @Body() dto: LifecycleReasonDto, @Req() request: AuthenticatedRequest) {
    return this.service.retire(questionId, dto, request.principal!, request.id ?? "unknown");
  }

  @ApiOperation({ summary: "Restore" })
  @Post("restore")
  @RequirePermissions("question.restore")
  restore(@Param("questionId", ParseUUIDPipe) questionId: string, @Body() dto: LifecycleReasonDto, @Req() request: AuthenticatedRequest) {
    return this.service.restore(questionId, dto, request.principal!, request.id ?? "unknown");
  }
}
