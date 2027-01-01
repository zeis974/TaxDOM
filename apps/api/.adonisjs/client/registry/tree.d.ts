/* eslint-disable prettier/prettier */
import type { routes } from './index.ts'

export interface ApiDefinition {
  origins: {
    list: typeof routes['origins.list']
    count: typeof routes['origins.count']
    index: typeof routes['origins.index']
    store: typeof routes['origins.store']
    show: typeof routes['origins.show']
    update: typeof routes['origins.update']
    destroy: typeof routes['origins.destroy']
  }
  searchProducts: typeof routes['search_products']
  getProductTaxes: typeof routes['get_product_taxes']
  resolveProductTaxes: typeof routes['resolve_product_taxes']
  productSearches: {
    choose: typeof routes['product_searches.choose']
    index: typeof routes['product_searches.index']
    update: typeof routes['product_searches.update']
    destroy: typeof routes['product_searches.destroy']
  }
  calculateParcel: typeof routes['calculate_parcel']
  getTemplates: typeof routes['get_templates']
  territories: {
    list: typeof routes['territories.list']
    count: typeof routes['territories.count']
    index: typeof routes['territories.index']
    store: typeof routes['territories.store']
    show: typeof routes['territories.show']
    update: typeof routes['territories.update']
    destroy: typeof routes['territories.destroy']
  }
  transporters: {
    list: typeof routes['transporters.list']
    count: typeof routes['transporters.count']
    index: typeof routes['transporters.index']
    store: typeof routes['transporters.store']
    show: typeof routes['transporters.show']
    update: typeof routes['transporters.update']
    destroy: typeof routes['transporters.destroy']
  }
  categories: {
    count: typeof routes['categories.count']
    withStats: typeof routes['categories.with_stats']
    index: typeof routes['categories.index']
    store: typeof routes['categories.store']
    show: typeof routes['categories.show']
    update: typeof routes['categories.update']
    destroy: typeof routes['categories.destroy']
  }
  customsNomenclatures: {
    chapters: typeof routes['customs_nomenclatures.chapters']
    tree: typeof routes['customs_nomenclatures.tree']
    search: typeof routes['customs_nomenclatures.search']
    products: typeof routes['customs_nomenclatures.products']
    lastSync: typeof routes['customs_nomenclatures.last_sync']
    triggerSync: typeof routes['customs_nomenclatures.trigger_sync']
    syncStream: typeof routes['customs_nomenclatures.sync_stream']
  }
  products: {
    count: typeof routes['products.count']
    recent: typeof routes['products.recent']
    distribution: typeof routes['products.distribution']
    index: typeof routes['products.index']
    store: typeof routes['products.store']
    show: typeof routes['products.show']
    update: typeof routes['products.update']
    destroy: typeof routes['products.destroy']
  }
  taxSettings: {
    index: typeof routes['tax_settings.index']
    update: typeof routes['tax_settings.update']
  }
  transporterRules: {
    show: typeof routes['transporter_rules.show']
    saveFlow: typeof routes['transporter_rules.save_flow']
    saveRules: typeof routes['transporter_rules.save_rules']
    saveAll: typeof routes['transporter_rules.save_all']
  }
}
