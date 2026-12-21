import { useCallback, useState, useMemo } from 'react';
import { AppState, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { marketListing } from '@parkos/contracts';
import type { z } from 'zod';
import { localTime, period, request, affordable } from './lib/client';
import { liveText } from './lib/live';
import { Button, Field, row, T, useColors, useSession, Sheet } from './ui';
export type Place = z.infer<typeof marketListing>;
export const vehicles = { car: 'auto', motorcycle: 'moto', truck: 'camioneta' };
export const coords = (r: Place) => ({
  latitude: r.approximateLocation.lat,
  longitude: r.approximateLocation.lng,
});
export const kinds = { commercial: 'Parqueo', private: 'Particular' };
export const info = (r: Place) =>
  kinds[r.kind] +
  ' · ' +
  Math.round(r.distanceKm * 1000) +
  ' m · ' +
  vehicles[r.vehicleType] +
  (r.live ? ' · ' + liveText(r.live) : '') +
  (r.demo ? ' · DEMO' : '');
export function defaults() {
  return {
    start: localTime(new Date(Date.now() + 600000)),
    minutes: '60',
    max: '',
    radiusKm: '2',
    vehicleType: 'car',
    kind: 'all',
  };
}
export type Filters = ReturnType<typeof defaults>;
export type Center = { latitude: number; longitude: number };
export function summary(q: Filters) {
  const day = q.start.slice(0, 10);
  return (
    (day === localTime(new Date()).slice(0, 10) ? 'Hoy' : day.slice(5)) +
    ' ' +
    q.start.slice(11) +
    ' · ' +
    duration(q.minutes)
  );
}
function duration(m: string) {
  return m === '1440'
    ? '1 día'
    : Number(m) % 60 === 0
      ? Number(m) / 60 + ' h'
      : m + ' min';
}
export function useResults(filters: Filters, center: Center) {
  const { start, minutes, radiusKm, vehicleType } = filters;
  const q = useMemo(
    () => ({ start, minutes, radiusKm, vehicleType, max: '', kind: 'all' }),
    [start, minutes, radiusKm, vehicleType],
  );
  const { token } = useSession(),
    [version, set] = useState(0);
  const [data, save] = useState<{
    q: Filters;
    center: Center;
    version: number;
    rows?: Place[];
    error?: string;
  }>();
  useFocusEffect(
    useCallback(() => {
      let live = true;
      async function load(silent = false) {
        try {
          const query = new URLSearchParams({
            ...period(q.start, q.minutes),
            lat: String(center.latitude),
            lng: String(center.longitude),
            radiusKm: q.radiusKm,
            vehicleType: q.vehicleType,
          });
          const rows = await request(
            token,
            'listings?' + query,
            marketListing.array(),
          );
          if (live)
            save({
              q,
              center,
              version,
              rows: rows.sort((a, b) => a.distanceKm - b.distanceKm),
            });
        } catch (e) {
          if (!live) return;
          // Si falla la actualización, se conserva la lista sin plazas libres viejas.
          if (silent)
            save(
              (old) =>
                old && {
                  ...old,
                  rows: old.rows?.map((r) => ({ ...r, live: null })),
                },
            );
          else save({ q, center, version, error: (e as Error).message });
        }
      }
      const first = setTimeout(() => void load(), 300);
      const timer = setInterval(() => {
        if (AppState.currentState === 'active') void load(true);
      }, 30000);
      return () => {
        live = false;
        clearTimeout(first);
        clearInterval(timer);
      };
    }, [q, center, version, token]),
  );
  return {
    ...(data?.q === q && data.center === center && version === data.version
      ? {
          ...data,
          rows: data.rows?.filter(
            (r) =>
              (filters.kind === 'all' || r.kind === filters.kind) &&
              affordable(r.quote.amountCents, filters.max),
          ),
        }
      : {}),
    retry: () => set(version + 1),
  };
}
function Price({ value, set }: { value: string; set: (v: string) => void }) {
  const [width, measure] = useState(1),
    t = useColors(),
    n = Number(value || 201);
  const adjust = (v: number) => set(v >= 201 ? '' : String(Math.max(0, v)));
  return (
    <>
      <T>Precio máximo · {value ? 'Bs ' + value : 'Sin límite'}</T>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Precio máximo en bolivianos"
        accessibilityValue={{
          min: 0,
          max: 201,
          now: n,
          text: value || 'Sin límite',
        }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) =>
          adjust(n + (e.nativeEvent.actionName === 'increment' ? 1 : -1))
        }
        style={{ height: 48, justifyContent: 'center' }}
        onLayout={(e) => measure(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) =>
          adjust(Math.round((e.nativeEvent.locationX / width) * 201))
        }
        onResponderMove={(e) =>
          adjust(Math.round((e.nativeEvent.locationX / width) * 201))
        }
      >
        <View
          pointerEvents="none"
          style={{ height: 4, backgroundColor: t['border-strong'] }}
        />
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: ((width - 24) * n) / 201,
            width: 24,
            height: 24,
            borderRadius: 12,
            backgroundColor: t.primary,
          }}
        />
      </View>
    </>
  );
}
export function FiltersSheet({
  q,
  set,
  close,
  count,
  children,
}: {
  children: React.ReactNode;
  q: Filters;
  set: (q: Filters) => void;
  close: () => void;
  count?: number;
}) {
  const [other, custom] = useState(
    !['30', '60', '120', '240', '480', '1440'].includes(q.minutes),
  );
  function options(
    key: keyof Filters,
    items: string[],
    label = (s: string) => s,
  ) {
    return items.map((v) => (
      <Button
        key={v}
        label={label(v)}
        primary={q[key] === v && !(key === 'minutes' && other)}
        on={() => {
          if (key === 'minutes') custom(false);
          set({ ...q, [key]: v });
        }}
      />
    ));
  }
  return (
    <Sheet close={close}>
      <T size={20}>Filtros</T>
      <View style={row}>
        {['Hoy', 'Mañana'].map((label, i) => (
          <Button
            key={label}
            label={label}
            on={() => {
              const d = new Date();
              d.setDate(d.getDate() + i);
              set({
                ...q,
                start: localTime(d).slice(0, 10) + ' ' + q.start.slice(11),
              });
            }}
          />
        ))}
      </View>
      <Field
        label="Inicio (AAAA-MM-DD HH:MM)"
        value={q.start}
        set={(start) => set({ ...q, start })}
      />
      <T>Duración</T>
      <View style={row}>
        {options(
          'minutes',
          ['30', '60', '120', '240', '480', '1440'],
          duration,
        )}
        <Button label="Otro" primary={other} on={() => custom(true)} />
      </View>
      {other && (
        <Field
          label="Minutos (30 a 10080)"
          value={q.minutes}
          set={(minutes) => set({ ...q, minutes })}
        />
      )}
      <Price value={q.max} set={(max) => set({ ...q, max })} />
      <T>Vehículo</T>
      <View style={row}>
        {options(
          'vehicleType',
          Object.keys(vehicles),
          (v) => vehicles[v as keyof typeof vehicles],
        )}
      </View>
      <T>Tipo de lugar</T>
      <View style={row}>
        {options('kind', ['all', 'commercial', 'private'], (v) =>
          v === 'all' ? 'Todos' : kinds[v as keyof typeof kinds],
        )}
      </View>
      <T>Radio</T>
      <View style={row}>
        {options('radiusKm', ['1', '2', '5', '10'], (v) => v + ' km')}
      </View>
      {children}
      <Button
        primary
        disabled={count === undefined}
        label={
          count === undefined
            ? 'Calculando…'
            : count === 1
              ? 'Ver 1 lugar'
              : 'Ver ' + count + ' lugares'
        }
        on={close}
      />
      <Button
        label="Limpiar"
        on={() => {
          custom(false);
          set(defaults());
        }}
      />
    </Sheet>
  );
}
