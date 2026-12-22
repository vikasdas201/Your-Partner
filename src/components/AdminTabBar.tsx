import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { DarkPalette } from '../constants/enterpriseTheme';

type AdminTab = 'dashboard' | 'inventory' | 'reports' | 'manage';

const TABS: { key: AdminTab; label: string; href: '/(admin)/dashboard' | '/(admin)/inventory' | '/(admin)/reports' | '/(admin)/manage' }[] = [
    { key: 'dashboard', label: 'Overview', href: '/(admin)/dashboard' },
    { key: 'inventory', label: 'Inventory', href: '/(admin)/inventory' },
    { key: 'reports', label: 'Reports', href: '/(admin)/reports' },
    { key: 'manage', label: 'Team', href: '/(admin)/manage' },
];

interface AdminTabBarProps {
    active: AdminTab;
}

export function AdminTabBar({ active }: AdminTabBarProps) {
    const router = useRouter();

    return (
        <View style={styles.tabBar}>
            {TABS.map((tab) => {
                const isActive = tab.key === active;
                return (
                    <Pressable
                        key={tab.key}
                        style={[styles.tabItem, isActive && styles.tabActive]}
                        onPress={() => {
                            if (!isActive) {
                                router.replace(tab.href);
                            }
                        }}
                    >
                        <Text style={[styles.tabText, isActive && styles.tabTextActive]}>
                            {tab.label}
                        </Text>
                    </Pressable>
                );
            })}
        </View>
    );
}

const styles = StyleSheet.create({
    tabBar: {
        flexDirection: 'row',
        backgroundColor: DarkPalette.surface,
        borderTopWidth: 1,
        borderTopColor: DarkPalette.border,
        paddingHorizontal: 12,
        paddingTop: 10,
        paddingBottom: 22,
        gap: 6,
    },
    tabItem: {
        flex: 1,
        alignItems: 'center',
        paddingVertical: 8,
        borderRadius: 10,
    },
    tabActive: {
        backgroundColor: DarkPalette.primarySoft,
    },
    tabText: {
        color: DarkPalette.textMuted,
        fontSize: 12,
        fontWeight: '600',
    },
    tabTextActive: {
        color: DarkPalette.primaryText,
        fontSize: 12,
        fontWeight: '700',
    },
});
