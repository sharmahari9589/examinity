import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Auth0Guard } from "../../auth/auth0.guard";
import { AuthorizationGuard } from "../../auth/authorization.guard";
import { RequirePermissions } from "../../auth/authorization";
import { RedirectDto } from "./redirect.dto";
import { RedirectService } from "./redirect.service";
@UseGuards(Auth0Guard, AuthorizationGuard)
@ApiTags("Redirect")
@Controller("admin/cms/redirects")
export class RedirectController {
  constructor(private readonly service: RedirectService) {}
  @ApiOperation({ summary: "List" })
  @Get()
  @RequirePermissions("cms.redirect.read")
  async list() {
    return this.service.list();
  }
  @ApiOperation({ summary: "Create" })
  @Post()
  @RequirePermissions("cms.redirect.manage")
  async create(@Body() d: RedirectDto) {
    return this.service.create(d);
  }
  @ApiOperation({ summary: "Update" })
  @Patch(":id")
  @RequirePermissions("cms.redirect.manage")
  async update(@Param("id", ParseUUIDPipe) id: string, @Body() d: RedirectDto) {
    return this.service.update(id, d);
  }
  @ApiOperation({ summary: "Remove" })
  @Delete(":id")
  @RequirePermissions("cms.redirect.manage")
  async remove(@Param("id", ParseUUIDPipe) id: string) {
    return this.service.deactivate(id);
  }
}
