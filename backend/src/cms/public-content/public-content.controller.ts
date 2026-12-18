import { Controller, Get, Param, ParseUUIDPipe, Query } from "@nestjs/common";
import { ApiOperation, ApiTags } from "@nestjs/swagger";
import { PublicContentService } from "./public-content.service";
import { PublicContentQueryDto } from "./public-content.dto";
@ApiTags("Public Content")
@Controller("public/content")
export class PublicContentController {
  constructor(private readonly s: PublicContentService) {}
  @ApiOperation({ summary: "List" })
  @Get()
  list(@Query() query: PublicContentQueryDto) {
    return this.s.list(query);
  }
  @ApiOperation({ summary: "Id" })
  @Get("id/:contentId")
  id(@Param("contentId", ParseUUIDPipe) id: string) {
    return this.s.id(id);
  }
  @ApiOperation({ summary: "Exam" })
  @Get("exams/:examId")
  exam(@Param("examId", ParseUUIDPipe) id: string, @Query() query: PublicContentQueryDto) {
    return this.s.exam(id, query);
  }
  @ApiOperation({ summary: "Slug" })
  @Get(":slug")
  slug(@Param("slug") slug: string, @Query("locale") l?: string) {
    return this.s.slug(slug, l);
  }
}
