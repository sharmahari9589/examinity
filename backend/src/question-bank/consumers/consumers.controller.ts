import { Body, Controller, Get, Param, ParseUUIDPipe, Post, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags, ApiOperation } from "@nestjs/swagger";
import { RequirePermissions } from "../../auth/authorization";
import { AuthorizationGuard } from "../../auth/authorization.guard";
import { Auth0Guard } from "../../auth/auth0.guard";
import { BulkResolvePublishedDto, RegisterQuestionUsageDto } from "./consumers.dto";
import { QuestionConsumersService } from "./consumers.service";

@ApiTags("Module 4 Question Bank: downstream consumers")
@ApiBearerAuth()
@UseGuards(Auth0Guard, AuthorizationGuard)
@Controller("question-bank")
export class QuestionConsumersController {
  constructor(private readonly service: QuestionConsumersService) {}
  @ApiOperation({ summary: "Current" })
  @Get("published/questions/:questionId")
  @RequirePermissions("question.consume")
  current(@Param("questionId", ParseUUIDPipe) id: string) {
    return this.service.current(id);
  }
  @ApiOperation({ summary: "Version" })
  @Get("published/questions/:questionId/versions/:versionId")
  @RequirePermissions("question.consume")
  version(@Param("questionId", ParseUUIDPipe) questionId: string, @Param("versionId", ParseUUIDPipe) versionId: string) {
    return this.service.version(questionId, versionId);
  }
  @ApiOperation({ summary: "Bulk Resolve" })
  @Post("published/questions/bulk-resolve")
  @RequirePermissions("question.consume")
  bulkResolve(@Body() dto: BulkResolvePublishedDto) {
    return this.service.bulkResolve(dto.references);
  }
  @ApiOperation({ summary: "Register Usage" })
  @Post("question-usages")
  @RequirePermissions("question.consume")
  registerUsage(@Body() dto: RegisterQuestionUsageDto) {
    return this.service.registerUsage(dto);
  }
}
