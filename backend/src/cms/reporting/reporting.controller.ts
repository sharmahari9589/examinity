import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Auth0Guard } from "../../auth/auth0.guard";
import { RequirePermissions } from "../../auth/authorization";
import { AuthorizationGuard } from "../../auth/authorization.guard";
import { ReportingService } from "./reporting.service";
@UseGuards(Auth0Guard, AuthorizationGuard)
@ApiTags("Reporting")
@Controller("admin/cms")
export class ReportingController {
  constructor(private readonly service: ReportingService) {}
  @ApiOperation({ summary: "Dashboard" })
  @Get("dashboard")
  @RequirePermissions("cms.dashboard.read")
  dashboard() {
    return this.service.dashboard();
  }
  @ApiOperation({ summary: "Production" })
  @Get("reports/content-production")
  @RequirePermissions("cms.report.read")
  production() {
    return this.service.production();
  }
  @ApiOperation({ summary: "Workflow" })
  @Get("reports/workflow-performance")
  @RequirePermissions("cms.report.read")
  workflow() {
    return this.service.workflow();
  }
  @ApiOperation({ summary: "Publications" })
  @Get("reports/publication-history")
  @RequirePermissions("cms.report.read")
  publications(@Query("contentItemId") id?: string) {
    return this.service.publications(id);
  }
}
