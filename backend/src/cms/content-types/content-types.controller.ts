import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Auth0Guard } from "../../auth/auth0.guard";
import { AuthorizationGuard } from "../../auth/authorization.guard";
import { RequirePermissions } from "../../auth/authorization";
import { ContentTypesService } from "./content-types.service";
import { ContentTypeDto, UpdateContentTypeDto } from "./content-types.dto";
@UseGuards(Auth0Guard, AuthorizationGuard)
@ApiTags("Content Types")
@Controller("admin/cms/content-types")
export class ContentTypesController {
  constructor(private readonly s: ContentTypesService) {}
  @ApiOperation({ summary: "List" })
  @Get()
  @RequirePermissions("cms.content-type.read")
  list() {
    return this.s.list();
  }
  @ApiOperation({ summary: "Create" })
  @Post()
  @RequirePermissions("cms.content-type.manage")
  create(@Body() d: ContentTypeDto) {
    return this.s.create(d);
  }
  @ApiOperation({ summary: "Get" })
  @Get(":id")
  @RequirePermissions("cms.content-type.read")
  get(@Param("id", ParseUUIDPipe) id: string) {
    return this.s.get(id);
  }
  @ApiOperation({ summary: "Update" })
  @Patch(":id")
  @RequirePermissions("cms.content-type.manage")
  update(@Param("id", ParseUUIDPipe) id: string, @Body() d: UpdateContentTypeDto) {
    return this.s.update(id, d);
  }
  @ApiOperation({ summary: "Deactivate" })
  @Post(":id/deactivate")
  @RequirePermissions("cms.content-type.manage")
  deactivate(@Param("id", ParseUUIDPipe) id: string) {
    return this.s.deactivate(id);
  }
}
