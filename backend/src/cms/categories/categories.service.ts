import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../database/prisma.service";
import { CategoryDto } from "./categories.dto";
@Injectable()
export class CategoriesService {
  constructor(private readonly p: PrismaService) {}
  list() {
    return this.p.cmsCategory.findMany({ orderBy: { displayOrder: "asc" } }).then((data) => ({ data }));
  }
  async get(id: string) {
    const data = await this.p.cmsCategory.findUnique({ where: { id } });
    if (!data) throw new NotFoundException();
    return { data };
  }
  async save(id: string | undefined, d: CategoryDto) {
    if (id && d.parentId === id) throw new ConflictException({ code: "category_self_parent" });
    if (d.parentId) {
      await this.get(d.parentId);
      if (id) {
        const visited = new Set<string>([id]);
        let cursor: string | undefined = d.parentId;
        while (cursor) {
          if (visited.has(cursor))
            throw new ConflictException({
              code: "category_parent_cycle",
              message: "A category cannot be placed below its own descendant.",
            });
          visited.add(cursor);
          cursor = (await this.p.cmsCategory.findUnique({ where: { id: cursor }, select: { parentId: true } }))?.parentId ?? undefined;
        }
      }
    }
    try {
      return { data: id ? await this.p.cmsCategory.update({ where: { id }, data: d }) : await this.p.cmsCategory.create({ data: d }) };
    } catch {
      throw new ConflictException({ code: "category_slug_conflict" });
    }
  }
  deactivate(id: string) {
    return { data: this.p.cmsCategory.update({ where: { id }, data: { isActive: false } }) };
  }
}
