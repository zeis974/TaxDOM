import '@adonisjs/core/types/http'

type ParamValue = string | number | bigint | boolean

export type ScannedRoutes = {
  ALL: {
    'origins.list': { paramsTuple?: []; params?: {} }
    'search_products': { paramsTuple?: []; params?: {} }
    'get_product_taxes': { paramsTuple?: []; params?: {} }
    'resolve_product_taxes': { paramsTuple?: []; params?: {} }
    'product_searches.choose': { paramsTuple?: []; params?: {} }
    'calculate_parcel': { paramsTuple?: []; params?: {} }
    'get_templates': { paramsTuple?: []; params?: {} }
    'territories.list': { paramsTuple?: []; params?: {} }
    'transporters.list': { paramsTuple?: []; params?: {} }
    'categories.count': { paramsTuple?: []; params?: {} }
    'categories.with_stats': { paramsTuple?: []; params?: {} }
    'categories.index': { paramsTuple?: []; params?: {} }
    'categories.store': { paramsTuple?: []; params?: {} }
    'categories.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'categories.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'categories.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'customs_nomenclatures.chapters': { paramsTuple?: []; params?: {} }
    'customs_nomenclatures.tree': { paramsTuple?: []; params?: {} }
    'customs_nomenclatures.search': { paramsTuple?: []; params?: {} }
    'customs_nomenclatures.products': { paramsTuple: [ParamValue]; params: {'code': ParamValue} }
    'customs_nomenclatures.last_sync': { paramsTuple?: []; params?: {} }
    'customs_nomenclatures.trigger_sync': { paramsTuple?: []; params?: {} }
    'customs_nomenclatures.sync_stream': { paramsTuple: [ParamValue]; params: {'runId': ParamValue} }
    'origins.count': { paramsTuple?: []; params?: {} }
    'origins.index': { paramsTuple?: []; params?: {} }
    'origins.store': { paramsTuple?: []; params?: {} }
    'origins.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'origins.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'origins.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'products.count': { paramsTuple?: []; params?: {} }
    'products.recent': { paramsTuple?: []; params?: {} }
    'products.distribution': { paramsTuple?: []; params?: {} }
    'products.index': { paramsTuple?: []; params?: {} }
    'products.store': { paramsTuple?: []; params?: {} }
    'products.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'products.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'products.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'product_searches.index': { paramsTuple?: []; params?: {} }
    'product_searches.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'product_searches.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'tax_settings.index': { paramsTuple?: []; params?: {} }
    'tax_settings.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'territories.count': { paramsTuple?: []; params?: {} }
    'territories.index': { paramsTuple?: []; params?: {} }
    'territories.store': { paramsTuple?: []; params?: {} }
    'territories.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'territories.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'territories.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'transporters.count': { paramsTuple?: []; params?: {} }
    'transporters.index': { paramsTuple?: []; params?: {} }
    'transporters.store': { paramsTuple?: []; params?: {} }
    'transporters.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'transporters.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'transporters.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'transporter_rules.show': { paramsTuple: [ParamValue]; params: {'transporterId': ParamValue} }
    'transporter_rules.save_flow': { paramsTuple: [ParamValue]; params: {'transporterId': ParamValue} }
    'transporter_rules.save_rules': { paramsTuple: [ParamValue]; params: {'transporterId': ParamValue} }
    'transporter_rules.save_all': { paramsTuple: [ParamValue]; params: {'transporterId': ParamValue} }
  }
  GET: {
    'origins.list': { paramsTuple?: []; params?: {} }
    'search_products': { paramsTuple?: []; params?: {} }
    'get_templates': { paramsTuple?: []; params?: {} }
    'territories.list': { paramsTuple?: []; params?: {} }
    'transporters.list': { paramsTuple?: []; params?: {} }
    'categories.count': { paramsTuple?: []; params?: {} }
    'categories.with_stats': { paramsTuple?: []; params?: {} }
    'categories.index': { paramsTuple?: []; params?: {} }
    'categories.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'customs_nomenclatures.chapters': { paramsTuple?: []; params?: {} }
    'customs_nomenclatures.tree': { paramsTuple?: []; params?: {} }
    'customs_nomenclatures.search': { paramsTuple?: []; params?: {} }
    'customs_nomenclatures.products': { paramsTuple: [ParamValue]; params: {'code': ParamValue} }
    'customs_nomenclatures.last_sync': { paramsTuple?: []; params?: {} }
    'customs_nomenclatures.sync_stream': { paramsTuple: [ParamValue]; params: {'runId': ParamValue} }
    'origins.count': { paramsTuple?: []; params?: {} }
    'origins.index': { paramsTuple?: []; params?: {} }
    'origins.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'products.count': { paramsTuple?: []; params?: {} }
    'products.recent': { paramsTuple?: []; params?: {} }
    'products.distribution': { paramsTuple?: []; params?: {} }
    'products.index': { paramsTuple?: []; params?: {} }
    'products.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'product_searches.index': { paramsTuple?: []; params?: {} }
    'tax_settings.index': { paramsTuple?: []; params?: {} }
    'territories.count': { paramsTuple?: []; params?: {} }
    'territories.index': { paramsTuple?: []; params?: {} }
    'territories.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'transporters.count': { paramsTuple?: []; params?: {} }
    'transporters.index': { paramsTuple?: []; params?: {} }
    'transporters.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'transporter_rules.show': { paramsTuple: [ParamValue]; params: {'transporterId': ParamValue} }
  }
  HEAD: {
    'origins.list': { paramsTuple?: []; params?: {} }
    'search_products': { paramsTuple?: []; params?: {} }
    'get_templates': { paramsTuple?: []; params?: {} }
    'territories.list': { paramsTuple?: []; params?: {} }
    'transporters.list': { paramsTuple?: []; params?: {} }
    'categories.count': { paramsTuple?: []; params?: {} }
    'categories.with_stats': { paramsTuple?: []; params?: {} }
    'categories.index': { paramsTuple?: []; params?: {} }
    'categories.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'customs_nomenclatures.chapters': { paramsTuple?: []; params?: {} }
    'customs_nomenclatures.tree': { paramsTuple?: []; params?: {} }
    'customs_nomenclatures.search': { paramsTuple?: []; params?: {} }
    'customs_nomenclatures.products': { paramsTuple: [ParamValue]; params: {'code': ParamValue} }
    'customs_nomenclatures.last_sync': { paramsTuple?: []; params?: {} }
    'customs_nomenclatures.sync_stream': { paramsTuple: [ParamValue]; params: {'runId': ParamValue} }
    'origins.count': { paramsTuple?: []; params?: {} }
    'origins.index': { paramsTuple?: []; params?: {} }
    'origins.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'products.count': { paramsTuple?: []; params?: {} }
    'products.recent': { paramsTuple?: []; params?: {} }
    'products.distribution': { paramsTuple?: []; params?: {} }
    'products.index': { paramsTuple?: []; params?: {} }
    'products.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'product_searches.index': { paramsTuple?: []; params?: {} }
    'tax_settings.index': { paramsTuple?: []; params?: {} }
    'territories.count': { paramsTuple?: []; params?: {} }
    'territories.index': { paramsTuple?: []; params?: {} }
    'territories.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'transporters.count': { paramsTuple?: []; params?: {} }
    'transporters.index': { paramsTuple?: []; params?: {} }
    'transporters.show': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'transporter_rules.show': { paramsTuple: [ParamValue]; params: {'transporterId': ParamValue} }
  }
  POST: {
    'get_product_taxes': { paramsTuple?: []; params?: {} }
    'resolve_product_taxes': { paramsTuple?: []; params?: {} }
    'product_searches.choose': { paramsTuple?: []; params?: {} }
    'calculate_parcel': { paramsTuple?: []; params?: {} }
    'categories.store': { paramsTuple?: []; params?: {} }
    'customs_nomenclatures.trigger_sync': { paramsTuple?: []; params?: {} }
    'origins.store': { paramsTuple?: []; params?: {} }
    'products.store': { paramsTuple?: []; params?: {} }
    'territories.store': { paramsTuple?: []; params?: {} }
    'transporters.store': { paramsTuple?: []; params?: {} }
    'transporter_rules.save_flow': { paramsTuple: [ParamValue]; params: {'transporterId': ParamValue} }
    'transporter_rules.save_rules': { paramsTuple: [ParamValue]; params: {'transporterId': ParamValue} }
    'transporter_rules.save_all': { paramsTuple: [ParamValue]; params: {'transporterId': ParamValue} }
  }
  PUT: {
    'categories.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'origins.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'products.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'product_searches.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'tax_settings.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'territories.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'transporters.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
  }
  PATCH: {
    'categories.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'origins.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'products.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'product_searches.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'tax_settings.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'territories.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'transporters.update': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
  }
  DELETE: {
    'categories.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'origins.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'products.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'product_searches.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'territories.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
    'transporters.destroy': { paramsTuple: [ParamValue]; params: {'id': ParamValue} }
  }
}
declare module '@adonisjs/core/types/http' {
  export interface RoutesList extends ScannedRoutes {}
}