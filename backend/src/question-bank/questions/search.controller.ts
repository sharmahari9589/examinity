import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags, ApiOperation } from "@nestjs/swagger";
import { RequirePermissions } from "../../auth/authorization";
import { AuthorizationGuard } from "../../auth/authorization.guard";
import { Auth0Guard } from "../../auth/auth0.guard";
import { ListQuestionsDto } from "./dto/questions.dto";
import { QuestionsService } from "./questions.service";

@ApiTags("Module 4 Question Bank: search")
@ApiBearerAuth()
@UseGuards(Auth0Guard, AuthorizationGuard)
@Controller("question-bank")
export class SearchController {
  constructor(private readonly service: QuestionsService) {}

  @ApiOperation({ summary: "Search" })
  @Get("search")
  @RequirePermissions("question.read")
  search(@Query() query: ListQuestionsDto) {
    return this.service.list(query);
  }
}
