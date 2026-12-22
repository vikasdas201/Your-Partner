import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Modal,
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
import { DarkPalette } from '../../constants/enterpriseTheme';
import {
    type StaffMember,
    assignAdminRoute,
    createAdminRoute,
    getAdminStaff,
    updateStaffMember,
} from '../../lib/adminApi';
import { fetchRoutes } from '../../lib/partnerApi';
import type { Route } from '../../types/partner';

const ROLES: StaffMember['role'][] = ['admin', 'order_boy', 'delivery_boy'];

export default function AdminManageScreen() {
    const router = useRouter();
    const [tab, setTab] = useState<'routes' | 'staff'>('routes');
    const [routes, setRoutes] = useState<Route[]>([]);
    const [staff, setStaff] = useState<StaffMember[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [routeModal, setRouteModal] = useState(false);
    const [routeCode, setRouteCode] = useState('');
    const [routeName, setRouteName] = useState('');
    const [savingRoute, setSavingRoute] = useState(false);

    const reload = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const [r, s] = await Promise.all([fetchRoutes(), getAdminStaff()]);
            setRoutes(r);
            setStaff(s);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to load data.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        let active = true;
        Promise.all([fetchRoutes(), getAdminStaff()])
            .then(([r, s]) => {
                if (!active) return;
                setRoutes(r);
                setStaff(s);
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

    const cycleAssignee = async (route: Route, kind: 'order' | 'delivery') => {
        const current = kind === 'order' ? route.assigned_order_boy : route.assigned_delivery_boy;
        const ids: (string | null)[] = [null, ...staff.map((m) => m.id)];
        const idx = ids.indexOf(current);
        const nextId = ids[(idx + 1) % ids.length];
        try {
            const updated = await assignAdminRoute(route.id, {
                assigned_order_boy: kind === 'order' ? nextId : route.assigned_order_boy,
                assigned_delivery_boy:
                    kind === 'delivery' ? nextId : route.assigned_delivery_boy,
            });
            setRoutes((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
        } catch (err) {
            Alert.alert('Assign Failed', err instanceof Error ? err.message : 'Try again.');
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

    const nameOf = (id: string | null) =>
        id ? staff.find((s) => s.id === id)?.full_name ?? 'Assigned' : 'Unassigned';

    return (
        <SafeAreaView style={styles.safeArea} edges={['top']}>
            <StatusBar style="light" />
            <View style={styles.topBar}>
                <View>
                    <Pressable onPress={() => router.back()}>
                        <Text style={styles.backText}>← Overview</Text>
                    </Pressable>
                    <Text style={styles.title}>Routes &amp; Team</Text>
                </View>
                {tab === 'routes' && (
                    <Pressable style={styles.addBtn} onPress={() => setRouteModal(true)}>
                        <Text style={styles.addBtnText}>+ Route</Text>
                    </Pressable>
                )}
            </View>

            <View style={styles.segment}>
                <Pressable
                    style={[styles.segBtn, tab === 'routes' && styles.segActive]}
                    onPress={() => setTab('routes')}
                >
                    <Text style={[styles.segText, tab === 'routes' && styles.segTextActive]}>
                        Routes ({routes.length})
                    </Text>
                </Pressable>
                <Pressable
                    style={[styles.segBtn, tab === 'staff' && styles.segActive]}
                    onPress={() => setTab('staff')}
                >
                    <Text style={[styles.segText, tab === 'staff' && styles.segTextActive]}>
                        Staff ({staff.length})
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

                {loading && routes.length === 0 ? (
                    <ActivityIndicator color={DarkPalette.primary} style={{ marginTop: 40 }} />
                ) : tab === 'routes' ? (
                    routes.map((r) => (
                        <View key={r.id} style={styles.card}>
                            <Text style={styles.cardTitle}>
                                {r.route_code} · {r.name}
                            </Text>
                            <View style={styles.assignRow}>
                                <Pressable
                                    style={styles.assignChip}
                                    onPress={() => cycleAssignee(r, 'order')}
                                >
                                    <Text style={styles.chipLabel}>Order Boy (tap to cycle)</Text>
                                    <Text style={styles.chipVal}>
                                        {nameOf(r.assigned_order_boy)}
                                    </Text>
                                </Pressable>
                                <Pressable
                                    style={styles.assignChip}
                                    onPress={() => cycleAssignee(r, 'delivery')}
                                >
                                    <Text style={styles.chipLabel}>Delivery Boy (tap)</Text>
                                    <Text style={styles.chipVal}>
                                        {nameOf(r.assigned_delivery_boy)}
                                    </Text>
                                </Pressable>
                            </View>
                        </View>
                    ))
                ) : (
                    staff.map((m) => (
                        <View key={m.id} style={styles.card}>
                            <View style={styles.rowBetween}>
                                <View>
                                    <Text style={styles.cardTitle}>{m.full_name}</Text>
                                    <Text style={styles.meta}>
                                        {m.phone ?? 'No phone'} · {m.is_active ? 'Active' : 'Disabled'}
                                    </Text>
                                </View>
                                <Pressable
                                    style={[
                                        styles.statusBtn,
                                        m.is_active ? styles.activePill : styles.disabledPill,
                                    ]}
                                    onPress={() => toggleActive(m)}
                                >
                                    <Text
                                        style={
                                            m.is_active ? styles.activeText : styles.disabledText
                                        }
                                    >
                                        {m.is_active ? 'Disable' : 'Enable'}
                                    </Text>
                                </Pressable>
                            </View>
                            <View style={styles.roleRow}>
                                {ROLES.map((role) => (
                                    <Pressable
                                        key={role}
                                        style={[
                                            styles.roleBtn,
                                            m.role === role && styles.roleBtnActive,
                                        ]}
                                        onPress={() => changeRole(m, role)}
                                    >
                                        <Text
                                            style={[
                                                styles.roleText,
                                                m.role === role && styles.roleTextActive,
                                            ]}
                                        >
                                            {role.replace('_', ' ')}
                                        </Text>
                                    </Pressable>
                                ))}
                            </View>
                        </View>
                    ))
                )}
            </ScrollView>

            <Modal visible={routeModal} transparent animationType="slide">
                <View style={styles.overlay}>
                    <View style={styles.modalCard}>
                        <Text style={styles.modalTitle}>Create Route</Text>
                        <TextInput
                            style={styles.input}
                            placeholder="Route Code (e.g. RT-03)"
                            placeholderTextColor={DarkPalette.textFaint}
                            autoCapitalize="characters"
                            value={routeCode}
                            onChangeText={setRouteCode}
                        />
                        <TextInput
                            style={styles.input}
                            placeholder="Route Name"
                            placeholderTextColor={DarkPalette.textFaint}
                            value={routeName}
                            onChangeText={setRouteName}
                        />
                        <View style={styles.roleRow}>
                            <Pressable
                                style={[styles.roleBtn, { flex: 1 }]}
                                onPress={() => setRouteModal(false)}
                            >
                                <Text style={styles.roleText}>Cancel</Text>
                            </Pressable>
                            <Pressable
                                style={styles.saveBtn}
                                onPress={handleCreateRoute}
                                disabled={savingRoute}
                            >
                                {savingRoute ? (
                                    <ActivityIndicator size="small" color="#052e16" />
                                ) : (
                                    <Text style={styles.saveBtnText}>Save Route</Text>
                                )}
                            </Pressable>
                        </View>
                    </View>
                </View>
            </Modal>
            <AdminTabBar active="manage" />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: DarkPalette.bg },
    topBar: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
    },
    backText: { color: DarkPalette.primaryText, fontSize: 12, fontWeight: '600' },
    title: { color: DarkPalette.text, fontSize: 21, fontWeight: '700' },
    addBtn: {
        backgroundColor: DarkPalette.primary,
        borderRadius: 10,
        paddingHorizontal: 14,
        paddingVertical: 9,
    },
    addBtnText: { color: '#052e16', fontSize: 13, fontWeight: '700' },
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
    card: {
        backgroundColor: DarkPalette.surface,
        borderRadius: 16,
        padding: 15,
        borderWidth: 1,
        borderColor: DarkPalette.border,
        gap: 10,
    },
    cardTitle: { color: DarkPalette.text, fontSize: 15, fontWeight: '700' },
    meta: { color: DarkPalette.textMuted, fontSize: 12 },
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    assignRow: { flexDirection: 'row', gap: 8 },
    assignChip: {
        flex: 1,
        backgroundColor: DarkPalette.bg,
        borderWidth: 1,
        borderColor: DarkPalette.border,
        borderRadius: 10,
        padding: 10,
        gap: 2,
    },
    chipLabel: { color: DarkPalette.textFaint, fontSize: 10, fontWeight: '600' },
    chipVal: { color: DarkPalette.primaryText, fontSize: 12, fontWeight: '700' },
    statusBtn: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, borderWidth: 1 },
    activePill: { backgroundColor: DarkPalette.dangerSoft, borderColor: DarkPalette.dangerBorder },
    disabledPill: {
        backgroundColor: DarkPalette.primarySoft,
        borderColor: DarkPalette.primaryBorder,
    },
    activeText: { color: DarkPalette.dangerText, fontSize: 11, fontWeight: '700' },
    disabledText: { color: DarkPalette.primaryText, fontSize: 11, fontWeight: '700' },
    roleRow: { flexDirection: 'row', gap: 8 },
    roleBtn: {
        flex: 1,
        backgroundColor: DarkPalette.bg,
        borderWidth: 1,
        borderColor: DarkPalette.border,
        borderRadius: 9,
        paddingVertical: 8,
        alignItems: 'center',
    },
    roleBtnActive: {
        backgroundColor: DarkPalette.primarySoft,
        borderColor: DarkPalette.primary,
    },
    roleText: { color: DarkPalette.textMuted, fontSize: 11, fontWeight: '600' },
    roleTextActive: { color: DarkPalette.primaryText, fontWeight: '700' },
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(2, 6, 23, 0.78)',
        justifyContent: 'flex-end',
    },
    modalCard: {
        backgroundColor: DarkPalette.surface,
        borderTopLeftRadius: 22,
        borderTopRightRadius: 22,
        padding: 20,
        gap: 10,
        borderTopWidth: 1,
        borderColor: DarkPalette.border,
    },
    modalTitle: { color: DarkPalette.text, fontSize: 18, fontWeight: '700' },
    input: {
        backgroundColor: DarkPalette.bg,
        color: DarkPalette.text,
        borderRadius: 10,
        borderWidth: 1,
        borderColor: DarkPalette.border,
        paddingHorizontal: 12,
        paddingVertical: 11,
        fontSize: 14,
    },
    saveBtn: {
        flex: 1,
        backgroundColor: DarkPalette.primary,
        borderRadius: 9,
        paddingVertical: 10,
        alignItems: 'center',
    },
    saveBtnText: { color: '#052e16', fontSize: 13, fontWeight: '700' },
});
