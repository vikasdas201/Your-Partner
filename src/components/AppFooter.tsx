import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import type { ComponentProps } from 'react';
import { Alert, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { DarkPalette, LightPalette } from '../constants/enterpriseTheme';
import { useT } from '../i18n';
import { usePartnerStore } from '../store/usePartnerStore';

type IoniconName = ComponentProps<typeof Ionicons>['name'];

export interface FooterTabItem {
    key: string;
    label: string;
    icon: IoniconName;
    activeIcon: IoniconName;
    badgeCount?: number;
    onPress: () => void;
}

interface AppFooterProps {
    items: FooterTabItem[];
    activeKey: string;
    variant?: 'light' | 'dark';
}

export function AppFooter({ items, activeKey, variant = 'light' }: AppFooterProps) {
    const insets = useSafeAreaInsets();
    const isDark = variant === 'dark';
    const c = isDark ? DarkPalette : LightPalette;
    const bottomPad = Math.max(insets.bottom, Platform.OS === 'ios' ? 14 : 10);

    return (
        <View
            style={[
                styles.container,
                {
                    backgroundColor: isDark ? '#0f172a' : '#ffffff',
                    borderTopColor: isDark ? 'rgba(148, 163, 184, 0.16)' : '#e2e8f0',
                    paddingBottom: bottomPad,
                },
            ]}
        >
            {items.map((item) => {
                const isActive = item.key === activeKey;
                const iconColor = isActive ? c.primary : c.textMuted;
                const labelColor = isActive ? c.primaryText : c.textMuted;

                return (
                    <Pressable
                        key={item.key}
                        onPress={() => {
                            if (!isActive) item.onPress();
                        }}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: isActive }}
                        style={({ pressed }) => [
                            styles.tab,
                            pressed && styles.tabPressed,
                        ]}
                    >
                        <View
                            style={[
                                styles.iconPill,
                                isActive && {
                                    backgroundColor: c.primarySoft,
                                },
                            ]}
                        >
                            <Ionicons
                                name={isActive ? item.activeIcon : item.icon}
                                size={20}
                                color={iconColor}
                            />
                            {Boolean(item.badgeCount && item.badgeCount > 0) && (
                                <View
                                    style={[
                                        styles.badge,
                                        {
                                            borderColor: isDark ? '#0f172a' : '#ffffff',
                                        },
                                    ]}
                                >
                                    <Text style={styles.badgeText}>
                                        {item.badgeCount! > 9 ? '9+' : item.badgeCount}
                                    </Text>
                                </View>
                            )}
                        </View>
                        <Text
                            numberOfLines={1}
                            style={[
                                styles.label,
                                {
                                    color: labelColor,
                                    fontWeight: isActive ? '700' : '500',
                                },
                            ]}
                        >
                            {item.label}
                        </Text>
                    </Pressable>
                );
            })}
        </View>
    );
}

export function OrderFooter({
    active,
}: {
    active: 'routes' | 'stores' | 'bills' | 'profile';
}) {
    const router = useRouter();
    const t = useT();
    const selectedRoute = usePartnerStore((state) => state.selectedRoute);
    const assignedRoutes = usePartnerStore((state) => state.assignedRoutes);
    const setSelectedRoute = usePartnerStore((state) => state.setSelectedRoute);
    const queueCount = usePartnerStore((state) => state.queue.length);

    const openStores = () => {
        if (selectedRoute) {
            router.replace('/(order)/stores');
        } else if (assignedRoutes.length > 0) {
            setSelectedRoute(assignedRoutes[0]);
            router.replace('/(order)/stores');
        } else {
            Alert.alert('No Route Assigned', 'Ask your admin to assign a route first.');
        }
    };

    const items: FooterTabItem[] = [
        {
            key: 'routes',
            label: t('routes'),
            icon: 'home-outline',
            activeIcon: 'home',
            onPress: () => router.replace('/(order)/routes'),
        },
        {
            key: 'stores',
            label: t('stores'),
            icon: 'storefront-outline',
            activeIcon: 'storefront',
            onPress: openStores,
        },
        {
            key: 'bills',
            label: t('bills'),
            icon: 'receipt-outline',
            activeIcon: 'receipt',
            badgeCount: queueCount,
            onPress: () => router.replace('/(order)/bills'),
        },
        {
            key: 'profile',
            label: t('profile'),
            icon: 'person-outline',
            activeIcon: 'person',
            onPress: () => router.push('/profile'),
        },
    ];

    return <AppFooter items={items} activeKey={active} variant="light" />;
}

export function DeliveryFooter({
    active,
    variant = 'light',
}: {
    active: 'dispatch' | 'settlement' | 'profile';
    variant?: 'light' | 'dark';
}) {
    const router = useRouter();
    const t = useT();
    const queueCount = usePartnerStore((state) => state.queue.length);

    const items: FooterTabItem[] = [
        {
            key: 'dispatch',
            label: t('dispatch'),
            icon: 'navigate-outline',
            activeIcon: 'navigate',
            onPress: () => router.replace('/(delivery)/dispatch'),
        },
        {
            key: 'settlement',
            label: t('settlement'),
            icon: 'wallet-outline',
            activeIcon: 'wallet',
            onPress: () => router.replace('/(delivery)/settlement'),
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

    return <AppFooter items={items} activeKey={active} variant={variant} />;
}

const styles = StyleSheet.create({
    container: {
        flexDirection: 'row',
        alignItems: 'center',
        borderTopWidth: 1,
        paddingTop: 8,
        paddingHorizontal: 8,
        ...Platform.select({
            ios: {
                shadowColor: '#0f172a',
                shadowOffset: { width: 0, height: -4 },
                shadowOpacity: 0.06,
                shadowRadius: 12,
            },
            android: {
                elevation: 10,
            },
            default: {},
        }),
    },
    tab: {
        flex: 1,
        alignItems: 'center',
        justifyContent: 'center',
        gap: 3,
        paddingVertical: 2,
    },
    tabPressed: {
        opacity: 0.7,
        transform: [{ scale: 0.96 }],
    },
    iconPill: {
        minWidth: 48,
        height: 30,
        borderRadius: 999,
        alignItems: 'center',
        justifyContent: 'center',
        position: 'relative',
    },
    label: {
        fontSize: 11,
        letterSpacing: 0.1,
    },
    badge: {
        position: 'absolute',
        top: -2,
        right: 4,
        minWidth: 16,
        height: 16,
        borderRadius: 999,
        backgroundColor: '#f59e0b',
        alignItems: 'center',
        justifyContent: 'center',
        paddingHorizontal: 4,
        borderWidth: 1.5,
    },
    badgeText: {
        color: '#0f172a',
        fontSize: 9,
        fontWeight: '800',
        fontVariant: ['tabular-nums'],
    },
});
