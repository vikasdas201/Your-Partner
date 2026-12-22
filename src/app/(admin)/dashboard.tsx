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
import { DarkPalette } from '../../constants/enterpriseTheme';
import { type AdminOverview, getAdminOverview } from '../../lib/adminApi';
import { signOutAndClear } from '../../lib/auth';
import { formatCurrency } from '../../lib/partnerApi';
import { usePartnerStore } from '../../store/usePartnerStore';

export default function AdminDashboardScreen() {
    const router = useRouter();
    const profile = usePartnerStore((state) => state.profile);

    const [data, setData] = useState<AdminOverview | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [signingOut, setSigningOut] = useState(false);

    const reload = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await getAdminOverview();
            setData(res);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to load overview.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        let active = true;
        getAdminOverview()
            .then((res) => {
                if (!active) return;
                setData(res);
                setError(null);
            })
            .catch((err) => {
                if (!active) return;
                setError(err instanceof Error ? err.message : 'Unable to load overview.');
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, []);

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

    const maxSale = Math.max(
        ...(data?.last_7_days.map((d) => Number(d.gross_sales)) ?? [1]),
        1
    );

    return (
        <SafeAreaView style={styles.safeArea} edges={['top']}>
            <StatusBar style="light" />
            <ScrollView
                contentContainerStyle={styles.content}
                refreshControl={
                    <RefreshControl
                        refreshing={loading}
                        onRefresh={reload}
                        tintColor={DarkPalette.primary}
                    />
                }
            >
                <View style={styles.header}>
                    <View style={styles.headerInfo}>
                        <Text style={styles.eyebrow}>Your Partner · Admin</Text>
                        <Text style={styles.title}>{profile?.full_name ?? 'Overview'}</Text>
                    </View>
                    <Pressable
                        style={[styles.logoutBtn, signingOut && styles.disabled]}
                        onPress={handleSignOut}
                        disabled={signingOut}
                    >
                        {signingOut ? (
                            <ActivityIndicator size="small" color={DarkPalette.text} />
                        ) : (
                            <Text style={styles.logoutText}>Sign Out</Text>
                        )}
                    </Pressable>
                </View>

                {error && (
                    <View style={styles.errorBox}>
                        <Text style={styles.errorText}>{error}</Text>
                    </View>
                )}

                {loading && !data ? (
                    <ActivityIndicator
                        color={DarkPalette.primary}
                        size="large"
                        style={{ marginTop: 40 }}
                    />
                ) : data ? (
                    <>
                        <View style={styles.kpiGrid}>
                            <View style={styles.kpiCard}>
                                <Text style={styles.kpiLabel}>Today Sales</Text>
                                <Text style={styles.kpiVal}>
                                    {formatCurrency(data.today_sales)}
                                </Text>
                                <Text style={styles.kpiSub}>{data.date}</Text>
                            </View>
                            <View style={styles.kpiCard}>
                                <Text style={styles.kpiLabel}>Collected</Text>
                                <Text style={[styles.kpiVal, styles.okText]}>
                                    {formatCurrency(data.today_collected)}
                                </Text>
                                <Text style={styles.kpiSub}>Cash &amp; UPI</Text>
                            </View>
                            <View style={styles.kpiCard}>
                                <Text style={styles.kpiLabel}>Pending Dues</Text>
                                <Text style={[styles.kpiVal, styles.warnText]}>
                                    {formatCurrency(data.pending_dues)}
                                </Text>
                                <Text style={styles.kpiSub}>
                                    {data.open_bills_count} open bill
                                    {data.open_bills_count === 1 ? '' : 's'}
                                </Text>
                            </View>
                            <View style={styles.kpiCard}>
                                <Text style={styles.kpiLabel}>GST Output</Text>
                                <Text style={styles.kpiVal}>
                                    {formatCurrency(data.gst_output)}
                                </Text>
                                <Text style={styles.kpiSub}>CGST + SGST</Text>
                            </View>
                        </View>

                        {data.low_stock_count > 0 && (
                            <Pressable
                                style={styles.alertBanner}
                                onPress={() => router.push('/(admin)/inventory')}
                            >
                                <View>
                                    <Text style={styles.alertTitle}>
                                        {data.low_stock_count} SKU
                                        {data.low_stock_count === 1 ? '' : 's'} low or out of stock
                                    </Text>
                                    <Text style={styles.alertSub}>
                                        Tap to record inbound stock
                                    </Text>
                                </View>
                                <Text style={styles.alertLink}>Restock →</Text>
                            </Pressable>
                        )}

                        <View style={styles.card}>
                            <View style={styles.rowBetween}>
                                <Text style={styles.sectionLabel}>7-Day Revenue</Text>
                                <Text style={styles.chartMeta}>IST daily total</Text>
                            </View>
                            <View style={styles.chartRow}>
                                {data.last_7_days.map((pt, idx) => {
                                    const val = Number(pt.gross_sales);
                                    const pct = Math.max((val / maxSale) * 100, val > 0 ? 10 : 4);
                                    const isToday = idx === data.last_7_days.length - 1;
                                    const dayLbl = pt.date.slice(8);
                                    return (
                                        <View key={pt.date} style={styles.barCol}>
                                            <View style={styles.barTrack}>
                                                <View
                                                    style={[
                                                        styles.barFill,
                                                        { height: `${pct}%` },
                                                        isToday && styles.barToday,
                                                    ]}
                                                />
                                            </View>
                                            <Text style={styles.barLabel}>{dayLbl}</Text>
                                        </View>
                                    );
                                })}
                            </View>
                        </View>

                        <View style={styles.card}>
                            <Text style={styles.sectionLabel}>Today&apos;s Worker Collections</Text>
                            {data.worker_collections.length === 0 ? (
                                <Text style={styles.emptyText}>
                                    No cash or UPI collections recorded today yet.
                                </Text>
                            ) : (
                                data.worker_collections.map((w) => (
                                    <View key={w.worker_id} style={styles.workerRow}>
                                        <View style={styles.workerInfo}>
                                            <Text style={styles.workerName}>{w.full_name}</Text>
                                            <Text style={styles.workerMeta}>
                                                {w.role.replace('_', ' ')} · {w.payment_count} receipt
                                                {w.payment_count === 1 ? '' : 's'}
                                            </Text>
                                        </View>
                                        <View style={styles.workerTotals}>
                                            <Text style={styles.okText}>
                                                Cash {formatCurrency(w.cash_total)}
                                            </Text>
                                            <Text style={styles.workerMeta}>
                                                UPI {formatCurrency(w.upi_total)}
                                            </Text>
                                        </View>
                                    </View>
                                ))
                            )}
                        </View>
                    </>
                ) : null}
            </ScrollView>

            <View style={styles.tabBar}>
                <Pressable style={[styles.tabItem, styles.tabActive]}>
                    <Text style={styles.tabTextActive}>Overview</Text>
                </Pressable>
                <Pressable
                    style={styles.tabItem}
                    onPress={() => router.push('/(admin)/inventory')}
                >
                    <Text style={styles.tabText}>Inventory</Text>
                </Pressable>
                <Pressable
                    style={styles.tabItem}
                    onPress={() => router.push('/(admin)/reports')}
                >
                    <Text style={styles.tabText}>Reports</Text>
                </Pressable>
                <Pressable
                    style={styles.tabItem}
                    onPress={() => router.push('/(admin)/manage')}
                >
                    <Text style={styles.tabText}>Team</Text>
                </Pressable>
            </View>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: DarkPalette.bg },
    content: { padding: 16, gap: 14, paddingBottom: 24 },
    header: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 12,
    },
    headerInfo: { flex: 1 },
    eyebrow: {
        color: DarkPalette.primaryText,
        fontSize: 11,
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: 0.7,
    },
    title: { color: DarkPalette.text, fontSize: 22, fontWeight: '700', marginTop: 2 },
    logoutBtn: {
        backgroundColor: DarkPalette.surface,
        borderWidth: 1,
        borderColor: DarkPalette.border,
        paddingHorizontal: 13,
        paddingVertical: 9,
        borderRadius: 10,
        minWidth: 80,
        alignItems: 'center',
    },
    logoutText: { color: DarkPalette.text, fontSize: 12, fontWeight: '600' },
    disabled: { opacity: 0.6 },
    errorBox: {
        backgroundColor: DarkPalette.dangerSoft,
        borderColor: DarkPalette.dangerBorder,
        borderWidth: 1,
        borderRadius: 12,
        padding: 12,
    },
    errorText: { color: DarkPalette.dangerText, fontSize: 12 },
    kpiGrid: {
        flexDirection: 'row',
        flexWrap: 'wrap',
        gap: 10,
    },
    kpiCard: {
        width: '48.4%',
        backgroundColor: DarkPalette.surface,
        borderRadius: 16,
        padding: 14,
        borderWidth: 1,
        borderColor: DarkPalette.border,
        gap: 3,
    },
    kpiLabel: { color: DarkPalette.textMuted, fontSize: 11, fontWeight: '600' },
    kpiVal: {
        color: DarkPalette.text,
        fontSize: 17,
        fontWeight: '800',
        fontVariant: ['tabular-nums'],
    },
    kpiSub: { color: DarkPalette.textFaint, fontSize: 11 },
    okText: { color: DarkPalette.primaryText, fontWeight: '700', fontSize: 12 },
    warnText: { color: DarkPalette.warningText },
    alertBanner: {
        backgroundColor: DarkPalette.dangerSoft,
        borderWidth: 1,
        borderColor: DarkPalette.dangerBorder,
        borderRadius: 14,
        padding: 14,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    alertTitle: { color: DarkPalette.dangerText, fontSize: 13, fontWeight: '700' },
    alertSub: { color: '#fca5a5', fontSize: 11, marginTop: 1 },
    alertLink: { color: '#fca5a5', fontSize: 12, fontWeight: '700' },
    card: {
        backgroundColor: DarkPalette.surface,
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: DarkPalette.border,
        gap: 12,
    },
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    sectionLabel: {
        color: DarkPalette.textMuted,
        fontSize: 11,
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: 0.6,
    },
    chartMeta: { color: DarkPalette.textFaint, fontSize: 11 },
    chartRow: {
        flexDirection: 'row',
        alignItems: 'flex-end',
        justifyContent: 'space-between',
        height: 110,
        gap: 8,
    },
    barCol: { flex: 1, alignItems: 'center', height: '100%', gap: 6 },
    barTrack: { flex: 1, width: '100%', justifyContent: 'flex-end' },
    barFill: {
        width: '100%',
        borderTopLeftRadius: 6,
        borderTopRightRadius: 6,
        backgroundColor: 'rgba(16, 185, 129, 0.42)',
    },
    barToday: { backgroundColor: DarkPalette.primary },
    barLabel: {
        color: DarkPalette.textMuted,
        fontSize: 11,
        fontVariant: ['tabular-nums'],
    },
    emptyText: { color: DarkPalette.textMuted, fontSize: 13 },
    workerRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 8,
        borderTopWidth: 1,
        borderTopColor: 'rgba(148, 163, 184, 0.1)',
    },
    workerInfo: { flex: 1, gap: 2 },
    workerName: { color: DarkPalette.text, fontSize: 14, fontWeight: '600' },
    workerMeta: { color: DarkPalette.textMuted, fontSize: 11, fontVariant: ['tabular-nums'] },
    workerTotals: { alignItems: 'flex-end', gap: 2 },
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
    tabItem: { flex: 1, alignItems: 'center', paddingVertical: 8, borderRadius: 10 },
    tabActive: { backgroundColor: DarkPalette.primarySoft },
    tabText: { color: DarkPalette.textMuted, fontSize: 12, fontWeight: '600' },
    tabTextActive: { color: DarkPalette.primaryText, fontSize: 12, fontWeight: '700' },
});
