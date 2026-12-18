import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, Query, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags, ApiOperation } from "@nestjs/swagger";
import { RequirePermissions } from "../../auth/authorization";
import { AuthorizationGuard } from "../../auth/authorization.guard";
import { Auth0Guard, type AuthenticatedRequest } from "../../auth/auth0.guard";
import { CreateQuestionDto, ListQuestionsDto, UpdateQuestionDto } from "./dto/questions.dto";
import { QuestionsService } from "./questions.service";

@ApiTags("Module 4 Question Bank: questions")
@ApiBearerAuth()
@UseGuards(Auth0Guard, AuthorizationGuard)
@Controller("question-bank/questions")
export class QuestionsController {
  constructor(private readonly service: QuestionsService) {}
  @ApiOperation({ summary: "List" })
  @Get()
  @RequirePermissions("question.read")
  list(@Query() query: ListQuestionsDto) {
    return this.service.list(query);
  }
  @ApiOperation({ summary: "Create" })
  @Post()
  @RequirePermissions("question.create")
  create(@Body() dto: CreateQuestionDto, @Req() request: AuthenticatedRequest) {
    return this.service.create(dto, request.principal!, request.id ?? "unknown");
  }
  @ApiOperation({ summary: "Get" })
  @Get(":id")
  @RequirePermissions("question.read")
  get(@Param("id", ParseUUIDPipe) id: string) {
    return this.service.get(id);
  }
  @ApiOperation({ summary: "Update" })
  @Patch(":id")
  @RequirePermissions("question.update")
  update(@Param("id", ParseUUIDPipe) id: string, @Body() dto: UpdateQuestionDto, @Req() request: AuthenticatedRequest) {
    return this.service.update(id, dto, request.principal!, request.id ?? "unknown");
  }
  @ApiOperation({ summary: "Remove" })
  @Delete(":id")
  @RequirePermissions("question.delete")
  remove(@Param("id", ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.service.remove(id, request.principal!, request.id ?? "unknown");
  }
  @ApiOperation({ summary: "Preview" })
  @Get(":id/preview")
  @RequirePermissions("question.read")
  preview(@Param("id", ParseUUIDPipe) id: string) {
    return this.service.preview(id);
  }
  @ApiOperation({ summary: "Duplicate" })
  @Post(":id/duplicate")
  @RequirePermissions("question.create")
  duplicate(@Param("id", ParseUUIDPipe) id: string, @Req() request: AuthenticatedRequest) {
    return this.service.duplicate(id, request.principal!, request.id ?? "unknown");
  }
  @ApiOperation({ summary: "Usage" })
  @Get(":id/usage")
  @RequirePermissions("question.read")
  usage(@Param("id", ParseUUIDPipe) id: string) {
    return this.service.usage(id);
  }
  @ApiOperation({ summary: "Passage Children" })
  @Get(":id/passage-children")
  @RequirePermissions("question.read")
  passageChildren(@Param("id", ParseUUIDPipe) id: string) {
    return this.service.passageChildren(id);
  }
}
