import { Body, Controller, Get, Param, ParseUUIDPipe, Put, UseGuards } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Auth0Guard } from "../../auth/auth0.guard";
import { AuthorizationGuard } from "../../auth/authorization.guard";
import { RequirePermissions } from "../../auth/authorization";
import { SeoDto } from "./seo.dto";
import { SeoService } from "./seo.service";
@UseGuards(Auth0Guard, AuthorizationGuard)
@ApiTags("Seo")
@Controller("admin/cms/revisions")
export class SeoController {
  constructor(private readonly service: SeoService) {}
  @ApiOperation({ summary: "Get" })
  @Get(":revisionId/seo")
  @RequirePermissions("cms.seo.read")
  async get(@Param("revisionId", ParseUUIDPipe) id: string) {
    return this.service.get(id);
  }
  @ApiOperation({ summary: "Put" })
  @Put(":revisionId/seo")
  @RequirePermissions("cms.seo.manage")
  async put(@Param("revisionId", ParseUUIDPipe) id: string, @Body() d: SeoDto) {
    return this.service.upsert(id, d);
  }
}
