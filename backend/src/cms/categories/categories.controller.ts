import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, UseGuards } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { Auth0Guard } from "../../auth/auth0.guard";
import { AuthorizationGuard } from "../../auth/authorization.guard";
import { RequirePermissions } from "../../auth/authorization";
import { CategoriesService } from "./categories.service";
import { CategoryDto } from "./categories.dto";
@UseGuards(Auth0Guard, AuthorizationGuard)
@ApiTags("Categories")
@Controller("admin/cms/categories")
export class CategoriesController {
  constructor(private readonly s: CategoriesService) {}
  @ApiOperation({ summary: "List" })
  @Get()
  @RequirePermissions("cms.category.read")
  list() {
    return this.s.list();
  }
  @ApiOperation({ summary: "Create" })
  @Post()
  @RequirePermissions("cms.category.manage")
  create(@Body() d: CategoryDto) {
    return this.s.save(undefined, d);
  }
  @ApiOperation({ summary: "Get" })
  @Get(":id")
  @RequirePermissions("cms.category.read")
  get(@Param("id", ParseUUIDPipe) id: string) {
    return this.s.get(id);
  }
  @ApiOperation({ summary: "Update" })
  @Patch(":id")
  @RequirePermissions("cms.category.manage")
  update(@Param("id", ParseUUIDPipe) id: string, @Body() d: CategoryDto) {
    return this.s.save(id, d);
  }
  @ApiOperation({ summary: "Deactivate" })
  @Post(":id/deactivate")
  @RequirePermissions("cms.category.manage")
  deactivate(@Param("id", ParseUUIDPipe) id: string) {
    return this.s.deactivate(id);
  }
}
