import * as gps from 'expo-location';
const [latitude = 0, longitude = 0] = (
  process.env.EXPO_PUBLIC_DEFAULT_CENTER || '-17.7833,-63.1821'
)
  .split(',')
  .map(Number);
/** Santa Cruz de la Sierra: donde abre el mapa si no hay ubicación del teléfono. */
export const home = { latitude, longitude };
export async function locate() {
  if (!(await gps.requestForegroundPermissionsAsync()).granted) return null;
  return (await gps.getCurrentPositionAsync({ accuracy: gps.Accuracy.High }))
    .coords;
}
