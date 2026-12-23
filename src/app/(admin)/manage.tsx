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
import { AdminTabBar } from '../../components/AdminTabBar';
import { StaffPickerModal } from '../../components/StaffPickerModal';
import { DarkPalette } from '../../constants/enterpriseTheme';
import { useT } from '../../i18n';
import {
    type HandoverWorkerRow,
    type StaffMember,
    assignAdminRoute,
    confirmAdminHandover,
    createAdminRoute,
    createStaffMember,
    getAdminHandovers,
    getAdminStaff,
    resetStaffPassword,
    updateStaffMember,
} from '../../lib/adminApi';
import { fetchRoutes, formatCurrency } from '../../lib/partnerApi';
import type { Route } from '../../types/partner';

const ROLES: StaffMember['role'][] = ['admin', 'order_boy', 'delivery_boy'];

export default function AdminManageScreen() {
    const router = useRouter();
    const t = useT();
    const [tab, setTab] = useState<'routes' | 'staff' | 'handovers'>('routes');
    const [routes, setRoutes] = useState<Route[]>([]);
    const [staff, setStaff] = useState<StaffMember[]>([]);
    const [handovers, setHandovers] = useState<HandoverWorkerRow[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [routeModal, setRouteModal] = useState(false);
    const [routeCode, setRouteCode] = useState('');
    const [routeName, setRouteName] = useState('');
    const [savingRoute, setSavingRoute] = useState(false);

    // Staff Picker Modal
    const [pickerState, setPickerState] = useState<{
        route: Route;
        kind: 'order' | 'delivery';
    } | null>(null);

    // Add Staff Modal
    const [staffModal, setStaffModal] = useState(false);
    const [sName, setSName] = useState('');
    const [sEmail, setSEmail] = useState('');
    const [sPassword, setSPassword] = useState('');
    const [sPhone, setSPhone] = useState('');
    const [sRole, setSRole] = useState<StaffMember['role']>('order_boy');
    const [savingStaff, setSavingStaff] = useState(false);

    // Reset Password Modal
    const [resetTarget, setResetTarget] = useState<StaffMember | null>(null);
    const [resetPw, setResetPw] = useState('');
    const [savingReset, setSavingReset] = useState(false);

    // Confirm Handover Modal
    const [handoverTarget, setHandoverTarget] = useState<HandoverWorkerRow | null>(null);
    const [receivedAmt, setReceivedAmt] = useState('');
    const [handoverNotes, setHandoverNotes] = useState('');
    const [savingHandover, setSavingHandover] = useState(false);

    const reload = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const [r, s, h] = await Promise.all([
                fetchRoutes(),
                getAdminStaff(),
                getAdminHandovers(),
            ]);
            setRoutes(r);
            setStaff(s);
            setHandovers(h);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to load data.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        let active = true;
        Promise.all([fetchRoutes(), getAdminStaff(), getAdminHandovers()])
            .then(([r, s, h]) => {
                if (!active) return;
                setRoutes(r);
                setStaff(s);
                setHandovers(h);
                setError(null);
            })
            .catch((err) => {
                if (!active) return;
                setError(err instanceof Error ? err.message : 'Unable to load data.');
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, []);

    const staffName = (id: string | null) =>
        id ? staff.find((s) => s.id === id)?.full_name ?? 'Assigned' : 'Unassigned';

    const handleCreateRoute = async () => {
        if (!routeCode.trim() || !routeName.trim()) {
            Alert.alert('Missing Details', 'Enter both route code and name.');
            return;
        }
        setSavingRoute(true);
        try {
            await createAdminRoute({ route_code: routeCode.trim(), name: routeName.trim() });
            setRouteModal(false);
            setRouteCode('');
            setRouteName('');
            reload();
        } catch (err) {
            Alert.alert('Create Failed', err instanceof Error ? err.message : 'Try again.');
        } finally {
            setSavingRoute(false);
        }
    };

    const handlePickAssignee = async (staffId: string | null) => {
        if (!pickerState) return;
        const { route, kind } = pickerState;
        try {
            const updated = await assignAdminRoute(route.id, {
                assigned_order_boy: kind === 'order' ? staffId : route.assigned_order_boy,
                assigned_delivery_boy:
                    kind === 'delivery' ? staffId : route.assigned_delivery_boy,
            });
            setRoutes((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
        } catch (err) {
            Alert.alert('Assign Failed', err instanceof Error ? err.message : 'Try again.');
        }
    };

    const handleCreateStaff = async () => {
        if (!sName.trim() || !sEmail.trim() || sPassword.length < 6) {
            Alert.alert('Invalid Details', 'Enter name, valid email, and password (6+ chars).');
            return;
        }
        setSavingStaff(true);
        try {
            await createStaffMember({
                full_name: sName.trim(),
                email: sEmail.trim(),
                password: sPassword,
                phone: sPhone.trim() || undefined,
                role: sRole,
            });
            setStaffModal(false);
            setSName('');
            setSEmail('');
            setSPassword('');
            setSPhone('');
            Alert.alert('Staff Created', 'Account is ready to log in.');
            reload();
        } catch (err) {
            Alert.alert('Create Failed', err instanceof Error ? err.message : 'Try again.');
        } finally {
            setSavingStaff(false);
        }
    };

    const handleResetPassword = async () => {
        if (!resetTarget || resetPw.length < 6) {
            Alert.alert('Invalid Password', 'Enter at least 6 characters.');
            return;
        }
        setSavingReset(true);
        try {
            await resetStaffPassword(resetTarget.id, resetPw);
            setResetTarget(null);
            setResetPw('');
            Alert.alert('Password Reset', 'The worker can now log in with the new password.');
        } catch (err) {
            Alert.alert('Reset Failed', err instanceof Error ? err.message : 'Try again.');
        } finally {
            setSavingReset(false);
        }
    };

    const changeRole = async (member: StaffMember, nextRole: StaffMember['role']) => {
        try {
            const updated = await updateStaffMember(member.id, { role: nextRole });
            setStaff((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
        } catch (err) {
            Alert.alert('Update Failed', err instanceof Error ? err.message : 'Try again.');
        }
    };

    const toggleActive = async (member: StaffMember) => {
        try {
            const updated = await updateStaffMember(member.id, { is_active: !member.is_active });
            setStaff((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
        } catch (err) {
            Alert.alert('Update Failed', err instanceof Error ? err.message : 'Try again.');
        }
    };

    const handleConfirmHandover = async () => {
        if (!handoverTarget) return;
        const amt = Number(receivedAmt);
        if (!Number.isFinite(amt) || amt < 0) {
            Alert.alert('Invalid Amount', 'Enter cash physically received.');
            return;
        }
        setSavingHandover(true);
        try {
            await confirmAdminHandover({
                worker_id: handoverTarget.worker_id,
                received_cash: amt,
                notes: handoverNotes.trim() || undefined,
            });
            setHandoverTarget(null);
            setHandoverNotes('');
            Alert.alert('Recorded', 'Cash handover status updated.');
            reload();
        } catch (err) {
            Alert.alert('Failed', err instanceof Error ? err.message : 'Try again.');
        } finally {
            setSavingHandover(false);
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
                    <Text style={styles.title}>Team &amp; Operations</Text>
                </View>
                {tab === 'routes' ? (
                    <Pressable style={styles.addBtn} onPress={() => setRouteModal(true)}>
                        <Text style={styles.addBtnText}>+ Route</Text>
                    </Pressable>
                ) : tab === 'staff' ? (
                    <Pressable style={styles.addBtn} onPress={() => setStaffModal(true)}>
                        <Text style={styles.addBtnText}>+ Staff</Text>
                    </Pressable>
                ) : null}
            </View>

            <View style={styles.segment}>
                {(
                    [
                        { key: 'routes', label: `Routes (${routes.length})` },
                        { key: 'staff', label: `Staff (${staff.length})` },
                        { key: 'handovers', label: t('handovers') },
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
                    <RefreshControl refreshing={loading} onRefresh={reload} tintColor={DarkPalette.primary} />
                }
            >
                {error ? (
                    <View style={styles.errorBox}>
                        <Text style={styles.errorText}>{error}</Text>
                    </View>
                ) : null}

                {loading && routes.length === 0 ? (
                    <ActivityIndicator size="large" color={DarkPalette.primary} style={{ marginTop: 40 }} />
                ) : tab === 'routes' ? (
                    routes.map((route) => (
                        <View key={route.id} style={styles.card}>
                            <Text style={styles.cardTitle}>
                                {route.route_code} — {route.name}
                            </Text>
                            <View style={styles.assignRow}>
                                <Pressable
                                    style={styles.assignBtn}
                                    onPress={() => setPickerState({ route, kind: 'order' })}
                                >
                                    <Text style={styles.assignLabel}>Order Boy</Text>
                                    <Text style={styles.assignVal}>
                                        {staffName(route.assigned_order_boy)} ▾
                                    </Text>
                                </Pressable>
                                <Pressable
                                    style={styles.assignBtn}
                                    onPress={() => setPickerState({ route, kind: 'delivery' })}
                                >
                                    <Text style={styles.assignLabel}>Delivery Boy</Text>
                                    <Text style={styles.assignVal}>
                                        {staffName(route.assigned_delivery_boy)} ▾
                                    </Text>
                                </Pressable>
                            </View>
                        </View>
                    ))
                ) : tab === 'staff' ? (
                    staff.map((m) => (
                        <View key={m.id} style={styles.card}>
                            <View style={styles.rowBetween}>
                                <View style={{ flex: 1 }}>
                                    <Text style={styles.cardTitle}>{m.full_name}</Text>
                                    <Text style={styles.meta}>
                                        {m.email ?? 'No email'}
                                        {m.phone ? ` · ${m.phone}` : ''}
                                    </Text>
                                </View>
                                <Pressable
                                    style={[
                                        styles.statusChip,
                                        m.is_active ? styles.activeChip : styles.disabledChip,
                                    ]}
                                    onPress={() => toggleActive(m)}
                                >
                                    <Text
                                        style={{
                                            fontSize: 11,
                                            fontWeight: '700',
                                            color: m.is_active ? '#34d399' : '#f87171',
                                        }}
                                    >
                                        {m.is_active ? 'Active' : 'Disabled'}
                                    </Text>
                                </Pressable>
                            </View>
                            <View style={styles.roleRow}>
                                {ROLES.map((r) => (
                                    <Pressable
                                        key={r}
                                        style={[styles.roleChip, m.role === r && styles.roleChipActive]}
                                        onPress={() => changeRole(m, r)}
                                    >
                                        <Text
                                            style={[
                                                styles.roleText,
                                                m.role === r && styles.roleTextActive,
                                            ]}
                                        >
                                            {r.replace('_', ' ')}
                                        </Text>
                                    </Pressable>
                                ))}
                            </View>
                            <Pressable
                                style={styles.resetBtn}
                                onPress={() => {
                                    setResetTarget(m);
                                    setResetPw('');
                                }}
                            >
                                <Text style={styles.resetBtnText}>{t('resetPassword')}</Text>
                            </Pressable>
                        </View>
                    ))
                ) : handovers.length === 0 ? (
                    <Text style={styles.empty}>No field staff found.</Text>
                ) : (
                    handovers.map((h) => {
                        const badgeColor =
                            h.status === 'confirmed'
                                ? '#34d399'
                                : h.status === 'discrepancy'
                                  ? '#f87171'
                                  : '#fbbf24';
                        return (
                            <View key={h.worker_id} style={styles.card}>
                                <View style={styles.rowBetween}>
                                    <Text style={styles.cardTitle}>{h.full_name}</Text>
                                    <Text style={{ color: badgeColor, fontSize: 11, fontWeight: '800' }}>
                                        {h.status.toUpperCase()}
                                    </Text>
                                </View>
                                <Text style={styles.meta}>
                                    Cash {formatCurrency(h.cash_collected)} − Exp{' '}
                                    {formatCurrency(h.expenses_total)} · UPI {formatCurrency(h.upi_collected)}
                                </Text>
                                <Text style={styles.expectedText}>
                                    Net Expected Cash: {formatCurrency(h.net_expected_cash)}
                                </Text>
                                {h.received_cash !== null ? (
                                    <Text style={styles.meta}>
                                        Received: {formatCurrency(h.received_cash)} · Diff:{' '}
                                        {formatCurrency(h.difference_amount)}
                                    </Text>
                                ) : null}
                                <Pressable
                                    style={styles.confirmBtn}
                                    onPress={() => {
                                        setHandoverTarget(h);
                                        setReceivedAmt(String(Number(h.net_expected_cash).toFixed(2)));
                                        setHandoverNotes(h.notes ?? '');
                                    }}
                                >
                                    <Text style={styles.confirmBtnText}>
                                        {h.status === 'pending' ? 'Confirm Handover' : 'Update Handover'}
                                    </Text>
                                </Pressable>
                            </View>
                        );
                    })
                )}
            </ScrollView>

            <AdminTabBar active="manage" />

            <StaffPickerModal
                visible={Boolean(pickerState)}
                title={
                    pickerState?.kind === 'order'
                        ? `Assign Order Boy (${pickerState.route.route_code})`
                        : `Assign Delivery Boy (${pickerState?.route.route_code ?? ''})`
                }
                staff={staff}
                selectedId={
                    pickerState
                        ? pickerState.kind === 'order'
                            ? pickerState.route.assigned_order_boy
                            : pickerState.route.assigned_delivery_boy
                        : null
                }
                onSelect={handlePickAssignee}
                onClose={() => setPickerState(null)}
            />

            {/* Create Route Modal */}
            <Modal visible={routeModal} transparent animationType="slide" onRequestClose={() => setRouteModal(false)}>
                <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
                    <View style={styles.modalCard}>
                        <Text style={styles.modalTitle}>Create Route</Text>
                        <TextInput style={styles.input} value={routeCode} onChangeText={setRouteCode} placeholder="Route Code (e.g. RT-05)" placeholderTextColor="#64748b" />
                        <TextInput style={styles.input} value={routeName} onChangeText={setRouteName} placeholder="Route Name" placeholderTextColor="#64748b" />
                        <View style={styles.modalBtns}>
                            <Pressable style={styles.cancelBtn} onPress={() => setRouteModal(false)}>
                                <Text style={styles.cancelText}>{t('cancel')}</Text>
                            </Pressable>
                            <Pressable style={styles.saveBtn} onPress={handleCreateRoute} disabled={savingRoute}>
                                <Text style={styles.saveText}>{savingRoute ? 'Saving...' : 'Create'}</Text>
                            </Pressable>
                        </View>
                    </View>
                </KeyboardAvoidingView>
            </Modal>

            {/* Create Staff Modal */}
            <Modal visible={staffModal} transparent animationType="slide" onRequestClose={() => setStaffModal(false)}>
                <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
                    <View style={styles.modalCard}>
                        <Text style={styles.modalTitle}>{t('addStaff')}</Text>
                        <TextInput style={styles.input} value={sName} onChangeText={setSName} placeholder="Full Name *" placeholderTextColor="#64748b" />
                        <TextInput style={styles.input} value={sEmail} onChangeText={setSEmail} placeholder="Email *" autoCapitalize="none" keyboardType="email-address" placeholderTextColor="#64748b" />
                        <TextInput style={styles.input} value={sPassword} onChangeText={setSPassword} placeholder="Initial Password (6+ chars) *" secureTextEntry placeholderTextColor="#64748b" />
                        <TextInput style={styles.input} value={sPhone} onChangeText={setSPhone} placeholder="Phone (optional)" keyboardType="phone-pad" placeholderTextColor="#64748b" />
                        <View style={styles.roleRow}>
                            {ROLES.map((r) => (
                                <Pressable key={r} style={[styles.roleChip, sRole === r && styles.roleChipActive]} onPress={() => setSRole(r)}>
                                    <Text style={[styles.roleText, sRole === r && styles.roleTextActive]}>
                                        {r.replace('_', ' ')}
                                    </Text>
                                </Pressable>
                            ))}
                        </View>
                        <View style={styles.modalBtns}>
                            <Pressable style={styles.cancelBtn} onPress={() => setStaffModal(false)}>
                                <Text style={styles.cancelText}>{t('cancel')}</Text>
                            </Pressable>
                            <Pressable style={styles.saveBtn} onPress={handleCreateStaff} disabled={savingStaff}>
                                <Text style={styles.saveText}>{savingStaff ? 'Creating...' : 'Create Staff'}</Text>
                            </Pressable>
                        </View>
                    </View>
                </KeyboardAvoidingView>
            </Modal>

            {/* Reset Password Modal */}
            <Modal visible={Boolean(resetTarget)} transparent animationType="fade" onRequestClose={() => setResetTarget(null)}>
                <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
                    <View style={styles.modalCard}>
                        <Text style={styles.modalTitle}>Reset Password · {resetTarget?.full_name}</Text>
                        <TextInput style={styles.input} value={resetPw} onChangeText={setResetPw} placeholder="New Password (6+ chars)" secureTextEntry placeholderTextColor="#64748b" />
                        <View style={styles.modalBtns}>
                            <Pressable style={styles.cancelBtn} onPress={() => setResetTarget(null)}>
                                <Text style={styles.cancelText}>{t('cancel')}</Text>
                            </Pressable>
                            <Pressable style={styles.saveBtn} onPress={handleResetPassword} disabled={savingReset}>
                                <Text style={styles.saveText}>{savingReset ? 'Resetting...' : 'Reset'}</Text>
                            </Pressable>
                        </View>
                    </View>
                </KeyboardAvoidingView>
            </Modal>

            {/* Confirm Cash Handover Modal */}
            <Modal visible={Boolean(handoverTarget)} transparent animationType="slide" onRequestClose={() => setHandoverTarget(null)}>
                <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.backdrop}>
                    <View style={styles.modalCard}>
                        <Text style={styles.modalTitle}>Confirm Cash Handover</Text>
                        <Text style={styles.meta}>
                            {handoverTarget?.full_name} · Expected{' '}
                            {formatCurrency(handoverTarget?.net_expected_cash)}
                        </Text>
                        <TextInput style={styles.input} value={receivedAmt} onChangeText={setReceivedAmt} placeholder="Cash Physically Received (₹)" keyboardType="decimal-pad" placeholderTextColor="#64748b" />
                        <TextInput style={styles.input} value={handoverNotes} onChangeText={setHandoverNotes} placeholder="Notes (optional)" placeholderTextColor="#64748b" />
                        <View style={styles.modalBtns}>
                            <Pressable style={styles.cancelBtn} onPress={() => setHandoverTarget(null)}>
                                <Text style={styles.cancelText}>{t('cancel')}</Text>
                            </Pressable>
                            <Pressable style={styles.saveBtn} onPress={handleConfirmHandover} disabled={savingHandover}>
                                <Text style={styles.saveText}>{savingHandover ? 'Saving...' : 'Confirm'}</Text>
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
    topBar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 18, paddingVertical: 14 },
    backText: { color: DarkPalette.primary, fontSize: 13, fontWeight: '700' },
    title: { color: DarkPalette.text, fontSize: 21, fontWeight: '800', marginTop: 2 },
    addBtn: { backgroundColor: DarkPalette.primary, borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8 },
    addBtnText: { color: '#022c22', fontWeight: '800', fontSize: 12 },
    segment: { flexDirection: 'row', marginHorizontal: 16, backgroundColor: DarkPalette.surface, borderRadius: 12, padding: 4, borderWidth: 1, borderColor: DarkPalette.border },
    segBtn: { flex: 1, paddingVertical: 8, borderRadius: 9, alignItems: 'center' },
    segActive: { backgroundColor: DarkPalette.primarySoft },
    segText: { color: DarkPalette.textMuted, fontSize: 12, fontWeight: '700' },
    segTextActive: { color: DarkPalette.primary },
    content: { padding: 16, gap: 12, paddingBottom: 32 },
    errorBox: { backgroundColor: DarkPalette.dangerSoft, borderColor: DarkPalette.dangerBorder, borderWidth: 1, borderRadius: 12, padding: 12 },
    errorText: { color: DarkPalette.dangerText, fontSize: 13 },
    empty: { color: DarkPalette.textMuted, textAlign: 'center', marginTop: 40 },
    card: { backgroundColor: DarkPalette.surface, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: DarkPalette.border, gap: 10 },
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10 },
    cardTitle: { color: DarkPalette.text, fontSize: 15, fontWeight: '800' },
    meta: { color: DarkPalette.textMuted, fontSize: 12 },
    expectedText: { color: DarkPalette.primary, fontSize: 14, fontWeight: '800' },
    assignRow: { flexDirection: 'row', gap: 10 },
    assignBtn: { flex: 1, backgroundColor: DarkPalette.bg, borderRadius: 10, padding: 10, borderWidth: 1, borderColor: DarkPalette.border, gap: 2 },
    assignLabel: { color: DarkPalette.textMuted, fontSize: 10, fontWeight: '700', textTransform: 'uppercase' },
    assignVal: { color: DarkPalette.text, fontSize: 13, fontWeight: '700' },
    statusChip: { borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, borderWidth: 1 },
    activeChip: { backgroundColor: DarkPalette.primarySoft, borderColor: DarkPalette.primaryBorder },
    disabledChip: { backgroundColor: DarkPalette.dangerSoft, borderColor: DarkPalette.dangerBorder },
    roleRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
    roleChip: { paddingHorizontal: 10, paddingVertical: 6, borderRadius: 999, backgroundColor: DarkPalette.bg, borderWidth: 1, borderColor: DarkPalette.border },
    roleChipActive: { backgroundColor: DarkPalette.primarySoft, borderColor: DarkPalette.primary },
    roleText: { color: DarkPalette.textMuted, fontSize: 11, fontWeight: '700', textTransform: 'capitalize' },
    roleTextActive: { color: DarkPalette.primary },
    resetBtn: { alignSelf: 'flex-start', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 8, backgroundColor: DarkPalette.surfaceMuted, borderWidth: 1, borderColor: DarkPalette.border },
    resetBtnText: { color: '#93c5fd', fontSize: 11, fontWeight: '700' },
    confirmBtn: { backgroundColor: DarkPalette.primary, borderRadius: 10, paddingVertical: 10, alignItems: 'center' },
    confirmBtnText: { color: '#022c22', fontWeight: '800', fontSize: 13 },
    backdrop: { flex: 1, backgroundColor: 'rgba(2,6,23,0.72)', justifyContent: 'flex-end' },
    modalCard: { backgroundColor: DarkPalette.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20, gap: 12, borderTopWidth: 1, borderColor: DarkPalette.border },
    modalTitle: { color: DarkPalette.text, fontSize: 18, fontWeight: '800' },
    input: { backgroundColor: DarkPalette.bg, borderWidth: 1, borderColor: DarkPalette.border, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 11, color: DarkPalette.text, fontSize: 14 },
    modalBtns: { flexDirection: 'row', gap: 10 },
    cancelBtn: { flex: 1, paddingVertical: 12, borderRadius: 12, borderWidth: 1, borderColor: DarkPalette.border, alignItems: 'center' },
    cancelText: { color: DarkPalette.textMuted, fontWeight: '700' },
    saveBtn: { flex: 1, paddingVertical: 12, borderRadius: 12, backgroundColor: DarkPalette.primary, alignItems: 'center' },
    saveText: { color: '#022c22', fontWeight: '800' },
});
