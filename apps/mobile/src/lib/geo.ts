type Point = { latitude: number; longitude: number };
/** Nivel de zoom que muestra `delta` grados en el ancho de un teléfono. */
export const zoomFor = (delta: number) => Math.log2(253 / delta);
export function circle({ latitude, longitude }: Point, meters: number) {
  const lat = meters / 111320,
    lng = lat / Math.cos((latitude * Math.PI) / 180);
  const ring = Array.from({ length: 49 }, (_, i) => {
    const a = ((i % 48) * Math.PI) / 24;
    return [longitude + lng * Math.cos(a), latitude + lat * Math.sin(a)];
  });
  return {
    type: 'Feature' as const,
    properties: {},
    geometry: { type: 'Polygon' as const, coordinates: [ring] },
  };
}
