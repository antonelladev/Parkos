import { useCallback, useState, useEffect, useRef } from 'react';
import {
  Alert,
  View,
  Image,
  Modal,
  Linking,
  RefreshControl,
  AppState,
  Text,
  type GestureResponderEvent,
} from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import * as c from '@parkos/contracts';
import { z } from 'zod';
import { useMode } from '../../src/Mode';
import { Button, T, Page, useColors, useSession, useTask } from '../../src/ui';
import { request, money, localTime } from '../../src/lib/client';
import { inbox, type Visit } from '../../src/lib/owner';
import { schedule, status, steps } from '../../src/lib/pass';
import { vehicles } from '../../src/search';

function distance(e: GestureResponderEvent) {
  const [a, b] = e.nativeEvent.touches;
  return a && b ? Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY) : 0;
}
function Zoom({ uri }: { uri: string }) {
  const [scale, set] = useState(1),
    start = useRef(0);
  return (
    <View
      style={{ flex: 1, overflow: 'hidden' }}
      onStartShouldSetResponder={() => true}
      onResponderMove={(e) => {
        const d = distance(e);
        if (!d) return;
        if (!start.current) start.current = d / scale;
        set(Math.max(1, Math.min(5, d / start.current)));
      }}
      onResponderRelease={() => {
        start.current = 0;
      }}
    >
      <Image
        accessibilityLabel="Comprobante"
        source={{ uri }}
        style={{ flex: 1, transform: [{ scale }] }}
        resizeMode="contain"
      />
    </View>
  );
}
export default function Requests() {
  const { org } = useMode();
  return <Inbox key={org} org={org} />;
}
function Inbox({ org }: { org: string }) {
  const { badge } = useMode(),
    { token } = useSession(),
    task = useTask(),
    t = useColors(),
    base = '/organizations/' + org,
    [rows, set] = useState<Visit[]>([]),
    [published, mark] = useState(false),
    [now, tick] = useState(Date.now),
    [past, expand] = useState(false),
    [detail, open] = useState(''),
    [proof, show] = useState<{
      uri: string;
      v: Visit;
      p: Visit['payments'][number];
    }>(),
    generation = useRef(0);
  async function load() {
    if (!org) return;
    const id = ++generation.current;
    const all: Visit[] = [];
    let path = base + '/bookings?limit=50';
    while (path) {
      const page = await request(token, path, c.ownerPage);
      all.push(...page.items);
      path = page.nextBefore
        ? base +
          '/bookings?limit=50&before=' +
          encodeURIComponent(page.nextBefore)
        : '';
    }
    const spaces = await request(token, base + '/listings', c.ownerListings);
    if (id === generation.current) {
      mark(spaces.some((s) => s.status === 'published'));
      set(all);
    }
  }
  useFocusEffect(
    useCallback(() => {
      const refresh = () => {
        if (AppState.currentState !== 'background') void task.run(load);
      };
      refresh();
      const sub = AppState.addEventListener('change', refresh);
      const timer = setInterval(refresh, 30000),
        clock = setInterval(() => tick(Date.now()), 1000);
      return () => {
        generation.current++;
        sub.remove();
        clearInterval(timer);
        clearInterval(clock);
      };
    }, [org, token]),
  );
  const g = inbox(rows, now),
    count = g.active.length + g.proofs.length;
  useEffect(() => badge(count), [count, badge]);
  function decide(v: Visit, accept: boolean, p?: Visit['payments'][number]) {
    const name = v.driver.displayName;
    const run = () =>
      task.run(async () => {
        try {
          await request(
            token,
            base +
              '/bookings/' +
              v.id +
              (p ? '/payments/' + p.kind : '') +
              '/' +
              (accept ? (p ? 'accept' : 'confirm') : 'reject'),
            z.unknown(),
            {},
          );
          Alert.alert(
            p
              ? accept
                ? 'Pago aceptado'
                : 'Pago rechazado'
              : accept
                ? 'Reserva confirmada. ' + name + ' ya ve la dirección y tu QR.'
                : 'Solicitud rechazada',
          );
          show(undefined);
          open('');
        } catch (e) {
          if (
            ['booking_state', 'payment_state'].includes(
              (e as { code: string }).code,
            )
          )
            show(undefined);
          throw e;
        } finally {
          await load();
        }
      });
    if (accept) void run();
    else
      Alert.alert(
        p
          ? name + ' tendrá que subir otro comprobante.'
          : '¿Rechazar la solicitud de ' + name + '? No se puede deshacer.',
        undefined,
        [
          { text: 'Volver' },
          {
            text: p ? 'Rechazar pago' : 'Rechazar',
            style: 'destructive',
            onPress: run,
          },
        ],
      );
  }
  function card(v: Visit, p?: Visit['payments'][number]) {
    const current = v.checkedOutAt
      ? 4
      : v.checkedInAt
        ? 3
        : v.payments.some((p) => p.status === 'accepted')
          ? 2
          : v.status === 'confirmed'
            ? 1
            : 0;
    const {
        displayName: name,
        completedVisits: n,
        vehiclePlate,
        phone,
      } = v.driver,
      seconds = Math.ceil((+v.expiresAt - now) / 1000),
      expanded = detail === v.id && !p;
    return (
      <View
        key={v.id + (p?.kind ?? '')}
        style={{
          padding: 16,
          borderRadius: 16,
          gap: 8,
          backgroundColor: t.surface,
          borderColor: t.border,
          borderWidth: 1,
        }}
      >
        <T size={20}>
          {name} ·{' '}
          {n ? (n === 1 ? '1 visita' : n + ' visitas') : 'Primera visita'}
          {v.demo ? ' · DEMO' : ''}
        </T>
        <T>
          {vehiclePlate ?? 'Sin placa'} · {vehicles[v.vehicleType]}
        </T>
        <T>{v.title}</T>
        <T mono>{schedule(v)}</T>
        <T mono>{money(p?.amountCents ?? v.quote.amountCents)}</T>
        {p ? (
          <>
            <T>
              Comprobante enviado {p.submittedAt && localTime(p.submittedAt)}
            </T>
            <Button
              label="Ver comprobante"
              on={() =>
                task.run(async () => {
                  const img = await request(
                    token,
                    base +
                      '/bookings/' +
                      v.id +
                      '/payments/' +
                      p.kind +
                      '/proof',
                    c.imageResponse,
                  );
                  show({
                    v,
                    p,
                    uri: 'data:' + img.mime + ';base64,' + img.base64,
                  });
                })
              }
            />
          </>
        ) : (
          <>
            {g.active.includes(v) && (
              <>
                <Text
                  style={{ color: t.warning, fontSize: 16, fontFamily: 'Mono' }}
                  accessibilityLabel={
                    'vence en ' + Math.ceil(seconds / 60) + ' minutos'
                  }
                >
                  vence en {Math.floor(seconds / 60)}:
                  {String(seconds % 60).padStart(2, '0')}
                </Text>
                <Button
                  primary
                  label="Confirmar"
                  disabled={task.busy}
                  on={() => decide(v, true)}
                />
                <Button
                  label="Rechazar"
                  disabled={task.busy}
                  on={() => decide(v, false)}
                />
              </>
            )}
            <Button
              label={
                expanded ? 'Cerrar detalle' : status(v, now) + ' · Ver detalle'
              }
              on={() => open(expanded ? '' : v.id)}
            />
            {v.payments.map((payment) => (
              <T key={payment.kind}>
                {payment.kind === 'booking' ? 'Reserva' : 'Exceso'} ·{' '}
                {
                  {
                    submitted: 'Por revisar',
                    rejected: 'Pago rechazado',
                    accepted: 'Pago aceptado',
                    pending: 'Pendiente',
                  }[payment.status]
                }
              </T>
            ))}
            {expanded && (
              <>
                {phone && (
                  <>
                    <T>{phone}</T>
                    <Button
                      label="Llamar"
                      on={() => Linking.openURL('tel:' + phone)}
                    />
                    <Button
                      label="WhatsApp"
                      on={() =>
                        Linking.openURL(
                          'https://wa.me/' + phone.replace('+', ''),
                        )
                      }
                    />
                  </>
                )}
                {steps.map((s, i) => (
                  <T
                    key={s}
                    color={i <= current ? t['accent-text'] : t['text-muted']}
                  >
                    {i <= current ? '● ' : '○ '}
                    {s}
                  </T>
                ))}
                <T size={20}>{status(v, now)}</T>
                {v.checkedInAt && (
                  <T>
                    {name} marcó la entrada a las{' '}
                    {localTime(v.checkedInAt).slice(11)}.
                  </T>
                )}
                {v.payments.map((pay) =>
                  pay.status === 'submitted' ? (
                    <Button
                      key={pay.kind}
                      label="Ver comprobante"
                      on={() =>
                        task.run(async () => {
                          const img = await request(
                            token,
                            base +
                              '/bookings/' +
                              v.id +
                              '/payments/' +
                              pay.kind +
                              '/proof',
                            c.imageResponse,
                          );
                          show({
                            v,
                            p: pay,
                            uri: 'data:' + img.mime + ';base64,' + img.base64,
                          });
                        })
                      }
                    />
                  ) : (
                    pay.status !== 'accepted' && (
                      <T key={pay.kind}>
                        {pay.kind === 'overtime' && v.checkedOutAt
                          ? name +
                            ' se pasó ' +
                            Math.ceil((+v.checkedOutAt - +v.to) / 60000) +
                            ' min. Exceso: ' +
                            money(pay.amountCents) +
                            '. Esperando su comprobante.'
                          : 'Esperando el comprobante de ' + name + '.'}
                      </T>
                    )
                  ),
                )}
              </>
            )}
          </>
        )}
      </View>
    );
  }
  return (
    <Page
      refresh={
        <RefreshControl
          refreshing={task.busy}
          onRefresh={() => task.run(load)}
        />
      }
    >
      <T size={30}>Solicitudes</T>
      <T size={14}>Se actualiza sola mientras la tienes abierta.</T>
      {task.feedback}
      {!published && !task.busy && (
        <>
          <T>Publica tu espacio para empezar a recibir solicitudes.</T>
          <Button
            primary
            label="Publicar mi espacio"
            on={() => router.navigate('/spaces')}
          />
        </>
      )}
      {!rows.length && published && (
        <T>
          No hay solicitudes por ahora. Te las mostramos aquí apenas lleguen.
        </T>
      )}
      {!!rows.length && (
        <>
          <T size={20}>Necesitan tu respuesta ({g.active.length})</T>
          {g.active.map((v) => card(v))}
          <T size={20}>Pagos por revisar ({g.proofs.length})</T>
          {g.proofs.map(({ v, p }) => card(v, p))}
          <T size={20}>Próximas ({g.upcoming.length})</T>
          {g.upcoming.map((v) => card(v))}
          <Button
            label={'Anteriores (' + g.past.length + ')'}
            on={() => expand(!past)}
          />
          {past && g.past.map((v) => card(v))}
        </>
      )}
      {proof && (
        <Modal onRequestClose={() => show(undefined)}>
          <View
            style={{
              flex: 1,
              backgroundColor: '#07090C',
              padding: 20,
              gap: 8,
              paddingVertical: 44,
            }}
          >
            <Button label="Volver" on={() => show(undefined)} />
            <Zoom uri={proof.uri} />
            <T size={30} color="white">
              Debe pagar {money(proof.p.amountCents)}
            </T>
            <T color="white">
              {proof.p.kind === 'booking' ? 'Reserva' : 'Exceso'}
              {proof.v.demo ? ' · DEMO' : ''}
            </T>
            <T color="white">
              Revisa en tu app del banco que el dinero llegó antes de aceptar.
            </T>
            {task.feedback}
            <Button
              primary
              success
              disabled={task.busy}
              label="Aceptar pago"
              on={() => decide(proof.v, true, proof.p)}
            />
            <Button
              disabled={task.busy}
              label="Rechazar pago"
              on={() => decide(proof.v, false, proof.p)}
            >
              <T color={t.danger}>Rechazar pago</T>
            </Button>
          </View>
        </Modal>
      )}
    </Page>
  );
}
