import { Controller, Get, Req, UseGuards } from "@nestjs/common";
import { ApiBearerAuth, ApiOperation, ApiTags } from "@nestjs/swagger";
import { Auth0Guard, type AuthenticatedRequest } from "../auth/auth0.guard";
import { AuthorizationGuard } from "../auth/authorization.guard";
import { RequirePermissions } from "../auth/authorization";
import { AdminReadService } from "./admin-read.service";

@ApiTags("admin profile")
@ApiBearerAuth()
@UseGuards(Auth0Guard, AuthorizationGuard)
@RequirePermissions("admin.users.view")
@Controller("admin/my-profile")
export class AdminProfileController {
  constructor(private readonly reads: AdminReadService) {}

  @ApiOperation({ summary: "My Profile" })
  @Get()
  @ApiOperation({ summary: "Get the signed-in administrator's application profile" })
  myProfile(@Req() request: AuthenticatedRequest) {
    return this.reads.myProfile(request.auth0.sub);
  }
}
