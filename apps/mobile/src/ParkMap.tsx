import type { ReactNode, Ref } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import {
  Camera,
  GeoJSONSource,
  Layer,
  Map,
  UserLocation,
  type CameraRef,
} from '@maplibre/maplibre-react-native';
import { circle, zoomFor } from './lib/geo';
import { theme } from './theme';
import { useColors } from './ui';

type Point = { latitude: number; longitude: number };
// Mapa abierto de OpenStreetMap servido por OpenFreeMap: sin clave ni costo.
const styles = 'https://tiles.openfreemap.org/styles/';
export function ParkMap({
  center,
  delta,
  zone,
  user,
  camera,
  moved,
  still = false,
  style,
  children,
}: {
  center: Point;
  delta: number;
  zone?: Point;
  user?: boolean;
  camera?: Ref<CameraRef>;
  moved?: (p: Point) => void;
  /** Dentro de una página que se desplaza: arrastrar mueve la página, no el mapa. */
  still?: boolean;
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
}) {
  const t = useColors();
  return (
    <Map
      style={style}
      mapStyle={styles + (t === theme.dark ? 'dark' : 'positron')}
      dragPan={!still}
      touchRotate={false}
      touchPitch={false}
      compass={false}
      logo={false}
      // «texture» respeta las esquinas y las hojas que la cubren; para elegir un
      // punto importa más la fluidez de «surface».
      androidView={moved ? 'surface' : 'texture'}
      onRegionDidChange={(e) => {
        const { userInteraction, center: at } = e.nativeEvent;
        if (userInteraction) moved?.({ longitude: at[0], latitude: at[1] });
      }}
    >
      <Camera
        ref={camera}
        initialViewState={{
          center: [center.longitude, center.latitude],
          zoom: zoomFor(delta),
        }}
      />
      {zone && (
        <GeoJSONSource id="zone" data={circle(zone, 180)}>
          <Layer
            id="zone-fill"
            type="fill"
            paint={{ 'fill-color': t.primary, 'fill-opacity': 0.15 }}
          />
          <Layer
            id="zone-line"
            type="line"
            paint={{ 'line-color': t.primary, 'line-width': 2 }}
          />
        </GeoJSONSource>
      )}
      {user && <UserLocation />}
      {children}
    </Map>
  );
}
