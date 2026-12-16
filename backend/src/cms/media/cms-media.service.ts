import { ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../../database/prisma.service";
import { AttachMediaDto, UpdateContentMediaDto } from "./cms-media.dto";
@Injectable()
export class CmsMediaService {
  constructor(private readonly prisma: PrismaService) {}
  async list() {
    const rows = await this.prisma.mediaAsset.findMany({
      where: { status: "AVAILABLE" },
      orderBy: { createdAt: "desc" },
    });
    return { data: rows.map((m) => ({ ...m, fileSizeBytes: Number(m.fileSizeBytes) })) };
  }
  async attach(revisionId: string, dto: AttachMediaDto) {
    const [revision, media] = await Promise.all([
      this.prisma.cmsContentRevision.findUnique({ where: { id: revisionId } }),
      this.prisma.mediaAsset.findFirst({ where: { id: dto.mediaId, status: "AVAILABLE" } }),
    ]);
    if (!revision || !media) throw new NotFoundException({ code: "revision_or_media_not_found" });
    try {
      return {
        data: await this.prisma.cmsContentMedia.create({
          data: {
            contentRevisionId: revisionId,
            mediaId: dto.mediaId,
            usageType: dto.usageType,
            altText: dto.altText,
            caption: dto.caption,
            displayOrder: dto.displayOrder ?? 0,
          },
        }),
      };
    } catch {
      throw new ConflictException({ code: "media_already_attached" });
    }
  }
  async detach(revisionId: string, mediaId: string) {
    const result = await this.prisma.cmsContentMedia.deleteMany({ where: { contentRevisionId: revisionId, mediaId } });
    if (!result.count) throw new NotFoundException({ code: "content_media_not_found" });
    return { data: { revisionId, mediaId, detached: true } };
  }
  async update(revisionId: string, mediaId: string, dto: UpdateContentMediaDto) {
    const record = await this.prisma.cmsContentMedia.findFirst({ where: { contentRevisionId: revisionId, mediaId } });
    if (!record) throw new NotFoundException({ code: "content_media_not_found" });
    return { data: await this.prisma.cmsContentMedia.update({ where: { id: record.id }, data: dto }) };
  }
}
