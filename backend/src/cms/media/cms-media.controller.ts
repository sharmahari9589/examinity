import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Auth0Guard } from "../../auth/auth0.guard";
import { AuthorizationGuard } from "../../auth/authorization.guard";
import { RequirePermissions } from "../../auth/authorization";
import { CmsMediaService } from "./cms-media.service";
import { AttachMediaDto, UpdateContentMediaDto } from "./cms-media.dto";
@UseGuards(Auth0Guard, AuthorizationGuard)
@ApiTags("Cms Media")
@Controller("admin/cms")
export class CmsMediaController {
  constructor(private readonly s: CmsMediaService) {}
  @ApiOperation({ summary: "List" })
  @Get("media")
  @RequirePermissions("cms.media.read")
  list() {
    return this.s.list();
  }
  @ApiOperation({ summary: "Attach" })
  @Post("revisions/:revisionId/media")
  @RequirePermissions("cms.media.manage")
  attach(@Param("revisionId", ParseUUIDPipe) id: string, @Body() d: AttachMediaDto) {
    return this.s.attach(id, d);
  }
  @ApiOperation({ summary: "Detach" })
  @Delete("revisions/:revisionId/media/:mediaId")
  @RequirePermissions("cms.media.manage")
  detach(@Param("revisionId", ParseUUIDPipe) id: string, @Param("mediaId", ParseUUIDPipe) m: string) {
    return this.s.detach(id, m);
  }
  @ApiOperation({ summary: "Update" })
  @Patch("revisions/:revisionId/media/:mediaId")
  @RequirePermissions("cms.media.manage")
  update(
    @Param("revisionId", ParseUUIDPipe) revisionId: string,
    @Param("mediaId", ParseUUIDPipe) mediaId: string,
    @Body() dto: UpdateContentMediaDto,
  ) {
    return this.s.update(revisionId, mediaId, dto);
  }
}
