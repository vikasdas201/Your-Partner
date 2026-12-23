import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    KeyboardAvoidingView,
    Modal,
    Platform,
    Pressable,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DeliveryFooter } from '../../components/AppFooter';
import { DarkPalette } from '../../constants/enterpriseTheme';
import { useT } from '../../i18n';
import { ApiError } from '../../lib/api';
import {
    createFieldExpense,
    fetchDailySettlement,
    formatCurrency,
    generateClientSyncId,
} from '../../lib/partnerApi';
import { usePartnerStore } from '../../store/usePartnerStore';
import type { SettlementSummary } from '../../types/partner';

const EXPENSE_CATS = ['fuel', 'loading', 'toll', 'food', 'repair', 'other'];

export default function DeliverySettlementScreen() {
    const router = useRouter();
    const t = useT();
    const enqueueAction = usePartnerStore((state) => state.enqueueAction);

    const [summary, setSummary] = useState<SettlementSummary | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [expModal, setExpModal] = useState(false);
    const [expCat, setExpCat] = useState('fuel');
    const [expAmt, setExpAmt] = useState('');
    const [expNote, setExpNote] = useState('');
    const [savingExp, setSavingExp] = useState(false);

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

    const handleSaveExpense = async () => {
        const amount = Number(expAmt);
        if (!Number.isFinite(amount) || amount <= 0) {
            Alert.alert('Invalid Amount', 'Enter a positive expense amount.');
            return;
        }
        setSavingExp(true);
        try {
            await createFieldExpense({
                category: expCat,
                amount,
                notes: expNote.trim() || undefined,
            });
            setExpModal(false);
            setExpAmt('');
            setExpNote('');
            reload();
        } catch (err) {
            if (err instanceof ApiError) {
                Alert.alert('Error', err.message);
            } else {
                enqueueAction({
                    id: generateClientSyncId('exp'),
                    type: 'LOG_EXPENSE',
                    createdAt: new Date().toISOString(),
                    payload: {
                        category: expCat,
                        amount,
                        notes: expNote.trim() || undefined,
                    },
                });
                setExpModal(false);
                setExpAmt('');
                setExpNote('');
                Alert.alert('Saved Offline', 'Expense queued and will sync when online.');
            }
        } finally {
            setSavingExp(false);
        }
    };

    const handoverBadgeColor =
        summary?.handover_status === 'confirmed'
            ? '#10b981'
            : summary?.handover_status === 'discrepancy'
              ? '#ef4444'
              : '#f59e0b';

    return (
        <SafeAreaView style={styles.safeArea} edges={['top']}>
            <StatusBar style="light" />
            <View style={styles.topBar}>
                <Pressable onPress={() => router.back()}>
                    <Text style={styles.backText}>← {t('dispatch')}</Text>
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
                    <ActivityIndicator color={DarkPalette.primary} size="large" style={{ marginTop: 40 }} />
                ) : summary ? (
                    <>
                        <View style={styles.heroCard}>
                            <View style={styles.heroTopRow}>
                                <Text style={styles.heroLabel}>{t('netCashHandover')}</Text>
                                <View style={[styles.statusPill, { borderColor: handoverBadgeColor }]}>
                                    <Text style={[styles.statusPillText, { color: handoverBadgeColor }]}>
                                        {(summary.handover_status ?? 'pending').toUpperCase()}
                                    </Text>
                                </View>
                            </View>
                            <Text style={styles.heroValue}>
                                {formatCurrency(summary.net_cash_to_handover ?? summary.cash_collected)}
                            </Text>
                            <Text style={styles.heroSub}>
                                Cash {formatCurrency(summary.cash_collected)} − Expenses{' '}
                                {formatCurrency(summary.expenses_total ?? 0)}
                            </Text>
                            {summary.handover_received_cash !== null &&
                            summary.handover_received_cash !== undefined ? (
                                <Text style={styles.heroReceived}>
                                    Admin received: {formatCurrency(summary.handover_received_cash)}
                                </Text>
                            ) : null}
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
                                <Text style={styles.rowLabel}>{t('fieldExpenses')}</Text>
                                <Text style={[styles.rowVal, styles.warnVal]}>
                                    −{formatCurrency(summary.expenses_total ?? 0)}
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
                            <View style={styles.rowBetween}>
                                <Text style={styles.sectionLabel}>
                                    {t('fieldExpenses')} ({summary.expenses?.length ?? 0})
                                </Text>
                                <Pressable style={styles.addBtn} onPress={() => setExpModal(true)}>
                                    <Text style={styles.addBtnText}>+ Log Expense</Text>
                                </Pressable>
                            </View>
                            {(summary.expenses?.length ?? 0) === 0 ? (
                                <Text style={styles.emptyText}>No fuel/toll/loading expenses today.</Text>
                            ) : (
                                summary.expenses.map((e) => (
                                    <View key={e.id} style={styles.row}>
                                        <View style={styles.payInfo}>
                                            <Text style={styles.payStore}>
                                                {e.category.toUpperCase()}
                                            </Text>
                                            {e.notes ? <Text style={styles.payMeta}>{e.notes}</Text> : null}
                                        </View>
                                        <Text style={[styles.rowVal, styles.warnVal]}>
                                            −{formatCurrency(e.amount)}
                                        </Text>
                                    </View>
                                ))
                            )}
                        </View>

                        <View style={styles.card}>
                            <Text style={styles.sectionLabel}>
                                Today&apos;s Collections ({summary.payments.length})
                            </Text>
                            {summary.payments.length === 0 ? (
                                <Text style={styles.emptyText}>No payments recorded yet today.</Text>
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

            <Modal visible={expModal} transparent animationType="slide" onRequestClose={() => setExpModal(false)}>
                <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
                    <View style={styles.modalCard}>
                        <Text style={styles.modalTitle}>Log Field Expense</Text>
                        <View style={styles.catGrid}>
                            {EXPENSE_CATS.map((c) => (
                                <Pressable
                                    key={c}
                                    style={[styles.catChip, expCat === c && styles.catChipActive]}
                                    onPress={() => setExpCat(c)}
                                >
                                    <Text style={[styles.catText, expCat === c && styles.catTextActive]}>
                                        {c.toUpperCase()}
                                    </Text>
                                </Pressable>
                            ))}
                        </View>
                        <TextInput
                            style={styles.input}
                            value={expAmt}
                            onChangeText={setExpAmt}
                            placeholder="Amount (₹)"
                            placeholderTextColor="#64748b"
                            keyboardType="decimal-pad"
                        />
                        <TextInput
                            style={styles.input}
                            value={expNote}
                            onChangeText={setExpNote}
                            placeholder="Note (e.g. Petrol 2L, Highway toll)"
                            placeholderTextColor="#64748b"
                        />
                        <View style={styles.modalBtns}>
                            <Pressable style={styles.cancelBtn} onPress={() => setExpModal(false)}>
                                <Text style={styles.cancelText}>{t('cancel')}</Text>
                            </Pressable>
                            <Pressable style={styles.saveBtn} onPress={handleSaveExpense} disabled={savingExp}>
                                <Text style={styles.saveText}>{savingExp ? 'Saving...' : t('save')}</Text>
                            </Pressable>
                        </View>
                    </View>
                </KeyboardAvoidingView>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: DarkPalette.bg },
    topBar: { paddingHorizontal: 18, paddingVertical: 14, gap: 3 },
    backText: { color: DarkPalette.primary, fontSize: 13, fontWeight: '700' },
    eyebrow: { color: DarkPalette.textMuted, fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 4 },
    title: { color: DarkPalette.text, fontSize: 22, fontWeight: '800' },
    content: { padding: 16, gap: 14, paddingBottom: 32 },
    errorBox: { backgroundColor: DarkPalette.dangerSoft, borderColor: DarkPalette.dangerBorder, borderWidth: 1, borderRadius: 12, padding: 12 },
    errorText: { color: DarkPalette.dangerText, fontSize: 13 },
    heroCard: {
        backgroundColor: DarkPalette.surface,
        borderRadius: 18,
        padding: 18,
        borderWidth: 1,
        borderColor: DarkPalette.border,
        gap: 6,
    },
    heroTopRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    heroLabel: { color: DarkPalette.textMuted, fontSize: 12, fontWeight: '700' },
    statusPill: { borderWidth: 1, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
    statusPillText: { fontSize: 10, fontWeight: '800' },
    heroValue: { color: DarkPalette.primary, fontSize: 32, fontWeight: '800', fontVariant: ['tabular-nums'] },
    heroSub: { color: DarkPalette.textMuted, fontSize: 12 },
    heroReceived: { color: '#93c5fd', fontSize: 12, fontWeight: '700', marginTop: 2 },
    card: {
        backgroundColor: DarkPalette.surface,
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: DarkPalette.border,
        gap: 10,
    },
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    sectionLabel: { color: DarkPalette.textMuted, fontSize: 11, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
    addBtn: { backgroundColor: DarkPalette.primarySoft, borderColor: DarkPalette.primaryBorder, borderWidth: 1, paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 },
    addBtnText: { color: DarkPalette.primary, fontSize: 11, fontWeight: '700' },
    row: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingBottom: 8,
        borderBottomWidth: 1,
        borderBottomColor: 'rgba(148,163,184,0.1)',
    },
    lastRow: { borderBottomWidth: 0, paddingBottom: 0 },
    rowLabel: { color: '#cbd5e1', fontSize: 13 },
    rowVal: { color: DarkPalette.text, fontSize: 13, fontWeight: '700', fontVariant: ['tabular-nums'] },
    okVal: { color: '#34d399' },
    infoVal: { color: '#60a5fa' },
    warnVal: { color: '#fbbf24' },
    payInfo: { flex: 1, marginRight: 12 },
    payStore: { color: DarkPalette.text, fontSize: 13, fontWeight: '700' },
    payMeta: { color: DarkPalette.textMuted, fontSize: 11, marginTop: 2 },
    emptyText: { color: DarkPalette.textMuted, fontSize: 13 },
    backdrop: { flex: 1, backgroundColor: 'rgba(2,6,23,0.72)', justifyContent: 'flex-end' },
    modalCard: { backgroundColor: DarkPalette.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20, gap: 12, borderTopWidth: 1, borderColor: DarkPalette.border },
    modalTitle: { color: DarkPalette.text, fontSize: 18, fontWeight: '800' },
    catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    catChip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, borderWidth: 1, borderColor: DarkPalette.border, backgroundColor: DarkPalette.surfaceMuted },
    catChipActive: { backgroundColor: DarkPalette.primarySoft, borderColor: DarkPalette.primary },
    catText: { color: DarkPalette.textMuted, fontSize: 11, fontWeight: '700' },
    catTextActive: { color: DarkPalette.primary },
    input: { backgroundColor: DarkPalette.bg, borderWidth: 1, borderColor: DarkPalette.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, color: DarkPalette.text, fontSize: 14 },
    modalBtns: { flexDirection: 'row', gap: 10 },
    cancelBtn: { flex: 1, paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: DarkPalette.border, alignItems: 'center' },
    cancelText: { color: DarkPalette.textMuted, fontWeight: '700' },
    saveBtn: { flex: 1, paddingVertical: 12, borderRadius: 12, backgroundColor: DarkPalette.primary, alignItems: 'center' },
    saveText: { color: '#022c22', fontWeight: '800' },
});
