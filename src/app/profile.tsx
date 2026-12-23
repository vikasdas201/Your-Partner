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
import { LANGUAGE_OPTIONS, useT } from '../i18n';
import {
    changeMyPassword,
    fetchSessionMe,
    signOutAndClear,
    updateMyProfile,
} from '../lib/auth';
import { usePartnerStore } from '../store/usePartnerStore';
import { useSettingsStore } from '../store/useSettingsStore';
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
    const removeQueueItem = usePartnerStore((state) => state.removeQueueItem);
    const retryQueueItem = usePartnerStore((state) => state.retryQueueItem);
    const retryAllFailed = usePartnerStore((state) => state.retryAllFailed);

    const t = useT();
    const language = useSettingsStore((state) => state.language);
    const setLanguage = useSettingsStore((state) => state.setLanguage);
    const biometricEnabled = useSettingsStore((state) => state.biometricEnabled);
    const setBiometricEnabled = useSettingsStore((state) => state.setBiometricEnabled);
    const pinCode = useSettingsStore((state) => state.pinCode);
    const setPinCode = useSettingsStore((state) => state.setPinCode);

    const [pinModal, setPinModal] = useState(false);
    const [pinDraft, setPinDraft] = useState('');

    const isDark = profile?.role === 'admin';
    const c = isDark ? DarkPalette : LightPalette;
    const cardBg = isDark ? DarkPalette.surface : LightPalette.surface;
    const inputBg = isDark ? DarkPalette.bg : LightPalette.bg;
    const primaryTextOnBtn = isDark ? '#052e16' : '#ffffff';

    const [refreshing, setRefreshing] = useState(false);
    const [online, setOnline] = useState<boolean | null>(null);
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

                {/* Preferences: Language & App Lock */}
                <View
                    style={[
                        styles.card,
                        { backgroundColor: cardBg, borderColor: c.border },
                        !isDark && cardElevation,
                    ]}
                >
                    <Text style={[styles.sectionLabel, { color: c.textMuted }]}>
                        {t('language')} &amp; {t('appLock')}
                    </Text>

                    <View style={[styles.rowBetween, { flexWrap: 'wrap', gap: 8 }]}>
                        <Text style={[styles.infoLabel, { color: c.text }]}>{t('language')}</Text>
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                            {LANGUAGE_OPTIONS.map((opt) => {
                                const active = language === opt.code;
                                return (
                                    <Pressable
                                        key={opt.code}
                                        onPress={() => setLanguage(opt.code)}
                                        style={[
                                            styles.pill,
                                            {
                                                backgroundColor: active ? c.primarySoft : inputBg,
                                                borderColor: active ? c.primary : c.border,
                                                paddingHorizontal: 12,
                                                paddingVertical: 5,
                                            },
                                        ]}
                                    >
                                        <Text
                                            style={[
                                                styles.pillText,
                                                { color: active ? c.primaryText : c.textMuted },
                                            ]}
                                        >
                                            {opt.label}
                                        </Text>
                                    </Pressable>
                                );
                            })}
                        </View>
                    </View>

                    <View style={styles.rowBetween}>
                        <Text style={[styles.infoLabel, { color: c.text }]}>
                            {t('biometricLock')}
                        </Text>
                        <Pressable
                            onPress={() => setBiometricEnabled(!biometricEnabled)}
                            style={[
                                styles.pill,
                                {
                                    backgroundColor: biometricEnabled ? c.primarySoft : inputBg,
                                    borderColor: biometricEnabled ? c.primary : c.border,
                                    paddingHorizontal: 12,
                                    paddingVertical: 5,
                                },
                            ]}
                        >
                            <Text
                                style={[
                                    styles.pillText,
                                    { color: biometricEnabled ? c.primaryText : c.textMuted },
                                ]}
                            >
                                {biometricEnabled ? 'ON' : 'OFF'}
                            </Text>
                        </Pressable>
                    </View>

                    <View style={styles.rowBetween}>
                        <Text style={[styles.infoLabel, { color: c.text }]}>{t('pinLock')}</Text>
                        <View style={{ flexDirection: 'row', gap: 8 }}>
                            <Pressable
                                onPress={() => {
                                    setPinDraft('');
                                    setPinModal(true);
                                }}
                                style={[
                                    styles.pill,
                                    {
                                        backgroundColor: pinCode ? c.primarySoft : inputBg,
                                        borderColor: pinCode ? c.primary : c.border,
                                        paddingHorizontal: 12,
                                        paddingVertical: 5,
                                    },
                                ]}
                            >
                                <Text
                                    style={[
                                        styles.pillText,
                                        { color: pinCode ? c.primaryText : c.textMuted },
                                    ]}
                                >
                                    {pinCode ? 'Change PIN' : 'Set PIN'}
                                </Text>
                            </Pressable>
                            {pinCode ? (
                                <Pressable
                                    onPress={() => setPinCode(null)}
                                    style={[
                                        styles.pill,
                                        {
                                            backgroundColor: c.dangerSoft,
                                            borderColor: c.dangerBorder,
                                            paddingHorizontal: 10,
                                            paddingVertical: 5,
                                        },
                                    ]}
                                >
                                    <Text style={[styles.pillText, { color: c.dangerText }]}>
                                        Off
                                    </Text>
                                </Pressable>
                            ) : null}
                        </View>
                    </View>

                    {profile?.role === 'admin' ? (
                        <Pressable
                            style={[
                                styles.secondaryBtn,
                                { backgroundColor: inputBg, borderColor: c.border, marginTop: 4 },
                            ]}
                            onPress={() => router.push('/(admin)/settings')}
                        >
                            <Text style={[styles.secondaryBtnText, { color: c.primaryText }]}>
                                {t('businessProfile')} →
                            </Text>
                        </Pressable>
                    ) : null}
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
                            {t('offlineQueue')}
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

                    {queue.length > 0 ? (
                        <View style={{ gap: 8 }}>
                            {queue.map((item) => (
                                <View
                                    key={item.id}
                                    style={[
                                        styles.routeRow,
                                        {
                                            backgroundColor: item.failed ? c.dangerSoft : inputBg,
                                            borderColor: item.failed ? c.dangerBorder : c.border,
                                            flexDirection: 'column',
                                            alignItems: 'stretch',
                                            gap: 6,
                                        },
                                    ]}
                                >
                                    <View style={styles.rowBetween}>
                                        <Text style={[styles.routeCode, { color: c.text, fontSize: 12 }]}>
                                            {item.type}
                                        </Text>
                                        <Text
                                            style={{
                                                fontSize: 11,
                                                fontWeight: '700',
                                                color: item.failed ? c.dangerText : c.warningText,
                                            }}
                                        >
                                            {item.failed
                                                ? 'FAILED'
                                                : `Try ${(item.attempts ?? 0) + 1}`}
                                        </Text>
                                    </View>
                                    {item.lastError ? (
                                        <Text style={[styles.errNote, { color: c.dangerText }]}>
                                            {item.lastError}
                                        </Text>
                                    ) : null}
                                    <View style={{ flexDirection: 'row', gap: 8 }}>
                                        <Pressable
                                            onPress={() => retryQueueItem(item.id)}
                                            style={[
                                                styles.pill,
                                                {
                                                    backgroundColor: c.primarySoft,
                                                    borderColor: c.primaryBorder,
                                                    paddingHorizontal: 10,
                                                    paddingVertical: 4,
                                                },
                                            ]}
                                        >
                                            <Text style={[styles.pillText, { color: c.primaryText }]}>
                                                {t('retry')}
                                            </Text>
                                        </Pressable>
                                        <Pressable
                                            onPress={() => removeQueueItem(item.id)}
                                            style={[
                                                styles.pill,
                                                {
                                                    backgroundColor: c.dangerSoft,
                                                    borderColor: c.dangerBorder,
                                                    paddingHorizontal: 10,
                                                    paddingVertical: 4,
                                                },
                                            ]}
                                        >
                                            <Text style={[styles.pillText, { color: c.dangerText }]}>
                                                {t('discard')}
                                            </Text>
                                        </Pressable>
                                    </View>
                                </View>
                            ))}
                        </View>
                    ) : null}

                    <View style={styles.actionsRow}>
                        <Pressable
                            style={[
                                styles.primaryBtn,
                                { backgroundColor: c.primary },
                                (queue.length === 0 || isSyncing) && styles.disabled,
                            ]}
                            onPress={async () => {
                                if (queue.some((q) => q.failed)) {
                                    await retryAllFailed();
                                } else {
                                    await handleSyncNow();
                                }
                            }}
                            disabled={queue.length === 0 || isSyncing}
                        >
                            {isSyncing ? (
                                <ActivityIndicator size="small" color={primaryTextOnBtn} />
                            ) : (
                                <Text style={[styles.primaryBtnText, { color: primaryTextOnBtn }]}>
                                    {t('syncNow')}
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
                                    {t('discard')}
                                </Text>
                            </Pressable>
                        )}
                    </View>
                </View>

                {/* About & Account Status */}
                <View
                    style={[
                        styles.card,
                        { backgroundColor: cardBg, borderColor: c.border },
                        !isDark && cardElevation,
                    ]}
                >
                    <Text style={[styles.sectionLabel, { color: c.textMuted }]}>
                        About
                    </Text>
                    <View style={styles.infoRow}>
                        <Text style={[styles.infoLabel, { color: c.textMuted }]}>Application</Text>
                        <Text style={[styles.infoVal, { color: c.text }]}>Your Partner</Text>
                    </View>
                    <View style={styles.infoRow}>
                        <Text style={[styles.infoLabel, { color: c.textMuted }]}>Account Status</Text>
                        <Text style={[styles.infoVal, { color: c.primaryText }]}>
                            {profile?.is_active ? 'Active' : 'Disabled'}
                        </Text>
                    </View>
                    <View style={styles.infoRow}>
                        <Text style={[styles.infoLabel, { color: c.textMuted }]}>Version</Text>
                        <Text style={[styles.infoVal, { color: c.text }]}>
                            v{appVersion}
                        </Text>
                    </View>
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

            {/* Set 4-Digit PIN Modal */}
            <Modal visible={pinModal} transparent animationType="fade" onRequestClose={() => setPinModal(false)}>
                <KeyboardAvoidingView
                    style={styles.overlay}
                    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                >
                    <View style={[styles.modalCard, { backgroundColor: cardBg, borderColor: c.border }]}>
                        <Text style={[styles.modalTitle, { color: c.text }]}>Set 4-Digit App PIN</Text>
                        <TextInput
                            style={[
                                styles.input,
                                {
                                    backgroundColor: inputBg,
                                    color: c.text,
                                    borderColor: c.border,
                                    fontSize: 22,
                                    textAlign: 'center',
                                    letterSpacing: 8,
                                },
                            ]}
                            value={pinDraft}
                            onChangeText={(txt) => setPinDraft(txt.replace(/[^\d]/g, '').slice(0, 4))}
                            placeholder="••••"
                            placeholderTextColor={c.textFaint}
                            keyboardType="number-pad"
                            secureTextEntry
                            maxLength={4}
                        />
                        <View style={styles.actionsRow}>
                            <Pressable
                                style={[
                                    styles.secondaryBtn,
                                    { backgroundColor: inputBg, borderColor: c.border },
                                ]}
                                onPress={() => setPinModal(false)}
                            >
                                <Text style={[styles.secondaryBtnText, { color: c.text }]}>
                                    {t('cancel')}
                                </Text>
                            </Pressable>
                            <Pressable
                                style={[styles.primaryBtn, { backgroundColor: c.primary }]}
                                onPress={() => {
                                    if (pinDraft.length !== 4) {
                                        Alert.alert('Invalid PIN', 'Enter exactly 4 digits.');
                                        return;
                                    }
                                    setPinCode(pinDraft);
                                    setPinModal(false);
                                    Alert.alert('PIN Enabled', 'App will lock when backgrounded.');
                                }}
                            >
                                <Text style={[styles.primaryBtnText, { color: primaryTextOnBtn }]}>
                                    {t('save')}
                                </Text>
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
    errNote: { fontSize: 12 },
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
