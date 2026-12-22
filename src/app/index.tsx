import { Redirect } from 'expo-router';
import { getHomeRouteForRole } from '../lib/auth';
import { usePartnerStore } from '../store/usePartnerStore';

export default function Index() {
    const profile = usePartnerStore((state) => state.profile);

    if (!profile) {
        return <Redirect href="/login" />;
    }

    return <Redirect href={getHomeRouteForRole(profile.role)} />;
}
