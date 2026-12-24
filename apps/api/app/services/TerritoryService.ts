import type { Territory } from "@taxdom/types"
import { count, eq } from "drizzle-orm"
import type { NodePgDatabase } from "drizzle-orm/node-postgres"
import { v7 as uuidv7 } from "uuid"

import type * as schema from "#database/schema"
import { territories } from "#database/schema"
import { BadRequestError, ConflictError, NotFoundError } from "#exceptions/ServiceErrors"
import { isUniqueViolation } from "#lib/pg_error"
import { invalidateTaxesCache } from "#services/GetProductTaxesService"

type DB = NodePgDatabase<typeof schema>

export type TerritoryCountResult = {
  territories_count: number
}

export type TerritoryPublicResult = {
  name: string
}

export type CreateTerritoryInput = {
  territoryName: string
}

export type UpdateTerritoryInput = {
  territoryName?: string
  available?: boolean
}

export class TerritoryService {
  constructor(private db: DB) {}

  async count(): Promise<TerritoryCountResult> {
    const total = await this.db.select({ count: count() }).from(territories)
    return { territories_count: total[0].count }
  }

  async findPublicList(): Promise<TerritoryPublicResult[]> {
    const territoriesData = await this.db.query.territories.findMany({
      where: (territories, { eq }) => eq(territories.available, true),
      columns: {
        territoryName: true,
      },
      orderBy: (territories, { asc }) => [asc(territories.territoryName)],
    })

    return territoriesData.map((territory) => ({ name: territory.territoryName }))
  }

  async findAll(): Promise<Territory[]> {
    const allTerritories = await this.db.query.territories.findMany({
      orderBy: (territories, { asc }) => [asc(territories.territoryName)],
    })

    return allTerritories
  }

  async findById(territoryId: string): Promise<Territory> {
    const territory = await this.db.query.territories.findFirst({
      where: eq(territories.territoryID, territoryId),
    })

    if (!territory) {
      throw new NotFoundError("Territoire non trouvé")
    }

    return {
      territoryID: territory.territoryID,
      territoryName: territory.territoryName,
      available: territory.available,
    }
  }

  async create(input: CreateTerritoryInput): Promise<Territory> {
    const trimmedName = input.territoryName.trim().toUpperCase()

    const territoryID = uuidv7()
    const [newTerritory] = await this.db
      .insert(territories)
      .values({
        territoryID,
        territoryName: trimmedName,
        available: true,
      })
      .returning()
      .catch((err) => {
        if (isUniqueViolation(err)) {
          throw new ConflictError("Un territoire avec ce nom existe déjà")
        }
        throw err
      })

    return {
      territoryID: newTerritory.territoryID,
      territoryName: newTerritory.territoryName,
      available: newTerritory.available,
    }
  }

  async update(territoryId: string, input: UpdateTerritoryInput): Promise<Territory> {
    const updateData: Partial<typeof territories.$inferInsert> = {}

    if (input.territoryName) {
      updateData.territoryName = input.territoryName.trim().toUpperCase()
    }
    if (input.available !== undefined) {
      updateData.available = input.available
    }

    if (Object.keys(updateData).length === 0) {
      throw new BadRequestError("Aucune donnée à mettre à jour")
    }

    const [updated] = await this.db
      .update(territories)
      .set(updateData)
      .where(eq(territories.territoryID, territoryId))
      .returning()
      .catch((err) => {
        if (isUniqueViolation(err)) {
          throw new ConflictError("Un territoire avec ce nom existe déjà")
        }
        throw err
      })

    if (!updated) {
      throw new NotFoundError("Territoire introuvable")
    }

    await invalidateTaxesCache()

    return {
      territoryID: updated.territoryID,
      territoryName: updated.territoryName,
      available: updated.available,
    }
  }

  async delete(territoryId: string): Promise<void> {
    const [deleted] = await this.db
      .delete(territories)
      .where(eq(territories.territoryID, territoryId))
      .returning()

    if (!deleted) {
      throw new NotFoundError("Territoire introuvable")
    }

    await invalidateTaxesCache()
  }
}
