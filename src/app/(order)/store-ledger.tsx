import { useLocalSearchParams, useRouter } from 'expo-router';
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
import { cardElevation, LightPalette } from '../../constants/enterpriseTheme';
import { useT } from '../../i18n';
import {
    collectStoreDues,
    fetchStoreLedger,
    formatCurrency,
    openWhatsAppMessage,
    updateStore,
} from '../../lib/partnerApi';
import { useSettingsStore } from '../../store/useSettingsStore';
import type { PaymentMode, StoreLedger } from '../../types/partner';

const COLLECT_MODES: PaymentMode[] = ['cash', 'upi', 'cheque'];

export default function StoreLedgerScreen() {
    const router = useRouter();
    const t = useT();
    const { storeId } = useLocalSearchParams<{ storeId: string }>();
    const business = useSettingsStore((s) => s.businessSettings);

    const [ledger, setLedger] = useState<StoreLedger | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [tab, setTab] = useState<'bills' | 'payments'>('bills');

    const [collectOpen, setCollectOpen] = useState(false);
    const [payMode, setPayMode] = useState<PaymentMode>('cash');
    const [payAmount, setPayAmount] = useState('');
    const [payRef, setPayRef] = useState('');
    const [savingPay, setSavingPay] = useState(false);

    const [limitOpen, setLimitOpen] = useState(false);
    const [limitText, setLimitText] = useState('');
    const [savingLimit, setSavingLimit] = useState(false);

    const load = useCallback(async () => {
        if (!storeId) return;
        setLoading(true);
        setError(null);
        try {
            const data = await fetchStoreLedger(storeId);
            setLedger(data);
            setLimitText(String(Number(data.store.credit_limit ?? 0)));
            setPayAmount(
                Number(data.aging.total_due) > 0
                    ? String(Number(data.aging.total_due).toFixed(2))
                    : ''
            );
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to load store ledger.');
        } finally {
            setLoading(false);
        }
    }, [storeId]);

    useEffect(() => {
        if (!storeId) return;
        let active = true;
        fetchStoreLedger(storeId)
            .then((data) => {
                if (!active) return;
                setLedger(data);
                setLimitText(String(Number(data.store.credit_limit ?? 0)));
                setPayAmount(
                    Number(data.aging.total_due) > 0
                        ? String(Number(data.aging.total_due).toFixed(2))
                        : ''
                );
                setError(null);
            })
            .catch((err) => {
                if (!active) return;
                setError(err instanceof Error ? err.message : 'Unable to load store ledger.');
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, [storeId]);

    const handleCollect = async () => {
        if (!storeId || !ledger) return;
        const amount = Number(payAmount);
        if (!Number.isFinite(amount) || amount <= 0) {
            Alert.alert('Invalid Amount', 'Enter a positive amount to collect.');
            return;
        }
        setSavingPay(true);
        try {
            const res = await collectStoreDues(storeId, {
                mode: payMode,
                amount,
                reference_no: payRef.trim() || undefined,
            });
            setCollectOpen(false);
            setPayRef('');
            Alert.alert(
                'Dues Collected',
                `Allocated ${formatCurrency(res.allocated_amount)} across ${res.bills_updated} bill(s).\nRemaining due: ${formatCurrency(res.remaining_store_due)}`
            );
            load();
        } catch (err) {
            Alert.alert('Collection Failed', err instanceof Error ? err.message : 'Try again.');
        } finally {
            setSavingPay(false);
        }
    };

    const handleSaveLimit = async () => {
        if (!storeId) return;
        const nextLimit = Number(limitText);
        if (!Number.isFinite(nextLimit) || nextLimit < 0) {
            Alert.alert('Invalid Limit', 'Enter 0 (unlimited) or a positive amount.');
            return;
        }
        setSavingLimit(true);
        try {
            await updateStore(storeId, { credit_limit: nextLimit });
            setLimitOpen(false);
            load();
        } catch (err) {
            Alert.alert('Update Failed', err instanceof Error ? err.message : 'Try again.');
        } finally {
            setSavingLimit(false);
        }
    };

    const handleWhatsApp = () => {
        if (!ledger) return;
        const due = Number(ledger.aging.total_due);
        const upiNote = business?.upi_id ? `\nUPI ID: ${business.upi_id}` : '';
        const msg =
            `Hello ${ledger.store.name},\n` +
            `This is a gentle reminder from ${business?.company_name ?? 'Your Partner'}.\n` +
            `Your current outstanding balance is ${formatCurrency(due)}.` +
            `${upiNote}\nThank you!`;
        openWhatsAppMessage(ledger.store.phone, msg);
    };

    if (loading && !ledger) {
        return (
            <SafeAreaView style={styles.safeArea}>
                <ActivityIndicator size="large" color={LightPalette.primary} style={{ marginTop: 80 }} />
            </SafeAreaView>
        );
    }

    const store = ledger?.store;
    const aging = ledger?.aging;
    const limit = Number(store?.credit_limit ?? 0);
    const bal = Number(store?.credit_balance ?? 0);
    const pct = limit > 0 ? Math.min(100, Math.round((bal / limit) * 100)) : 0;

    return (
        <SafeAreaView style={styles.safeArea} edges={['top']}>
            <StatusBar style="dark" />
            <View style={styles.topBar}>
                <Pressable onPress={() => router.back()}>
                    <Text style={styles.backText}>← {t('stores')}</Text>
                </Pressable>
                <Text style={styles.title} numberOfLines={1}>
                    {store?.name ?? t('storeLedger')}
                </Text>
                <Pressable
                    onPress={() => {
                        if (!store) return;
                        router.push({
                            pathname: '/(order)/billing',
                            params: { storeId: store.id, storeName: store.name },
                        });
                    }}
                >
                    <Text style={styles.newBillText}>+ Bill</Text>
                </Pressable>
            </View>

            <ScrollView
                contentContainerStyle={styles.content}
                refreshControl={<RefreshControl refreshing={loading} onRefresh={load} />}
            >
                {error ? <Text style={styles.errorText}>{error}</Text> : null}

                {store && aging ? (
                    <>
                        <View style={styles.summaryCard}>
                            <Text style={styles.storeName}>{store.name}</Text>
                            {store.address ? <Text style={styles.meta}>{store.address}</Text> : null}
                            <Text style={styles.meta}>
                                {store.phone ? `📞 ${store.phone}  ` : ''}
                                {store.gstin ? `GSTIN: ${store.gstin}` : 'Unregistered (B2C)'}
                            </Text>

                            <View style={styles.balanceRow}>
                                <View>
                                    <Text style={styles.smallLabel}>{t('creditBalance')}</Text>
                                    <Text style={styles.bigAmt}>{formatCurrency(aging.total_due)}</Text>
                                </View>
                                <Pressable style={styles.limitChip} onPress={() => setLimitOpen(true)}>
                                    <Text style={styles.limitLabel}>{t('creditLimit')}</Text>
                                    <Text style={styles.limitVal}>
                                        {limit > 0 ? formatCurrency(limit) : 'No Limit'} ✎
                                    </Text>
                                </Pressable>
                            </View>

                            {limit > 0 ? (
                                <View style={styles.progressTrack}>
                                    <View
                                        style={[
                                            styles.progressFill,
                                            {
                                                width: `${pct}%`,
                                                backgroundColor: pct >= 90 ? '#dc2626' : '#059669',
                                            },
                                        ]}
                                    />
                                </View>
                            ) : null}

                            <View style={styles.actionsRow}>
                                <Pressable
                                    style={[
                                        styles.actionBtn,
                                        styles.primaryBtn,
                                        Number(aging.total_due) <= 0 && { opacity: 0.45 },
                                    ]}
                                    disabled={Number(aging.total_due) <= 0}
                                    onPress={() => setCollectOpen(true)}
                                >
                                    <Text style={styles.primaryBtnText}>{t('collectDues')}</Text>
                                </Pressable>
                                <Pressable
                                    style={[styles.actionBtn, styles.waBtn]}
                                    onPress={handleWhatsApp}
                                >
                                    <Text style={styles.waBtnText}>WhatsApp</Text>
                                </Pressable>
                            </View>
                        </View>

                        <View style={styles.agingCard}>
                            <Text style={styles.sectionTitle}>Aging Breakdown</Text>
                            <View style={styles.agingGrid}>
                                <View style={styles.agingBox}>
                                    <Text style={styles.agingLabel}>0–7 days</Text>
                                    <Text style={styles.agingVal}>{formatCurrency(aging.days_0_7)}</Text>
                                </View>
                                <View style={styles.agingBox}>
                                    <Text style={styles.agingLabel}>8–30 days</Text>
                                    <Text style={[styles.agingVal, { color: '#b45309' }]}>
                                        {formatCurrency(aging.days_8_30)}
                                    </Text>
                                </View>
                                <View style={styles.agingBox}>
                                    <Text style={styles.agingLabel}>30+ days</Text>
                                    <Text style={[styles.agingVal, { color: '#b91c1c' }]}>
                                        {formatCurrency(aging.days_over_30)}
                                    </Text>
                                </View>
                            </View>
                        </View>

                        <View style={styles.segment}>
                            <Pressable
                                style={[styles.segBtn, tab === 'bills' && styles.segActive]}
                                onPress={() => setTab('bills')}
                            >
                                <Text style={[styles.segText, tab === 'bills' && styles.segTextActive]}>
                                    Bills ({ledger.bills.length})
                                </Text>
                            </Pressable>
                            <Pressable
                                style={[styles.segBtn, tab === 'payments' && styles.segActive]}
                                onPress={() => setTab('payments')}
                            >
                                <Text style={[styles.segText, tab === 'payments' && styles.segTextActive]}>
                                    Payments ({ledger.payments.length})
                                </Text>
                            </Pressable>
                        </View>

                        {tab === 'bills' ? (
                            ledger.bills.length === 0 ? (
                                <Text style={styles.emptyText}>No bills yet for this store.</Text>
                            ) : (
                                ledger.bills.map((b) => {
                                    const due = Math.max(Number(b.grand_total) - Number(b.paid_amount), 0);
                                    return (
                                        <View key={b.id} style={styles.rowCard}>
                                            <View style={styles.rowTop}>
                                                <Text style={styles.rowTitle}>{b.bill_number}</Text>
                                                <Text style={styles.rowStatus}>{b.status.toUpperCase()}</Text>
                                            </View>
                                            <Text style={styles.meta}>
                                                {new Date(b.billed_at).toLocaleDateString()} · Total{' '}
                                                {formatCurrency(b.grand_total)} · Paid {formatCurrency(b.paid_amount)}
                                            </Text>
                                            {b.status !== 'cancelled' && due > 0 ? (
                                                <Text style={styles.dueText}>Due: {formatCurrency(due)}</Text>
                                            ) : null}
                                        </View>
                                    );
                                })
                            )
                        ) : ledger.payments.length === 0 ? (
                            <Text style={styles.emptyText}>No payments recorded yet.</Text>
                        ) : (
                            ledger.payments.map((p) => (
                                <View key={p.id} style={styles.rowCard}>
                                    <View style={styles.rowTop}>
                                        <Text style={styles.rowTitle}>{p.mode.toUpperCase()}</Text>
                                        <Text style={styles.paidAmt}>{formatCurrency(p.amount)}</Text>
                                    </View>
                                    <Text style={styles.meta}>
                                        {new Date(p.collected_at).toLocaleString()}
                                        {p.reference_no ? ` · Ref: ${p.reference_no}` : ''}
                                    </Text>
                                </View>
                            ))
                        )}
                    </>
                ) : null}
            </ScrollView>

            {/* Lump-Sum FIFO Collect Modal */}
            <Modal visible={collectOpen} transparent animationType="slide" onRequestClose={() => setCollectOpen(false)}>
                <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
                    <View style={styles.modalCard}>
                        <Text style={styles.modalTitle}>Lump-Sum Dues Collection</Text>
                        <Text style={styles.meta}>Automatically settles oldest unpaid bills first (FIFO).</Text>
                        <View style={styles.modeRow}>
                            {COLLECT_MODES.map((m) => (
                                <Pressable
                                    key={m}
                                    style={[styles.modeChip, payMode === m && styles.modeChipActive]}
                                    onPress={() => setPayMode(m)}
                                >
                                    <Text style={[styles.modeText, payMode === m && styles.modeTextActive]}>
                                        {m.toUpperCase()}
                                    </Text>
                                </Pressable>
                            ))}
                        </View>
                        <TextInput
                            style={styles.input}
                            value={payAmount}
                            onChangeText={setPayAmount}
                            placeholder="Amount (₹)"
                            keyboardType="decimal-pad"
                        />
                        <TextInput
                            style={styles.input}
                            value={payRef}
                            onChangeText={setPayRef}
                            placeholder="UTR / Cheque Ref (optional)"
                        />
                        <View style={styles.modalBtns}>
                            <Pressable style={styles.cancelBtn} onPress={() => setCollectOpen(false)}>
                                <Text style={styles.cancelText}>{t('cancel')}</Text>
                            </Pressable>
                            <Pressable style={styles.saveBtn} onPress={handleCollect} disabled={savingPay}>
                                <Text style={styles.saveText}>{savingPay ? 'Saving...' : t('save')}</Text>
                            </Pressable>
                        </View>
                    </View>
                </KeyboardAvoidingView>
            </Modal>

            {/* Credit Limit Modal */}
            <Modal visible={limitOpen} transparent animationType="fade" onRequestClose={() => setLimitOpen(false)}>
                <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
                    <View style={styles.modalCard}>
                        <Text style={styles.modalTitle}>Set Store Credit Limit</Text>
                        <Text style={styles.meta}>Enter 0 for no limit.</Text>
                        <TextInput
                            style={styles.input}
                            value={limitText}
                            onChangeText={setLimitText}
                            placeholder="e.g. 25000"
                            keyboardType="decimal-pad"
                        />
                        <View style={styles.modalBtns}>
                            <Pressable style={styles.cancelBtn} onPress={() => setLimitOpen(false)}>
                                <Text style={styles.cancelText}>{t('cancel')}</Text>
                            </Pressable>
                            <Pressable style={styles.saveBtn} onPress={handleSaveLimit} disabled={savingLimit}>
                                <Text style={styles.saveText}>{savingLimit ? 'Saving...' : t('save')}</Text>
                            </Pressable>
                        </View>
                    </View>
                </KeyboardAvoidingView>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: LightPalette.bg },
    topBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: LightPalette.border,
        backgroundColor: '#ffffff',
        gap: 10,
    },
    backText: { color: LightPalette.primaryText, fontWeight: '700', fontSize: 14 },
    title: { flex: 1, textAlign: 'center', color: LightPalette.ink, fontSize: 16, fontWeight: '800' },
    newBillText: { color: '#059669', fontWeight: '800', fontSize: 14 },
    content: { padding: 16, gap: 14, paddingBottom: 40 },
    errorText: { color: '#b91c1c', fontWeight: '600' },
    summaryCard: {
        backgroundColor: '#ffffff',
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: LightPalette.border,
        gap: 8,
        ...cardElevation,
    },
    storeName: { fontSize: 19, fontWeight: '800', color: LightPalette.ink },
    meta: { fontSize: 12, color: LightPalette.textMuted },
    balanceRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 },
    smallLabel: { fontSize: 11, color: LightPalette.textMuted, fontWeight: '600' },
    bigAmt: { fontSize: 24, fontWeight: '800', color: '#b91c1c' },
    limitChip: {
        backgroundColor: '#f8fafc',
        borderWidth: 1,
        borderColor: LightPalette.border,
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 8,
        alignItems: 'flex-end',
    },
    limitLabel: { fontSize: 10, color: LightPalette.textMuted, fontWeight: '600' },
    limitVal: { fontSize: 13, color: LightPalette.ink, fontWeight: '700' },
    progressTrack: { height: 7, borderRadius: 99, backgroundColor: '#e2e8f0', overflow: 'hidden' },
    progressFill: { height: '100%', borderRadius: 99 },
    actionsRow: { flexDirection: 'row', gap: 10, marginTop: 6 },
    actionBtn: { flex: 1, paddingVertical: 11, borderRadius: 12, alignItems: 'center' },
    primaryBtn: { backgroundColor: LightPalette.ink },
    primaryBtnText: { color: '#ffffff', fontWeight: '700', fontSize: 13 },
    waBtn: { backgroundColor: '#dcfce7', borderWidth: 1, borderColor: '#86efac' },
    waBtnText: { color: '#166534', fontWeight: '700', fontSize: 13 },
    agingCard: {
        backgroundColor: '#ffffff',
        borderRadius: 16,
        padding: 14,
        borderWidth: 1,
        borderColor: LightPalette.border,
        gap: 10,
    },
    sectionTitle: { fontSize: 14, fontWeight: '700', color: LightPalette.ink },
    agingGrid: { flexDirection: 'row', gap: 8 },
    agingBox: {
        flex: 1,
        backgroundColor: '#f8fafc',
        borderRadius: 12,
        padding: 10,
        borderWidth: 1,
        borderColor: '#e2e8f0',
    },
    agingLabel: { fontSize: 11, color: LightPalette.textMuted, fontWeight: '600' },
    agingVal: { fontSize: 14, color: LightPalette.ink, fontWeight: '800', marginTop: 2 },
    segment: { flexDirection: 'row', backgroundColor: '#e2e8f0', borderRadius: 12, padding: 4 },
    segBtn: { flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: 'center' },
    segActive: { backgroundColor: '#ffffff' },
    segText: { fontSize: 13, fontWeight: '600', color: LightPalette.textMuted },
    segTextActive: { color: LightPalette.ink, fontWeight: '700' },
    rowCard: {
        backgroundColor: '#ffffff',
        borderRadius: 14,
        padding: 13,
        borderWidth: 1,
        borderColor: LightPalette.border,
        gap: 4,
    },
    rowTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    rowTitle: { fontSize: 14, fontWeight: '700', color: LightPalette.ink },
    rowStatus: { fontSize: 10, fontWeight: '800', color: '#475569' },
    dueText: { fontSize: 12, fontWeight: '700', color: '#b91c1c' },
    paidAmt: { fontSize: 14, fontWeight: '800', color: '#059669' },
    emptyText: { textAlign: 'center', color: LightPalette.textMuted, marginTop: 18 },
    backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center', padding: 20 },
    modalCard: { backgroundColor: '#ffffff', borderRadius: 18, padding: 18, gap: 12 },
    modalTitle: { fontSize: 17, fontWeight: '800', color: LightPalette.ink },
    modeRow: { flexDirection: 'row', gap: 8 },
    modeChip: {
        flex: 1,
        paddingVertical: 8,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: LightPalette.border,
        alignItems: 'center',
    },
    modeChipActive: { backgroundColor: LightPalette.ink, borderColor: LightPalette.ink },
    modeText: { fontSize: 12, fontWeight: '700', color: LightPalette.textMuted },
    modeTextActive: { color: '#ffffff' },
    input: {
        borderWidth: 1,
        borderColor: LightPalette.border,
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 11,
        fontSize: 15,
        color: LightPalette.ink,
        backgroundColor: '#f8fafc',
    },
    modalBtns: { flexDirection: 'row', gap: 10, marginTop: 4 },
    cancelBtn: { flex: 1, paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: LightPalette.border, alignItems: 'center' },
    cancelText: { color: LightPalette.textMuted, fontWeight: '700' },
    saveBtn: { flex: 1, paddingVertical: 12, borderRadius: 12, backgroundColor: '#059669', alignItems: 'center' },
    saveText: { color: '#ffffff', fontWeight: '800' },
});
