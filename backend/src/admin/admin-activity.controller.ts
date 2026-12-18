import { Controller, Get, Param, ParseUUIDPipe, Query, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Auth0Guard } from "../auth/auth0.guard";
import { AuthorizationGuard } from "../auth/authorization.guard";
import { RequirePermissions } from "../auth/authorization";
import { PageQueryDto } from "../common/page-query.dto";
import { AdminReadService } from "./admin-read.service";

@ApiTags("admin activity")
@ApiBearerAuth()
@UseGuards(Auth0Guard, AuthorizationGuard)
@Controller("admin")
export class AdminActivityController {
  constructor(private readonly reads: AdminReadService) {}

  @ApiOperation({ summary: "User Activity" })
  @Get("users/:userId/activity")
  @RequirePermissions("admin.users.activity.view")
  @ApiOperation({ summary: "Role Activity" })
  userActivity(@Param("userId", new ParseUUIDPipe()) userId: string, @Query() query: PageQueryDto) {
    return this.reads.userActivity(userId, query);
  }

  @Get("roles/:roleId/activity")
  @RequirePermissions("admin.roles.view", "admin.audit.view")
  @ApiOperation({ summary: "List audit activity related to a role" })
  roleActivity(@Param("roleId", new ParseUUIDPipe()) roleId: string, @Query() query: PageQueryDto) {
    return this.reads.roleActivity(roleId, query);
  }
}
