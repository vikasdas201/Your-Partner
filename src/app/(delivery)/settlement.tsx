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
import { DeliveryFooter } from '../../components/AppFooter';
import { DarkPalette } from '../../constants/enterpriseTheme';
import { fetchDailySettlement, formatCurrency } from '../../lib/partnerApi';
import type { SettlementSummary } from '../../types/partner';

export default function DeliverySettlementScreen() {
    const router = useRouter();
    const [summary, setSummary] = useState<SettlementSummary | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const reload = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const data = await fetchDailySettlement();
            setSummary(data);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to load settlement.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        let active = true;
        fetchDailySettlement()
            .then((data) => {
                if (!active) return;
                setSummary(data);
                setError(null);
            })
            .catch((err) => {
                if (!active) return;
                setError(err instanceof Error ? err.message : 'Unable to load settlement.');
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
                    <Text style={styles.backText}>← Dispatch</Text>
                </Pressable>
                <Text style={styles.eyebrow}>Day-End Settlement</Text>
                <Text style={styles.title}>Cash Reconciliation</Text>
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

                {loading && !summary ? (
                    <ActivityIndicator
                        color={DarkPalette.primary}
                        size="large"
                        style={{ marginTop: 40 }}
                    />
                ) : summary ? (
                    <>
                        <View style={styles.heroCard}>
                            <Text style={styles.heroLabel}>Total Cash to Hand Over</Text>
                            <Text style={styles.heroValue}>
                                {formatCurrency(summary.cash_collected)}
                            </Text>
                            <Text style={styles.heroSub}>
                                UPI direct to bank: {formatCurrency(summary.upi_collected)}
                            </Text>
                        </View>

                        <View style={styles.card}>
                            <Text style={styles.sectionLabel}>Summary · {summary.date}</Text>
                            <View style={styles.row}>
                                <Text style={styles.rowLabel}>Bills Delivered</Text>
                                <Text style={styles.rowVal}>{summary.delivered_count}</Text>
                            </View>
                            <View style={styles.row}>
                                <Text style={styles.rowLabel}>Cash Collected</Text>
                                <Text style={[styles.rowVal, styles.okVal]}>
                                    {formatCurrency(summary.cash_collected)}
                                </Text>
                            </View>
                            <View style={styles.row}>
                                <Text style={styles.rowLabel}>UPI Collected</Text>
                                <Text style={[styles.rowVal, styles.infoVal]}>
                                    {formatCurrency(summary.upi_collected)}
                                </Text>
                            </View>
                            <View style={styles.row}>
                                <Text style={styles.rowLabel}>Cheque Collected</Text>
                                <Text style={styles.rowVal}>
                                    {formatCurrency(summary.cheque_collected)}
                                </Text>
                            </View>
                            <View style={styles.row}>
                                <Text style={styles.rowLabel}>Total Pending Due</Text>
                                <Text style={[styles.rowVal, styles.warnVal]}>
                                    {formatCurrency(summary.pending_due_total)}
                                </Text>
                            </View>
                            <View style={[styles.row, styles.lastRow]}>
                                <Text style={styles.rowLabel}>Returns to Stock</Text>
                                <Text style={styles.rowVal}>{summary.returns_qty} pcs</Text>
                            </View>
                        </View>

                        <View style={styles.card}>
                            <Text style={styles.sectionLabel}>
                                Today&apos;s Collections ({summary.payments.length})
                            </Text>
                            {summary.payments.length === 0 ? (
                                <Text style={styles.emptyText}>
                                    No payments recorded yet today.
                                </Text>
                            ) : (
                                summary.payments.map((p) => (
                                    <View key={p.id} style={styles.row}>
                                        <View style={styles.payInfo}>
                                            <Text style={styles.payStore} numberOfLines={1}>
                                                {p.store_name}
                                            </Text>
                                            <Text style={styles.payMeta}>
                                                {p.bill_number} · {p.mode.toUpperCase()}
                                                {p.reference_no ? ` · ${p.reference_no}` : ''}
                                            </Text>
                                        </View>
                                        <Text style={[styles.rowVal, styles.okVal]}>
                                            {formatCurrency(p.amount)}
                                        </Text>
                                    </View>
                                ))
                            )}
                        </View>
                    </>
                ) : null}
            </ScrollView>
            <DeliveryFooter active="settlement" variant="dark" />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: DarkPalette.bg },
    topBar: { paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10, gap: 2 },
    backText: { color: DarkPalette.primaryText, fontSize: 12, fontWeight: '600' },
    eyebrow: {
        color: DarkPalette.primaryText,
        fontSize: 11,
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: 0.7,
        marginTop: 6,
    },
    title: { color: DarkPalette.text, fontSize: 22, fontWeight: '700' },
    content: { padding: 16, gap: 14, paddingBottom: 40 },
    errorBox: {
        backgroundColor: DarkPalette.dangerSoft,
        borderColor: DarkPalette.dangerBorder,
        borderWidth: 1,
        borderRadius: 12,
        padding: 12,
    },
    errorText: { color: DarkPalette.dangerText, fontSize: 12 },
    heroCard: {
        backgroundColor: DarkPalette.primarySoft,
        borderWidth: 1,
        borderColor: DarkPalette.primaryBorder,
        borderRadius: 18,
        padding: 20,
        gap: 4,
    },
    heroLabel: { color: DarkPalette.textSecondary, fontSize: 12, fontWeight: '600' },
    heroValue: {
        color: DarkPalette.text,
        fontSize: 30,
        fontWeight: '800',
        fontVariant: ['tabular-nums'],
    },
    heroSub: { color: DarkPalette.primaryText, fontSize: 12, fontWeight: '600' },
    card: {
        backgroundColor: DarkPalette.surface,
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: DarkPalette.border,
        gap: 10,
    },
    sectionLabel: {
        fontSize: 11,
        fontWeight: '700',
        color: DarkPalette.textMuted,
        textTransform: 'uppercase',
        letterSpacing: 0.6,
    },
    row: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 6,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(148, 163, 184, 0.1)',
        gap: 10,
    },
    lastRow: { borderBottomWidth: 0 },
    rowLabel: { color: DarkPalette.textMuted, fontSize: 13 },
    rowVal: {
        color: DarkPalette.text,
        fontSize: 13,
        fontWeight: '700',
        fontVariant: ['tabular-nums'],
    },
    okVal: { color: DarkPalette.primaryText },
    infoVal: { color: '#38bdf8' },
    warnVal: { color: DarkPalette.warningText },
    emptyText: { color: DarkPalette.textMuted, fontSize: 13 },
    payInfo: { flex: 1, gap: 2 },
    payStore: { color: DarkPalette.text, fontSize: 13, fontWeight: '600' },
    payMeta: { color: DarkPalette.textMuted, fontSize: 11 },
});
