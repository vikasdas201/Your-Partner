import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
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
import { cardElevation, LightPalette } from '../../constants/enterpriseTheme';
import { signOutAndClear } from '../../lib/auth';
import { fetchRoutes } from '../../lib/partnerApi';
import { usePartnerStore } from '../../store/usePartnerStore';
import type { Route } from '../../types/partner';

function getInitials(name?: string | null): string {
    if (!name) return 'OB';
    const parts = name.trim().split(/\s+/).slice(0, 2);
    return parts.map((p) => p[0]?.toUpperCase() ?? '').join('') || 'OB';
}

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

    const todayLabel = new Date().toLocaleDateString('en-IN', {
        weekday: 'long',
        day: 'numeric',
        month: 'short',
    });

    return (
        <SafeAreaView style={styles.safeArea} edges={['top']}>
            <StatusBar style="dark" />
            <ScrollView
                contentContainerStyle={styles.container}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={loadRoutes}
                        tintColor={LightPalette.primary}
                    />
                }
            >
                <View style={styles.header}>
                    <View style={styles.headerInfo}>
                        <Text style={styles.dateText}>{todayLabel}</Text>
                        <Text style={styles.title}>{profile?.full_name ?? 'Order Boy'}</Text>
                    </View>
                    <Pressable
                        style={[styles.avatarButton, signingOut && styles.disabled]}
                        onPress={handleSignOut}
                        disabled={signingOut}
                    >
                        {signingOut ? (
                            <ActivityIndicator size="small" color="#ffffff" />
                        ) : (
                            <Text style={styles.avatarText}>
                                {getInitials(profile?.full_name)}
                            </Text>
                        )}
                    </Pressable>
                </View>

                <View style={styles.roleStrip}>
                    <View style={styles.rolePill}>
                        <Text style={styles.rolePillText}>Order Boy</Text>
                    </View>
                    <Pressable onPress={handleSignOut} disabled={signingOut}>
                        <Text style={styles.signOutLink}>Sign Out</Text>
                    </Pressable>
                </View>

                {queue.length > 0 ? (
                    <View style={styles.syncBanner}>
                        <View style={styles.syncDot} />
                        <View style={styles.syncInfo}>
                            <Text style={styles.syncTitle}>
                                {queue.length} offline item{queue.length === 1 ? '' : 's'} queued
                            </Text>
                            <Text style={styles.syncSubtitle} numberOfLines={1}>
                                {lastSyncError ?? 'Ready to upload to server'}
                            </Text>
                        </View>
                        <Pressable
                            style={[styles.syncButton, isSyncing && styles.disabled]}
                            onPress={handleSyncAll}
                            disabled={isSyncing}
                        >
                            {isSyncing ? (
                                <ActivityIndicator size="small" color="#ffffff" />
                            ) : (
                                <Text style={styles.syncButtonText}>Sync</Text>
                            )}
                        </Pressable>
                    </View>
                ) : (
                    <View style={styles.syncedBar}>
                        <View style={styles.syncedDot} />
                        <Text style={styles.syncedText}>All records synced with server</Text>
                        <Text style={styles.syncedCount}>0 pending</Text>
                    </View>
                )}

                <View style={styles.kpiCard}>
                    <View style={styles.kpiCell}>
                        <Text style={styles.kpiValue}>{assignedRoutes.length}</Text>
                        <Text style={styles.kpiLabel}>Routes</Text>
                    </View>
                    <View style={[styles.kpiCell, styles.kpiDivider]}>
                        <Text style={[styles.kpiValue, styles.kpiValueAccent]}>
                            {selectedRoute ? selectedRoute.route_code : '—'}
                        </Text>
                        <Text style={styles.kpiLabel}>Active</Text>
                    </View>
                    <View style={styles.kpiCell}>
                        <Text
                            style={[
                                styles.kpiValue,
                                queue.length > 0 && styles.kpiValueWarn,
                            ]}
                        >
                            {queue.length}
                        </Text>
                        <Text style={styles.kpiLabel}>Queued</Text>
                    </View>
                </View>

                {loadError && (
                    <View style={styles.errorBox}>
                        <Text style={styles.errorText}>Offline / cached view: {loadError}</Text>
                    </View>
                )}

                <View style={styles.sectionHeader}>
                    <Text style={styles.sectionLabel}>Assigned Routes</Text>
                    {selectedRoute && (
                        <Pressable onPress={() => router.push('/(order)/bills')}>
                            <Text style={styles.linkText}>View Bills</Text>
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
                                <View style={styles.routeTopRow}>
                                    <View style={styles.routeBadges}>
                                        <View style={styles.codeBadge}>
                                            <Text style={styles.codeBadgeText}>
                                                {route.route_code}
                                            </Text>
                                        </View>
                                        {isActive && (
                                            <Text style={styles.activeLabel}>Active</Text>
                                        )}
                                    </View>
                                    <Text style={styles.chevron}>›</Text>
                                </View>
                                <Text style={styles.routeName}>{route.name}</Text>
                                <View style={styles.progressTrack}>
                                    <View
                                        style={[
                                            styles.progressFill,
                                            { width: isActive ? '100%' : '28%' },
                                        ]}
                                    />
                                </View>
                                <Text style={styles.routeHint}>
                                    Tap to open stores, GPS onboarding &amp; billing
                                </Text>
                            </Pressable>
                        );
                    })
                )}
            </ScrollView>

            <View style={styles.tabBar}>
                <Pressable style={[styles.tabItem, styles.tabItemActive]}>
                    <Text style={styles.tabTextActive}>Routes</Text>
                </Pressable>
                <Pressable
                    style={styles.tabItem}
                    onPress={() => {
                        if (selectedRoute) {
                            router.push('/(order)/stores');
                        } else if (assignedRoutes.length > 0) {
                            handleOpenRoute(assignedRoutes[0]);
                        } else {
                            Alert.alert('No Route', 'No routes are assigned yet.');
                        }
                    }}
                >
                    <Text style={styles.tabText}>Stores</Text>
                </Pressable>
                <Pressable
                    style={styles.tabItem}
                    onPress={() => router.push('/(order)/bills')}
                >
                    <Text style={styles.tabText}>Bills</Text>
                </Pressable>
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: LightPalette.bg },
    container: { padding: 20, gap: 14, paddingBottom: 28 },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 12,
    },
    headerInfo: { flex: 1 },
    dateText: { fontSize: 12, color: LightPalette.textMuted, fontWeight: '500' },
    title: {
        fontSize: 22,
        fontWeight: '700',
        color: LightPalette.text,
        letterSpacing: -0.3,
        marginTop: 2,
    },
    avatarButton: {
        width: 40,
        height: 40,
        borderRadius: 999,
        backgroundColor: LightPalette.ink,
        justifyContent: 'center',
        alignItems: 'center',
    },
    avatarText: { color: '#ffffff', fontSize: 13, fontWeight: '700' },
    roleStrip: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: -6,
    },
    rolePill: {
        backgroundColor: LightPalette.primarySoft,
        borderWidth: 1,
        borderColor: LightPalette.primaryBorder,
        paddingHorizontal: 10,
        paddingVertical: 3,
        borderRadius: 999,
    },
    rolePillText: {
        color: LightPalette.primaryText,
        fontSize: 11,
        fontWeight: '700',
    },
    signOutLink: {
        fontSize: 12,
        fontWeight: '600',
        color: LightPalette.textMuted,
    },
    disabled: { opacity: 0.6 },
    syncBanner: {
        backgroundColor: LightPalette.warningSoft,
        borderWidth: 1,
        borderColor: LightPalette.warningBorder,
        borderRadius: 14,
        paddingHorizontal: 12,
        paddingVertical: 10,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 10,
    },
    syncDot: {
        width: 8,
        height: 8,
        borderRadius: 999,
        backgroundColor: LightPalette.warning,
    },
    syncInfo: { flex: 1, gap: 1 },
    syncTitle: { color: '#78350f', fontSize: 13, fontWeight: '700' },
    syncSubtitle: { color: LightPalette.warningText, fontSize: 11 },
    syncButton: {
        backgroundColor: LightPalette.ink,
        borderRadius: 9,
        paddingHorizontal: 14,
        paddingVertical: 8,
        minWidth: 64,
        alignItems: 'center',
    },
    syncButtonText: { color: '#ffffff', fontSize: 12, fontWeight: '700' },
    syncedBar: {
        backgroundColor: LightPalette.primarySoft,
        borderWidth: 1,
        borderColor: LightPalette.primaryBorder,
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 9,
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    syncedDot: {
        width: 7,
        height: 7,
        borderRadius: 999,
        backgroundColor: LightPalette.primary,
    },
    syncedText: {
        flex: 1,
        fontSize: 12,
        fontWeight: '600',
        color: LightPalette.primaryText,
    },
    syncedCount: {
        fontSize: 11,
        fontWeight: '600',
        color: LightPalette.primaryText,
        fontVariant: ['tabular-nums'],
    },
    kpiCard: {
        flexDirection: 'row',
        backgroundColor: LightPalette.surface,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: LightPalette.border,
        ...cardElevation,
    },
    kpiCell: {
        flex: 1,
        paddingVertical: 14,
        alignItems: 'center',
        gap: 2,
    },
    kpiDivider: {
        borderLeftWidth: 1,
        borderRightWidth: 1,
        borderColor: LightPalette.border,
    },
    kpiValue: {
        fontSize: 16,
        fontWeight: '700',
        color: LightPalette.text,
        fontVariant: ['tabular-nums'],
    },
    kpiValueAccent: { color: LightPalette.primaryText },
    kpiValueWarn: { color: LightPalette.warningText },
    kpiLabel: { fontSize: 11, color: LightPalette.textMuted, fontWeight: '500' },
    errorBox: {
        backgroundColor: LightPalette.dangerSoft,
        borderColor: LightPalette.dangerBorder,
        borderWidth: 1,
        borderRadius: 12,
        padding: 12,
    },
    errorText: { color: LightPalette.dangerText, fontSize: 12 },
    sectionHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginTop: 4,
    },
    sectionLabel: {
        fontSize: 11,
        fontWeight: '700',
        color: LightPalette.textMuted,
        textTransform: 'uppercase',
        letterSpacing: 0.7,
    },
    linkText: { color: LightPalette.primaryText, fontSize: 12, fontWeight: '700' },
    emptyCard: {
        backgroundColor: LightPalette.surface,
        borderRadius: 16,
        padding: 20,
        borderWidth: 1,
        borderColor: LightPalette.border,
        gap: 6,
        ...cardElevation,
    },
    emptyTitle: { color: LightPalette.text, fontSize: 15, fontWeight: '700' },
    emptyText: { color: LightPalette.textMuted, fontSize: 13, lineHeight: 19 },
    routeCard: {
        backgroundColor: LightPalette.surface,
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: LightPalette.border,
        gap: 8,
        ...cardElevation,
    },
    routeCardActive: {
        borderColor: LightPalette.primary,
    },
    routeTopRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    routeBadges: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    codeBadge: {
        backgroundColor: LightPalette.surfaceMuted,
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 6,
    },
    codeBadgeText: {
        color: LightPalette.text,
        fontSize: 11,
        fontWeight: '700',
        fontVariant: ['tabular-nums'],
    },
    activeLabel: {
        color: LightPalette.primaryText,
        fontSize: 11,
        fontWeight: '700',
    },
    chevron: { color: LightPalette.textFaint, fontSize: 22, lineHeight: 22 },
    routeName: { color: LightPalette.text, fontSize: 15, fontWeight: '700' },
    progressTrack: {
        height: 5,
        borderRadius: 999,
        backgroundColor: LightPalette.surfaceMuted,
        overflow: 'hidden',
    },
    progressFill: {
        height: '100%',
        borderRadius: 999,
        backgroundColor: LightPalette.primary,
    },
    routeHint: { fontSize: 12, color: LightPalette.textMuted },
    tabBar: {
        flexDirection: 'row',
        backgroundColor: LightPalette.surface,
        borderTopWidth: 1,
        borderTopColor: LightPalette.border,
        paddingHorizontal: 16,
        paddingTop: 10,
        paddingBottom: 22,
        gap: 8,
    },
    tabItem: {
        flex: 1,
        alignItems: 'center',
        paddingVertical: 8,
        borderRadius: 10,
    },
    tabItemActive: {
        backgroundColor: LightPalette.primarySoft,
    },
    tabText: {
        fontSize: 12,
        fontWeight: '600',
        color: LightPalette.textMuted,
    },
    tabTextActive: {
        fontSize: 12,
        fontWeight: '700',
        color: LightPalette.primaryText,
    },
});
