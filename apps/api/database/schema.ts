import type { TaxSettings } from "@taxdom/types"
import { relations, sql } from "drizzle-orm"
import {
  boolean,
  date,
  decimal,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uuid,
  varchar,
} from "drizzle-orm/pg-core"

export const categories = pgTable(
  "categories",
  {
    categoryID: uuid("category_id").primaryKey().default(sql`uuidv7()`),
    categoryName: varchar("category_name").notNull().unique(),
    taxID: uuid("tax_id")
      .notNull()
      .references(() => taxes.taxID, { onDelete: "restrict", onUpdate: "cascade" }),
    nomenclatureCode: varchar("nomenclature_code", { length: 10 }),
  },
  (table) => [index("categories_taxID_idx").on(table.taxID)],
)

export const origins = pgTable("origins", {
  originID: uuid("origin_id").primaryKey().default(sql`uuidv7()`),
  originName: varchar("origin_name").notNull().unique(),
  available: boolean("available").notNull().default(true),
  isEU: boolean("is_eu").notNull().default(false),
})

export const taxes = pgTable("taxes", {
  taxID: uuid("tax_id").primaryKey().default(sql`uuidv7()`),
  tva: decimal("tva", { precision: 10, scale: 2 }).notNull(),
  om: decimal("om", { precision: 10, scale: 2 }).notNull(),
  omr: decimal("omr", { precision: 10, scale: 2 }).notNull(),
})

/** Thresholds and flat amounts set by law. The code only knows their keys. */
export const taxSettings = pgTable("tax_settings", {
  key: varchar("key", { length: 40 }).$type<keyof TaxSettings>().primaryKey(),
  amount: decimal("amount", { precision: 12, scale: 2, mode: "number" }).notNull(),
})

export const territories = pgTable("territories", {
  territoryID: uuid("territory_id").primaryKey().default(sql`uuidv7()`),
  territoryName: varchar("territory_name").notNull().unique(),
  available: boolean("available").notNull().default(true),
})

export const transporters = pgTable("transporters", {
  transporterID: uuid("transporter_id").primaryKey().default(sql`uuidv7()`),
  transporterName: varchar("transporter_name").notNull(),
  available: boolean("available").notNull().default(true),
})

export const products = pgTable(
  "products",
  {
    productID: uuid("product_id").primaryKey().default(sql`uuidv7()`),
    productName: varchar("product_name").notNull(),
    // Everyday words and brands the search also accepts ("frigo", "iphone")
    aliases: text("aliases").array().notNull().default([]),
    categoryID: uuid("category_id")
      .notNull()
      .references(() => categories.categoryID, { onDelete: "restrict", onUpdate: "cascade" }),
    available: boolean("available").notNull().default(true),
    nomenclatureCode: varchar("nomenclature_code", { length: 10 }),
    createdAt: timestamp("created_at", { mode: "date" }).defaultNow(),
    updatedAt: timestamp("updated_at", { mode: "date" })
      .defaultNow()
      .$onUpdate(() => new Date()),
  },
  (table) => [
    index("products_categoryID_idx").on(table.categoryID),
    index("products_nomenclatureCode_idx").on(table.nomenclatureCode),
    index("products_productName_idx").on(table.productName),
    index("products_upperName_idx").on(sql`upper(${table.productName})`),
    index("products_productName_trgm_idx").using("gin", table.productName.op("gin_trgm_ops")),
  ],
)

export const templates = pgTable("templates", {
  templateID: uuid("template_id").primaryKey().default(sql`uuidv7()`),
  templateName: varchar("template_name").notNull().unique(),
})

export const templateProducts = pgTable(
  "template_products",
  {
    templateID: uuid("template_id")
      .notNull()
      .references(() => templates.templateID, { onDelete: "cascade", onUpdate: "cascade" }),
    productID: uuid("product_id")
      .notNull()
      .references(() => products.productID, { onDelete: "cascade", onUpdate: "cascade" }),
  },
  (table) => [primaryKey({ columns: [table.templateID, table.productID] })],
)

export const CategoriesRelations = relations(categories, ({ one, many }) => ({
  tax: one(taxes, {
    fields: [categories.taxID],
    references: [taxes.taxID],
  }),
  products: many(products),
}))

export const TaxesRelations = relations(taxes, ({ many }) => ({
  categories: many(categories),
}))

export const ProductsRelations = relations(products, ({ one, many }) => ({
  category: one(categories, {
    fields: [products.categoryID],
    references: [categories.categoryID],
  }),
  templateProducts: many(templateProducts),
}))

export const TemplatesRelations = relations(templates, ({ many }) => ({
  templateProducts: many(templateProducts),
}))

export const TemplateProductsRelations = relations(templateProducts, ({ one }) => ({
  template: one(templates, {
    fields: [templateProducts.templateID],
    references: [templates.templateID],
  }),
  product: one(products, {
    fields: [templateProducts.productID],
    references: [products.productID],
  }),
}))

export const customsNomenclatures = pgTable(
  "customs_nomenclatures",
  {
    code: varchar("code", { length: 10 }).primaryKey(),
    parentCode: varchar("parent_code", { length: 10 }),
    description: text("description").notNull(),
    alinea: smallint("alinea").notNull(),
    type: smallint("type").notNull(),
    chapter: smallint("chapter").notNull(),
    validAt: date("valid_at").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => [
    index("customs_nomenclatures_parentCode_idx").on(table.parentCode),
    index("customs_nomenclatures_chapter_idx").on(table.chapter),
    index("customs_nomenclatures_code_trgm_idx").using("gin", table.code.op("gin_trgm_ops")),
    index("customs_nomenclatures_description_trgm_idx").using(
      "gin",
      table.description.op("gin_trgm_ops"),
    ),
  ],
)

export const ritaSyncRuns = pgTable("rita_sync_runs", {
  id: uuid("id").primaryKey().default(sql`uuidv7()`),
  startedAt: timestamp("started_at", { withTimezone: true }).defaultNow(),
  finishedAt: timestamp("finished_at", { withTimezone: true }),
  chapter: smallint("chapter"),
  rowsImported: integer("rows_imported"),
  status: varchar("status", { length: 20 }).notNull().default("running"),
  errorMessage: text("error_message"),
})

export const transporterFlowNodes = pgTable(
  "transporter_flow_nodes",
  {
    nodeID: uuid("node_id").primaryKey().default(sql`uuidv7()`),
    transporterID: uuid("transporter_id")
      .notNull()
      .references(() => transporters.transporterID, { onDelete: "cascade", onUpdate: "cascade" }),
    nodeType: varchar("node_type", { length: 20 }).notNull(),
    positionX: integer("position_x").notNull(),
    positionY: integer("position_y").notNull(),
    nodeData: jsonb("node_data").notNull().default({}),
  },
  (table) => [index("flow_nodes_transporterID_idx").on(table.transporterID)],
)

export const transporterFlowEdges = pgTable(
  "transporter_flow_edges",
  {
    edgeID: uuid("edge_id").primaryKey().default(sql`uuidv7()`),
    transporterID: uuid("transporter_id")
      .notNull()
      .references(() => transporters.transporterID, { onDelete: "cascade", onUpdate: "cascade" }),
    sourceNodeID: uuid("source_node_id")
      .notNull()
      .references(() => transporterFlowNodes.nodeID, { onDelete: "cascade", onUpdate: "cascade" }),
    targetNodeID: uuid("target_node_id")
      .notNull()
      .references(() => transporterFlowNodes.nodeID, { onDelete: "cascade", onUpdate: "cascade" }),
    sourceHandle: varchar("source_handle", { length: 10 }),
    edgeLabel: varchar("edge_label"),
  },
  (table) => [index("flow_edges_transporterID_idx").on(table.transporterID)],
)

export const transporterFeeRules = pgTable(
  "transporter_fee_rules",
  {
    ruleID: uuid("rule_id").primaryKey().default(sql`uuidv7()`),
    transporterID: uuid("transporter_id")
      .notNull()
      .references(() => transporters.transporterID, { onDelete: "cascade", onUpdate: "cascade" }),
    minAmount: decimal("min_amount", { precision: 12, scale: 2 }),
    maxAmount: decimal("max_amount", { precision: 12, scale: 2 }),
    isIndividual: boolean("is_individual"),
    originIsEU: boolean("origin_is_eu"),
    fee: decimal("fee", { precision: 12, scale: 2 }).notNull(),
    priority: integer("priority").notNull().default(0),
  },
  (table) => [index("fee_rules_transporterID_idx").on(table.transporterID)],
)

export const TransportersRelations = relations(transporters, ({ many }) => ({
  flowNodes: many(transporterFlowNodes),
  flowEdges: many(transporterFlowEdges),
  feeRules: many(transporterFeeRules),
}))

export const TransporterFlowNodesRelations = relations(transporterFlowNodes, ({ one }) => ({
  transporter: one(transporters, {
    fields: [transporterFlowNodes.transporterID],
    references: [transporters.transporterID],
  }),
}))

export const TransporterFlowEdgesRelations = relations(transporterFlowEdges, ({ one }) => ({
  transporter: one(transporters, {
    fields: [transporterFlowEdges.transporterID],
    references: [transporters.transporterID],
  }),
}))

export const TransporterFeeRulesRelations = relations(transporterFeeRules, ({ one }) => ({
  transporter: one(transporters, {
    fields: [transporterFeeRules.transporterID],
    references: [transporters.transporterID],
  }),
}))

export const customsDutyRates = pgTable(
  "customs_duty_rates",
  {
    measureID: varchar("measure_id", { length: 40 }).notNull(),
    territory: varchar("territory", { length: 10 }).notNull(),
    domain: varchar("domain", { length: 20 }).notNull(),
    measureType: varchar("measure_type", { length: 10 }).notNull(),
    // Nomenclature prefix the measure attaches to ("" = every code). The code RITA
    // displays is only the first queried code it matched, so this is the real link.
    attachPrefix: varchar("attach_prefix", { length: 10 }).notNull(),
    cana: varchar("cana", { length: 10 }),
    country: varchar("country", { length: 10 }),
    excludedCountries: varchar("excluded_countries"),
    rate: decimal("rate", { precision: 10, scale: 3 }),
    // Specific duties are not percentages ("[ 6.1 EUR / TNE 3 ] MIN : [ 30.49 EUR ]"),
    // so rate stays null and the raw cell is the only source of truth.
    rawRate: text("raw_rate"),
    taxCode: varchar("tax_code", { length: 20 }),
    legalBase: varchar("legal_base"),
    startDate: date("start_date"),
    endDate: date("end_date"),
    crawledAt: date("crawled_at").notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }),
  },
  (table) => [
    primaryKey({ columns: [table.measureID, table.territory] }),
    index("customs_duty_rates_attachPrefix_idx").on(table.attachPrefix),
    index("customs_duty_rates_territory_idx").on(table.territory),
  ],
)

/** What visitors typed that the catalogue did not recognise, one row per wording. */
export const productSearches = pgTable(
  "product_searches",
  {
    searchID: uuid("search_id").primaryKey().default(sql`uuidv7()`),
    // Words without accents, case or plural: "Trottinettes pliables" and "trottinette pliable"
    searchKey: varchar("search_key", { length: 255 }).notNull().unique(),
    text: varchar("text", { length: 200 }).notNull(),
    searchCount: integer("search_count").notNull().default(1),
    status: varchar("status", { enum: ["pending", "validated", "ignored"], length: 20 })
      .notNull()
      .default("pending"),
    // Nomenclature prefixes confirmed by an administrator, several when the material decides
    codes: text("codes").array().notNull().default([]),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true }).notNull().defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true }).notNull().defaultNow(),
    decidedAt: timestamp("decided_at", { withTimezone: true }),
  },
  (table) => [index("product_searches_status_idx").on(table.status)],
)

/** The choices offered for a search, and how many times visitors picked each. */
export const productSearchChoices = pgTable(
  "product_search_choices",
  {
    searchID: uuid("search_id")
      .notNull()
      .references(() => productSearches.searchID, { onDelete: "cascade", onUpdate: "cascade" }),
    // Customs code of an official line, name of a catalogue product
    choice: varchar("choice", { length: 255 }).notNull(),
    label: text("label").notNull(),
    clicks: integer("clicks").notNull().default(0),
  },
  (table) => [primaryKey({ columns: [table.searchID, table.choice] })],
)
