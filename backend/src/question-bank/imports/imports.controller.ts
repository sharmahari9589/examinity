import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags, ApiOperation } from "@nestjs/swagger";
import { RequirePermissions } from "../../auth/authorization";
import { AuthorizationGuard } from "../../auth/authorization.guard";
import { Auth0Guard, type AuthenticatedRequest } from "../../auth/auth0.guard";
import { CreateImportDto } from "./dto/imports.dto";
import { QuestionImportsService } from "./imports.service";
@ApiTags("Module 4 Question Bank: imports")
@ApiBearerAuth()
@UseGuards(Auth0Guard, AuthorizationGuard)
@Controller("question-bank/imports")
export class QuestionImportsController {
  constructor(private readonly service: QuestionImportsService) {}
  @ApiOperation({ summary: "Templates" })
  @Get("templates")
  @RequirePermissions("question.import")
  templates() {
    return this.service.templates();
  }
  @ApiOperation({ summary: "Create" })
  @Post()
  @RequirePermissions("question.import")
  create(@Body() d: CreateImportDto, @Req() r: AuthenticatedRequest) {
    return this.service.create(d, r.principal!, r.id ?? "unknown");
  }
  @ApiOperation({ summary: "List" })
  @Get()
  @RequirePermissions("question.import")
  list() {
    return this.service.list();
  }
  @ApiOperation({ summary: "Get" })
  @Get(":jobId")
  @RequirePermissions("question.import")
  get(@Param("jobId", ParseUUIDPipe) id: string) {
    return this.service.get(id);
  }
  @ApiOperation({ summary: "Validate" })
  @Post(":jobId/validate")
  @RequirePermissions("question.import")
  validate(@Param("jobId", ParseUUIDPipe) id: string, @Req() r: AuthenticatedRequest) {
    return this.service.validate(id, r.principal!, r.id ?? "unknown");
  }
  @ApiOperation({ summary: "Errors" })
  @Get(":jobId/errors")
  @RequirePermissions("question.import")
  errors(@Param("jobId", ParseUUIDPipe) id: string) {
    return this.service.errors(id);
  }
  @ApiOperation({ summary: "Preview" })
  @Get(":jobId/preview")
  @RequirePermissions("question.import")
  preview(@Param("jobId", ParseUUIDPipe) id: string) {
    return this.service.preview(id);
  }
  @ApiOperation({ summary: "Confirm" })
  @Post(":jobId/confirm")
  @RequirePermissions("question.import")
  confirm(@Param("jobId", ParseUUIDPipe) id: string, @Req() r: AuthenticatedRequest) {
    return this.service.confirm(id, r.principal!, r.id ?? "unknown");
  }
  @ApiOperation({ summary: "Retry" })
  @Post(":jobId/retry")
  @RequirePermissions("question.import")
  retry(@Param("jobId", ParseUUIDPipe) id: string, @Req() r: AuthenticatedRequest) {
    return this.service.retry(id, r.principal!, r.id ?? "unknown");
  }
}
