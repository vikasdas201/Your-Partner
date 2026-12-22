import { useRouter } from 'expo-router';
import { usePartnerStore } from '../store/usePartnerStore';
import { AppFooter, type FooterTabItem } from './AppFooter';

type AdminTab = 'dashboard' | 'inventory' | 'reports' | 'manage' | 'profile';

interface AdminTabBarProps {
    active: AdminTab;
}

export function AdminTabBar({ active }: AdminTabBarProps) {
    const router = useRouter();
    const queueCount = usePartnerStore((state) => state.queue.length);

    const items: FooterTabItem[] = [
        {
            key: 'dashboard',
            label: 'Overview',
            icon: 'grid-outline',
            activeIcon: 'grid',
            onPress: () => router.replace('/(admin)/dashboard'),
        },
        {
            key: 'inventory',
            label: 'Stock',
            icon: 'cube-outline',
            activeIcon: 'cube',
            onPress: () => router.replace('/(admin)/inventory'),
        },
        {
            key: 'reports',
            label: 'Reports',
            icon: 'bar-chart-outline',
            activeIcon: 'bar-chart',
            onPress: () => router.replace('/(admin)/reports'),
        },
        {
            key: 'manage',
            label: 'Team',
            icon: 'people-outline',
            activeIcon: 'people',
            onPress: () => router.replace('/(admin)/manage'),
        },
        {
            key: 'profile',
            label: 'Profile',
            icon: 'person-outline',
            activeIcon: 'person',
            badgeCount: queueCount,
            onPress: () => router.push('/profile'),
        },
    ];

    return <AppFooter items={items} activeKey={active} variant="dark" />;
}
