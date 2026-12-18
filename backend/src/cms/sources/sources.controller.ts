import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Auth0Guard } from "../../auth/auth0.guard";
import { RequirePermissions } from "../../auth/authorization";
import { AuthorizationGuard } from "../../auth/authorization.guard";
import { SourceDto } from "./source.dto";
import { SourcesService } from "./sources.service";
@UseGuards(Auth0Guard, AuthorizationGuard)
@ApiTags("Sources")
@Controller("admin/cms")
export class SourcesController {
  constructor(private readonly service: SourcesService) {}
  @ApiOperation({ summary: "List" })
  @Get("revisions/:revisionId/sources")
  @RequirePermissions("cms.source.read")
  list(@Param("revisionId", ParseUUIDPipe) id: string) {
    return this.service.list(id);
  }
  @ApiOperation({ summary: "Create" })
  @Post("revisions/:revisionId/sources")
  @RequirePermissions("cms.source.manage")
  create(@Param("revisionId", ParseUUIDPipe) id: string, @Body() dto: SourceDto) {
    return this.service.create(id, dto);
  }
  @ApiOperation({ summary: "Update" })
  @Patch("sources/:sourceId")
  @RequirePermissions("cms.source.manage")
  update(@Param("sourceId", ParseUUIDPipe) id: string, @Body() dto: SourceDto) {
    return this.service.update(id, dto);
  }
  @ApiOperation({ summary: "Remove" })
  @Delete("sources/:sourceId")
  @RequirePermissions("cms.source.manage")
  remove(@Param("sourceId", ParseUUIDPipe) id: string) {
    return this.service.remove(id);
  }
}
