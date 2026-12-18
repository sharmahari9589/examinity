import { Controller, Get, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiTags, ApiOperation } from "@nestjs/swagger";
import { RequirePermissions } from "../../auth/authorization";
import { AuthorizationGuard } from "../../auth/authorization.guard";
import { Auth0Guard } from "../../auth/auth0.guard";
import { QuestionAnalyticsService } from "./analytics.service";

@ApiTags("Module 4 Question Bank: analytics")
@ApiBearerAuth()
@UseGuards(Auth0Guard, AuthorizationGuard)
@RequirePermissions("question.read")
@Controller("question-bank/analytics")
export class QuestionAnalyticsController {
  constructor(private readonly service: QuestionAnalyticsService) {}

  @ApiOperation({ summary: "Dashboard" })
  @Get("dashboard")
  dashboard() {
    return this.service.dashboard();
  }
  @ApiOperation({ summary: "Overview" })
  @Get("overview")
  overview() {
    return this.service.overview();
  }
  @ApiOperation({ summary: "By Exam" })
  @Get("by-exam")
  byExam() {
    return this.service.byExam();
  }
  @ApiOperation({ summary: "By Subject" })
  @Get("by-subject")
  bySubject() {
    return this.service.bySubject();
  }
  @ApiOperation({ summary: "By Topic" })
  @Get("by-topic")
  byTopic() {
    return this.service.byTopic();
  }
  @ApiOperation({ summary: "By Type" })
  @Get("by-type")
  byType() {
    return this.service.byType();
  }
  @ApiOperation({ summary: "By Difficulty" })
  @Get("by-difficulty")
  byDifficulty() {
    return this.service.byDifficulty();
  }
  @ApiOperation({ summary: "By Language" })
  @Get("by-language")
  byLanguage() {
    return this.service.byLanguage();
  }
  @ApiOperation({ summary: "Lifecycle" })
  @Get("lifecycle")
  lifecycle() {
    return this.service.lifecycle();
  }
}
