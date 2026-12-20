import { useEffect, useState, useRef } from 'react';
import { Animated, Linking, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { bookingDetail, driverResult } from '@parkos/contracts';
import {
  Page,
  T,
  Button,
  useTask,
  useSession,
  useColors,
  row,
  useMotion,
} from '../src/ui';
import { QR, Proof } from '../src/Proof';
import { theme } from '../src/theme';
import { money, request, translate } from '../src/lib/client';
import {
  entryReason,
  progress,
  schedule,
  status,
  steps,
  type Detail,
} from '../src/lib/pass';
import { locate } from '../src/location';
function Ticket({ d, now }: { d: Detail; now: number }) {
  const t = useColors(),
    { step, message } = progress(d, now),
    motion = useMotion(),
    offset = useRef(new Animated.Value(0)).current,
    previous = useRef(step);
  useEffect(() => {
    if (motion && previous.current !== step) {
      offset.setValue((previous.current - step) * 40);
      Animated.timing(offset, {
        toValue: 0,
        duration: 200,
        useNativeDriver: true,
      }).start();
    }
    previous.current = step;
  }, [motion, step, offset]);
  const seconds = Math.ceil((+d.expiresAt - now) / 1000);
  const waiting = message === 'Esperando al dueño';
  return (
    <View
      style={{
        backgroundColor: t.surface,
        borderColor: t.border,
        borderWidth: 1,
        borderRadius: 16,
        padding: 16,
        gap: 12,
      }}
    >
      <T size={20}>
        {d.title}
        {d.demo ? ' · DEMO' : ''}
      </T>
      <T mono>{schedule(d)}</T>
      <T size={30} mono>
        {money(d.finalCents ?? d.quote.amountCents)}
      </T>
      <View
        style={{
          marginVertical: 12,
          borderWidth: 1,
          borderStyle: 'dashed',
          borderColor: t['border-strong'],
        }}
      >
        {[true, false].map((left) => (
          <View
            key={String(left)}
            style={{
              position: 'absolute',
              top: -12,
              ...(left ? { left: -30 } : { right: -30 }),
              backgroundColor: t.bg,
              width: 24,
              height: 24,
              borderRadius: 12,
            }}
          />
        ))}
      </View>
      {steps.map((name, i) => (
        <View key={name} style={{ ...row, minHeight: 32 }}>
          <Animated.View
            style={{ transform: [{ translateY: i === step ? offset : 0 }] }}
          >
            <T
              color={
                i < step
                  ? t.success
                  : i === step
                    ? t['accent-text']
                    : t['text-muted']
              }
            >
              {i < step ? '✓' : i === step ? '●' : '○'}
            </T>
          </Animated.View>
          <T>{name}</T>
          {step === i && (
            <View
              style={{
                flex: 1,
                minWidth: 120,
                padding: 4,
                borderRadius: 8,
                backgroundColor:
                  waiting || message.includes('revisión')
                    ? theme.fixed.reserved
                    : undefined,
              }}
            >
              <T
                color={
                  waiting || message.includes('revisión')
                    ? theme.fixed.ink
                    : message.includes('reconoció') ||
                        ['Vencida', 'Cancelada', 'Rechazada'].includes(message)
                      ? t.danger
                      : t.success
                }
              >
                {message}
                {waiting
                  ? ' ' +
                    Math.floor(seconds / 60) +
                    ':' +
                    String(seconds % 60).padStart(2, '0')
                  : ''}
              </T>
            </View>
          )}
        </View>
      ))}
    </View>
  );
}
export default function Pass() {
  const { id, sent } = useLocalSearchParams<{ id: string; sent?: string }>(),
    { token } = useSession(),
    path = 'bookings/' + id + '/',
    task = useTask();
  const [revision, advance] = useState(0);
  const [d, set] = useState<Detail>(),
    [now, tick] = useState(Date.now),
    [proof, show] = useState(false),
    [notice, say] = useState(
      sent ? 'Reserva enviada. El dueño tiene 15 minutos para confirmar.' : '',
    );
  async function load() {
    try {
      set(await request(token, 'bookings/' + id, bookingDetail));
    } catch (e) {
      set(undefined);
      throw e;
    }
    tick(Date.now());
  }
  useEffect(() => {
    void task.run(load);
    const timer = setInterval(() => tick(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [id, token, revision]);
  if (!d)
    return (
      <Page>
        <Button label="Volver" on={() => router.back()} />
        {task.feedback}
      </Page>
    );
  const { action, message } = progress(d, now),
    payment = d.checkedOutAt
      ? d.overtime
      : d.payments.find((p) => p.kind === 'booking'),
    reason = action.startsWith('Llegué') ? entryReason(d, now) : '';
  async function change(
    url: string,
    confirmation: string,
    body: unknown = {},
    method = 'POST',
  ) {
    await request(
      token,
      path + url,
      driverResult,
      body,
      method,
      undefined,
      d?.from,
    );
    say(confirmation);
    show(false);
    advance((v) => v + 1);
  }
  async function act() {
    if (action.startsWith('Salir')) await change('check-out', 'Salida marcada');
    else {
      const pos = await locate().catch(() => null);
      if (!pos || pos.accuracy == null) throw Error(translate('low_accuracy'));
      await change('check-in', 'Entrada marcada', {
        lat: pos.latitude,
        lng: pos.longitude,
        accuracyM: pos.accuracy,
      });
    }
  }
  function refresh() {
    say('');
    void task.run(load);
  }

  return (
    <Page>
      <Button label="Volver" on={() => router.back()} />
      {!!notice && <T>{notice}</T>}
      <Ticket d={d} now={now} />
      {d.address && (
        <>
          <T>{d.address}</T>
          <Button
            label="Abrir en Maps"
            on={() =>
              task.run(async () => {
                await Linking.openURL(
                  'https://www.google.com/maps/search/?api=1&query=' +
                    d.lat +
                    ',' +
                    d.lng,
                );
              })
            }
          />
        </>
      )}
      {d.overtime && d.checkedOutAt && (
        <T mono>
          Te pasaste {Math.ceil((+d.checkedOutAt - +d.to) / 60000)} min. Exceso:{' '}
          {money(d.overtime.amountCents)}
        </T>
      )}
      {message === 'Total final' && (
        <T mono>Total final · {money(d.finalCents!)}</T>
      )}
      {payment?.status === 'submitted' && (
        <T>El dueño está revisando tu comprobante.</T>
      )}
      {action.startsWith('Subir') && <QR path={path} />}
      {!!reason && <T>{reason}</T>}
      {task.feedback}
      {!!action && (
        <Button
          primary
          disabled={!!reason || task.busy}
          label={action}
          on={() => (action.startsWith('Subir') ? show(true) : task.run(act))}
        />
      )}
      {['Solicitada', 'Confirmada'].includes(status(d, now)) &&
        now < +d.from && (
          <Button
            disabled={task.busy}
            label="Cancelar reserva"
            on={() => task.run(() => change('cancel', 'Reserva cancelada'))}
          />
        )}
      <Button label="Actualizar" disabled={task.busy} on={refresh} />
      {proof && payment && (
        <Proof
          close={() => show(false)}
          send={(base64) =>
            change(
              'payments/' + payment.kind + '/proof',
              'Comprobante enviado',
              { mime: 'image/jpeg', base64 },
              'PUT',
            )
          }
        />
      )}
    </Page>
  );
}
