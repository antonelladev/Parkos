import { router } from 'expo-router';
import { Image, View } from 'react-native';
import icon from '../assets/icon.png';
import { Button, Page, T, useColors } from '../src/ui';

export default function Welcome() {
  const t = useColors();
  return (
    <Page>
      <View style={{ gap: 16, paddingTop: 96, paddingBottom: 32 }}>
        <Image
          source={icon}
          accessibilityIgnoresInvertColors
          accessible={false}
          style={{ width: 72, height: 72, borderRadius: 16 }}
        />
        <T size={40}>Parkos</T>
        <T size={18} color={t['text-muted']}>
          Encuentra dónde estacionar o alquila tu espacio.
        </T>
      </View>
      <Button
        primary
        label="Crear cuenta"
        on={() => router.push('/registro')}
      />
      <Button label="Ya tengo cuenta" on={() => router.push('/login')} />
    </Page>
  );
}
