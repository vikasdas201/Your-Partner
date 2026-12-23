import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    FlatList,
    KeyboardAvoidingView,
    Modal,
    Platform,
    Pressable,
    RefreshControl,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { OrderFooter } from '../../components/AppFooter';
import { cardElevation, LightPalette } from '../../constants/enterpriseTheme';
import { ApiError } from '../../lib/api';
import {
    createStore,
    fetchStoresByRoute,
    formatCurrency,
    generateClientSyncId,
    openWhatsAppMessage,
    updateStoreAddress,
} from '../../lib/partnerApi';
import { usePartnerStore } from '../../store/usePartnerStore';
import type { Store } from '../../types/partner';

export default function OrderBoyStoresScreen() {
    const router = useRouter();
    const profile = usePartnerStore((state) => state.profile);
    const selectedRoute = usePartnerStore((state) => state.selectedRoute);
    const enqueueAction = usePartnerStore((state) => state.enqueueAction);

    const [stores, setStores] = useState<Store[]>([]);
    const [loading, setLoading] = useState(Boolean(selectedRoute));
    const [search, setSearch] = useState('');
    const [error, setError] = useState<string | null>(null);

    const [showAddModal, setShowAddModal] = useState(false);
    const [newName, setNewName] = useState('');
    const [newPhone, setNewPhone] = useState('');
    const [newGstin, setNewGstin] = useState('');
    const [creatingStore, setCreatingStore] = useState(false);

    const [onboardingStore, setOnboardingStore] = useState<Store | null>(null);
    const [addrText, setAddrText] = useState('');
    const [coords, setCoords] = useState<{ latitude: number; longitude: number } | null>(null);
    const [capturingGps, setCapturingGps] = useState(false);
    const [savingAddress, setSavingAddress] = useState(false);

    const loadStores = useCallback(async () => {
        if (!selectedRoute) {
            setLoading(false);
            return;
        }
        setLoading(true);
        setError(null);
        try {
            const data = await fetchStoresByRoute(selectedRoute.id);
            setStores(data);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Unable to load stores.');
        } finally {
            setLoading(false);
        }
    }, [selectedRoute]);

    useEffect(() => {
        if (!selectedRoute) {
            return;
        }
        let active = true;
        fetchStoresByRoute(selectedRoute.id)
            .then((data) => {
                if (!active) return;
                setStores(data);
                setError(null);
            })
            .catch((err) => {
                if (!active) return;
                setError(err instanceof Error ? err.message : 'Unable to load stores.');
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, [selectedRoute]);

    const filteredStores = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return stores;
        return stores.filter(
            (s) =>
                s.name.toLowerCase().includes(q) ||
                (s.phone ?? '').toLowerCase().includes(q) ||
                (s.gstin ?? '').toLowerCase().includes(q) ||
                (s.address ?? '').toLowerCase().includes(q)
        );
    }, [stores, search]);

    const openGpsModal = (store: Store) => {
        setOnboardingStore(store);
        setAddrText(store.address ?? '');
        setCoords(
            store.latitude !== null && store.longitude !== null
                ? { latitude: store.latitude, longitude: store.longitude }
                : null
        );
    };

    const captureCurrentGps = async () => {
        setCapturingGps(true);
        try {
            const { status } = await Location.requestForegroundPermissionsAsync();
            if (status !== 'granted') {
                Alert.alert(
                    'Location Permission Needed',
                    'Enable location permission to capture the store GPS coordinates.'
                );
                return;
            }

            const position = await Location.getCurrentPositionAsync({
                accuracy: Location.Accuracy.Balanced,
            });
            const lat = position.coords.latitude;
            const lng = position.coords.longitude;
            setCoords({ latitude: lat, longitude: lng });

            try {
                const results = await Location.reverseGeocodeAsync({
                    latitude: lat,
                    longitude: lng,
                });
                if (results.length > 0) {
                    const place = results[0];
                    const formatted = [
                        place.name,
                        place.street,
                        place.district,
                        place.city,
                        place.region,
                        place.postalCode,
                    ]
                        .filter(Boolean)
                        .join(', ');
                    if (formatted) {
                        setAddrText(formatted);
                    }
                }
            } catch {
                // Reverse geocoding can fail offline; coordinates remain locked
            }
        } catch (err) {
            Alert.alert(
                'GPS Error',
                err instanceof Error ? err.message : 'Unable to get current location.'
            );
        } finally {
            setCapturingGps(false);
        }
    };

    const handleSaveAddress = async () => {
        if (!onboardingStore) return;
        const cleanAddress = addrText.trim();
        if (!cleanAddress) {
            Alert.alert('Missing Address', 'Please enter or capture the store address.');
            return;
        }
        if (!coords) {
            Alert.alert('Missing GPS', 'Tap "Capture Current GPS" first to lock coordinates.');
            return;
        }

        setSavingAddress(true);
        try {
            const updated = await updateStoreAddress(onboardingStore.id, {
                address: cleanAddress,
                latitude: coords.latitude,
                longitude: coords.longitude,
            });
            setStores((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
            setOnboardingStore(null);
            Alert.alert('Address Verified', `${updated.name} GPS & address saved.`);
        } catch (err) {
            if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
                Alert.alert('Save Failed', err.message);
                return;
            }
            enqueueAction({
                id: generateClientSyncId('addr'),
                type: 'CAPTURE_STORE_ADDRESS',
                createdAt: new Date().toISOString(),
                payload: {
                    store_id: onboardingStore.id,
                    address: cleanAddress,
                    latitude: coords.latitude,
                    longitude: coords.longitude,
                    captured_by: profile?.id ?? '',
                },
            });
            setStores((prev) =>
                prev.map((s) =>
                    s.id === onboardingStore.id
                        ? {
                              ...s,
                              address: cleanAddress,
                              latitude: coords.latitude,
                              longitude: coords.longitude,
                              address_verified: true,
                          }
                        : s
                )
            );
            setOnboardingStore(null);
            Alert.alert(
                'Saved Offline',
                'Store address & GPS queued locally. Sync from Routes when online.'
            );
        } finally {
            setSavingAddress(false);
        }
    };

    const handleCreateStore = async () => {
        if (!selectedRoute) return;
        const cleanName = newName.trim();
        if (!cleanName) {
            Alert.alert('Missing Name', 'Please enter the store name.');
            return;
        }

        setCreatingStore(true);
        try {
            const created = await createStore({
                route_id: selectedRoute.id,
                name: cleanName,
                phone: newPhone.trim() || undefined,
                gstin: newGstin.trim() || undefined,
            });
            setStores((prev) =>
                [...prev, created].sort((a, b) => a.name.localeCompare(b.name))
            );
            setShowAddModal(false);
            setNewName('');
            setNewPhone('');
            setNewGstin('');
            Alert.alert(
                'Store Added',
                'Would you like to capture its GPS & address now?',
                [
                    { text: 'Later', style: 'cancel' },
                    { text: 'Capture GPS', onPress: () => openGpsModal(created) },
                ]
            );
        } catch (err) {
            if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
                Alert.alert('Could Not Add Store', err.message);
                return;
            }
            const payload = {
                route_id: selectedRoute.id,
                name: cleanName,
                phone: newPhone.trim() || undefined,
                gstin: newGstin.trim() || undefined,
            };
            const tempId = generateClientSyncId('store');
            enqueueAction({
                id: tempId,
                type: 'CREATE_STORE',
                createdAt: new Date().toISOString(),
                payload,
            });
            setStores((prev) =>
                [
                    ...prev,
                    {
                        id: tempId,
                        route_id: selectedRoute.id,
                        name: cleanName,
                        gstin: newGstin.trim() || null,
                        phone: newPhone.trim() || null,
                        address: null,
                        latitude: null,
                        longitude: null,
                        credit_balance: 0,
                        credit_limit: 0,
                        address_verified: false,
                        address_captured_by: null,
                        address_captured_at: null,
                    },
                ].sort((a, b) => a.name.localeCompare(b.name))
            );
            setShowAddModal(false);
            setNewName('');
            setNewPhone('');
            setNewGstin('');
            Alert.alert('Saved Offline', 'New store queued and will sync when online.');
        } finally {
            setCreatingStore(false);
        }
    };

    const handleOpenBilling = (store: Store) => {
        router.push({
            pathname: '/(order)/billing',
            params: {
                storeId: store.id,
                storeName: store.name,
                storePhone: store.phone ?? '',
                storeGstin: store.gstin ?? '',
                storeAddress: store.address ?? '',
            },
        });
    };

    if (!selectedRoute) {
        return (
            <SafeAreaView style={styles.safeArea}>
                <StatusBar style="dark" />
                <View style={styles.centered}>
                    <Text style={styles.emptyTitle}>No Route Selected</Text>
                    <Pressable style={styles.primaryButton} onPress={() => router.back()}>
                        <Text style={styles.primaryButtonText}>Back to Routes</Text>
                    </Pressable>
                </View>
            </SafeAreaView>
        );
    }

    return (
        <SafeAreaView style={styles.safeArea} edges={['top']}>
            <StatusBar style="dark" />
            <View style={styles.topBar}>
                <View style={styles.topTitleWrap}>
                    <Pressable onPress={() => router.back()}>
                        <Text style={styles.backText}>← {selectedRoute.route_code}</Text>
                    </Pressable>
                    <Text style={styles.topTitle} numberOfLines={1}>
                        {selectedRoute.name}
                    </Text>
                </View>
                <Pressable style={styles.addBtn} onPress={() => setShowAddModal(true)}>
                    <Text style={styles.addBtnText}>+ Store</Text>
                </Pressable>
            </View>

            <View style={styles.toolbar}>
                <TextInput
                    style={styles.searchInput}
                    placeholder="Search name, phone, or GSTIN"
                    placeholderTextColor={LightPalette.textFaint}
                    value={search}
                    onChangeText={setSearch}
                />
                <Pressable
                    style={styles.billsChip}
                    onPress={() => router.push('/(order)/bills')}
                >
                    <Text style={styles.billsChipText}>Bills</Text>
                </Pressable>
            </View>

            {error && (
                <View style={styles.errorBox}>
                    <Text style={styles.errorText}>{error}</Text>
                </View>
            )}

            <FlatList
                data={filteredStores}
                keyExtractor={(item) => item.id}
                contentContainerStyle={styles.listContent}
                refreshControl={
                    <RefreshControl
                        refreshing={loading}
                        onRefresh={loadStores}
                        tintColor={LightPalette.primary}
                    />
                }
                ListEmptyComponent={
                    loading ? (
                        <ActivityIndicator
                            color={LightPalette.primary}
                            style={{ marginTop: 40 }}
                        />
                    ) : (
                        <View style={styles.emptyCard}>
                            <Text style={styles.emptyTitle}>No Stores Found</Text>
                            <Text style={styles.emptyText}>
                                Tap &ldquo;+ Store&rdquo; above to add a store on this route.
                            </Text>
                        </View>
                    )
                }
                renderItem={({ item }) => (
                    <View style={styles.storeCard}>
                        <View style={styles.storeHeader}>
                            <View style={styles.storeNameWrap}>
                                <Text style={styles.storeName}>{item.name}</Text>
                                {item.phone ? (
                                    <Text style={styles.phoneText}>{item.phone}</Text>
                                ) : null}
                            </View>
                            <View
                                style={[
                                    styles.badge,
                                    item.address_verified
                                        ? styles.badgeVerified
                                        : styles.badgePending,
                                ]}
                            >
                                <Text
                                    style={[
                                        styles.badgeText,
                                        item.address_verified
                                            ? styles.badgeTextVerified
                                            : styles.badgeTextPending,
                                    ]}
                                >
                                    {item.address_verified ? 'Verified' : 'Needs GPS'}
                                </Text>
                            </View>
                        </View>

                        {item.address ? (
                            <Text style={styles.addressText} numberOfLines={2}>
                                {item.address}
                            </Text>
                        ) : (
                            <View style={styles.dashedHint}>
                                <Text style={styles.dashedHintText}>
                                    Capture coordinates on first visit
                                </Text>
                            </View>
                        )}

                        <View style={styles.creditRow}>
                            <Text style={styles.creditLabel}>Outstanding</Text>
                            <Text style={styles.creditValue}>
                                {formatCurrency(item.credit_balance)}
                            </Text>
                        </View>

                        <View style={{ flexDirection: 'row', gap: 8 }}>
                            <Pressable
                                style={[styles.secondaryButton, { flex: 1 }]}
                                onPress={() =>
                                    router.push({
                                        pathname: '/(order)/store-ledger',
                                        params: { storeId: item.id },
                                    })
                                }
                            >
                                <Text style={styles.secondaryButtonText}>Ledger &amp; Dues</Text>
                            </Pressable>
                            {Number(item.credit_balance) > 0 ? (
                                <Pressable
                                    style={[
                                        styles.secondaryButton,
                                        {
                                            backgroundColor: '#dcfce7',
                                            borderColor: '#86efac',
                                        },
                                    ]}
                                    onPress={() =>
                                        openWhatsAppMessage(
                                            item.phone,
                                            `Hello ${item.name}, gentle reminder: your outstanding balance is ${formatCurrency(item.credit_balance)}. Thank you!`
                                        )
                                    }
                                >
                                    <Text style={[styles.secondaryButtonText, { color: '#166534' }]}>
                                        WhatsApp
                                    </Text>
                                </Pressable>
                            ) : null}
                        </View>

                        <View style={styles.actionsRow}>
                            <Pressable
                                style={
                                    item.address_verified
                                        ? styles.secondaryButton
                                        : styles.darkButton
                                }
                                onPress={() => openGpsModal(item)}
                            >
                                <Text
                                    style={
                                        item.address_verified
                                            ? styles.secondaryButtonText
                                            : styles.darkButtonText
                                    }
                                >
                                    {item.address_verified ? 'Update Pin' : 'Capture GPS'}
                                </Text>
                            </Pressable>
                            <Pressable
                                style={
                                    item.address_verified
                                        ? styles.primaryButton
                                        : styles.secondaryButton
                                }
                                onPress={() => handleOpenBilling(item)}
                            >
                                <Text
                                    style={
                                        item.address_verified
                                            ? styles.primaryButtonText
                                            : styles.secondaryButtonText
                                    }
                                >
                                    Create Bill
                                </Text>
                            </Pressable>
                        </View>
                    </View>
                )}
            />

            {/* Add Store Sheet */}
            <Modal visible={showAddModal} transparent animationType="slide">
                <KeyboardAvoidingView
                    style={styles.modalOverlay}
                    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                >
                    <View style={styles.modalCard}>
                        <View style={styles.sheetHandle} />
                        <Text style={styles.modalTitle}>Add New Store</Text>

                        <Text style={styles.label}>Store Name *</Text>
                        <TextInput
                            style={styles.input}
                            placeholder="e.g. Shree Ganesh Traders"
                            placeholderTextColor={LightPalette.textFaint}
                            value={newName}
                            onChangeText={setNewName}
                        />

                        <Text style={styles.label}>Phone</Text>
                        <TextInput
                            style={styles.input}
                            placeholder="9876543210"
                            placeholderTextColor={LightPalette.textFaint}
                            keyboardType="phone-pad"
                            value={newPhone}
                            onChangeText={setNewPhone}
                        />

                        <Text style={styles.label}>GSTIN (optional)</Text>
                        <TextInput
                            style={styles.input}
                            placeholder="27ABCDE1234F1Z5"
                            placeholderTextColor={LightPalette.textFaint}
                            autoCapitalize="characters"
                            value={newGstin}
                            onChangeText={setNewGstin}
                        />

                        <View style={styles.actionsRow}>
                            <Pressable
                                style={styles.secondaryButton}
                                onPress={() => setShowAddModal(false)}
                            >
                                <Text style={styles.secondaryButtonText}>Cancel</Text>
                            </Pressable>
                            <Pressable
                                style={[styles.primaryButton, creatingStore && styles.disabled]}
                                onPress={handleCreateStore}
                                disabled={creatingStore}
                            >
                                {creatingStore ? (
                                    <ActivityIndicator size="small" color="#ffffff" />
                                ) : (
                                    <Text style={styles.primaryButtonText}>Save Store</Text>
                                )}
                            </Pressable>
                        </View>
                    </View>
                </KeyboardAvoidingView>
            </Modal>

            {/* GPS Onboarding Sheet */}
            <Modal visible={Boolean(onboardingStore)} transparent animationType="slide">
                <KeyboardAvoidingView
                    style={styles.modalOverlay}
                    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                >
                    <View style={styles.modalCard}>
                        <View style={styles.sheetHandle} />
                        <Text style={styles.modalTitle}>Store GPS Onboarding</Text>
                        <Text style={styles.modalSubtitle}>{onboardingStore?.name}</Text>

                        <Pressable
                            style={[styles.darkButton, styles.gpsBtn, capturingGps && styles.disabled]}
                            onPress={captureCurrentGps}
                            disabled={capturingGps}
                        >
                            {capturingGps ? (
                                <ActivityIndicator size="small" color="#ffffff" />
                            ) : (
                                <Text style={styles.darkButtonText}>Capture Current GPS</Text>
                            )}
                        </Pressable>

                        {coords && (
                            <Text style={styles.coordsText}>
                                Locked: {coords.latitude.toFixed(6)}, {coords.longitude.toFixed(6)}
                            </Text>
                        )}

                        <Text style={styles.label}>Street Address *</Text>
                        <TextInput
                            style={[styles.input, styles.textArea]}
                            placeholder="Shop no., landmark, street, area..."
                            placeholderTextColor={LightPalette.textFaint}
                            multiline
                            value={addrText}
                            onChangeText={setAddrText}
                        />

                        <View style={styles.actionsRow}>
                            <Pressable
                                style={styles.secondaryButton}
                                onPress={() => setOnboardingStore(null)}
                            >
                                <Text style={styles.secondaryButtonText}>Cancel</Text>
                            </Pressable>
                            <Pressable
                                style={[styles.primaryButton, savingAddress && styles.disabled]}
                                onPress={handleSaveAddress}
                                disabled={savingAddress}
                            >
                                {savingAddress ? (
                                    <ActivityIndicator size="small" color="#ffffff" />
                                ) : (
                                    <Text style={styles.primaryButtonText}>Save Location</Text>
                                )}
                            </Pressable>
                        </View>
                    </View>
                </KeyboardAvoidingView>
            </Modal>

            <OrderFooter active="stores" />
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: LightPalette.bg },
    centered: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12, padding: 20 },
    topBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 12,
        gap: 10,
    },
    topTitleWrap: { flex: 1 },
    backText: { color: LightPalette.primaryText, fontSize: 12, fontWeight: '600' },
    topTitle: { color: LightPalette.text, fontSize: 19, fontWeight: '700', marginTop: 1 },
    addBtn: {
        backgroundColor: LightPalette.ink,
        paddingHorizontal: 13,
        paddingVertical: 9,
        borderRadius: 10,
    },
    addBtnText: { color: '#ffffff', fontSize: 13, fontWeight: '700' },
    toolbar: {
        flexDirection: 'row',
        paddingHorizontal: 16,
        paddingBottom: 12,
        gap: 8,
    },
    searchInput: {
        flex: 1,
        backgroundColor: LightPalette.surface,
        color: LightPalette.text,
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderWidth: 1,
        borderColor: LightPalette.border,
        fontSize: 14,
    },
    billsChip: {
        backgroundColor: LightPalette.surface,
        borderWidth: 1,
        borderColor: LightPalette.border,
        borderRadius: 12,
        paddingHorizontal: 14,
        justifyContent: 'center',
    },
    billsChipText: { color: LightPalette.textSecondary, fontSize: 13, fontWeight: '600' },
    errorBox: {
        marginHorizontal: 16,
        marginBottom: 10,
        backgroundColor: LightPalette.dangerSoft,
        borderColor: LightPalette.dangerBorder,
        borderWidth: 1,
        borderRadius: 10,
        padding: 10,
    },
    errorText: { color: LightPalette.dangerText, fontSize: 12 },
    listContent: { paddingHorizontal: 16, paddingBottom: 32, gap: 12 },
    storeCard: {
        backgroundColor: LightPalette.surface,
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: LightPalette.border,
        gap: 10,
        ...cardElevation,
    },
    storeHeader: {
        flexDirection: 'row',
        alignItems: 'flex-start',
        justifyContent: 'space-between',
        gap: 8,
    },
    storeNameWrap: { flex: 1, gap: 2 },
    storeName: { color: LightPalette.text, fontSize: 15, fontWeight: '700' },
    phoneText: {
        color: LightPalette.textMuted,
        fontSize: 12,
        fontVariant: ['tabular-nums'],
    },
    badge: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1 },
    badgeVerified: {
        backgroundColor: LightPalette.primarySoft,
        borderColor: LightPalette.primaryBorder,
    },
    badgePending: {
        backgroundColor: LightPalette.warningSoft,
        borderColor: LightPalette.warningBorder,
    },
    badgeText: { fontSize: 11, fontWeight: '700' },
    badgeTextVerified: { color: LightPalette.primaryText },
    badgeTextPending: { color: LightPalette.warningText },
    addressText: { color: LightPalette.textSecondary, fontSize: 12, lineHeight: 17 },
    dashedHint: {
        backgroundColor: LightPalette.bg,
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: LightPalette.borderStrong,
        borderRadius: 9,
        paddingHorizontal: 10,
        paddingVertical: 8,
    },
    dashedHintText: { color: LightPalette.textSecondary, fontSize: 12 },
    creditRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingTop: 8,
        borderTopWidth: 1,
        borderTopColor: LightPalette.surfaceMuted,
    },
    creditLabel: { color: LightPalette.textMuted, fontSize: 12 },
    creditValue: {
        color: LightPalette.warningText,
        fontSize: 13,
        fontWeight: '700',
        fontVariant: ['tabular-nums'],
    },
    actionsRow: { flexDirection: 'row', gap: 8 },
    primaryButton: {
        flex: 1,
        backgroundColor: LightPalette.primary,
        borderRadius: 10,
        paddingVertical: 11,
        alignItems: 'center',
        justifyContent: 'center',
    },
    primaryButtonText: { color: '#ffffff', fontSize: 13, fontWeight: '700' },
    darkButton: {
        flex: 1,
        backgroundColor: LightPalette.ink,
        borderRadius: 10,
        paddingVertical: 11,
        alignItems: 'center',
        justifyContent: 'center',
    },
    darkButtonText: { color: '#ffffff', fontSize: 13, fontWeight: '700' },
    gpsBtn: { flex: 0, paddingVertical: 12 },
    secondaryButton: {
        flex: 1,
        backgroundColor: LightPalette.surface,
        borderRadius: 10,
        paddingVertical: 11,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: LightPalette.border,
    },
    secondaryButtonText: { color: LightPalette.textSecondary, fontSize: 13, fontWeight: '600' },
    disabled: { opacity: 0.65 },
    emptyCard: {
        backgroundColor: LightPalette.surface,
        borderRadius: 16,
        padding: 20,
        borderWidth: 1,
        borderColor: LightPalette.border,
        gap: 6,
    },
    emptyTitle: { color: LightPalette.text, fontSize: 15, fontWeight: '700' },
    emptyText: { color: LightPalette.textMuted, fontSize: 13 },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.45)',
        justifyContent: 'flex-end',
    },
    modalCard: {
        backgroundColor: LightPalette.surface,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        paddingHorizontal: 22,
        paddingTop: 12,
        paddingBottom: 28,
        gap: 10,
    },
    sheetHandle: {
        width: 38,
        height: 4,
        borderRadius: 999,
        backgroundColor: LightPalette.borderStrong,
        alignSelf: 'center',
        marginBottom: 6,
    },
    modalTitle: { color: LightPalette.text, fontSize: 19, fontWeight: '700' },
    modalSubtitle: { color: LightPalette.textMuted, fontSize: 13, marginTop: -4 },
    label: { color: LightPalette.textSecondary, fontSize: 12, fontWeight: '600', marginTop: 4 },
    input: {
        backgroundColor: LightPalette.bg,
        color: LightPalette.text,
        borderRadius: 11,
        paddingHorizontal: 14,
        paddingVertical: 11,
        borderWidth: 1,
        borderColor: LightPalette.border,
        fontSize: 14,
    },
    textArea: { minHeight: 74, textAlignVertical: 'top' },
    coordsText: {
        color: LightPalette.primaryText,
        fontSize: 12,
        fontWeight: '600',
        fontVariant: ['tabular-nums'],
    },
});
