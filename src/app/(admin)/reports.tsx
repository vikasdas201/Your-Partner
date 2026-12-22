import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Pressable,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AdminTabBar } from '../../components/AdminTabBar';
import { DarkPalette } from '../../constants/enterpriseTheme';
import { type AdminReports, getAdminReports } from '../../lib/adminApi';
import { formatCurrency } from '../../lib/partnerApi';

export default function AdminReportsScreen() {
    const router = useRouter();
    const [tab, setTab] = useState<'monthly' | 'daily'>('monthly');
    const [reports, setReports] = useState<AdminReports | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const reload = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            setReports(await getAdminReports());
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to load reports.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        let active = true;
        getAdminReports()
            .then((data) => {
                if (!active) return;
                setReports(data);
                setError(null);
            })
            .catch((err) => {
                if (!active) return;
                setError(err instanceof Error ? err.message : 'Unable to load reports.');
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, []);

    return (
        <SafeAreaView style={styles.safeArea} edges={['top']}>
            <StatusBar style="light" />
            <View style={styles.topBar}>
                <Pressable onPress={() => router.back()}>
                    <Text style={styles.backText}>← Overview</Text>
                </Pressable>
                <Text style={styles.title}>Sales &amp; GST Reports</Text>
            </View>

            <View style={styles.segment}>
                <Pressable
                    style={[styles.segBtn, tab === 'monthly' && styles.segActive]}
                    onPress={() => setTab('monthly')}
                >
                    <Text style={[styles.segText, tab === 'monthly' && styles.segTextActive]}>
                        Monthly GST
                    </Text>
                </Pressable>
                <Pressable
                    style={[styles.segBtn, tab === 'daily' && styles.segActive]}
                    onPress={() => setTab('daily')}
                >
                    <Text style={[styles.segText, tab === 'daily' && styles.segTextActive]}>
                        Daily Sales
                    </Text>
                </Pressable>
            </View>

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
                {error && (
                    <View style={styles.errorBox}>
                        <Text style={styles.errorText}>{error}</Text>
                    </View>
                )}

                {loading && !reports ? (
                    <ActivityIndicator color={DarkPalette.primary} style={{ marginTop: 40 }} />
                ) : tab === 'monthly' ? (
                    (reports?.monthly ?? []).length === 0 ? (
                        <Text style={styles.emptyText}>No monthly GST records yet.</Text>
                    ) : (
                        reports!.monthly.map((m) => (
                            <View key={m.month_start} style={styles.card}>
                                <View style={styles.row}>
                                    <Text style={styles.cardTitle}>
                                        {m.month_start.slice(0, 7)}
                                    </Text>
                                    <Text style={styles.meta}>{m.bill_count} bills</Text>
                                </View>
                                <View style={styles.row}>
                                    <Text style={styles.label}>Taxable Turnover</Text>
                                    <Text style={styles.val}>{formatCurrency(m.taxable_turnover)}</Text>
                                </View>
                                <View style={styles.row}>
                                    <Text style={styles.label}>Total CGST</Text>
                                    <Text style={styles.val}>{formatCurrency(m.total_cgst)}</Text>
                                </View>
                                <View style={styles.row}>
                                    <Text style={styles.label}>Total SGST</Text>
                                    <Text style={styles.val}>{formatCurrency(m.total_sgst)}</Text>
                                </View>
                                <View style={[styles.row, styles.totalRow]}>
                                    <Text style={styles.totalLabel}>Invoice Value</Text>
                                    <Text style={styles.totalVal}>
                                        {formatCurrency(m.total_invoice_value)}
                                    </Text>
                                </View>
                            </View>
                        ))
                    )
                ) : (reports?.daily ?? []).length === 0 ? (
                    <Text style={styles.emptyText}>No daily sales records yet.</Text>
                ) : (
                    reports!.daily.map((d) => (
                        <View key={d.sale_date} style={styles.card}>
                            <View style={styles.row}>
                                <Text style={styles.cardTitle}>{d.sale_date}</Text>
                                <Text style={styles.meta}>{d.bill_count} bills</Text>
                            </View>
                            <View style={styles.row}>
                                <Text style={styles.label}>Gross Sales</Text>
                                <Text style={styles.val}>{formatCurrency(d.gross_sales)}</Text>
                            </View>
                            <View style={styles.row}>
                                <Text style={styles.label}>Tax (CGST + SGST)</Text>
                                <Text style={styles.val}>
                                    {formatCurrency(Number(d.cgst_total) + Number(d.sgst_total))}
                                </Text>
                            </View>
                            <View style={styles.row}>
                                <Text style={styles.label}>Collected</Text>
                                <Text style={[styles.val, styles.okText]}>
                                    {formatCurrency(d.collected_amount)}
                                </Text>
                            </View>
                            <View style={styles.row}>
                                <Text style={styles.label}>Pending</Text>
                                <Text style={[styles.val, styles.warnText]}>
                                    {formatCurrency(d.pending_amount)}
                                </Text>
                            </View>
                        </View>
                    ))
                )}
            </ScrollView>
            <AdminTabBar active="reports" />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: DarkPalette.bg },
    topBar: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 12, gap: 2 },
    backText: { color: DarkPalette.primaryText, fontSize: 12, fontWeight: '600' },
    title: { color: DarkPalette.text, fontSize: 21, fontWeight: '700' },
    segment: {
        flexDirection: 'row',
        marginHorizontal: 16,
        marginBottom: 12,
        backgroundColor: DarkPalette.surface,
        borderRadius: 12,
        padding: 4,
        borderWidth: 1,
        borderColor: DarkPalette.border,
    },
    segBtn: { flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: 'center' },
    segActive: { backgroundColor: DarkPalette.primarySoft },
    segText: { color: DarkPalette.textMuted, fontSize: 13, fontWeight: '600' },
    segTextActive: { color: DarkPalette.primaryText, fontWeight: '700' },
    content: { paddingHorizontal: 16, paddingBottom: 32, gap: 12 },
    errorBox: {
        backgroundColor: DarkPalette.dangerSoft,
        borderColor: DarkPalette.dangerBorder,
        borderWidth: 1,
        borderRadius: 10,
        padding: 10,
    },
    errorText: { color: DarkPalette.dangerText, fontSize: 12 },
    emptyText: { color: DarkPalette.textMuted, fontSize: 13, textAlign: 'center', marginTop: 30 },
    card: {
        backgroundColor: DarkPalette.surface,
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: DarkPalette.border,
        gap: 7,
    },
    cardTitle: {
        color: DarkPalette.text,
        fontSize: 15,
        fontWeight: '700',
        fontVariant: ['tabular-nums'],
    },
    meta: { color: DarkPalette.textMuted, fontSize: 12 },
    row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    label: { color: DarkPalette.textMuted, fontSize: 13 },
    val: {
        color: DarkPalette.text,
        fontSize: 13,
        fontWeight: '600',
        fontVariant: ['tabular-nums'],
    },
    okText: { color: DarkPalette.primaryText },
    warnText: { color: DarkPalette.warningText },
    totalRow: {
        borderTopWidth: 1,
        borderTopColor: DarkPalette.border,
        paddingTop: 8,
        marginTop: 2,
    },
    totalLabel: { color: DarkPalette.text, fontSize: 14, fontWeight: '700' },
    totalVal: {
        color: DarkPalette.primaryText,
        fontSize: 16,
        fontWeight: '800',
        fontVariant: ['tabular-nums'],
    },
});
