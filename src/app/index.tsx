import { Redirect } from 'expo-router';
import { usePartnerStore } from '../store/usePartnerStore';

export default function Index() {
  const profile = usePartnerStore((state) => state.profile);

  if (!profile) {
    return <Redirect href="/login" />;
  }

  if (profile.role === 'admin') {
    return <Redirect href="/(admin)/dashboard" />;
  }

  if (profile.role === 'order_boy') {
    return <Redirect href="/(order)/routes" />;
  }

  return <Redirect href="/(delivery)/dispatch" />;
}