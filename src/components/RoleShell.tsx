import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
    cardElevation,
    DarkPalette,
    LightPalette,
} from '../constants/enterpriseTheme';
import { signOutAndClear } from '../lib/auth';
import { usePartnerStore } from '../store/usePartnerStore';
import type { UserRole } from '../types/partner';

const ROLE_LABELS: Record<UserRole, string> = {
    admin: 'Admin',
    order_boy: 'Order Boy',
    delivery_boy: 'Delivery Boy',
};

interface RoleShellProps {
    title: string;
    subtitle: string;
    variant?: 'light' | 'dark';
}

export function RoleShell({ title, subtitle, variant = 'light' }: RoleShellProps) {
    const profile = usePartnerStore((state) => state.profile);
    const assignedRoutes = usePartnerStore((state) => state.assignedRoutes);
    const selectedRoute = usePartnerStore((state) => state.selectedRoute);
    const setSelectedRoute = usePartnerStore((state) => state.setSelectedRoute);
    const queueCount = usePartnerStore((state) => state.queue.length);

    const [signingOut, setSigningOut] = useState(false);
    const isDark = variant === 'dark';
    const c = isDark ? DarkPalette : LightPalette;

    const handleSignOut = () => {
        if (queueCount > 0) {
            Alert.alert(
                'Unsynced Offline Items',
                `You have ${queueCount} queued item(s) saved locally. Signing out keeps them safely on this device until you sync.`,
                [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Sign Out', style: 'destructive', onPress: confirmSignOut },
                ]
            );
            return;
        }
        confirmSignOut();
    };

    const confirmSignOut = async () => {
        setSigningOut(true);
        try {
            await signOutAndClear();
        } finally {
            setSigningOut(false);
        }
    };

    return (
        <SafeAreaView style={[styles.safeArea, { backgroundColor: c.bg }]}>
            <StatusBar style={isDark ? 'light' : 'dark'} />
            <ScrollView contentContainerStyle={styles.container}>
                <View style={styles.header}>
                    <View style={styles.headerInfo}>
                        <Text style={[styles.eyebrow, { color: c.primaryText }]}>
                            Your Partner
                        </Text>
                        <Text style={[styles.title, { color: c.text }]}>{title}</Text>
                        <Text style={[styles.subtitle, { color: c.textMuted }]}>{subtitle}</Text>
                    </View>

                    <Pressable
                        style={[
                            styles.logoutButton,
                            { backgroundColor: c.surface, borderColor: c.border },
                            signingOut && styles.buttonDisabled,
                        ]}
                        onPress={handleSignOut}
                        disabled={signingOut}
                    >
                        {signingOut ? (
                            <ActivityIndicator size="small" color={c.text} />
                        ) : (
                            <Text style={[styles.logoutText, { color: c.text }]}>Sign Out</Text>
                        )}
                    </Pressable>
                </View>

                <View
                    style={[
                        styles.card,
                        { backgroundColor: c.surface, borderColor: c.border },
                        !isDark && cardElevation,
                    ]}
                >
                    <Text style={[styles.sectionLabel, { color: c.textMuted }]}>
                        Signed In As
                    </Text>
                    <Text style={[styles.userName, { color: c.text }]}>
                        {profile?.full_name ?? 'User'}
                    </Text>
                    <View style={styles.badgeRow}>
                        <View
                            style={[
                                styles.badge,
                                {
                                    backgroundColor: c.primarySoft,
                                    borderColor: c.primaryBorder,
                                },
                            ]}
                        >
                            <Text style={[styles.badgeText, { color: c.primaryText }]}>
                                {profile ? ROLE_LABELS[profile.role] : 'Unknown'}
                            </Text>
                        </View>
                        {queueCount > 0 && (
                            <View
                                style={[
                                    styles.badge,
                                    {
                                        backgroundColor: c.warningSoft,
                                        borderColor: c.warningBorder,
                                    },
                                ]}
                            >
                                <Text style={[styles.badgeText, { color: c.warningText }]}>
                                    {queueCount} Offline Pending
                                </Text>
                            </View>
                        )}
                    </View>
                </View>

                <View
                    style={[
                        styles.card,
                        { backgroundColor: c.surface, borderColor: c.border },
                        !isDark && cardElevation,
                    ]}
                >
                    <Text style={[styles.sectionLabel, { color: c.textMuted }]}>
                        Assigned Routes ({assignedRoutes.length})
                    </Text>
                    {assignedRoutes.length === 0 ? (
                        <Text style={[styles.emptyText, { color: c.textMuted }]}>
                            No routes assigned yet. Create or assign routes to get started.
                        </Text>
                    ) : (
                        assignedRoutes.map((route) => {
                            const isSelected = selectedRoute?.id === route.id;
                            return (
                                <Pressable
                                    key={route.id}
                                    style={[
                                        styles.routeItem,
                                        {
                                            backgroundColor: isSelected
                                                ? c.primarySoft
                                                : c.bg,
                                            borderColor: isSelected
                                                ? c.primary
                                                : c.border,
                                        },
                                    ]}
                                    onPress={() => setSelectedRoute(route)}
                                >
                                    <View style={styles.routeTextWrap}>
                                        <Text style={[styles.routeCode, { color: c.text }]}>
                                            {route.route_code}
                                        </Text>
                                        <Text style={[styles.routeName, { color: c.textMuted }]}>
                                            {route.name}
                                        </Text>
                                    </View>
                                    <Text
                                        style={[
                                            styles.routeStatus,
                                            { color: isSelected ? c.primaryText : c.textMuted },
                                        ]}
                                    >
                                        {isSelected ? 'Active' : 'Select'}
                                    </Text>
                                </Pressable>
                            );
                        })
                    )}
                </View>
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: { flex: 1 },
    container: { padding: 20, gap: 16 },
    header: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: 12,
    },
    headerInfo: { flex: 1, gap: 2 },
    eyebrow: {
        fontSize: 11,
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: 0.7,
    },
    title: { fontSize: 24, fontWeight: '700', letterSpacing: -0.3 },
    subtitle: { fontSize: 13, marginTop: 2 },
    logoutButton: {
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 10,
        borderWidth: 1,
        minWidth: 84,
        alignItems: 'center',
    },
    buttonDisabled: { opacity: 0.7 },
    logoutText: { fontSize: 13, fontWeight: '600' },
    card: {
        borderRadius: 16,
        padding: 18,
        borderWidth: 1,
        gap: 10,
    },
    sectionLabel: {
        fontSize: 11,
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: 0.6,
    },
    userName: { fontSize: 20, fontWeight: '700' },
    badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    badge: {
        borderWidth: 1,
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
    },
    badgeText: { fontSize: 12, fontWeight: '600' },
    emptyText: { fontSize: 13, lineHeight: 20 },
    routeItem: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        borderRadius: 12,
        padding: 14,
        borderWidth: 1,
    },
    routeTextWrap: { flex: 1, gap: 2 },
    routeCode: { fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
    routeName: { fontSize: 13 },
    routeStatus: { fontSize: 12, fontWeight: '700' },
});
