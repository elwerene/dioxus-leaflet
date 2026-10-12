import type { L, Id } from "./types";
import { get_map } from "./map";
import { setup } from "./util";
import { get_popup } from "./popup";

const _markers = new Map<Id, L.Marker>();

export function get_marker(marker_id: Id): L.Marker | undefined {
    return _markers.get(marker_id);
}

export async function update_marker(map_id: Id, marker_id: Id, coordinate: L.LatLngExpression, icon?: L.IconOptions) {
    const l = await setup();
    const map = await get_map(map_id);
    if (!map) {
        throw new Error(`Map with id ${map_id} not found when updating marker ${marker_id}`);
    }

    // Ids are component scope ids, which Dioxus reuses after unmount. An entry whose layer
    // is not on this map belongs to a removed map and is stale: replace it.
    let marker = _markers.get(marker_id);
    if (!marker || !map.hasLayer(marker)) {
        marker?.remove();
        marker = l.marker([0, 0]).addTo(map);
    }
    _markers.set(marker_id, marker);

    marker.setLatLng(coordinate);
    if (icon) {
        marker.setIcon(l.icon(icon));
    }

    const popup = get_popup(marker_id);
    if (popup) {
        marker.unbindPopup();
        marker.bindPopup(popup.body, popup.options);
    }
}

export async function delete_marker(map_id: Id, marker_id: Id) {
    // Do not wait for the map: when a whole map unmounts it is deleted first, get_map would
    // then wait forever, and the stale entry would be picked up by the next marker that
    // gets the same (reused) id.
    _markers.get(marker_id)?.remove();
    _markers.delete(marker_id);
}