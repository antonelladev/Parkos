import * as gps from 'expo-location';
export async function locate() {
  if (!(await gps.requestForegroundPermissionsAsync()).granted) return null;
  return (await gps.getCurrentPositionAsync({ accuracy: gps.Accuracy.High }))
    .coords;
}
