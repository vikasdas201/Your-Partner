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
}

export function RoleShell({ title, subtitle }: RoleShellProps) {
    const profile = usePartnerStore((state) => state.profile);
    const assignedRoutes = usePartnerStore((state) => state.assignedRoutes);
    const selectedRoute = usePartnerStore((state) => state.selectedRoute);
    const setSelectedRoute = usePartnerStore((state) => state.setSelectedRoute);
    const queueCount = usePartnerStore((state) => state.queue.length);

    const [signingOut, setSigningOut] = useState(false);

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
        <SafeAreaView style={styles.safeArea}>
            <ScrollView contentContainerStyle={styles.container}>
                <View style={styles.header}>
                    <View style={styles.headerInfo}>
                        <Text style={styles.title}>{title}</Text>
                        <Text style={styles.subtitle}>{subtitle}</Text>
                    </View>

                    <Pressable
                        style={[styles.logoutButton, signingOut && styles.buttonDisabled]}
                        onPress={handleSignOut}
                        disabled={signingOut}
                    >
                        {signingOut ? (
                            <ActivityIndicator size="small" color="#f8fafc" />
                        ) : (
                            <Text style={styles.logoutText}>Sign Out</Text>
                        )}
                    </Pressable>
                </View>

                <View style={styles.card}>
                    <Text style={styles.sectionLabel}>Signed In As</Text>
                    <Text style={styles.userName}>{profile?.full_name ?? 'User'}</Text>
                    <View style={styles.badgeRow}>
                        <View style={styles.roleBadge}>
                            <Text style={styles.roleBadgeText}>
                                {profile ? ROLE_LABELS[profile.role] : 'Unknown'}
                            </Text>
                        </View>
                        {queueCount > 0 && (
                            <View style={styles.queueBadge}>
                                <Text style={styles.queueBadgeText}>
                                    {queueCount} Offline Pending
                                </Text>
                            </View>
                        )}
                    </View>
                </View>

                <View style={styles.card}>
                    <Text style={styles.sectionLabel}>Assigned Routes ({assignedRoutes.length})</Text>
                    {assignedRoutes.length === 0 ? (
                        <Text style={styles.emptyText}>
                            No routes assigned yet. Ask the admin to assign a route to your profile.
                        </Text>
                    ) : (
                        assignedRoutes.map((route) => {
                            const isSelected = selectedRoute?.id === route.id;
                            return (
                                <Pressable
                                    key={route.id}
                                    style={[styles.routeItem, isSelected && styles.routeItemSelected]}
                                    onPress={() => setSelectedRoute(route)}
                                >
                                    <View style={styles.routeTextWrap}>
                                        <Text style={styles.routeCode}>{route.route_code}</Text>
                                        <Text style={styles.routeName}>{route.name}</Text>
                                    </View>
                                    <Text
                                        style={[
                                            styles.routeStatus,
                                            isSelected && styles.routeStatusSelected,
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
    safeArea: {
        flex: 1,
        backgroundColor: '#0f172a',
    },
    container: {
        padding: 20,
        gap: 16,
    },
    header: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: 12,
    },
    headerInfo: {
        flex: 1,
    },
    title: {
        fontSize: 24,
        fontWeight: '700',
        color: '#f8fafc',
    },
    subtitle: {
        fontSize: 13,
        color: '#94a3b8',
        marginTop: 4,
    },
    logoutButton: {
        backgroundColor: '#334155',
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 10,
        minWidth: 84,
        alignItems: 'center',
    },
    buttonDisabled: {
        opacity: 0.7,
    },
    logoutText: {
        color: '#f8fafc',
        fontSize: 13,
        fontWeight: '600',
    },
    card: {
        backgroundColor: '#1e293b',
        borderRadius: 14,
        padding: 18,
        borderWidth: 1,
        borderColor: '#334155',
        gap: 10,
    },
    sectionLabel: {
        fontSize: 12,
        fontWeight: '600',
        color: '#94a3b8',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    userName: {
        fontSize: 20,
        fontWeight: '700',
        color: '#f8fafc',
    },
    badgeRow: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 8,
    },
    roleBadge: {
        backgroundColor: 'rgba(34, 197, 94, 0.16)',
        borderWidth: 1,
        borderColor: '#22c55e',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
    },
    roleBadgeText: {
        color: '#4ade80',
        fontSize: 12,
        fontWeight: '600',
    },
    queueBadge: {
        backgroundColor: 'rgba(245, 158, 11, 0.16)',
        borderWidth: 1,
        borderColor: '#f59e0b',
        paddingHorizontal: 10,
        paddingVertical: 4,
        borderRadius: 999,
    },
    queueBadgeText: {
        color: '#fbbf24',
        fontSize: 12,
        fontWeight: '600',
    },
    emptyText: {
        color: '#94a3b8',
        fontSize: 14,
        lineHeight: 20,
    },
    routeItem: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: '#0f172a',
        borderRadius: 10,
        padding: 14,
        borderWidth: 1,
        borderColor: '#334155',
    },
    routeItemSelected: {
        borderColor: '#22c55e',
        backgroundColor: 'rgba(34, 197, 94, 0.08)',
    },
    routeTextWrap: {
        flex: 1,
        gap: 2,
    },
    routeCode: {
        color: '#f8fafc',
        fontSize: 14,
        fontWeight: '700',
    },
    routeName: {
        color: '#94a3b8',
        fontSize: 13,
    },
    routeStatus: {
        color: '#94a3b8',
        fontSize: 12,
        fontWeight: '600',
    },
    routeStatusSelected: {
        color: '#4ade80',
    },
});
