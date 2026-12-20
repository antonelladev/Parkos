import { useState, useEffect } from 'react';
import { Image, Modal } from 'react-native';
import * as picker from 'expo-image-picker';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { imageResponse } from '@parkos/contracts';
import { request } from './lib/client';
import { Button, T, Sheet, useSession, useTask, Page } from './ui';
export function QR({ path }: { path: string }) {
  const { token } = useSession(),
    task = useTask(),
    [uri, set] = useState(''),
    [large, zoom] = useState(false),
    [demo, mark] = useState(false);
  useEffect(() => {
    void task.run(async () => {
      const img = await request(token, path + 'payment-qr', imageResponse);
      set('data:' + img.mime + ';base64,' + img.base64);
      mark(img.demo);
    });
  }, [path, token]);
  const label = demo ? 'QR del dueño · DEMO, no pagar' : 'QR del dueño';
  return (
    <>
      {task.feedback}
      {!!uri && (
        <>
          <T>{label}</T>
          <Button label="Ampliar QR" on={() => zoom(true)}>
            <Image
              accessibilityLabel={label}
              resizeMode="contain"
              style={{ width: '100%', height: 260 }}
              source={{ uri }}
            />
          </Button>
          <Modal visible={large} onRequestClose={() => zoom(false)}>
            <Page>
              <T>{label}</T>
              <Image
                accessibilityLabel={label}
                source={{ uri }}
                style={{ width: '100%', aspectRatio: 1 }}
                resizeMode="contain"
              />
              <Button label="Cerrar" on={() => zoom(false)} />
            </Page>
          </Modal>
        </>
      )}
    </>
  );
}
export function Proof({
  close,
  send,
}: {
  close: () => void;
  send: (base64: string) => Promise<void>;
}) {
  const task = useTask(),
    [preview, set] = useState('');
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
    const img = await ctx.renderAsync();
    const { base64 } = await img.saveAsync({
      format: SaveFormat.JPEG,
      compress: 0.72,
      base64: true,
    });
    if (!base64 || base64.length > 2097152)
      throw Error('Elige una imagen más pequeña.');
    set(base64);
  }
  return (
    <Sheet
      close={() => {
        if (!task.busy) close();
      }}
    >
      <Button
        disabled={task.busy}
        label="Tomar foto"
        on={() => task.run(() => choose(true))}
      />
      <Button
        disabled={task.busy}
        label="Elegir de la galería"
        on={() => task.run(() => choose(false))}
      />
      {!!preview && (
        <>
          <Image
            accessibilityLabel="Vista previa del comprobante"
            resizeMode="contain"
            style={{ height: 240 }}
            source={{ uri: 'data:image/jpeg;base64,' + preview }}
          />
          <Button
            disabled={task.busy}
            primary
            label="Enviar comprobante"
            on={() => task.run(() => send(preview))}
          />
        </>
      )}
      {task.feedback}
    </Sheet>
  );
}
