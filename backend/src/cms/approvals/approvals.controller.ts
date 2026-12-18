import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Req, UseGuards } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Auth0Guard, type AuthenticatedRequest } from "../../auth/auth0.guard";
import { AuthorizationGuard } from "../../auth/authorization.guard";
import { RequirePermissions } from "../../auth/authorization";
import { ApprovalsService } from "./approvals.service";
import { ApprovalDto } from "./approvals.dto";
@UseGuards(Auth0Guard, AuthorizationGuard)
@ApiTags("Approvals")
@Controller("admin/cms/approvals")
export class ApprovalsController {
  constructor(private readonly s: ApprovalsService) {}
  @ApiOperation({ summary: "Queue" })
  @Get("queue")
  @RequirePermissions("cms.approval.read")
  queue() {
    return this.s.queue();
  }
  @ApiOperation({ summary: "Get" })
  @Get(":taskId")
  @RequirePermissions("cms.approval.read")
  get(@Param("taskId", ParseUUIDPipe) id: string) {
    return this.s.get(id);
  }
  @ApiOperation({ summary: "Approve" })
  @Post(":taskId/approve")
  @RequirePermissions("cms.approval.manage")
  approve(@Req() r: AuthenticatedRequest, @Param("taskId", ParseUUIDPipe) id: string, @Body() d: ApprovalDto) {
    return this.s.decide(r.principal!, id, true, d);
  }
  @ApiOperation({ summary: "Changes" })
  @Post(":taskId/request-changes")
  @RequirePermissions("cms.approval.manage")
  changes(@Req() r: AuthenticatedRequest, @Param("taskId", ParseUUIDPipe) id: string, @Body() d: ApprovalDto) {
    return this.s.decide(r.principal!, id, false, d);
  }
}
