import { useRouter } from 'expo-router';
import { useT } from '../i18n';
import { usePartnerStore } from '../store/usePartnerStore';
import { AppFooter, type FooterTabItem } from './AppFooter';

type AdminTab = 'dashboard' | 'inventory' | 'reports' | 'manage' | 'profile';

interface AdminTabBarProps {
    active: AdminTab;
}

export function AdminTabBar({ active }: AdminTabBarProps) {
    const router = useRouter();
    const t = useT();
    const queueCount = usePartnerStore((state) => state.queue.length);

    const items: FooterTabItem[] = [
        {
            key: 'dashboard',
            label: t('overview'),
            icon: 'grid-outline',
            activeIcon: 'grid',
            onPress: () => router.replace('/(admin)/dashboard'),
        },
        {
            key: 'inventory',
            label: t('stock'),
            icon: 'cube-outline',
            activeIcon: 'cube',
            onPress: () => router.replace('/(admin)/inventory'),
        },
        {
            key: 'reports',
            label: t('reports'),
            icon: 'bar-chart-outline',
            activeIcon: 'bar-chart',
            onPress: () => router.replace('/(admin)/reports'),
        },
        {
            key: 'manage',
            label: t('team'),
            icon: 'people-outline',
            activeIcon: 'people',
            onPress: () => router.replace('/(admin)/manage'),
        },
        {
            key: 'profile',
            label: t('profile'),
            icon: 'person-outline',
            activeIcon: 'person',
            badgeCount: queueCount,
            onPress: () => router.push('/profile'),
        },
    ];

    return <AppFooter items={items} activeKey={active} variant="dark" />;
}
