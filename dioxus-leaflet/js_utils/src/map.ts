import type { L, Id, MapOptions, MapPosition, RustCallback, Json } from "./types";
import { setup, wait } from "./util";

const _maps = new Map<Id, L.Map>();
const _tile_layers = new Map<Id, L.TileLayer>();
const _callbacks = new Map<Id, (map: L.Map) => void>();
const _promises = new Map<Id, Promise<L.Map>>();

export async function get_map(map_id: Id): Promise<L.Map> {
    let map = _maps.get(map_id);
    if (!map) {
        let p = _promises.get(map_id);
        if (!p) {
            p = new Promise<L.Map>((resolve) => {
                _callbacks.set(map_id, resolve);
            });
            _promises.set(map_id, p);
        }
        map = await p;
    }
    return map;
}

export async function update_map(map_id: Id, initial_position: MapPosition, options: MapOptions): Promise<void> {
    const l = await setup();
    const element_id = `dioxus-leaflet-map-${map_id}`;

    // Initialize the map with options.
    let map = _maps.get(map_id);
    if (!map) {
        for (let attempt = 0; attempt < 250; attempt++) {
            const map_container = document.getElementById(element_id) as (HTMLElement & { _leaflet_id?: number }) | null;
            if (!map_container) {
                await wait(40);
                continue;
            }

            try {
                map = l.map(element_id, {
                    zoomControl: options.zoom_control,
                    scrollWheelZoom: options.scroll_wheel_zoom,
                    doubleClickZoom: options.double_click_zoom,
                    touchZoom: options.touch_zoom,
                    dragging: options.dragging,
                    keyboard: options.keyboard,
                    attributionControl: options.attribution_control
                });
                break;
            } catch (_error) {
                if (map_container._leaflet_id !== undefined) {
                    // Recover from stale Leaflet container state after unmount/remount.
                    delete map_container._leaflet_id;
                    await wait(20);
                    continue;
                }

                throw _error;
            }
        }

        if (!map) {
            console.warn(`Map container ${element_id} not found when updating map ${map_id}`);
            return;
        }
    }

    map.setView(initial_position.coordinates, initial_position.zoom);

    // Keep exactly one base layer per map instance.
    const existing_tile_layer = _tile_layers.get(map_id);
    if (existing_tile_layer) {
        map.removeLayer(existing_tile_layer);
    }

    const tile_layer = l.tileLayer(options.tile_layer.url, {
        attribution: options.tile_layer.attribution,
        maxZoom: options.tile_layer.max_zoom,
        subdomains: options.tile_layer.subdomains
    }).addTo(map);
    _tile_layers.set(map_id, tile_layer);

    _maps.set(map_id, map);

    // Resolve any pending promises
    if (_callbacks.has(map_id)) {
        const callback = _callbacks.get(map_id)!;
        callback(map);
        _callbacks.delete(map_id);
        _promises.delete(map_id);
    }

    // Force resize to ensure proper display
    await wait(100);
    map.invalidateSize();
}

export function delete_map(map_id: Id) {
    const map = _maps.get(map_id);
    if (map) {
        map.remove();
    }

    _tile_layers.delete(map_id);
    _maps.delete(map_id);
    _callbacks.delete(map_id);
    _promises.delete(map_id);
}

export async function on_map_click(map_id: Id, callback: RustCallback<number[], void>): Promise<void> {
    await setup();
    const map = await get_map(map_id);
    if (!map) {
        throw new Error(`Map with id ${map_id} not found when setting onClick handler`);
    }

    map.on("click", async (e: L.LeafletMouseEvent) => {
        try {
            await callback([e.latlng.lat, e.latlng.lng]);
        } catch (error) {
            console.error("Error in on_map_click callback:", error);
        }
    });
}

export async function on_map_move(map_id: Id, callback: RustCallback<number[], void>): Promise<void> {
    await setup();
    const map = await get_map(map_id);
    if (!map) {
        throw new Error(`Map with id ${map_id} not found when setting onMove handler`);
    }

    map.on("move", async () => {
        const center = map.getCenter();
        const zoom = map.getZoom();
        try {
            await callback([center.lat, center.lng, zoom]);
        } catch (error) {
            console.error("Error in map_on_move callback:", error);
        }
    });
}