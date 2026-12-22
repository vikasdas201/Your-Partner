import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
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
import {
    fetchBillsByRoute,
    fetchRoutes,
    formatCurrency,
} from '../../lib/partnerApi';
import { usePartnerStore } from '../../store/usePartnerStore';
import type { BillSummary, Route } from '../../types/partner';

type DispatchFilter = 'all' | 'open' | 'settled';

function getInitials(name?: string | null): string {
    if (!name) return 'DB';
    const parts = name.trim().split(/\s+/).slice(0, 2);
    return parts.map((p) => p[0]?.toUpperCase() ?? '').join('') || 'DB';
}

export default function DeliveryBoyDispatchScreen() {
    const router = useRouter();
    const profile = usePartnerStore((state) => state.profile);
    const assignedRoutes = usePartnerStore((state) => state.assignedRoutes);
    const selectedRoute = usePartnerStore((state) => state.selectedRoute);
    const setAssignedRoutes = usePartnerStore((state) => state.setAssignedRoutes);
    const setSelectedRoute = usePartnerStore((state) => state.setSelectedRoute);

    const [bills, setBills] = useState<BillSummary[]>([]);
    const [filter, setFilter] = useState<DispatchFilter>('open');
    const [loading, setLoading] = useState(Boolean(selectedRoute));
    const [error, setError] = useState<string | null>(null);
    const [signingOut, setSigningOut] = useState(false);

    const refreshData = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const routes = await fetchRoutes();
            setAssignedRoutes(routes);
            const activeRoute =
                routes.find((r) => r.id === usePartnerStore.getState().selectedRoute?.id) ??
                routes[0] ??
                null;
            if (activeRoute) {
                setSelectedRoute(activeRoute);
                const list = await fetchBillsByRoute(activeRoute.id);
                setBills(list);
            } else {
                setBills([]);
            }
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to load dispatch bills.');
        } finally {
            setLoading(false);
        }
    }, [setAssignedRoutes, setSelectedRoute]);

    useEffect(() => {
        let active = true;
        fetchRoutes()
            .then((routes) => {
                if (!active) return;
                setAssignedRoutes(routes);
                const activeRoute =
                    routes.find((r) => r.id === selectedRoute?.id) ?? routes[0] ?? null;
                if (!activeRoute) {
                    setBills([]);
                    return;
                }
                if (activeRoute.id !== selectedRoute?.id) {
                    setSelectedRoute(activeRoute);
                }
                return fetchBillsByRoute(activeRoute.id).then((list) => {
                    if (!active) return;
                    setBills(list);
                    setError(null);
                });
            })
            .catch((err) => {
                if (!active) return;
                setError(err instanceof Error ? err.message : 'Unable to load dispatch bills.');
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, [selectedRoute?.id, setAssignedRoutes, setSelectedRoute]);

    const handleSelectRoute = (route: Route) => {
        setSelectedRoute(route);
        setLoading(true);
        setError(null);
        fetchBillsByRoute(route.id)
            .then((list) => setBills(list))
            .catch((err) =>
                setError(err instanceof Error ? err.message : 'Unable to load route bills.')
            )
            .finally(() => setLoading(false));
    };

    const handleSignOut = async () => {
        setSigningOut(true);
        try {
            await signOutAndClear();
        } catch (err) {
            Alert.alert('Sign Out Failed', err instanceof Error ? err.message : 'Try again.');
        } finally {
            setSigningOut(false);
        }
    };

    const stats = useMemo(() => {
        let delivered = 0;
        let open = 0;
        let dueTotal = 0;
        for (const b of bills) {
            if (b.status === 'cancelled') continue;
            const remaining = Math.max(Number(b.grand_total) - Number(b.paid_amount), 0);
            if (b.status === 'delivered' && remaining === 0) {
                delivered += 1;
            } else {
                open += 1;
                dueTotal += remaining;
            }
        }
        return { delivered, open, dueTotal };
    }, [bills]);

    const filteredBills = useMemo(() => {
        return bills.filter((b) => {
            if (filter === 'all') return true;
            const remaining = Math.max(Number(b.grand_total) - Number(b.paid_amount), 0);
            const isSettled = remaining === 0 && b.status !== 'cancelled';
            return filter === 'open' ? !isSettled && b.status !== 'cancelled' : isSettled;
        });
    }, [bills, filter]);

    return (
        <SafeAreaView style={styles.safeArea} edges={['top']}>
            <StatusBar style="dark" />
            <View style={styles.header}>
                <View style={styles.headerInfo}>
                    <Text style={styles.eyebrow}>Delivery Dispatch</Text>
                    <Text style={styles.title}>{profile?.full_name ?? 'Delivery Boy'}</Text>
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

            {assignedRoutes.length > 0 && (
                <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    contentContainerStyle={styles.routeChips}
                    style={styles.routeChipsWrap}
                >
                    {assignedRoutes.map((route) => {
                        const active = selectedRoute?.id === route.id;
                        return (
                            <Pressable
                                key={route.id}
                                style={[styles.routeChip, active && styles.routeChipActive]}
                                onPress={() => handleSelectRoute(route)}
                            >
                                <Text
                                    style={[
                                        styles.routeChipText,
                                        active && styles.routeChipTextActive,
                                    ]}
                                >
                                    {route.route_code} · {route.name}
                                </Text>
                            </Pressable>
                        );
                    })}
                </ScrollView>
            )}

            <View style={styles.kpiCard}>
                <View style={styles.kpiCell}>
                    <Text style={styles.kpiValue}>{stats.open}</Text>
                    <Text style={styles.kpiLabel}>Open Stops</Text>
                </View>
                <View style={[styles.kpiCell, styles.kpiDivider]}>
                    <Text style={[styles.kpiValue, styles.kpiValueOk]}>{stats.delivered}</Text>
                    <Text style={styles.kpiLabel}>Completed</Text>
                </View>
                <View style={styles.kpiCell}>
                    <Text style={[styles.kpiValue, styles.kpiValueWarn]}>
                        {formatCurrency(stats.dueTotal)}
                    </Text>
                    <Text style={styles.kpiLabel}>To Collect</Text>
                </View>
            </View>

            <View style={styles.segmentWrap}>
                {(['open', 'settled', 'all'] as DispatchFilter[]).map((key) => {
                    const active = filter === key;
                    return (
                        <Pressable
                            key={key}
                            style={[styles.segmentBtn, active && styles.segmentBtnActive]}
                            onPress={() => setFilter(key)}
                        >
                            <Text style={[styles.segmentText, active && styles.segmentTextActive]}>
                                {key === 'open' ? 'Open Stops' : key === 'settled' ? 'Settled' : 'All'}
                            </Text>
                        </Pressable>
                    );
                })}
            </View>

            {error && (
                <View style={styles.errorBox}>
                    <Text style={styles.errorText}>{error}</Text>
                </View>
            )}

            <FlatList
                data={filteredBills}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.listContent}
                refreshControl={
                    <RefreshControl
                        refreshing={loading}
                        onRefresh={refreshData}
                        tintColor={LightPalette.primary}
                    />
                }
                ListEmptyComponent={
                    loading ? (
                        <ActivityIndicator
                            color={LightPalette.primary}
                            style={{ marginTop: 40 }}
                        />
                    ) : (
                        <View style={styles.emptyCard}>
                            <Text style={styles.emptyTitle}>
                                {assignedRoutes.length === 0
                                    ? 'No Route Assigned'
                                    : 'No Matching Bills'}
                            </Text>
                            <Text style={styles.emptyText}>
                                {assignedRoutes.length === 0
                                    ? 'Ask your admin to assign a delivery route to your profile.'
                                    : 'Pull down to refresh bills synced from the server.'}
                            </Text>
                        </View>
                    )
                }
                renderItem={({ item, index }) => {
                    const remaining = Math.max(
                        Number(item.grand_total) - Number(item.paid_amount),
                        0
                    );
                    const isPaid = remaining === 0;
                    return (
                        <Pressable
                            style={styles.stopCard}
                            onPress={() =>
                                router.push({
                                    pathname: '/(delivery)/stop',
                                    params: { billId: item.id },
                                })
                            }
                        >
                            <View style={styles.stopHeader}>
                                <View style={styles.stopIndexRow}>
                                    <View style={styles.stopIndexBadge}>
                                        <Text style={styles.stopIndexText}>{index + 1}</Text>
                                    </View>
                                    <View style={styles.stopTitleWrap}>
                                        <Text style={styles.storeName} numberOfLines={1}>
                                            {item.store_name}
                                        </Text>
                                        <Text style={styles.billMeta}>
                                            {item.bill_number} · {item.status.toUpperCase()}
                                        </Text>
                                    </View>
                                </View>
                                <View
                                    style={[
                                        styles.statusBadge,
                                        isPaid ? styles.statusPaid : styles.statusPending,
                                    ]}
                                >
                                    <Text
                                        style={[
                                            styles.statusText,
                                            isPaid
                                                ? styles.statusTextPaid
                                                : styles.statusTextPending,
                                        ]}
                                    >
                                        {isPaid ? 'Paid' : 'Pending'}
                                    </Text>
                                </View>
                            </View>

                            <View style={styles.amountsStrip}>
                                <View>
                                    <Text style={styles.amtLabel}>Remaining Due</Text>
                                    <Text
                                        style={[
                                            styles.amtValue,
                                            isPaid ? styles.amtOk : styles.amtWarn,
                                        ]}
                                    >
                                        {formatCurrency(remaining)}
                                    </Text>
                                </View>
                                <View style={styles.amtRight}>
                                    <Text style={styles.amtLabel}>Invoice Total</Text>
                                    <Text style={styles.amtTotal}>
                                        {formatCurrency(item.grand_total)}
                                    </Text>
                                </View>
                            </View>

                            <View style={styles.openRow}>
                                <Text style={styles.openText}>
                                    Open stop · Map, PDF &amp; Payment →
                                </Text>
                            </View>
                        </Pressable>
                    );
                }}
            />

            <View style={styles.tabBar}>
                <Pressable style={[styles.tabItem, styles.tabItemActive]}>
                    <Text style={styles.tabTextActive}>Dispatch</Text>
                </Pressable>
                <Pressable
                    style={styles.tabItem}
                    onPress={() => router.push('/(delivery)/settlement')}
                >
                    <Text style={styles.tabText}>Settlement</Text>
                </Pressable>
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: LightPalette.bg },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingTop: 10,
        paddingBottom: 10,
        gap: 12,
    },
    headerInfo: { flex: 1 },
    eyebrow: {
        fontSize: 11,
        fontWeight: '700',
        color: LightPalette.primaryText,
        textTransform: 'uppercase',
        letterSpacing: 0.7,
    },
    title: { fontSize: 22, fontWeight: '700', color: LightPalette.text, marginTop: 1 },
    avatarButton: {
        width: 40,
        height: 40,
        borderRadius: 999,
        backgroundColor: LightPalette.ink,
        justifyContent: 'center',
        alignItems: 'center',
    },
    avatarText: { color: '#ffffff', fontSize: 13, fontWeight: '700' },
    disabled: { opacity: 0.6 },
    routeChipsWrap: { flexGrow: 0 },
    routeChips: { paddingHorizontal: 16, paddingBottom: 10, gap: 8 },
    routeChip: {
        backgroundColor: LightPalette.surface,
        borderWidth: 1,
        borderColor: LightPalette.border,
        borderRadius: 999,
        paddingHorizontal: 12,
        paddingVertical: 7,
    },
    routeChipActive: {
        backgroundColor: LightPalette.ink,
        borderColor: LightPalette.ink,
    },
    routeChipText: { color: LightPalette.textSecondary, fontSize: 12, fontWeight: '600' },
    routeChipTextActive: { color: '#ffffff' },
    kpiCard: {
        flexDirection: 'row',
        marginHorizontal: 16,
        marginBottom: 12,
        backgroundColor: LightPalette.surface,
        borderRadius: 16,
        borderWidth: 1,
        borderColor: LightPalette.border,
        ...cardElevation,
    },
    kpiCell: { flex: 1, paddingVertical: 12, alignItems: 'center', gap: 2 },
    kpiDivider: {
        borderLeftWidth: 1,
        borderRightWidth: 1,
        borderColor: LightPalette.border,
    },
    kpiValue: {
        fontSize: 15,
        fontWeight: '700',
        color: LightPalette.text,
        fontVariant: ['tabular-nums'],
    },
    kpiValueOk: { color: LightPalette.primaryText },
    kpiValueWarn: { color: LightPalette.warningText },
    kpiLabel: { fontSize: 11, color: LightPalette.textMuted, fontWeight: '500' },
    segmentWrap: {
        flexDirection: 'row',
        marginHorizontal: 16,
        marginBottom: 12,
        backgroundColor: '#e2e8f0',
        borderRadius: 12,
        padding: 3,
    },
    segmentBtn: { flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: 'center' },
    segmentBtnActive: { backgroundColor: LightPalette.surface, ...cardElevation },
    segmentText: { color: LightPalette.textSecondary, fontSize: 12, fontWeight: '600' },
    segmentTextActive: { color: LightPalette.text, fontWeight: '700' },
    errorBox: {
        marginHorizontal: 16,
        marginBottom: 10,
        backgroundColor: LightPalette.dangerSoft,
        borderColor: LightPalette.dangerBorder,
        borderWidth: 1,
        borderRadius: 10,
        padding: 10,
    },
    errorText: { color: LightPalette.dangerText, fontSize: 12 },
    listContent: { paddingHorizontal: 16, paddingBottom: 24, gap: 12 },
    emptyCard: {
        backgroundColor: LightPalette.surface,
        borderRadius: 16,
        padding: 20,
        borderWidth: 1,
        borderColor: LightPalette.border,
        gap: 6,
    },
    emptyTitle: { color: LightPalette.text, fontSize: 15, fontWeight: '700' },
    emptyText: { color: LightPalette.textMuted, fontSize: 13 },
    stopCard: {
        backgroundColor: LightPalette.surface,
        borderRadius: 16,
        padding: 15,
        borderWidth: 1,
        borderColor: LightPalette.border,
        gap: 10,
        ...cardElevation,
    },
    stopHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'flex-start',
        gap: 8,
    },
    stopIndexRow: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
    stopIndexBadge: {
        width: 28,
        height: 28,
        borderRadius: 999,
        backgroundColor: LightPalette.surfaceMuted,
        alignItems: 'center',
        justifyContent: 'center',
    },
    stopIndexText: {
        color: LightPalette.text,
        fontSize: 12,
        fontWeight: '700',
        fontVariant: ['tabular-nums'],
    },
    stopTitleWrap: { flex: 1, gap: 1 },
    storeName: { color: LightPalette.text, fontSize: 15, fontWeight: '700' },
    billMeta: {
        color: LightPalette.textMuted,
        fontSize: 11,
        fontVariant: ['tabular-nums'],
    },
    statusBadge: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1 },
    statusPaid: {
        backgroundColor: LightPalette.primarySoft,
        borderColor: LightPalette.primaryBorder,
    },
    statusPending: {
        backgroundColor: LightPalette.warningSoft,
        borderColor: LightPalette.warningBorder,
    },
    statusText: { fontSize: 11, fontWeight: '700' },
    statusTextPaid: { color: LightPalette.primaryText },
    statusTextPending: { color: LightPalette.warningText },
    amountsStrip: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        backgroundColor: LightPalette.bg,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 10,
        borderWidth: 1,
        borderColor: LightPalette.border,
    },
    amtRight: { alignItems: 'flex-end' },
    amtLabel: { color: LightPalette.textMuted, fontSize: 11 },
    amtValue: { fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
    amtOk: { color: LightPalette.primaryText },
    amtWarn: { color: LightPalette.warningText },
    amtTotal: {
        color: LightPalette.text,
        fontSize: 14,
        fontWeight: '700',
        fontVariant: ['tabular-nums'],
    },
    openRow: { alignItems: 'flex-end' },
    openText: { color: LightPalette.primaryText, fontSize: 12, fontWeight: '700' },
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
    tabItem: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 10 },
    tabItemActive: { backgroundColor: LightPalette.primarySoft },
    tabText: { fontSize: 12, fontWeight: '600', color: LightPalette.textMuted },
    tabTextActive: { fontSize: 12, fontWeight: '700', color: LightPalette.primaryText },
});
