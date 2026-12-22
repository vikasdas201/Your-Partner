import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Pressable,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { signOutAndClear } from '../../lib/auth';
import { fetchRoutes } from '../../lib/partnerApi';
import { usePartnerStore } from '../../store/usePartnerStore';
import type { Route } from '../../types/partner';

export default function OrderBoyRoutesScreen() {
    const router = useRouter();
    const profile = usePartnerStore((state) => state.profile);
    const assignedRoutes = usePartnerStore((state) => state.assignedRoutes);
    const selectedRoute = usePartnerStore((state) => state.selectedRoute);
    const setAssignedRoutes = usePartnerStore((state) => state.setAssignedRoutes);
    const setSelectedRoute = usePartnerStore((state) => state.setSelectedRoute);
    const queue = usePartnerStore((state) => state.queue);
    const isSyncing = usePartnerStore((state) => state.isSyncing);
    const lastSyncError = usePartnerStore((state) => state.lastSyncError);
    const flushQueue = usePartnerStore((state) => state.flushQueue);

    const [refreshing, setRefreshing] = useState(false);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [signingOut, setSigningOut] = useState(false);

    const loadRoutes = useCallback(async () => {
        setRefreshing(true);
        setLoadError(null);
        try {
            const data = await fetchRoutes();
            setAssignedRoutes(data);
        } catch (err) {
            setLoadError(
                err instanceof Error ? err.message : 'Unable to refresh routes.'
            );
        } finally {
            setRefreshing(false);
        }
    }, [setAssignedRoutes]);

    useEffect(() => {
        let active = true;
        fetchRoutes()
            .then((data) => {
                if (!active) return;
                setAssignedRoutes(data);
                setLoadError(null);
            })
            .catch((err) => {
                if (!active) return;
                setLoadError(
                    err instanceof Error ? err.message : 'Unable to refresh routes.'
                );
            });
        return () => {
            active = false;
        };
    }, [setAssignedRoutes]);

    const handleOpenRoute = (route: Route) => {
        setSelectedRoute(route);
        router.push('/(order)/stores');
    };

    const handleSyncAll = async () => {
        await flushQueue();
        const remaining = usePartnerStore.getState().queue.length;
        const syncErr = usePartnerStore.getState().lastSyncError;
        if (remaining === 0) {
            Alert.alert('Sync Complete', 'All offline items have been uploaded.');
        } else {
            Alert.alert(
                'Sync Incomplete',
                syncErr ?? `${remaining} item(s) still pending upload.`
            );
        }
    };

    const handleSignOut = () => {
        const doSignOut = async () => {
            setSigningOut(true);
            try {
                await signOutAndClear();
            } finally {
                setSigningOut(false);
            }
        };

        if (queue.length > 0) {
            Alert.alert(
                'Unsynced Offline Items',
                `${queue.length} item(s) are saved locally. Signing out keeps them safely on this device.`,
                [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Sign Out', style: 'destructive', onPress: doSignOut },
                ]
            );
            return;
        }
        doSignOut();
    };

    return (
        <SafeAreaView style={styles.safeArea}>
            <ScrollView
                contentContainerStyle={styles.container}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={loadRoutes}
                        tintColor="#22c55e"
                    />
                }
            >
                <View style={styles.header}>
                    <View style={styles.headerInfo}>
                        <Text style={styles.title}>Order Boy</Text>
                        <Text style={styles.subtitle}>
                            {profile?.full_name ?? 'Sales Staff'} · Select a route to start
                        </Text>
                    </View>
                    <Pressable
                        style={[styles.logoutButton, signingOut && styles.disabled]}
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

                {queue.length > 0 && (
                    <View style={styles.syncBanner}>
                        <View style={styles.syncInfo}>
                            <Text style={styles.syncTitle}>
                                {queue.length} Offline Item{queue.length === 1 ? '' : 's'} Pending
                            </Text>
                            <Text style={styles.syncSubtitle}>
                                {lastSyncError ?? 'Tap Upload All when internet is available.'}
                            </Text>
                        </View>
                        <Pressable
                            style={[styles.syncButton, isSyncing && styles.disabled]}
                            onPress={handleSyncAll}
                            disabled={isSyncing}
                        >
                            {isSyncing ? (
                                <ActivityIndicator size="small" color="#0f172a" />
                            ) : (
                                <Text style={styles.syncButtonText}>Upload All</Text>
                            )}
                        </Pressable>
                    </View>
                )}

                {loadError && (
                    <View style={styles.errorBox}>
                        <Text style={styles.errorText}>Offline / cached view: {loadError}</Text>
                    </View>
                )}

                <View style={styles.sectionHeader}>
                    <Text style={styles.sectionLabel}>
                        Assigned Routes ({assignedRoutes.length})
                    </Text>
                    {selectedRoute && (
                        <Pressable onPress={() => router.push('/(order)/bills')}>
                            <Text style={styles.linkText}>Recent Bills →</Text>
                        </Pressable>
                    )}
                </View>

                {assignedRoutes.length === 0 ? (
                    <View style={styles.emptyCard}>
                        <Text style={styles.emptyTitle}>No Routes Assigned</Text>
                        <Text style={styles.emptyText}>
                            Ask your admin to assign a route to your profile, then pull down to
                            refresh.
                        </Text>
                    </View>
                ) : (
                    assignedRoutes.map((route) => {
                        const isActive = selectedRoute?.id === route.id;
                        return (
                            <Pressable
                                key={route.id}
                                style={[styles.routeCard, isActive && styles.routeCardActive]}
                                onPress={() => handleOpenRoute(route)}
                            >
                                <View style={styles.routeBody}>
                                    <View style={styles.routeCodeRow}>
                                        <Text style={styles.routeCode}>{route.route_code}</Text>
                                        {isActive && (
                                            <View style={styles.activeBadge}>
                                                <Text style={styles.activeBadgeText}>Active</Text>
                                            </View>
                                        )}
                                    </View>
                                    <Text style={styles.routeName}>{route.name}</Text>
                                </View>
                                <Text style={styles.chevron}>Open →</Text>
                            </Pressable>
                        );
                    })
                )}
            </ScrollView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: '#0f172a' },
    container: { padding: 20, gap: 14, paddingBottom: 36 },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 12,
    },
    headerInfo: { flex: 1 },
    title: { fontSize: 26, fontWeight: '700', color: '#f8fafc' },
    subtitle: { fontSize: 13, color: '#94a3b8', marginTop: 2 },
    logoutButton: {
        backgroundColor: '#334155',
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderRadius: 10,
        minWidth: 82,
        alignItems: 'center',
    },
    logoutText: { color: '#f8fafc', fontSize: 13, fontWeight: '600' },
    disabled: { opacity: 0.65 },
    syncBanner: {
        backgroundColor: 'rgba(245, 158, 11, 0.14)',
        borderWidth: 1,
        borderColor: '#f59e0b',
        borderRadius: 14,
        padding: 14,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 12,
    },
    syncInfo: { flex: 1, gap: 2 },
    syncTitle: { color: '#fbbf24', fontSize: 14, fontWeight: '700' },
    syncSubtitle: { color: '#fde68a', fontSize: 12 },
    syncButton: {
        backgroundColor: '#f59e0b',
        borderRadius: 10,
        paddingHorizontal: 14,
        paddingVertical: 10,
        minWidth: 92,
        alignItems: 'center',
    },
    syncButtonText: { color: '#0f172a', fontSize: 13, fontWeight: '700' },
    errorBox: {
        backgroundColor: 'rgba(239, 68, 68, 0.14)',
        borderColor: '#ef4444',
        borderWidth: 1,
        borderRadius: 10,
        padding: 12,
    },
    errorText: { color: '#fca5a5', fontSize: 12 },
    sectionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: 4,
    },
    sectionLabel: {
        fontSize: 12,
        fontWeight: '700',
        color: '#94a3b8',
        textTransform: 'uppercase',
        letterSpacing: 0.5,
    },
    linkText: { color: '#4ade80', fontSize: 13, fontWeight: '600' },
    emptyCard: {
        backgroundColor: '#1e293b',
        borderRadius: 14,
        padding: 20,
        borderWidth: 1,
        borderColor: '#334155',
        gap: 6,
    },
    emptyTitle: { color: '#f8fafc', fontSize: 16, fontWeight: '700' },
    emptyText: { color: '#94a3b8', fontSize: 13, lineHeight: 19 },
    routeCard: {
        backgroundColor: '#1e293b',
        borderRadius: 14,
        padding: 18,
        borderWidth: 1,
        borderColor: '#334155',
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 12,
    },
    routeCardActive: {
        borderColor: '#22c55e',
        backgroundColor: 'rgba(34, 197, 94, 0.08)',
    },
    routeBody: { flex: 1, gap: 4 },
    routeCodeRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    routeCode: { color: '#f8fafc', fontSize: 16, fontWeight: '700' },
    routeName: { color: '#94a3b8', fontSize: 14 },
    activeBadge: {
        backgroundColor: 'rgba(34, 197, 94, 0.2)',
        borderRadius: 999,
        paddingHorizontal: 8,
        paddingVertical: 2,
    },
    activeBadgeText: { color: '#4ade80', fontSize: 11, fontWeight: '700' },
    chevron: { color: '#4ade80', fontSize: 13, fontWeight: '700' },
});
