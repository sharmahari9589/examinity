import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Auth0Guard } from "../../auth/auth0.guard";
import { AuthorizationGuard } from "../../auth/authorization.guard";
import { RequirePermissions } from "../../auth/authorization";
import { TagsService } from "./tags.service";
import { TagDto } from "./tags.dto";
@UseGuards(Auth0Guard, AuthorizationGuard)
@ApiTags("Tags")
@Controller("admin/cms/tags")
export class TagsController {
  constructor(private readonly s: TagsService) {}
  @ApiOperation({ summary: "List" })
  @Get()
  @RequirePermissions("cms.tag.read")
  list() {
    return this.s.list();
  }
  @ApiOperation({ summary: "Create" })
  @Post()
  @RequirePermissions("cms.tag.manage")
  create(@Body() d: TagDto) {
    return this.s.save(undefined, d);
  }
  @ApiOperation({ summary: "Update" })
  @Patch(":id")
  @RequirePermissions("cms.tag.manage")
  update(@Param("id", ParseUUIDPipe) id: string, @Body() d: TagDto) {
    return this.s.save(id, d);
  }
  @ApiOperation({ summary: "Deactivate" })
  @Post(":id/deactivate")
  @RequirePermissions("cms.tag.manage")
  deactivate(@Param("id", ParseUUIDPipe) id: string) {
    return this.s.deactivate(id);
  }
}
