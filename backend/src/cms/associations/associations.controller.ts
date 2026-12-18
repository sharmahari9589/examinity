import { Body, Controller, Get, Param, ParseUUIDPipe, Put, Query, UseGuards } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Auth0Guard } from "../../auth/auth0.guard";
import { AuthorizationGuard } from "../../auth/authorization.guard";
import { RequirePermissions } from "../../auth/authorization";
import { AssociationsService } from "./associations.service";
import { ReplaceAssociationsDto } from "./associations.dto";
@UseGuards(Auth0Guard, AuthorizationGuard)
@ApiTags("Associations")
@Controller("admin/cms")
export class AssociationsController {
  constructor(private readonly s: AssociationsService) {}
  @ApiOperation({ summary: "Refs" })
  @Get("exam-references")
  @RequirePermissions("cms.exam-association.read")
  refs(@Query("search") s?: string) {
    return this.s.references(s);
  }
  @ApiOperation({ summary: "List" })
  @Get("revisions/:revisionId/exam-associations")
  @RequirePermissions("cms.exam-association.read")
  list(@Param("revisionId", ParseUUIDPipe) id: string) {
    return this.s.list(id);
  }
  @ApiOperation({ summary: "Replace" })
  @Put("revisions/:revisionId/exam-associations")
  @RequirePermissions("cms.exam-association.manage")
  replace(@Param("revisionId", ParseUUIDPipe) id: string, @Body() d: ReplaceAssociationsDto) {
    return this.s.replace(id, d);
  }
}
