import { Profile, Photo } from '../src/Mode';
import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import MapView, { Circle } from 'react-native-maps';
import { driverResult } from '@parkos/contracts';
import {
  Button,
  T,
  Page,
  useTask,
  useSession,
  useColors,
  Problem,
  Skeleton,
} from '../src/ui';
import {
  coords,
  info,
  summary,
  useResults,
  FiltersSheet,
  type Filters,
} from '../src/search';
import { attempt, period, request, money } from '../src/lib/client';
export default function Place() {
  const [needs, show] = useState(false);
  const p = useLocalSearchParams<
    Filters & { id: string; latitude: string; longitude: string }
  >();
  const [q, set] = useState<Filters>({
      minutes: p.minutes,
      start: p.start,
      max: p.max,
      radiusKm: p.radiusKm,
      vehicleType: p.vehicleType,
    }),
    [center] = useState({ latitude: +p.latitude, longitude: +p.longitude }),
    [key, reset] = useState(attempt),
    [editing, edit] = useState(false);
  const { rows, error, retry } = useResults(q, center),
    r = rows?.find((x) => x.id === p.id),
    { token } = useSession(),
    task = useTask(),
    t = useColors();
  async function reserve() {
    try {
      const saved = await request(
        token,
        'bookings',
        driverResult,
        { ...period(q.start, q.minutes), listingId: p.id },
        'POST',
        key,
      );
      router.replace({
        pathname: '/pass',
        params: { id: saved.id, sent: '1' },
      });
    } catch (e) {
      if ((e as { code?: string }).code === 'profile_required') show(true);
      else throw e;
    }
  }
  return (
    <Page
      footer={
        r && (
          <>
            <T size={30}>{money(r.quote.amountCents)}</T>
            <Button
              label="Reservar"
              primary
              disabled={task.busy}
              on={() => task.run(reserve)}
            />
          </>
        )
      }
    >
      <Button label="Volver" on={() => router.back()} />
      <Button
        label={summary(q) + ' · Editar horario'}
        disabled={task.busy}
        on={() => edit(true)}
      />
      {error ? (
        <Problem message={error} retry={retry} />
      ) : !rows ? (
        <Skeleton />
      ) : !r ? (
        <T>Ese horario ya no está libre. Elige otra hora.</T>
      ) : (
        <>
          <T size={20}>{r.title}</T>
          <T>{info(r)}</T>
          {r.photos.map((i) => (
            <Photo key={i} path={'listings/' + r.id + '/photos/' + i} />
          ))}
          <T>Zona aproximada</T>
          <MapView
            style={{ height: 200, borderRadius: 16 }}
            initialRegion={{
              ...coords(r),
              latitudeDelta: 0.009,
              longitudeDelta: 0.009,
            }}
          >
            <Circle
              center={coords(r)}
              radius={180}
              fillColor={t.primary + '22'}
              strokeColor={t.primary}
            />
          </MapView>
          <T>La dirección exacta aparece cuando el dueño confirma</T>
          <T>
            Pagas al dueño con su QR cuando confirme. Parkos no cobra ni guarda
            tu dinero.
          </T>
        </>
      )}
      {task.feedback}
      {needs && (
        <Profile close={() => show(false)} retry={() => task.run(reserve)} />
      )}
      {editing && (
        <FiltersSheet
          q={q}
          set={(v) => {
            task.clear();
            set(v);
            reset(attempt());
          }}
          count={rows?.length}
          close={() => edit(false)}
        >
          {error ? <Problem message={error} retry={retry} /> : null}
        </FiltersSheet>
      )}
    </Page>
  );
}
