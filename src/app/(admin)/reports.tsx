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
import { AdminTabBar } from '../../components/AdminTabBar';
import { DarkPalette } from '../../constants/enterpriseTheme';
import { useT } from '../../i18n';
import {
    type AdminReports,
    exportReportCsvFile,
    getAdminReports,
} from '../../lib/adminApi';
import { formatCurrency } from '../../lib/partnerApi';

type ReportTab = 'monthly' | 'daily' | 'hsn' | 'b2b';

export default function AdminReportsScreen() {
    const router = useRouter();
    const t = useT();
    const [tab, setTab] = useState<ReportTab>('monthly');
    const [reports, setReports] = useState<AdminReports | null>(null);
    const [loading, setLoading] = useState(true);
    const [exporting, setExporting] = useState(false);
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

    const handleExport = async () => {
        if (!reports) return;
        setExporting(true);
        try {
            await exportReportCsvFile(tab, reports);
        } catch (err) {
            Alert.alert('Export Failed', err instanceof Error ? err.message : 'Could not export CSV.');
        } finally {
            setExporting(false);
        }
    };

    return (
        <SafeAreaView style={styles.safeArea} edges={['top']}>
            <StatusBar style="light" />
            <View style={styles.topBar}>
                <View>
                    <Pressable onPress={() => router.back()}>
                        <Text style={styles.backText}>← {t('overview')}</Text>
                    </Pressable>
                    <Text style={styles.title}>Sales &amp; GST Reports</Text>
                </View>
                <Pressable
                    style={[styles.exportBtn, (!reports || exporting) && { opacity: 0.5 }]}
                    disabled={!reports || exporting}
                    onPress={handleExport}
                >
                    <Text style={styles.exportText}>
                        {exporting ? '...' : t('exportCsv')}
                    </Text>
                </Pressable>
            </View>

            <View style={styles.segment}>
                {(
                    [
                        { key: 'monthly', label: 'Monthly' },
                        { key: 'daily', label: 'Daily' },
                        { key: 'hsn', label: 'HSN' },
                        { key: 'b2b', label: 'B2B/B2C' },
                    ] as const
                ).map((s) => (
                    <Pressable
                        key={s.key}
                        style={[styles.segBtn, tab === s.key && styles.segActive]}
                        onPress={() => setTab(s.key)}
                    >
                        <Text style={[styles.segText, tab === s.key && styles.segTextActive]}>
                            {s.label}
                        </Text>
                    </Pressable>
                ))}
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
                {error ? (
                    <View style={styles.errorBox}>
                        <Text style={styles.errorText}>{error}</Text>
                    </View>
                ) : null}

                {loading && !reports ? (
                    <ActivityIndicator size="large" color={DarkPalette.primary} style={{ marginTop: 40 }} />
                ) : reports ? (
                    tab === 'monthly' ? (
                        reports.monthly.length === 0 ? (
                            <Text style={styles.empty}>No monthly GST data yet.</Text>
                        ) : (
                            reports.monthly.map((row) => (
                                <View key={row.month_start} style={styles.card}>
                                    <View style={styles.rowBetween}>
                                        <Text style={styles.cardTitle}>{row.month_start}</Text>
                                        <Text style={styles.badge}>{row.bill_count} bills</Text>
                                    </View>
                                    <View style={styles.grid}>
                                        <View style={styles.metric}>
                                            <Text style={styles.mLabel}>Taxable</Text>
                                            <Text style={styles.mVal}>{formatCurrency(row.taxable_turnover)}</Text>
                                        </View>
                                        <View style={styles.metric}>
                                            <Text style={styles.mLabel}>CGST / SGST</Text>
                                            <Text style={styles.mVal}>
                                                {formatCurrency(row.total_cgst)} / {formatCurrency(row.total_sgst)}
                                            </Text>
                                        </View>
                                    </View>
                                    <Text style={styles.total}>
                                        Invoice Value: {formatCurrency(row.total_invoice_value)}
                                    </Text>
                                </View>
                            ))
                        )
                    ) : tab === 'daily' ? (
                        reports.daily.length === 0 ? (
                            <Text style={styles.empty}>No daily sales yet.</Text>
                        ) : (
                            reports.daily.map((row) => (
                                <View key={row.sale_date} style={styles.card}>
                                    <View style={styles.rowBetween}>
                                        <Text style={styles.cardTitle}>{row.sale_date}</Text>
                                        <Text style={styles.badge}>{row.bill_count} bills</Text>
                                    </View>
                                    <View style={styles.grid}>
                                        <View style={styles.metric}>
                                            <Text style={styles.mLabel}>Gross Sales</Text>
                                            <Text style={styles.mVal}>{formatCurrency(row.gross_sales)}</Text>
                                        </View>
                                        <View style={styles.metric}>
                                            <Text style={styles.mLabel}>Collected</Text>
                                            <Text style={[styles.mVal, { color: '#34d399' }]}>
                                                {formatCurrency(row.collected_amount)}
                                            </Text>
                                        </View>
                                    </View>
                                    <Text style={styles.pending}>
                                        Pending: {formatCurrency(row.pending_amount)} · Tax{' '}
                                        {formatCurrency(Number(row.cgst_total) + Number(row.sgst_total))}
                                    </Text>
                                </View>
                            ))
                        )
                    ) : tab === 'hsn' ? (
                        (reports.hsn_summary ?? []).length === 0 ? (
                            <Text style={styles.empty}>No HSN summary data yet.</Text>
                        ) : (
                            (reports.hsn_summary ?? []).map((row) => (
                                <View key={`${row.hsn_code}-${row.gst_rate}`} style={styles.card}>
                                    <View style={styles.rowBetween}>
                                        <Text style={styles.cardTitle}>HSN {row.hsn_code}</Text>
                                        <Text style={styles.badge}>
                                            GST {Number(row.gst_rate).toFixed(0)}% · {row.total_qty} pcs
                                        </Text>
                                    </View>
                                    <View style={styles.grid}>
                                        <View style={styles.metric}>
                                            <Text style={styles.mLabel}>Taxable Value</Text>
                                            <Text style={styles.mVal}>{formatCurrency(row.taxable_value)}</Text>
                                        </View>
                                        <View style={styles.metric}>
                                            <Text style={styles.mLabel}>CGST / SGST</Text>
                                            <Text style={styles.mVal}>
                                                {formatCurrency(row.cgst_amount)} / {formatCurrency(row.sgst_amount)}
                                            </Text>
                                        </View>
                                    </View>
                                    <Text style={styles.total}>
                                        Total Value: {formatCurrency(row.total_value)}
                                    </Text>
                                </View>
                            ))
                        )
                    ) : (reports.b2b_b2c ?? []).length === 0 ? (
                        <Text style={styles.empty}>No B2B / B2C data yet.</Text>
                    ) : (
                        (reports.b2b_b2c ?? []).map((row) => (
                            <View key={`${row.month_start}-${row.supply_type}`} style={styles.card}>
                                <View style={styles.rowBetween}>
                                    <Text style={styles.cardTitle}>{row.month_start}</Text>
                                    <Text
                                        style={[
                                            styles.badge,
                                            {
                                                color: row.supply_type === 'B2B' ? '#34d399' : '#60a5fa',
                                            },
                                        ]}
                                    >
                                        {row.supply_type} · {row.bill_count} bills
                                    </Text>
                                </View>
                                <View style={styles.grid}>
                                    <View style={styles.metric}>
                                        <Text style={styles.mLabel}>Taxable</Text>
                                        <Text style={styles.mVal}>{formatCurrency(row.taxable_value)}</Text>
                                    </View>
                                    <View style={styles.metric}>
                                        <Text style={styles.mLabel}>GST</Text>
                                        <Text style={styles.mVal}>
                                            {formatCurrency(Number(row.cgst_total) + Number(row.sgst_total))}
                                        </Text>
                                    </View>
                                </View>
                                <Text style={styles.total}>
                                    Invoice Value: {formatCurrency(row.invoice_value)}
                                </Text>
                            </View>
                        ))
                    )
                ) : null}
            </ScrollView>

            <AdminTabBar active="reports" />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: DarkPalette.bg },
    topBar: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 18,
        paddingVertical: 14,
    },
    backText: { color: DarkPalette.primary, fontSize: 13, fontWeight: '700' },
    title: { color: DarkPalette.text, fontSize: 21, fontWeight: '800', marginTop: 2 },
    exportBtn: {
        backgroundColor: DarkPalette.primarySoft,
        borderColor: DarkPalette.primaryBorder,
        borderWidth: 1,
        borderRadius: 10,
        paddingHorizontal: 12,
        paddingVertical: 8,
    },
    exportText: { color: DarkPalette.primary, fontWeight: '800', fontSize: 12 },
    segment: {
        flexDirection: 'row',
        marginHorizontal: 16,
        backgroundColor: DarkPalette.surface,
        borderRadius: 12,
        padding: 4,
        borderWidth: 1,
        borderColor: DarkPalette.border,
    },
    segBtn: { flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: 'center' },
    segActive: { backgroundColor: DarkPalette.primarySoft },
    segText: { color: DarkPalette.textMuted, fontSize: 12, fontWeight: '700' },
    segTextActive: { color: DarkPalette.primary },
    content: { padding: 16, gap: 12, paddingBottom: 32 },
    errorBox: { backgroundColor: DarkPalette.dangerSoft, borderColor: DarkPalette.dangerBorder, borderWidth: 1, borderRadius: 12, padding: 12 },
    errorText: { color: DarkPalette.dangerText, fontSize: 13 },
    empty: { color: DarkPalette.textMuted, textAlign: 'center', marginTop: 40 },
    card: {
        backgroundColor: DarkPalette.surface,
        borderRadius: 14,
        padding: 14,
        borderWidth: 1,
        borderColor: DarkPalette.border,
        gap: 8,
    },
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    cardTitle: { color: DarkPalette.text, fontSize: 15, fontWeight: '800' },
    badge: { color: DarkPalette.textMuted, fontSize: 11, fontWeight: '700' },
    grid: { flexDirection: 'row', gap: 12 },
    metric: { flex: 1, gap: 2 },
    mLabel: { color: DarkPalette.textMuted, fontSize: 11 },
    mVal: { color: '#e2e8f0', fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
    total: { color: DarkPalette.primary, fontSize: 13, fontWeight: '800' },
    pending: { color: '#fbbf24', fontSize: 12, fontWeight: '600' },
});
