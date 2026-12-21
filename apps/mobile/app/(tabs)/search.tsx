import { useEffect, useRef, useState } from 'react';
import {
  View,
  ScrollView,
  PanResponder,
  useWindowDimensions,
  Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Marker, type CameraRef } from '@maplibre/maplibre-react-native';
import { router } from 'expo-router';
import { Button, Problem, Skeleton, T, row, useColors } from '../../src/ui';
import {
  coords,
  defaults,
  FiltersSheet,
  info,
  summary,
  useResults,
  type Place,
} from '../../src/search';
import { money } from '../../src/lib/client';
import { ParkMap } from '../../src/ParkMap';
import { locate } from '../../src/location';
import { theme } from '../../src/theme';
const [latitude, longitude] = (
  process.env.EXPO_PUBLIC_DEFAULT_CENTER || '-16.5,-68.15'
)
  .split(',')
  .map(Number);
export default function Search() {
  const t = useColors(),
    map = useRef<CameraRef>(null),
    [q, set] = useState(defaults),
    [filters, show] = useState(false);
  const [point, center] = useState({ latitude, longitude }),
    [fallback, warn] = useState(false),
    [id, pick] = useState('');
  const { rows, error, retry } = useResults(q, point),
    selected = rows?.find((r) => r.id === id);
  const { height } = useWindowDimensions(),
    [size, resize] = useState(0.33),
    initial = useRef(size);
  const drag = PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderGrant: () => {
      initial.current = size;
    },
    onPanResponderMove: (_, g) =>
      resize(Math.min(0.85, Math.max(0.18, initial.current - g.dy / height))),
  });
  async function position(settings = false) {
    const p = await locate().catch(() => null);
    warn(!p);
    if (p) center({ latitude: p.latitude, longitude: p.longitude });
    else if (settings) await Linking.openSettings();
  }
  useEffect(() => {
    void position();
  }, []);
  const delta = Number(q.radiusKm) * 0.03;
  function select(r: Place) {
    pick(r.id);
    resize(0.36);
    const c = coords(r);
    map.current?.easeTo({
      center: [c.longitude, c.latitude],
      duration: 300,
    });
  }
  const count = rows?.length ?? 0;
  return (
    // La barra de pestañas ya reserva el borde inferior.
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={{ flex: 1, backgroundColor: t.bg }}
    >
      <View style={{ flex: 1 }}>
        <ParkMap
          camera={map}
          style={{ flex: 1 }}
          key={[point.latitude, point.longitude, delta].join()}
          center={point}
          delta={delta}
          zone={selected && coords(selected)}
          user={!fallback}
        >
          {rows?.map((r) => (
            <Marker
              key={r.id}
              id={r.id}
              lngLat={[coords(r).longitude, coords(r).latitude]}
              accessibilityRole="button"
              accessibilityLabel={
                r.title + ' ' + money(r.quote.amountCents) + ' ' + info(r)
              }
              onPress={() => select(r)}
            >
              <View
                style={{
                  // Un parqueo se distingue por la «P», el marco azul y la forma cuadrada.
                  ...(r.kind === 'commercial'
                    ? {
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 8,
                        borderRadius: 10,
                        borderWidth: 2,
                        borderColor: t.primary,
                      }
                    : {
                        justifyContent: 'center',
                        borderRadius: 24,
                        borderWidth: 1,
                        borderColor: t.border,
                      }),
                  padding: 8,
                  minHeight: 44,
                  backgroundColor: id === r.id ? t.primary : t.surface,
                }}
              >
                {r.kind === 'commercial' && (
                  <View
                    style={{
                      width: 28,
                      height: 28,
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: 6,
                      backgroundColor:
                        id === r.id ? theme.fixed.paper : t.primary,
                    }}
                  >
                    <T
                      size={20}
                      color={id === r.id ? t.primary : theme.fixed.paper}
                    >
                      P
                    </T>
                  </View>
                )}
                <T size={20} color={id === r.id ? theme.fixed.paper : t.text}>
                  {money(r.quote.amountCents).replace(',00', '')}
                  {r.demo ? ' · DEMO' : ''}
                </T>
                {r.live && (
                  <T
                    size={12}
                    color={id === r.id ? theme.fixed.paper : t['text-muted']}
                  >
                    {r.live.free === 1 ? '1 libre' : r.live.free + ' libres'}
                  </T>
                )}
              </View>
            </Marker>
          ))}
        </ParkMap>
        <View
          style={{ position: 'absolute', top: 12, left: 12, right: 12, gap: 8 }}
        >
          <View style={{ ...row, justifyContent: 'space-between' }}>
            <Button label={summary(q) + '  ▾'} on={() => show(true)} />
            <Button label="Filtros" on={() => show(true)} />
          </View>
          {fallback && (
            <View
              style={{
                backgroundColor: t.surface,
                padding: 8,
                borderRadius: 8,
              }}
            >
              <T size={14}>
                Mostrando el centro de la ciudad. Activa la ubicación para ver
                lo más cercano.
              </T>
              <Button label="Activar" on={() => position(true)} />
            </View>
          )}
        </View>
      </View>
      <View
        style={{
          height: `${size * 100}%`,
          borderRadius: 16,
          borderWidth: 1,
          borderColor: t.border,
          backgroundColor: t.surface,
          paddingHorizontal: 12,
        }}
      >
        <View
          {...drag.panHandlers}
          accessible
          accessibilityLabel="Tamaño de la lista de lugares"
          accessibilityRole="adjustable"
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) =>
            resize(e.nativeEvent.actionName === 'increment' ? 0.8 : 0.3)
          }
          style={{ alignItems: 'center', minHeight: 52, gap: 8, padding: 8 }}
        >
          <View
            style={{
              width: 48,
              height: 4,
              borderRadius: 4,
              backgroundColor: t['border-strong'],
            }}
          />
          <T>
            {rows
              ? (count === 1 ? '1 lugar' : count + ' lugares') +
                ' a menos de ' +
                q.radiusKm +
                ' km'
              : 'Lugares cercanos'}
          </T>
        </View>
        <ScrollView contentContainerStyle={{ gap: 8, paddingBottom: 16 }}>
          {error ? (
            <Problem message={error} retry={retry} />
          ) : !rows ? (
            <Skeleton />
          ) : !count ? (
            <>
              <T>
                No hay lugares libres en este horario. Prueba otra hora o amplía
                el radio.
              </T>
              <Button
                label={+q.radiusKm < 5 ? 'Ampliar a 5 km' : 'Filtros'}
                on={() =>
                  +q.radiusKm < 5 ? set({ ...q, radiusKm: '5' }) : show(true)
                }
              />
            </>
          ) : null}
          {rows?.map((r) => (
            <View key={r.id}>
              <Button
                label={
                  r.title + ' ' + money(r.quote.amountCents) + ' ' + info(r)
                }
                on={() => select(r)}
              >
                <View style={{ ...row, justifyContent: 'space-between' }}>
                  <T>{r.title}</T>
                  <T size={30}>{money(r.quote.amountCents)}</T>
                </View>
                <T size={14} color={t['text-muted']}>
                  {info(r)}
                </T>
              </Button>
              {id === r.id && (
                <Button
                  primary
                  label="Ver detalle"
                  on={() =>
                    router.push({
                      pathname: '/place',
                      params: {
                        ...q,
                        id,
                        latitude: String(point.latitude),
                        longitude: String(point.longitude),
                      },
                    })
                  }
                />
              )}
            </View>
          ))}
        </ScrollView>
      </View>
      {filters && (
        <FiltersSheet
          q={q}
          set={set}
          close={() => show(false)}
          count={rows?.length}
        >
          {error ? <Problem message={error} retry={retry} /> : null}
        </FiltersSheet>
      )}
    </SafeAreaView>
  );
}
