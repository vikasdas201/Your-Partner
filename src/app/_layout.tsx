import { Stack } from 'expo-router';

export default function RootLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" />
      <Stack.Screen name="login" />
      <Stack.Screen name="(admin)/dashboard" />
      <Stack.Screen name="(order)/routes" />
      <Stack.Screen name="(delivery)/dispatch" />
    </Stack>
  );
}