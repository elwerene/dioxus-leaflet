import { setup } from "./util";
import { get_map } from "./map";
import type { L, Id, Json } from "./types";
import { get_popup } from "./popup";

const _gons = new Map<Id, L.Polygon>();

export function get_polygon(polygon_id: Id): L.Polygon | undefined {
    return _gons.get(polygon_id);
}

export async function update_polygon(map_id: Id, polygon_id: Id, coordinates: L.LatLngLiteral[][][], options: L.PathOptions) {
    const l = await setup();
    const map = await get_map(map_id);
    if (!map) {
        throw new Error(`Map with id ${map_id} not found when updating polygon ${polygon_id}`);
    }

    // Ids are component scope ids, which Dioxus reuses after unmount. An entry whose layer
    // is not on this map belongs to a removed map and is stale: replace it.
    let gon = _gons.get(polygon_id);
    if (!gon || !map.hasLayer(gon)) {
        gon?.remove();
        gon = l.polygon([]).addTo(map);
        _gons.set(polygon_id, gon);
    }

    gon.setLatLngs(coordinates);
    gon.setStyle(options);

    const popup = get_popup(polygon_id);
    if (popup) {
        gon.unbindPopup();
        gon.bindPopup(popup.body, popup.options);
    }
}

export async function delete_polygon(map_id: Id, polygon_id: Id) {
    // Do not wait for the map: when a whole map unmounts it is deleted first, get_map would
    // then wait forever, and the stale entry would be picked up by the next polygon that
    // gets the same (reused) id.
    _gons.get(polygon_id)?.remove();
    _gons.delete(polygon_id);
}