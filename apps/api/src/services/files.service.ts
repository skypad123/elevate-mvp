import type { OrganisationFile, OrganisationFiles } from '@elevate/core'
import { schema as s } from '@elevate/db'
import { and, desc, eq, exists, or, type SQL, sql } from 'drizzle-orm'
import type { Deps } from '../deps'
import { errors } from '../lib/errors'
import type { ProfileActor, SessionUser } from '../middleware/auth'
import { recordAudit } from './audit.service'
import { usedInCourses } from './courses.service'
import { countedFile } from './plans.service'

/**
 * The files an organisation's storage goes to (ADR 018): the list under Plan in Teach's settings, and
 * deleting one that nothing uses, which is the way back under a plan's storage.
 */
export class FilesService {
  constructor(private readonly deps: Deps) {}

  /**
   * Whether anything still uses a file: a lesson item, live or in a draft, a course's picture or
   * preview, a picture inside a text, a file or the picture of a class or a class template, the organisation's picture, logo or teaching
   * sample, or a company's registry document.
   */
  private inUse(): SQL<boolean> {
    const { db } = this.deps
    const id = s.mediaAssets.id
    const one = { one: sql`1` }
    return or(
      usedInCourses(db),
      exists(db.select(one).from(s.classFiles).where(eq(s.classFiles.mediaAssetId, id))),
      exists(db.select(one).from(s.classes).where(eq(s.classes.thumbnailMediaId, id))),
      exists(
        db.select(one).from(s.classTemplateFiles).where(eq(s.classTemplateFiles.mediaAssetId, id)),
      ),
      exists(
        db.select(one).from(s.classTemplates).where(eq(s.classTemplates.thumbnailMediaId, id)),
      ),
      exists(
        db
          .select(one)
          .from(s.profiles)
          .where(
            or(
              eq(s.profiles.avatarMediaId, id),
              eq(s.profiles.logoMediaId, id),
              eq(s.profiles.teachingSampleMediaId, id),
            ),
          ),
      ),
      exists(
        db.select(one).from(s.legalEntities).where(eq(s.legalEntities.registryDocumentMediaId, id)),
      ),
    ) as SQL<boolean>
  }

  /** The organisation's files, largest first. */
  async list(
    profileId: string,
    query: { unused?: '1'; cursor?: string; limit: number },
  ): Promise<OrganisationFiles> {
    const size = sql<number>`coalesce(${s.mediaAssets.sizeBytes}, 0)::float8`
    const conditions: SQL[] = [eq(s.mediaAssets.profileId, profileId), countedFile(this.deps.now())]
    const at = query.cursor ? /^(\d{1,20})_([0-9a-f-]{36})$/.exec(query.cursor) : null
    if (at)
      conditions.push(
        sql`(coalesce(${s.mediaAssets.sizeBytes}, 0), ${s.mediaAssets.id}) < (${at[1]}::bigint, ${at[2]}::uuid)`,
      )
    if (query.unused) conditions.push(sql`not ${this.inUse()}`)
    const rows = await this.deps.db
      .select({
        id: s.mediaAssets.id,
        kind: s.mediaAssets.kind,
        status: s.mediaAssets.status,
        filename: s.mediaAssets.filename,
        createdAt: s.mediaAssets.createdAt,
        sizeBytes: size,
        inUse: this.inUse(),
      })
      .from(s.mediaAssets)
      .where(and(...conditions))
      .orderBy(desc(sql`coalesce(${s.mediaAssets.sizeBytes}, 0)`), desc(s.mediaAssets.id))
      .limit(query.limit + 1)
    const items: OrganisationFile[] = rows
      .slice(0, query.limit)
      .map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }))
    const last = rows.length > query.limit ? items.at(-1) : undefined
    return { items, nextCursor: last ? `${last.sizeBytes}_${last.id}` : null }
  }

  /**
   * Deletes a file that nothing uses, for good, and with it the space it takes. The row goes first:
   * it is locked, so nothing can start to use the file in between. If the stored file cannot be
   * removed afterwards it is logged, and the organisation is not charged space for it.
   */
  async remove(user: SessionUser, actor: ProfileActor, assetId: string): Promise<void> {
    const { db, storage, video, log } = this.deps
    const asset = await db.transaction(async (tx) => {
      const [row] = await tx
        .select()
        .from(s.mediaAssets)
        .where(and(eq(s.mediaAssets.id, assetId), eq(s.mediaAssets.profileId, actor.profileId)))
        .for('update')
      if (!row) throw errors.notFound('File')
      const [used] = await tx
        .select({ inUse: this.inUse() })
        .from(s.mediaAssets)
        .where(eq(s.mediaAssets.id, assetId))
      if (used?.inUse)
        throw errors.conflict(
          'file_in_use',
          'A course, a class or the organisation’s own page still uses this file',
        )
      await tx.delete(s.mediaAssets).where(eq(s.mediaAssets.id, assetId))
      return row
    })
    try {
      if (asset.storageKey) await storage.delete(asset.storageKey)
      else if (asset.kind === 'video') await video.deleteAsset(asset)
    } catch (error) {
      log.error('a deleted file is still stored', {
        assetId,
        storageKey: asset.storageKey,
        providerAssetId: asset.providerAssetId,
        error: error instanceof Error ? error.message : String(error),
      })
    }
    await recordAudit(this.deps, {
      actorId: user.id,
      action: 'media.delete',
      entityType: 'media_asset',
      entityId: assetId,
      profileId: actor.profileId,
      metadata: { filename: asset.filename, kind: asset.kind, sizeBytes: asset.sizeBytes },
    })
  }
}
