import { campusBoundaryMap } from '../constants/boundaries';

export type BoundaryGeometry = {
    type: 'Polygon' | 'MultiPolygon';
    coordinates: number[][][] | number[][][][];
};

export const normalizeCampusName = (value?: string | null) => value?.toLowerCase().replace(/[^a-z0-9]+/g, '') ?? '';

export const getBoundaryKey = (value?: string | null): string => {
    const normalizedValue = normalizeCampusName(value);

    if (!normalizedValue) return '';
    if (normalizedValue.includes('agila')) return 'agilastpark';
    if (normalizedValue.includes('ustpcdo') || normalizedValue.includes('cdo')) return 'ustpcdo';
    if (normalizedValue.includes('ustpvillanueva') || normalizedValue.includes('villanueva')) return 'ustpvillanueva';
    if (normalizedValue.includes('ustpclaveria') || normalizedValue.includes('claveria')) return 'ustpclaveria';
    if (normalizedValue.includes('ustpjasaan') || normalizedValue.includes('jasaan')) return 'ustpjasaan';
    if (normalizedValue.includes('ustporoquieta') || normalizedValue.includes('oroquieta')) return 'ustporoquieta';
    if (normalizedValue.includes('ustppanaon') || normalizedValue.includes('panaon')) return 'ustppanaon';

    return normalizedValue;
};

export const extractBoundaryGeometries = (boundary: unknown): BoundaryGeometry[] => {
    if (!boundary || typeof boundary !== 'object') return [];

    const boundaryData = boundary as {
        type?: string;
        features?: Array<{ geometry?: { type?: string; coordinates?: unknown } }>;
        geometry?: { type?: string; coordinates?: unknown };
        coordinates?: unknown;
    };

    if (boundaryData.type === 'FeatureCollection' && Array.isArray(boundaryData.features)) {
        return boundaryData.features
            .map((feature) => feature.geometry)
            .filter((geometry): geometry is BoundaryGeometry => Boolean(geometry && (geometry.type === 'Polygon' || geometry.type === 'MultiPolygon')));
    }

    if (boundaryData.type === 'Feature' && boundaryData.geometry && (boundaryData.geometry.type === 'Polygon' || boundaryData.geometry.type === 'MultiPolygon')) {
        return [boundaryData.geometry as BoundaryGeometry];
    }

    if (boundaryData.type === 'Polygon' || boundaryData.type === 'MultiPolygon') {
        return [{
            type: boundaryData.type,
            coordinates: boundaryData.coordinates as number[][][] | number[][][][],
        }];
    }

    return [];
};

export const isPointInsideRing = (lat: number, lng: number, ring: number[][]) => {
    if (!Array.isArray(ring) || ring.length < 3) return false;

    let inside = false;

    for (let i = 0, j = ring.length - 1; i < ring.length; j = i, i += 1) {
        const xi = Number(ring[i][0]);
        const yi = Number(ring[i][1]);
        const xj = Number(ring[j][0]);
        const yj = Number(ring[j][1]);

        const intersects = ((yi > lat) !== (yj > lat))
            && (lng < ((xj - xi) * (lat - yi)) / ((yj - yi) || Number.EPSILON) + xi);

        if (intersects) inside = !inside;
    }

    return inside;
};

export const isPointInsideBoundaryGeometry = (lat: number, lng: number, geometry: BoundaryGeometry) => {
    if (geometry.type === 'Polygon') {
        const [outerRing, ...holes] = geometry.coordinates as number[][][];
        if (!isPointInsideRing(lat, lng, outerRing)) return false;

        return !holes.some((hole) => isPointInsideRing(lat, lng, hole));
    }

    return (geometry.coordinates as number[][][][]).some((polygon) => {
        const [outerRing, ...holes] = polygon;
        if (!isPointInsideRing(lat, lng, outerRing)) return false;

        return !holes.some((hole) => isPointInsideRing(lat, lng, hole));
    });
};

export const isPointInsideAnyGeometry = (lat: number, lng: number, geometries: BoundaryGeometry[]) => (
    geometries.some((geometry) => isPointInsideBoundaryGeometry(lat, lng, geometry))
);

export const getCampusBoundaryGeometries = (campusName?: string | null): BoundaryGeometry[] => {
    const boundaryKey = getBoundaryKey(campusName);
    if (!boundaryKey) return [];

    const boundary = campusBoundaryMap[boundaryKey as keyof typeof campusBoundaryMap];
    return extractBoundaryGeometries(boundary);
};

const getRingBoundingBox = (ring: number[][]) => ring.reduce((box, point) => {
    const lng = Number(point[0]);
    const lat = Number(point[1]);

    return {
        minLat: Math.min(box.minLat, lat),
        maxLat: Math.max(box.maxLat, lat),
        minLng: Math.min(box.minLng, lng),
        maxLng: Math.max(box.maxLng, lng),
    };
}, { minLat: Infinity, maxLat: -Infinity, minLng: Infinity, maxLng: -Infinity });

const getGeometryBoundingBox = (geometry: BoundaryGeometry) => {
    const rings = geometry.type === 'Polygon'
        ? (geometry.coordinates as number[][][])
        : (geometry.coordinates as number[][][][]).flat();

    return rings.reduce((box, ring) => {
        const ringBox = getRingBoundingBox(ring);
        return {
            minLat: Math.min(box.minLat, ringBox.minLat),
            maxLat: Math.max(box.maxLat, ringBox.maxLat),
            minLng: Math.min(box.minLng, ringBox.minLng),
            maxLng: Math.max(box.maxLng, ringBox.maxLng),
        };
    }, { minLat: Infinity, maxLat: -Infinity, minLng: Infinity, maxLng: -Infinity });
};

/**
 * Picks a uniformly random point inside the given campus's boundary polygon
 * by rejection sampling within its bounding box. Returns null if the campus
 * has no known boundary or no in-bounds point is found within maxAttempts.
 */
export const getRandomPointInCampusBoundary = (
    campusName?: string | null,
    maxAttempts = 200,
): { longitude: number; latitude: number } | null => {
    const geometries = getCampusBoundaryGeometries(campusName);
    if (geometries.length === 0) return null;

    const bbox = geometries.reduce((box, geometry) => {
        const geometryBox = getGeometryBoundingBox(geometry);
        return {
            minLat: Math.min(box.minLat, geometryBox.minLat),
            maxLat: Math.max(box.maxLat, geometryBox.maxLat),
            minLng: Math.min(box.minLng, geometryBox.minLng),
            maxLng: Math.max(box.maxLng, geometryBox.maxLng),
        };
    }, { minLat: Infinity, maxLat: -Infinity, minLng: Infinity, maxLng: -Infinity });

    if (!Number.isFinite(bbox.minLat) || !Number.isFinite(bbox.maxLat) || !Number.isFinite(bbox.minLng) || !Number.isFinite(bbox.maxLng)) {
        return null;
    }

    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
        const lat = bbox.minLat + Math.random() * (bbox.maxLat - bbox.minLat);
        const lng = bbox.minLng + Math.random() * (bbox.maxLng - bbox.minLng);

        if (isPointInsideAnyGeometry(lat, lng, geometries)) {
            return { longitude: lng, latitude: lat };
        }
    }

    return null;
};
