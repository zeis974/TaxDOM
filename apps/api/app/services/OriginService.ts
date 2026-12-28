import type { Origin } from "@taxdom/types"
import { count, eq } from "drizzle-orm"
import type { NodePgDatabase } from "drizzle-orm/node-postgres"
import { v7 as uuidv7 } from "uuid"

import type * as schema from "#database/schema"
import { origins } from "#database/schema"
import { BadRequestError, ConflictError, NotFoundError } from "#exceptions/ServiceErrors"
import { isUniqueViolation } from "#lib/pg_error"
import { invalidateTaxesCache } from "#services/GetProductTaxesService"

type DB = NodePgDatabase<typeof schema>

export type OriginCountResult = {
  origins_count: number
}

export type OriginPublicResult = {
  name: string
  isEU: boolean
}

export type CreateOriginInput = {
  originName: string
  isEU: boolean
  available?: boolean
}

export type UpdateOriginInput = {
  originName?: string
  isEU?: boolean
  available?: boolean
}

export class OriginService {
  constructor(private db: DB) {}

  async count(): Promise<OriginCountResult> {
    const total = await this.db.select({ count: count() }).from(origins)
    return { origins_count: total[0].count }
  }

  async findPublicList(): Promise<OriginPublicResult[]> {
    const originsData = await this.db.query.origins.findMany({
      where: (origins, { eq }) => eq(origins.available, true),
      columns: {
        originName: true,
        isEU: true,
      },
      orderBy: (origins, { asc }) => [asc(origins.originName)],
    })

    return originsData.map((origin) => ({
      name: origin.originName,
      isEU: origin.isEU,
    }))
  }

  async findAll(): Promise<Origin[]> {
    const rows = await this.db.query.origins.findMany({
      orderBy: (origins, { asc }) => [asc(origins.originName)],
    })

    return rows.map((row) => ({
      originID: row.originID,
      name: row.originName,
      available: row.available,
      isEU: row.isEU,
    }))
  }

  async create(input: CreateOriginInput): Promise<Origin> {
    const trimmedName = input.originName.trim().toUpperCase()
    const resolvedAvailable = input.available ?? true

    const originID = uuidv7()
    const [newOrigin] = await this.db
      .insert(origins)
      .values({
        originID,
        originName: trimmedName,
        available: resolvedAvailable,
        isEU: input.isEU,
      })
      .returning()
      .catch((err) => {
        if (isUniqueViolation(err)) {
          throw new ConflictError("Une origine avec ce nom existe déjà")
        }
        throw err
      })

    return {
      originID: newOrigin.originID,
      name: newOrigin.originName,
      available: newOrigin.available,
      isEU: newOrigin.isEU,
    }
  }

  async update(originId: string, input: UpdateOriginInput): Promise<Origin> {
    const updateData: Partial<typeof origins.$inferInsert> = {}

    if (input.originName) {
      updateData.originName = input.originName.trim().toUpperCase()
    }
    if (input.available !== undefined) {
      updateData.available = input.available
    }
    if (input.isEU !== undefined) {
      updateData.isEU = input.isEU
    }

    if (Object.keys(updateData).length === 0) {
      throw new BadRequestError("Aucune donnée à mettre à jour")
    }

    const [updated] = await this.db
      .update(origins)
      .set(updateData)
      .where(eq(origins.originID, originId))
      .returning()
      .catch((err) => {
        if (isUniqueViolation(err)) {
          throw new ConflictError("Une origine avec ce nom existe déjà")
        }
        throw err
      })

    if (!updated) {
      throw new NotFoundError("Origine introuvable")
    }

    await invalidateTaxesCache()

    return {
      originID: updated.originID,
      name: updated.originName,
      available: updated.available,
      isEU: updated.isEU,
    }
  }

  async delete(originId: string): Promise<void> {
    const [deleted] = await this.db
      .delete(origins)
      .where(eq(origins.originID, originId))
      .returning()

    if (!deleted) {
      throw new NotFoundError("Origine introuvable")
    }

    await invalidateTaxesCache()
  }
}
