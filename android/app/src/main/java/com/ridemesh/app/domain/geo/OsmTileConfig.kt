package com.ridemesh.app.domain.geo

/**
 * OpenStreetMap Tile Configuration & Tile Provider Abstraction
 * Allows switching between OSM tile servers without touching map UI components.
 * Respects OpenStreetMap fair-use guidelines, attribution, and custom User-Agent policy.
 */
object OsmTileConfig {

    const val OSM_ATTRIBUTION = "© OpenStreetMap contributors"
    const val USER_AGENT = "RideMesh-Android/1.0.0 (https://ridemesh.app; contact@ridemesh.app)"

    enum class TileStyle(val displayName: String) {
        OPENSTREETMAP_STANDARD("OpenStreetMap Standard"),
        CARTO_POSITRON("Light Clean (Carto)"),
        CARTO_VOYAGER("Mobility Voyager (Carto)")
    }

    /**
     * Builds a MapLibre-compatible Style JSON with raster tiles from OSM-compatible providers.
     */
    fun buildStyleJson(style: TileStyle = TileStyle.OPENSTREETMAP_STANDARD): String {
        val tileUrl = when (style) {
            TileStyle.OPENSTREETMAP_STANDARD -> "https://tile.openstreetmap.org/{z}/{x}/{y}.png"
            TileStyle.CARTO_POSITRON -> "https://basemaps.cartocdn.com/rastertiles/light_all/{z}/{x}/{y}.png"
            TileStyle.CARTO_VOYAGER -> "https://basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}.png"
        }

        return """
        {
          "version": 8,
          "name": "${style.displayName}",
          "sources": {
            "osm-raster-source": {
              "type": "raster",
              "tiles": [
                "$tileUrl"
              ],
              "tileSize": 256,
              "attribution": "$OSM_ATTRIBUTION",
              "maxzoom": 19
            }
          },
          "layers": [
            {
              "id": "osm-raster-layer",
              "type": "raster",
              "source": "osm-raster-source",
              "minzoom": 0,
              "maxzoom": 19
            }
          ]
        }
        """.trimIndent()
    }
}

