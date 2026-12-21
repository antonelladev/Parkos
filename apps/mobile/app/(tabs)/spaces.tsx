import { useCallback, useEffect, useState, useRef } from 'react';
import {
  View,
  Alert,
  Image,
  ScrollView,
  Pressable,
  Linking,
  StyleSheet,
} from 'react-native';
import { useFocusEffect } from 'expo-router';
import * as store from 'expo-secure-store';
import * as picker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import type { CameraRef } from '@maplibre/maplibre-react-native';
import { ParkMap } from '../../src/ParkMap';
import { z } from 'zod';
import * as c from '@parkos/contracts';
import { Photo, useMode } from '../../src/Mode';
import {
  Button,
  T,
  Page,
  Field,
  useColors,
  useSession,
  useTask,
  row,
} from '../../src/ui';
import { attempt, money, request } from '../../src/lib/client';
import {
  hours,
  price,
  slug,
  templates,
  windows,
  type Listing,
} from '../../src/lib/owner';
import { vehicles } from '../../src/search';
import { home, locate } from '../../src/location';

const sections = [
  'Ubicación',
  'Fotos',
  'Detalles',
  'Horarios',
  'Precio',
  'QR de cobro',
];
const base = (org: string) => '/organizations/' + org + '/facilities';
const path = (org: string, l: Listing) =>
  base(org) + '/' + l.facilityId + '/listings/' + l.id;
const decimal = (n?: string) =>
  n
    ? String(BigInt(n) / 100n) + ',' + String(BigInt(n) % 100n).padStart(2, '0')
    : '';
function draft(l?: Listing) {
  return {
    key: attempt(),
    step: l ? 6 : 0,
    facility: l?.facilityId ?? '',
    id: l?.id ?? '',
    original: l,
    title: l?.title ?? '',
    address: l?.address ?? '',
    description: l?.description ?? '',
    lat: l?.lat ?? home.latitude,
    lng: l?.lng ?? home.longitude,
    photos: (l?.photos ?? []).map((v) => String(v)),
    qr: '',
    vehicleType: l?.vehicleType ?? 'car',
    count: l?.spaces || 1,
    windows: l?.windows.length ? l.windows : windows(0),
    hour: decimal(l?.tariff?.hourCents),
    day: decimal(l?.tariff?.dayCents),
  };
}
type Draft = ReturnType<typeof draft>;
async function choose(camera: boolean) {
  if (camera && !(await picker.requestCameraPermissionsAsync()).granted)
    throw Error('Permite usar la cámara o elige la galería.');
  const result = await (
    camera ? picker.launchCameraAsync : picker.launchImageLibraryAsync
  )({ mediaTypes: ['images'] });
  if (result.canceled) return;
  const a = result.assets[0],
    ctx = ImageManipulator.manipulate(a.uri);
  if (Math.max(a.width, a.height) > 1280)
    ctx.resize(a.width > a.height ? { width: 1280 } : { height: 1280 });
  return (
    await (
      await ctx.renderAsync()
    ).saveAsync({ format: SaveFormat.JPEG, compress: 0.85 })
  ).uri;
}
async function jpeg(uri: string) {
  const img = await ImageManipulator.manipulate(uri).renderAsync();
  for (const compress of [0.8, 0.55, 0.35]) {
    const { base64 } = await img.saveAsync({
      format: SaveFormat.JPEG,
      compress,
      base64: true,
    });
    if (base64 && base64.length <= 1398100)
      return { mime: 'image/jpeg', base64 };
  }
  throw Error('Elige una imagen más pequeña.');
}
export default function Spaces() {
  const { org, uid } = useMode();
  return <Inventory key={org} storage={'space.' + uid + '.' + org} />;
}
function Inventory({ storage }: { storage: string }) {
  const { org, uid, choose: select } = useMode(),
    { token, email } = useSession(),
    task = useTask(),
    t = useColors(),
    [name, rename] = useState('Espacios de ' + email.split('@')[0]),
    [creating, create] = useState(false),
    [key] = useState(attempt),
    [list, set] = useState<Listing[]>([]),
    [saved, remember] = useState<Draft>(),
    [current, edit] = useState<Draft>(),
    [version, refresh] = useState(0);
  async function load() {
    if (!org) return;
    const data = await store.getItemAsync(storage);
    const pending = data ? JSON.parse(data) : undefined;
    // Sin dirección, el punto guardado es solo donde quedó el mapa.
    if (pending && !pending.id && !pending.address)
      Object.assign(pending, { lat: home.latitude, lng: home.longitude });
    remember(pending);
    if (pending?.begin) {
      delete pending.begin;
      edit(pending);
    }
    set(
      await request(
        token,
        '/organizations/' + org + '/listings',
        c.ownerListings,
      ),
    );
    refresh((v) => v + 1);
  }
  useFocusEffect(
    useCallback(() => {
      void task.run(load);
    }, [org, token]),
  );
  if (current)
    return (
      <Wizard
        initial={current}
        storage={storage}
        close={() => {
          edit(undefined);
          void task.run(load);
        }}
      />
    );
  if (creating)
    return (
      <Page>
        <T size={30}>¿A nombre de quién publicas?</T>
        <Field label="Nombre" value={name} set={rename} />
        {task.feedback}
        <Button
          primary
          label="Seguir"
          disabled={task.busy || !name.trim()}
          on={() =>
            task.run(async () => {
              const o = { name: name.trim(), slug: slug(name, key) };
              const result = await request(
                token,
                '/organizations',
                c.createdOrganization,
                o,
                'POST',
                key,
              );
              await store.setItemAsync(
                'space.' + uid + '.' + result.id,
                JSON.stringify({ ...draft(), begin: true }),
              );
              select({ ...o, id: result.id, role: 'owner' });
            })
          }
        />
        <Button label="Volver" on={() => create(false)} />
      </Page>
    );
  return (
    <Page
      footer={
        <Button
          primary
          label={list.length ? 'Publicar un espacio' : 'Publicar mi espacio'}
          on={() => (org ? edit(saved ?? draft()) : create(true))}
        />
      }
    >
      <T size={30}>Espacios</T>
      {task.feedback}
      {saved && (
        <Button
          label={
            'Retomar borrador · ' +
            (saved.title || sections[saved.step] || 'Revisar')
          }
          on={() => edit(saved)}
        />
      )}
      {!list.length && !task.busy && (
        <T>Todavía no publicaste ningún espacio.</T>
      )}
      {list.map((l) => (
        <View
          key={l.id + version}
          style={{
            gap: 8,
            padding: 16,
            backgroundColor: t.surface,
            borderRadius: 16,
          }}
        >
          {l.photos.length ? (
            <Photo path={path(org, l) + '/photos/' + l.photos[0]} />
          ) : (
            <View style={{ backgroundColor: t.border, padding: 32 }}>
              <T>Sin foto</T>
            </View>
          )}
          <T size={20}>
            {l.title}
            {l.demo ? ' · DEMO' : ''}
          </T>
          <T>
            ●{' '}
            {
              {
                draft: l.tariff ? 'Borrador' : 'Borrador: falta precio',
                published: 'Publicado',
                paused: 'Pausado',
              }[l.status]
            }
          </T>
          <T>
            {l.tariff && money(l.tariff.hourCents) + ' por hora · '}
            {hours(l.windows)}
          </T>
          <Button
            label="Ver espacio"
            disabled={!!saved && saved.id !== l.id}
            on={() => edit(saved?.id === l.id ? saved : draft(l))}
          />
        </View>
      ))}
    </Page>
  );
}
function Wizard({
  initial,
  storage,
  close,
}: {
  initial: Draft;
  storage: string;
  close: () => void;
}) {
  const { org } = useMode(),
    { token } = useSession(),
    t = useColors(),
    task = useTask(),
    [d, set] = useState(initial),
    [custom, customize] = useState(false),
    [review, returnToReview] = useState(initial.step === 6),
    [progress, report] = useState(''),
    [done, finish] = useState(false),
    map = useRef<CameraRef>(null),
    writes = useRef(Promise.resolve()),
    [selector, pick] = useState<'startsAt' | 'endsAt'>();
  const l = d.original,
    step = d.step,
    existing = l && l.status !== 'draft';
  const change = (patch: Partial<Draft>) =>
    set((old) => ({ ...old, ...patch }));
  const storeDraft = (value: Draft) =>
    (writes.current = writes.current
      .catch(() => {})
      .then(() => store.setItemAsync(storage, JSON.stringify(value))));
  useEffect(() => {
    if (done || task.busy || (existing && d === initial)) return;
    const timer = setTimeout(() => {
      void storeDraft(d).catch(() => report('No se pudo guardar el borrador.'));
    }, 350);
    return () => clearTimeout(timer);
  }, [d, done, task.busy]);
  useEffect(() => {
    if (!initial.id && !initial.address && initial.step === 0)
      void locate()
        .then((p) => {
          if (!p) return;
          set((old) => {
            if (old.address) return old;
            map.current?.jumpTo({ center: [p.longitude, p.latitude] });
            return { ...old, lat: p.latitude, lng: p.longitude };
          });
        })
        .catch(() => {});
  }, []);
  let preview = '';
  try {
    preview = price(d.hour, d.day, d.vehicleType).preview;
  } catch (e) {
    preview = (e as Error).message;
  }
  const summaries = [
    d.address,
    d.photos.length + ' fotos',
    d.title + ' · ' + vehicles[d.vehicleType] + ' · ' + d.count + ' lugares',
    hours(d.windows),
    preview,
    d.qr || l?.hasPaymentQr ? 'QR cargado' : 'Cargar después',
  ];
  function invalid() {
    if (!d.address.trim()) return 0;
    if (!d.photos.length && (!existing || l.photos.length)) return 1;
    if (
      d.title.trim().length < 3 ||
      d.title.trim().length > 80 ||
      d.description.length > 1000
    )
      return 2;
    if (
      !d.windows.length ||
      !c.listingWindows.safeParse({ windows: d.windows }).success
    )
      return 3;
    if (!preview.startsWith('2 h')) return 4;
    return -1;
  }
  async function save() {
    const missing = invalid();
    if (missing >= 0) {
      change({ step: missing });
      throw Error('Falta completar: ' + sections[missing] + '.');
    }
    const rate = price(d.hour, d.day, d.vehicleType).tariff;
    let state = { ...d };
    async function checkpoint(patch: Partial<Draft>) {
      state = { ...state, ...patch };
      change(patch);
      await storeDraft(state);
    }
    await checkpoint({});
    const send = (url: string, body: unknown, method = 'POST', key?: string) =>
      request(token, url, z.unknown(), body, method, key);
    const { address, lat, lng, title, description, vehicleType } = d;
    if (!state.facility) {
      const site = await request(
        token,
        base(org),
        c.facility,
        {
          name: title,
          timezone:
            Intl.DateTimeFormat().resolvedOptions().timeZone ||
            'America/La_Paz',
          currency: 'BOB',
        },
        'POST',
        d.key + '-site',
      );
      await checkpoint({ facility: site.id });
    }
    const f = base(org) + '/' + state.facility;
    if ((!state.id && !l) || (l && !l.spaces))
      await send(
        f + '/spaces',
        { prefix: 'A', from: 1, count: d.count, vehicleType },
        'POST',
        d.key + '-spaces',
      );
    if (
      !l?.tariff ||
      decimal(l.tariff.hourCents) !== d.hour ||
      decimal(l.tariff.dayCents) !== d.day
    )
      await send(
        f + '/tariffs',
        rate,
        'POST',
        d.key + '-rate-' + rate.hourCents + '-' + rate.dayCents,
      );
    const fields = { address, lat, lng, title, description, vehicleType };
    if (!state.id) {
      const created = await request(
        token,
        f + '/listings',
        c.createdOrganization,
        fields,
        'POST',
        d.key + '-listing',
      );
      await checkpoint({ id: created.id });
    }
    const url = f + '/listings/' + state.id;
    if (d.id) await send(url, fields, 'PATCH');
    await send(url + '/windows', { windows: d.windows }, 'PUT');
    const unchanged = l && l.photos.join(',') === d.photos.join(',');
    if (!unchanged) {
      const images = [];
      for (const photo of d.photos) {
        if (photo.length === 1) {
          const { mime, base64 } = await request(
            token,
            url + '/photos/' + photo,
            c.imageResponse,
          );
          images.push({ mime, base64 });
        } else images.push(await jpeg(photo));
      }
      for (const [i, img] of images.entries()) {
        report('Subiendo foto ' + (i + 1) + ' de ' + images.length);
        await send(url + '/photos/' + i, img, 'PUT');
      }
      for (const pos of l?.photos ?? [])
        if (pos >= images.length)
          await send(
            url + '/photos/' + pos,
            {},
            'DELETE',
            d.key + '-remove-' + pos,
          );
    }
    if (d.qr) await send(f + '/payment-qr', await jpeg(d.qr), 'PUT');
    if (!existing)
      try {
        await send(url, { status: 'published' }, 'PATCH');
      } catch (e) {
        if ((e as { code?: string }).code === 'listing_incomplete') {
          const rows = await request(
            token,
            '/organizations/' + org + '/listings',
            c.ownerListings,
          );
          const row = rows.find((v) => v.id === state.id);
          const target = !row?.spaces ? 2 : !row.windows.length ? 3 : 4;
          change({ step: target });
          throw Error('Falta completar: ' + sections[target] + '.');
        }
        throw e;
      }
    await writes.current;
    await store.deleteItemAsync(storage);
    finish(true);
  }
  if (done)
    return (
      <Page>
        <T size={30}>
          {existing
            ? 'Cambios guardados'
            : 'Tu espacio está publicado. Ya aparece en Buscar.'}
        </T>
        <Button
          label="Ver en el mapa"
          on={() =>
            Linking.openURL(
              'geo:' + d.lat + ',' + d.lng + '?q=' + d.lat + ',' + d.lng,
            )
          }
        />
        <Button primary label="Listo" on={close} />
      </Page>
    );
  function photoOptions(i: number) {
    const rest = d.photos.filter((_, j) => i !== j);
    Alert.alert('Foto ' + (i + 1), undefined, [
      { text: 'Quitar', onPress: () => change({ photos: rest }) },
      {
        text: 'Hacer portada',
        onPress: () => change({ photos: [d.photos[i], ...rest] }),
      },
      { text: 'Volver' },
    ]);
  }
  const first = d.windows[0] ?? { startsAt: '08:00', endsAt: '18:00' };
  return (
    <Page
      fixed={step === 0}
      footer={
        <View style={{ flex: 1, gap: 4 }}>
          {task.busy && <T>{progress || 'Guardando…'}</T>}
          <Button
            primary
            disabled={task.busy}
            label={
              step === 6
                ? existing
                  ? 'Guardar cambios'
                  : 'Publicar'
                : 'Seguir'
            }
            on={() =>
              task.run(async () => {
                if (step === 6) return save();
                if (step === 4 && !d.day && preview.startsWith('2 h'))
                  change({
                    day: decimal(
                      price(d.hour, d.day, d.vehicleType).tariff.dayCents,
                    ),
                  });
                if (invalid() === step)
                  throw Error('Falta completar: ' + sections[step] + '.');
                change({ step: review ? 6 : step + 1 });
              })
            }
          />
          <Button
            disabled={task.busy}
            label="Guardar y seguir después"
            on={() =>
              task.run(async () => {
                await storeDraft(d);
                close();
              })
            }
          />
        </View>
      }
    >
      {step < 6 && (
        <>
          <T>Paso {step + 1} de 6</T>
          <View style={{ height: 6, backgroundColor: t.border }}>
            <View
              style={{
                height: 6,
                width: (((step + 1) * 100) / 6 + '%') as `${number}%`,
                backgroundColor: t.primary,
              }}
            />
          </View>
        </>
      )}
      <T size={30}>
        {sections[step] ?? (existing ? d.title : 'Revisar y publicar')}
      </T>
      {task.feedback}
      {step === 0 && (
        <>
          <Field
            label="Dirección"
            value={d.address}
            set={(address) => change({ address })}
          />
          <Button
            label="Usar mi ubicación"
            disabled={task.busy}
            on={() =>
              task.run(async () => {
                const p = await locate();
                if (!p)
                  throw Error(
                    'Permite la ubicación de Parkos en los ajustes del teléfono.',
                  );
                map.current?.jumpTo({ center: [p.longitude, p.latitude] });
                change({ lat: p.latitude, lng: p.longitude });
              })
            }
          />
          <View style={{ flex: 1, justifyContent: 'center' }}>
            <ParkMap
              camera={map}
              style={StyleSheet.absoluteFill}
              center={{ latitude: d.lat, longitude: d.lng }}
              delta={0.007}
              moved={(p) => change({ lat: p.latitude, lng: p.longitude })}
            />
            <View
              pointerEvents="none"
              accessible={false}
              style={{
                alignSelf: 'center',
                width: 28,
                height: 28,
                borderRadius: 14,
                borderWidth: 4,
                borderColor: t.primary,
              }}
            />
          </View>
          <T>
            Los conductores solo ven la zona aproximada hasta que confirmas su
            reserva.
          </T>
        </>
      )}
      {(step === 1 || step === 6) && (
        <ScrollView horizontal contentContainerStyle={{ gap: 12 }}>
          {d.photos.map((v, i) => (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={'Opciones de foto ' + (i + 1)}
              key={v + i}
              onPress={() => photoOptions(i)}
              onLongPress={() => photoOptions(i)}
            >
              {v.length === 1 && l ? (
                <Photo path={path(org, l) + '/photos/' + v} />
              ) : (
                <Image
                  source={{ uri: v }}
                  style={{ width: 240, height: 180, borderRadius: 12 }}
                />
              )}
            </Pressable>
          ))}
        </ScrollView>
      )}
      {step === 1 && (
        <T>
          Muestra la entrada y el espacio. Evita que se lea el número de casa.
        </T>
      )}
      {step === 5 && (
        <>
          <T>
            Los conductores te pagan directo con este QR. Parkos no recibe ni
            guarda tu dinero.
          </T>
          {d.qr ? (
            <Image
              source={{ uri: d.qr }}
              style={{ height: 180 }}
              resizeMode="contain"
            />
          ) : (
            l?.hasPaymentQr && (
              <Photo path={base(org) + '/' + l.facilityId + '/payment-qr'} />
            )
          )}
          {!l?.hasPaymentQr && (
            <Button
              label="Cargar después"
              on={() => change({ qr: '', step: 6 })}
            />
          )}
        </>
      )}
      {(step === 5 || (step === 1 && d.photos.length < 6)) &&
        [true, false].map((camera) => (
          <Button
            key={String(camera)}
            disabled={task.busy}
            label={camera ? 'Tomar foto' : 'Elegir de la galería'}
            on={() =>
              task.run(async () => {
                const uri = await choose(camera);
                if (uri)
                  change(
                    step === 1 ? { photos: [...d.photos, uri] } : { qr: uri },
                  );
              })
            }
          />
        ))}
      {step === 2 && (
        <>
          <Field
            label="Título · Garaje en Sopocachi"
            value={d.title}
            set={(title) => change({ title })}
          />
          <View style={{ ...row, flexWrap: 'wrap' }}>
            {c.vehicleType.options.map((vehicleType) => (
              <Button
                key={vehicleType}
                disabled={!!d.facility}
                primary={vehicleType === d.vehicleType}
                label={vehicles[vehicleType]}
                on={() => change({ vehicleType })}
              />
            ))}
          </View>
          <View style={row}>
            <Button
              label="−"
              disabled={!!d.facility || d.count <= 1}
              on={() => change({ count: d.count - 1 })}
            />
            <T>{d.count} lugares</T>
            <Button
              label="+"
              disabled={!!d.facility || d.count >= 10}
              on={() => change({ count: d.count + 1 })}
            />
          </View>
          <Field
            label="Descripción opcional"
            value={d.description}
            set={(description) => change({ description })}
          />
        </>
      )}
      {step === 3 && (
        <>
          {templates.map((label, i) => (
            <Button
              key={label}
              label={label}
              primary={custom ? i === 3 : hours(d.windows) === label}
              on={() => {
                customize(i === 3);
                change({ windows: windows(i, i === 3 ? [1] : []) });
              }}
            />
          ))}
          {custom && (
            <>
              <View style={{ ...row, flexWrap: 'wrap' }}>
                {['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'].map(
                  (label, weekday) => {
                    const selected = d.windows.some(
                      (w) => w.weekday === weekday,
                    );
                    return (
                      <Button
                        key={weekday}
                        label={label}
                        primary={selected}
                        on={() =>
                          change({
                            windows: selected
                              ? d.windows.filter((w) => w.weekday !== weekday)
                              : [...d.windows, { ...first, weekday }],
                          })
                        }
                      />
                    );
                  },
                )}
              </View>
              <Button
                label={'Desde ' + first.startsAt}
                on={() => pick('startsAt')}
              />
              <Button
                label={'Hasta ' + first.endsAt}
                on={() => pick('endsAt')}
              />
              {selector && (
                <ScrollView horizontal>
                  {Array.from(
                    { length: 97 },
                    (_, n) =>
                      String(Math.floor(n / 4)).padStart(2, '0') +
                      ':' +
                      String((n % 4) * 15).padStart(2, '0'),
                  ).map((time) => (
                    <Button
                      key={time}
                      label={time}
                      on={() => {
                        change({
                          windows: d.windows.map((w) => ({
                            ...w,
                            [selector]: time,
                          })),
                        });
                        pick(undefined);
                      }}
                    />
                  ))}
                </ScrollView>
              )}
            </>
          )}
          <T>{hours(d.windows)}</T>
        </>
      )}
      {step === 4 && (
        <>
          <Field
            label="Precio por hora (Bs)"
            value={d.hour}
            set={(hour) => change({ hour })}
          />
          <Field
            label="Tope por día (Bs) · sugerido 8 × la hora"
            value={d.day}
            set={(day) => change({ day })}
          />
          <T size={20}>{preview}</T>
        </>
      )}
      {step === 6 && (
        <>
          {sections.map((label, i) => (
            <View
              key={label}
              style={{
                gap: 8,
                backgroundColor: t.surface,
                padding: 12,
                borderRadius: 12,
              }}
            >
              <T size={20}>{label}</T>
              <T>{summaries[i]}</T>
              <Button
                label={'Editar ' + label}
                on={() => {
                  returnToReview(true);
                  change({ step: i });
                }}
              />
            </View>
          ))}
          {l && existing && (
            <>
              <T>Pausar no cancela reservas confirmadas.</T>
              <Button
                label={
                  l.status === 'published'
                    ? 'Pausar publicación'
                    : 'Reanudar publicación'
                }
                on={() =>
                  task.run(async () => {
                    const paused = l.status === 'published';
                    await request(
                      token,
                      path(org, l),
                      z.unknown(),
                      { status: paused ? 'paused' : 'published' },
                      'PATCH',
                    );
                    await writes.current;
                    await store.deleteItemAsync(storage);
                    Alert.alert(
                      paused ? 'Publicación pausada' : 'Publicación activa',
                    );
                    close();
                  })
                }
              />
            </>
          )}
        </>
      )}
      {step > 0 && (
        <Button
          label="Volver"
          disabled={task.busy}
          on={() =>
            step === 6 ? close() : change({ step: review ? 6 : step - 1 })
          }
        />
      )}
    </Page>
  );
}
