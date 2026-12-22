import Constants from 'expo-constants';
import * as Network from 'expo-network';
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
import {
    cardElevation,
    DarkPalette,
    LightPalette,
} from '../constants/enterpriseTheme';
import { API_BASE_URL, apiRequest } from '../lib/api';
import {
    changeMyPassword,
    fetchSessionMe,
    signOutAndClear,
    updateMyProfile,
} from '../lib/auth';
import { usePartnerStore } from '../store/usePartnerStore';
import type { UserRole } from '../types/partner';

const ROLE_LABELS: Record<UserRole, string> = {
    admin: 'Admin',
    order_boy: 'Order Boy',
    delivery_boy: 'Delivery Boy',
};

function getInitials(name?: string | null): string {
    if (!name) return 'YP';
    const parts = name.trim().split(/\s+/).slice(0, 2);
    return parts.map((p) => p[0]?.toUpperCase() ?? '').join('') || 'YP';
}

export default function ProfileScreen() {
    const router = useRouter();
    const profile = usePartnerStore((state) => state.profile);
    const assignedRoutes = usePartnerStore((state) => state.assignedRoutes);
    const selectedRoute = usePartnerStore((state) => state.selectedRoute);
    const setProfile = usePartnerStore((state) => state.setProfile);
    const setAssignedRoutes = usePartnerStore((state) => state.setAssignedRoutes);
    const setSelectedRoute = usePartnerStore((state) => state.setSelectedRoute);
    const queue = usePartnerStore((state) => state.queue);
    const isSyncing = usePartnerStore((state) => state.isSyncing);
    const lastSyncError = usePartnerStore((state) => state.lastSyncError);
    const lastSyncedAt = usePartnerStore((state) => state.lastSyncedAt);
    const flushQueue = usePartnerStore((state) => state.flushQueue);
    const clearQueue = usePartnerStore((state) => state.clearQueue);

    const isDark = profile?.role === 'admin';
    const c = isDark ? DarkPalette : LightPalette;
    const cardBg = isDark ? DarkPalette.surface : LightPalette.surface;
    const inputBg = isDark ? DarkPalette.bg : LightPalette.bg;
    const primaryTextOnBtn = isDark ? '#052e16' : '#ffffff';

    const [refreshing, setRefreshing] = useState(false);
    const [online, setOnline] = useState<boolean | null>(null);
    const [pinging, setPinging] = useState(false);
    const [pingResult, setPingResult] = useState<string | null>(null);
    const [signingOut, setSigningOut] = useState(false);

    // Edit Profile Modal
    const [editModal, setEditModal] = useState(false);
    const [editName, setEditName] = useState('');
    const [editPhone, setEditPhone] = useState('');
    const [savingProfile, setSavingProfile] = useState(false);

    // Change Password Modal
    const [pwModal, setPwModal] = useState(false);
    const [currentPw, setCurrentPw] = useState('');
    const [newPw, setNewPw] = useState('');
    const [confirmPw, setConfirmPw] = useState('');
    const [showPw, setShowPw] = useState(false);
    const [savingPw, setSavingPw] = useState(false);

    const checkNetwork = useCallback(() => {
        Network.getNetworkStateAsync()
            .then((net) => {
                setOnline(Boolean(net.isConnected && net.isInternetReachable !== false));
            })
            .catch(() => setOnline(null));
    }, []);

    useEffect(() => {
        checkNetwork();
        const sub = Network.addNetworkStateListener((net) => {
            setOnline(Boolean(net.isConnected && net.isInternetReachable !== false));
        });
        return () => sub.remove();
    }, [checkNetwork]);

    const handleRefreshProfile = async () => {
        setRefreshing(true);
        checkNetwork();
        try {
            const me = await fetchSessionMe();
            setProfile(me.profile);
            setAssignedRoutes(me.routes);
        } catch (err) {
            Alert.alert(
                'Refresh Failed',
                err instanceof Error ? err.message : 'Unable to refresh profile.'
            );
        } finally {
            setRefreshing(false);
        }
    };

    const openEditProfile = () => {
        setEditName(profile?.full_name ?? '');
        setEditPhone(profile?.phone ?? '');
        setEditModal(true);
    };

    const handleSaveProfile = async () => {
        const cleanName = editName.trim();
        if (!cleanName) {
            Alert.alert('Missing Name', 'Full name cannot be empty.');
            return;
        }
        setSavingProfile(true);
        try {
            const me = await updateMyProfile({
                full_name: cleanName,
                phone: editPhone.trim() || undefined,
            });
            setProfile(me.profile);
            setAssignedRoutes(me.routes);
            setEditModal(false);
            Alert.alert('Profile Updated', 'Your details have been saved.');
        } catch (err) {
            Alert.alert(
                'Update Failed',
                err instanceof Error ? err.message : 'Could not update profile.'
            );
        } finally {
            setSavingProfile(false);
        }
    };

    const handleChangePassword = async () => {
        if (!currentPw || !newPw) {
            Alert.alert('Missing Fields', 'Enter your current and new password.');
            return;
        }
        if (newPw.length < 6) {
            Alert.alert('Too Short', 'New password must be at least 6 characters.');
            return;
        }
        if (newPw !== confirmPw) {
            Alert.alert('Mismatch', 'New password and confirm password do not match.');
            return;
        }
        setSavingPw(true);
        try {
            await changeMyPassword({ current_password: currentPw, new_password: newPw });
            setPwModal(false);
            setCurrentPw('');
            setNewPw('');
            setConfirmPw('');
            Alert.alert('Password Changed', 'Your password has been updated.');
        } catch (err) {
            Alert.alert(
                'Password Error',
                err instanceof Error ? err.message : 'Could not change password.'
            );
        } finally {
            setSavingPw(false);
        }
    };

    const handleSyncNow = async () => {
        await flushQueue();
        const remaining = usePartnerStore.getState().queue.length;
        const syncErr = usePartnerStore.getState().lastSyncError;
        if (remaining === 0) {
            Alert.alert('Sync Complete', 'All offline actions are uploaded.');
        } else {
            Alert.alert(
                'Sync Incomplete',
                syncErr ?? `${remaining} item(s) still pending upload.`
            );
        }
    };

    const handleClearQueue = () => {
        Alert.alert(
            'Discard Offline Queue?',
            `This permanently removes ${queue.length} unsynced item(s) stored on this device. Only use this if instructed by admin.`,
            [
                { text: 'Cancel', style: 'cancel' },
                { text: 'Discard', style: 'destructive', onPress: clearQueue },
            ]
        );
    };

    const handleTestServer = async () => {
        setPinging(true);
        setPingResult(null);
        const start = Date.now();
        try {
            await apiRequest('/api/health', { auth: false });
            const ms = Date.now() - start;
            setPingResult(`Connected · ${ms} ms`);
        } catch (err) {
            setPingResult(
                err instanceof Error ? err.message : 'Server unreachable'
            );
        } finally {
            setPinging(false);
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
                `${queue.length} item(s) are saved locally. Signing out keeps them safely on this device until synced.`,
                [
                    { text: 'Cancel', style: 'cancel' },
                    { text: 'Sign Out', style: 'destructive', onPress: doSignOut },
                ]
            );
            return;
        }
        doSignOut();
    };

    const appVersion = Constants.expoConfig?.version ?? '1.0.0';
    const shortId = profile?.id ? `${profile.id.slice(0, 8)}...` : '—';

    return (
        <SafeAreaView style={[styles.safeArea, { backgroundColor: c.bg }]} edges={['top']}>
            <StatusBar style={isDark ? 'light' : 'dark'} />
            <View style={styles.topBar}>
                <Pressable onPress={() => router.back()} style={styles.backWrap}>
                    <Text style={[styles.backText, { color: c.primaryText }]}>← Back</Text>
                </Pressable>
                <Text style={[styles.topTitle, { color: c.text }]}>Profile &amp; Settings</Text>
                <View style={styles.backWrap} />
            </View>

            <ScrollView
                contentContainerStyle={styles.content}
                refreshControl={
                    <RefreshControl
                        refreshing={refreshing}
                        onRefresh={handleRefreshProfile}
                        tintColor={c.primary}
                    />
                }
            >
                {/* Identity Hero */}
                <View
                    style={[
                        styles.card,
                        { backgroundColor: cardBg, borderColor: c.border },
                        !isDark && cardElevation,
                    ]}
                >
                    <View style={styles.heroRow}>
                        <View
                            style={[
                                styles.avatarLg,
                                {
                                    backgroundColor: isDark
                                        ? DarkPalette.primary
                                        : LightPalette.ink,
                                },
                            ]}
                        >
                            <Text
                                style={[
                                    styles.avatarLgText,
                                    { color: isDark ? '#052e16' : '#10b981' },
                                ]}
                            >
                                {getInitials(profile?.full_name)}
                            </Text>
                        </View>
                        <View style={styles.heroInfo}>
                            <Text style={[styles.userName, { color: c.text }]}>
                                {profile?.full_name ?? 'User'}
                            </Text>
                            <Text style={[styles.userPhone, { color: c.textMuted }]}>
                                {profile?.phone ?? 'No phone added'}
                            </Text>
                            <View style={styles.pillRow}>
                                <View
                                    style={[
                                        styles.pill,
                                        {
                                            backgroundColor: c.primarySoft,
                                            borderColor: c.primaryBorder,
                                        },
                                    ]}
                                >
                                    <Text style={[styles.pillText, { color: c.primaryText }]}>
                                        {profile ? ROLE_LABELS[profile.role] : 'Staff'}
                                    </Text>
                                </View>
                                <View
                                    style={[
                                        styles.pill,
                                        {
                                            backgroundColor: online
                                                ? c.primarySoft
                                                : c.warningSoft,
                                            borderColor: online
                                                ? c.primaryBorder
                                                : c.warningBorder,
                                        },
                                    ]}
                                >
                                    <Text
                                        style={[
                                            styles.pillText,
                                            {
                                                color: online
                                                    ? c.primaryText
                                                    : c.warningText,
                                            },
                                        ]}
                                    >
                                        {online === null
                                            ? 'Checking...'
                                            : online
                                              ? 'Online'
                                              : 'Offline'}
                                    </Text>
                                </View>
                            </View>
                        </View>
                    </View>

                    <View style={styles.actionsRow}>
                        <Pressable
                            style={[styles.primaryBtn, { backgroundColor: c.primary }]}
                            onPress={openEditProfile}
                        >
                            <Text style={[styles.primaryBtnText, { color: primaryTextOnBtn }]}>
                                Edit Profile
                            </Text>
                        </Pressable>
                        <Pressable
                            style={[
                                styles.secondaryBtn,
                                { backgroundColor: inputBg, borderColor: c.border },
                            ]}
                            onPress={() => setPwModal(true)}
                        >
                            <Text style={[styles.secondaryBtnText, { color: c.text }]}>
                                Password
                            </Text>
                        </Pressable>
                    </View>
                </View>

                {/* Assigned Routes */}
                <View
                    style={[
                        styles.card,
                        { backgroundColor: cardBg, borderColor: c.border },
                        !isDark && cardElevation,
                    ]}
                >
                    <Text style={[styles.sectionLabel, { color: c.textMuted }]}>
                        Assigned Routes ({assignedRoutes.length})
                    </Text>
                    {assignedRoutes.length === 0 ? (
                        <Text style={[styles.metaText, { color: c.textMuted }]}>
                            No routes assigned yet. Contact your admin.
                        </Text>
                    ) : (
                        assignedRoutes.map((r) => {
                            const active = selectedRoute?.id === r.id;
                            return (
                                <Pressable
                                    key={r.id}
                                    style={[
                                        styles.routeRow,
                                        {
                                            backgroundColor: active ? c.primarySoft : inputBg,
                                            borderColor: active ? c.primary : c.border,
                                        },
                                    ]}
                                    onPress={() => setSelectedRoute(r)}
                                >
                                    <View style={styles.routeInfo}>
                                        <Text style={[styles.routeCode, { color: c.text }]}>
                                            {r.route_code}
                                        </Text>
                                        <Text style={[styles.metaText, { color: c.textMuted }]}>
                                            {r.name}
                                        </Text>
                                    </View>
                                    <Text
                                        style={[
                                            styles.routeStatus,
                                            { color: active ? c.primaryText : c.textMuted },
                                        ]}
                                    >
                                        {active ? 'Active' : 'Use'}
                                    </Text>
                                </Pressable>
                            );
                        })
                    )}
                </View>

                {/* Offline Sync & Queue */}
                <View
                    style={[
                        styles.card,
                        { backgroundColor: cardBg, borderColor: c.border },
                        !isDark && cardElevation,
                    ]}
                >
                    <View style={styles.rowBetween}>
                        <Text style={[styles.sectionLabel, { color: c.textMuted }]}>
                            Offline Sync &amp; Queue
                        </Text>
                        <Text
                            style={[
                                styles.countBadge,
                                {
                                    color:
                                        queue.length > 0 ? c.warningText : c.primaryText,
                                },
                            ]}
                        >
                            {queue.length} Pending
                        </Text>
                    </View>
                    <View style={styles.infoRow}>
                        <Text style={[styles.infoLabel, { color: c.textMuted }]}>Last Synced</Text>
                        <Text style={[styles.infoVal, { color: c.text }]}>
                            {lastSyncedAt
                                ? new Date(lastSyncedAt).toLocaleString()
                                : 'Not synced yet'}
                        </Text>
                    </View>
                    {lastSyncError ? (
                        <Text style={[styles.errNote, { color: c.dangerText }]}>
                            Last error: {lastSyncError}
                        </Text>
                    ) : null}
                    <View style={styles.actionsRow}>
                        <Pressable
                            style={[
                                styles.primaryBtn,
                                { backgroundColor: c.primary },
                                (queue.length === 0 || isSyncing) && styles.disabled,
                            ]}
                            onPress={handleSyncNow}
                            disabled={queue.length === 0 || isSyncing}
                        >
                            {isSyncing ? (
                                <ActivityIndicator size="small" color={primaryTextOnBtn} />
                            ) : (
                                <Text style={[styles.primaryBtnText, { color: primaryTextOnBtn }]}>
                                    Sync Now
                                </Text>
                            )}
                        </Pressable>
                        {queue.length > 0 && (
                            <Pressable
                                style={[
                                    styles.secondaryBtn,
                                    {
                                        backgroundColor: c.dangerSoft,
                                        borderColor: c.dangerBorder,
                                    },
                                ]}
                                onPress={handleClearQueue}
                            >
                                <Text style={[styles.secondaryBtnText, { color: c.dangerText }]}>
                                    Discard
                                </Text>
                            </Pressable>
                        )}
                    </View>
                </View>

                {/* App & Server Diagnostics */}
                <View
                    style={[
                        styles.card,
                        { backgroundColor: cardBg, borderColor: c.border },
                        !isDark && cardElevation,
                    ]}
                >
                    <Text style={[styles.sectionLabel, { color: c.textMuted }]}>
                        App &amp; Server Info
                    </Text>
                    <View style={styles.infoRow}>
                        <Text style={[styles.infoLabel, { color: c.textMuted }]}>Account ID</Text>
                        <Text style={[styles.infoVal, { color: c.text }]}>{shortId}</Text>
                    </View>
                    <View style={styles.infoRow}>
                        <Text style={[styles.infoLabel, { color: c.textMuted }]}>Status</Text>
                        <Text style={[styles.infoVal, { color: c.primaryText }]}>
                            {profile?.is_active ? 'Active' : 'Disabled'}
                        </Text>
                    </View>
                    <View style={styles.infoRow}>
                        <Text style={[styles.infoLabel, { color: c.textMuted }]}>Version</Text>
                        <Text style={[styles.infoVal, { color: c.text }]}>
                            v{appVersion} · {Platform.OS.toUpperCase()}
                        </Text>
                    </View>
                    <View style={styles.infoRow}>
                        <Text style={[styles.infoLabel, { color: c.textMuted }]}>API Host</Text>
                        <Text
                            style={[styles.infoVal, styles.apiVal, { color: c.text }]}
                            numberOfLines={1}
                        >
                            {API_BASE_URL}
                        </Text>
                    </View>

                    <Pressable
                        style={[
                            styles.secondaryBtn,
                            { backgroundColor: inputBg, borderColor: c.border, marginTop: 4 },
                        ]}
                        onPress={handleTestServer}
                        disabled={pinging}
                    >
                        {pinging ? (
                            <ActivityIndicator size="small" color={c.text} />
                        ) : (
                            <Text style={[styles.secondaryBtnText, { color: c.text }]}>
                                Test Server Connection
                            </Text>
                        )}
                    </Pressable>
                    {pingResult ? (
                        <Text
                            style={[
                                styles.pingNote,
                                {
                                    color: pingResult.startsWith('Connected')
                                        ? c.primaryText
                                        : c.dangerText,
                                },
                            ]}
                        >
                            {pingResult}
                        </Text>
                    ) : null}
                </View>

                {/* Sign Out */}
                <Pressable
                    style={[
                        styles.signOutBtn,
                        { backgroundColor: c.dangerSoft, borderColor: c.dangerBorder },
                        signingOut && styles.disabled,
                    ]}
                    onPress={handleSignOut}
                    disabled={signingOut}
                >
                    {signingOut ? (
                        <ActivityIndicator size="small" color={c.dangerText} />
                    ) : (
                        <Text style={[styles.signOutText, { color: c.dangerText }]}>
                            Sign Out
                        </Text>
                    )}
                </Pressable>
            </ScrollView>

            {/* Edit Profile Modal */}
            <Modal visible={editModal} transparent animationType="slide">
                <KeyboardAvoidingView
                    style={styles.overlay}
                    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                >
                    <View style={[styles.modalCard, { backgroundColor: cardBg, borderColor: c.border }]}>
                        <Text style={[styles.modalTitle, { color: c.text }]}>Edit Profile</Text>
                        <Text style={[styles.label, { color: c.textSecondary }]}>Full Name *</Text>
                        <TextInput
                            style={[
                                styles.input,
                                { backgroundColor: inputBg, color: c.text, borderColor: c.border },
                            ]}
                            value={editName}
                            onChangeText={setEditName}
                            placeholder="Your full name"
                            placeholderTextColor={c.textFaint}
                        />
                        <Text style={[styles.label, { color: c.textSecondary }]}>Phone Number</Text>
                        <TextInput
                            style={[
                                styles.input,
                                { backgroundColor: inputBg, color: c.text, borderColor: c.border },
                            ]}
                            value={editPhone}
                            onChangeText={setEditPhone}
                            placeholder="9876543210"
                            placeholderTextColor={c.textFaint}
                            keyboardType="phone-pad"
                        />
                        <View style={styles.actionsRow}>
                            <Pressable
                                style={[
                                    styles.secondaryBtn,
                                    { backgroundColor: inputBg, borderColor: c.border },
                                ]}
                                onPress={() => setEditModal(false)}
                            >
                                <Text style={[styles.secondaryBtnText, { color: c.text }]}>
                                    Cancel
                                </Text>
                            </Pressable>
                            <Pressable
                                style={[styles.primaryBtn, { backgroundColor: c.primary }]}
                                onPress={handleSaveProfile}
                                disabled={savingProfile}
                            >
                                {savingProfile ? (
                                    <ActivityIndicator size="small" color={primaryTextOnBtn} />
                                ) : (
                                    <Text
                                        style={[styles.primaryBtnText, { color: primaryTextOnBtn }]}
                                    >
                                        Save
                                    </Text>
                                )}
                            </Pressable>
                        </View>
                    </View>
                </KeyboardAvoidingView>
            </Modal>

            {/* Change Password Modal */}
            <Modal visible={pwModal} transparent animationType="slide">
                <KeyboardAvoidingView
                    style={styles.overlay}
                    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                >
                    <View style={[styles.modalCard, { backgroundColor: cardBg, borderColor: c.border }]}>
                        <View style={styles.rowBetween}>
                            <Text style={[styles.modalTitle, { color: c.text }]}>
                                Change Password
                            </Text>
                            <Pressable onPress={() => setShowPw((v) => !v)}>
                                <Text style={[styles.backText, { color: c.primaryText }]}>
                                    {showPw ? 'Hide' : 'Show'}
                                </Text>
                            </Pressable>
                        </View>
                        <TextInput
                            style={[
                                styles.input,
                                { backgroundColor: inputBg, color: c.text, borderColor: c.border },
                            ]}
                            value={currentPw}
                            onChangeText={setCurrentPw}
                            placeholder="Current password"
                            placeholderTextColor={c.textFaint}
                            secureTextEntry={!showPw}
                        />
                        <TextInput
                            style={[
                                styles.input,
                                { backgroundColor: inputBg, color: c.text, borderColor: c.border },
                            ]}
                            value={newPw}
                            onChangeText={setNewPw}
                            placeholder="New password (min 6 chars)"
                            placeholderTextColor={c.textFaint}
                            secureTextEntry={!showPw}
                        />
                        <TextInput
                            style={[
                                styles.input,
                                { backgroundColor: inputBg, color: c.text, borderColor: c.border },
                            ]}
                            value={confirmPw}
                            onChangeText={setConfirmPw}
                            placeholder="Confirm new password"
                            placeholderTextColor={c.textFaint}
                            secureTextEntry={!showPw}
                        />
                        <View style={styles.actionsRow}>
                            <Pressable
                                style={[
                                    styles.secondaryBtn,
                                    { backgroundColor: inputBg, borderColor: c.border },
                                ]}
                                onPress={() => setPwModal(false)}
                            >
                                <Text style={[styles.secondaryBtnText, { color: c.text }]}>
                                    Cancel
                                </Text>
                            </Pressable>
                            <Pressable
                                style={[styles.primaryBtn, { backgroundColor: c.primary }]}
                                onPress={handleChangePassword}
                                disabled={savingPw}
                            >
                                {savingPw ? (
                                    <ActivityIndicator size="small" color={primaryTextOnBtn} />
                                ) : (
                                    <Text
                                        style={[styles.primaryBtnText, { color: primaryTextOnBtn }]}
                                    >
                                        Update
                                    </Text>
                                )}
                            </Pressable>
                        </View>
                    </View>
                </KeyboardAvoidingView>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: { flex: 1 },
    topBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
    },
    backWrap: { minWidth: 64 },
    backText: { fontSize: 13, fontWeight: '600' },
    topTitle: { fontSize: 17, fontWeight: '700' },
    content: { padding: 16, gap: 14, paddingBottom: 40 },
    card: {
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        gap: 12,
    },
    heroRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    avatarLg: {
        width: 58,
        height: 58,
        borderRadius: 999,
        alignItems: 'center',
        justifyContent: 'center',
    },
    avatarLgText: { fontSize: 21, fontWeight: '800' },
    heroInfo: { flex: 1, gap: 3 },
    userName: { fontSize: 19, fontWeight: '700' },
    userPhone: { fontSize: 13, fontVariant: ['tabular-nums'] },
    pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 2 },
    pill: {
        borderWidth: 1,
        borderRadius: 999,
        paddingHorizontal: 9,
        paddingVertical: 2,
    },
    pillText: { fontSize: 11, fontWeight: '700' },
    actionsRow: { flexDirection: 'row', gap: 10 },
    primaryBtn: {
        flex: 1,
        borderRadius: 11,
        paddingVertical: 11,
        alignItems: 'center',
        justifyContent: 'center',
    },
    primaryBtnText: { fontSize: 13, fontWeight: '700' },
    secondaryBtn: {
        flex: 1,
        borderRadius: 11,
        paddingVertical: 11,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
    },
    secondaryBtnText: { fontSize: 13, fontWeight: '600' },
    disabled: { opacity: 0.5 },
    sectionLabel: {
        fontSize: 11,
        fontWeight: '700',
        textTransform: 'uppercase',
        letterSpacing: 0.6,
    },
    rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
    countBadge: { fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
    metaText: { fontSize: 12 },
    routeRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderWidth: 1,
        borderRadius: 12,
        padding: 12,
    },
    routeInfo: { flex: 1, gap: 1 },
    routeCode: { fontSize: 14, fontWeight: '700', fontVariant: ['tabular-nums'] },
    routeStatus: { fontSize: 12, fontWeight: '700' },
    infoRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
    infoLabel: { fontSize: 13 },
    infoVal: { fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
    apiVal: { flex: 1, textAlign: 'right' },
    errNote: { fontSize: 12 },
    pingNote: { fontSize: 12, fontWeight: '600', textAlign: 'center' },
    signOutBtn: {
        borderWidth: 1,
        borderRadius: 14,
        paddingVertical: 14,
        alignItems: 'center',
    },
    signOutText: { fontSize: 14, fontWeight: '700' },
    overlay: {
        flex: 1,
        backgroundColor: 'rgba(2, 6, 23, 0.65)',
        justifyContent: 'flex-end',
    },
    modalCard: {
        borderTopLeftRadius: 22,
        borderTopRightRadius: 22,
        padding: 20,
        gap: 10,
        borderTopWidth: 1,
    },
    modalTitle: { fontSize: 18, fontWeight: '700' },
    label: { fontSize: 12, fontWeight: '600', marginTop: 2 },
    input: {
        borderWidth: 1,
        borderRadius: 11,
        paddingHorizontal: 13,
        paddingVertical: 11,
        fontSize: 14,
    },
});
