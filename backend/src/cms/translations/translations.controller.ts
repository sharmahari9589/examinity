import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Auth0Guard } from "../../auth/auth0.guard";
import { RequirePermissions } from "../../auth/authorization";
import { AuthorizationGuard } from "../../auth/authorization.guard";
import { CreateTranslationDto, UpdateTranslationDto } from "./translation.dto";
import { TranslationsService } from "./translations.service";

@UseGuards(Auth0Guard, AuthorizationGuard)
@ApiTags("Translations")
@Controller("admin/cms")
export class TranslationsController {
  constructor(private readonly service: TranslationsService) {}
  @ApiOperation({ summary: "List" })
  @Get("content/:contentId/translations")
  @RequirePermissions("cms.translation.read")
  list(@Param("contentId", ParseUUIDPipe) id: string) {
    return this.service.list(id);
  }
  @ApiOperation({ summary: "Create" })
  @Post("content/:contentId/translations")
  @RequirePermissions("cms.translation.manage")
  create(@Param("contentId", ParseUUIDPipe) id: string, @Body() dto: CreateTranslationDto) {
    return this.service.create(id, dto);
  }
  @ApiOperation({ summary: "Update" })
  @Patch("translations/:translationId")
  @RequirePermissions("cms.translation.manage")
  update(@Param("translationId", ParseUUIDPipe) id: string, @Body() dto: UpdateTranslationDto) {
    return this.service.update(id, dto);
  }
  @ApiOperation({ summary: "Outdated" })
  @Post("translations/:translationId/mark-outdated")
  @RequirePermissions("cms.translation.manage")
  outdated(@Param("translationId", ParseUUIDPipe) id: string) {
    return this.service.markOutdated(id);
  }
}
