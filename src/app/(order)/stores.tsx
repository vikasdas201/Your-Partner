import * as Location from 'expo-location';
import { useRouter } from 'expo-router';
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
import { ApiError } from '../../lib/api';
import {
    createStore,
    fetchStoresByRoute,
    formatCurrency,
    generateClientSyncId,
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
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [error, setError] = useState<string | null>(null);

    // Add Store Modal state
    const [showAddModal, setShowAddModal] = useState(false);
    const [newName, setNewName] = useState('');
    const [newPhone, setNewPhone] = useState('');
    const [newGstin, setNewGstin] = useState('');
    const [creatingStore, setCreatingStore] = useState(false);

    // GPS Onboarding Modal state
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
                    if (formatted && !addrText.trim()) {
                        setAddrText(formatted);
                    } else if (formatted) {
                        setAddrText(formatted);
                    }
                }
            } catch {
                // Reverse geocoding can fail offline; coordinates are still saved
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
            Alert.alert('Missing GPS', 'Tap "Capture Current GPS" first to lock store coordinates.');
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
            // Queue offline on network/server failure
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
                'Store address & GPS queued locally. Upload it from Routes when back online.'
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
            Alert.alert(
                'Could Not Add Store',
                err instanceof Error ? err.message : 'Something went wrong.'
            );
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
        <SafeAreaView style={styles.safeArea}>
            <View style={styles.topBar}>
                <Pressable onPress={() => router.back()} style={styles.backButton}>
                    <Text style={styles.backText}>← Routes</Text>
                </Pressable>
                <View style={styles.topTitleWrap}>
                    <Text style={styles.topTitle}>{selectedRoute.route_code}</Text>
                    <Text style={styles.topSubtitle} numberOfLines={1}>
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
                    placeholder="Search stores by name, phone, or area..."
                    placeholderTextColor="#94a3b8"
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
                        tintColor="#22c55e"
                    />
                }
                ListEmptyComponent={
                    loading ? (
                        <ActivityIndicator color="#22c55e" style={{ marginTop: 40 }} />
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
                            <Text style={styles.storeName}>{item.name}</Text>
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
                                    {item.address_verified ? 'GPS Verified' : 'Needs GPS'}
                                </Text>
                            </View>
                        </View>

                        {item.phone ? <Text style={styles.meta}>Phone: {item.phone}</Text> : null}
                        {item.address ? (
                            <Text style={styles.meta} numberOfLines={2}>
                                {item.address}
                            </Text>
                        ) : (
                            <Text style={styles.metaMuted}>No address captured yet</Text>
                        )}
                        <Text style={styles.creditText}>
                            Pending Credit: {formatCurrency(item.credit_balance)}
                        </Text>

                        <View style={styles.actionsRow}>
                            <Pressable
                                style={styles.secondaryButton}
                                onPress={() => openGpsModal(item)}
                            >
                                <Text style={styles.secondaryButtonText}>
                                    {item.address_verified ? 'Update GPS' : 'Capture GPS'}
                                </Text>
                            </Pressable>
                            <Pressable
                                style={styles.primaryButton}
                                onPress={() => handleOpenBilling(item)}
                            >
                                <Text style={styles.primaryButtonText}>Create Bill</Text>
                            </Pressable>
                        </View>
                    </View>
                )}
            />

            {/* Add Store Modal */}
            <Modal visible={showAddModal} transparent animationType="slide">
                <KeyboardAvoidingView
                    style={styles.modalOverlay}
                    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                >
                    <View style={styles.modalCard}>
                        <Text style={styles.modalTitle}>Add New Store</Text>

                        <Text style={styles.label}>Store Name *</Text>
                        <TextInput
                            style={styles.input}
                            placeholder="e.g. Shree Ganesh Traders"
                            placeholderTextColor="#64748b"
                            value={newName}
                            onChangeText={setNewName}
                        />

                        <Text style={styles.label}>Phone</Text>
                        <TextInput
                            style={styles.input}
                            placeholder="9876543210"
                            placeholderTextColor="#64748b"
                            keyboardType="phone-pad"
                            value={newPhone}
                            onChangeText={setNewPhone}
                        />

                        <Text style={styles.label}>GSTIN (optional)</Text>
                        <TextInput
                            style={styles.input}
                            placeholder="27ABCDE1234F1Z5"
                            placeholderTextColor="#64748b"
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
                                    <ActivityIndicator size="small" color="#0f172a" />
                                ) : (
                                    <Text style={styles.primaryButtonText}>Save Store</Text>
                                )}
                            </Pressable>
                        </View>
                    </View>
                </KeyboardAvoidingView>
            </Modal>

            {/* GPS & Address Onboarding Modal */}
            <Modal visible={Boolean(onboardingStore)} transparent animationType="slide">
                <KeyboardAvoidingView
                    style={styles.modalOverlay}
                    behavior={Platform.OS === 'ios' ? 'padding' : undefined}
                >
                    <View style={styles.modalCard}>
                        <Text style={styles.modalTitle}>Store GPS Onboarding</Text>
                        <Text style={styles.modalSubtitle}>{onboardingStore?.name}</Text>

                        <Pressable
                            style={[styles.gpsButton, capturingGps && styles.disabled]}
                            onPress={captureCurrentGps}
                            disabled={capturingGps}
                        >
                            {capturingGps ? (
                                <ActivityIndicator size="small" color="#0f172a" />
                            ) : (
                                <Text style={styles.gpsButtonText}>Capture Current GPS</Text>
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
                            placeholderTextColor="#64748b"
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
                                    <ActivityIndicator size="small" color="#0f172a" />
                                ) : (
                                    <Text style={styles.primaryButtonText}>Save Location</Text>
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
    safeArea: { flex: 1, backgroundColor: '#0f172a' },
    centered: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 12, padding: 20 },
    topBar: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingHorizontal: 16,
        paddingVertical: 12,
        gap: 10,
    },
    backButton: { paddingVertical: 6, paddingRight: 4 },
    backText: { color: '#4ade80', fontSize: 14, fontWeight: '600' },
    topTitleWrap: { flex: 1 },
    topTitle: { color: '#f8fafc', fontSize: 18, fontWeight: '700' },
    topSubtitle: { color: '#94a3b8', fontSize: 12 },
    addBtn: {
        backgroundColor: '#22c55e',
        paddingHorizontal: 12,
        paddingVertical: 8,
        borderRadius: 10,
    },
    addBtnText: { color: '#0f172a', fontSize: 13, fontWeight: '700' },
    toolbar: {
        flexDirection: 'row',
        paddingHorizontal: 16,
        paddingBottom: 12,
        gap: 8,
    },
    searchInput: {
        flex: 1,
        backgroundColor: '#1e293b',
        color: '#f8fafc',
        borderRadius: 10,
        paddingHorizontal: 14,
        paddingVertical: 10,
        borderWidth: 1,
        borderColor: '#334155',
        fontSize: 14,
    },
    billsChip: {
        backgroundColor: '#1e293b',
        borderWidth: 1,
        borderColor: '#334155',
        borderRadius: 10,
        paddingHorizontal: 14,
        justifyContent: 'center',
    },
    billsChipText: { color: '#f8fafc', fontSize: 13, fontWeight: '600' },
    errorBox: {
        marginHorizontal: 16,
        marginBottom: 10,
        backgroundColor: 'rgba(239, 68, 68, 0.14)',
        borderColor: '#ef4444',
        borderWidth: 1,
        borderRadius: 10,
        padding: 10,
    },
    errorText: { color: '#fca5a5', fontSize: 12 },
    listContent: { paddingHorizontal: 16, paddingBottom: 32, gap: 12 },
    storeCard: {
        backgroundColor: '#1e293b',
        borderRadius: 14,
        padding: 16,
        borderWidth: 1,
        borderColor: '#334155',
        gap: 6,
    },
    storeHeader: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: 8,
    },
    storeName: { flex: 1, color: '#f8fafc', fontSize: 16, fontWeight: '700' },
    badge: { borderRadius: 999, paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1 },
    badgeVerified: {
        backgroundColor: 'rgba(34, 197, 94, 0.15)',
        borderColor: '#22c55e',
    },
    badgePending: {
        backgroundColor: 'rgba(245, 158, 11, 0.15)',
        borderColor: '#f59e0b',
    },
    badgeText: { fontSize: 11, fontWeight: '700' },
    badgeTextVerified: { color: '#4ade80' },
    badgeTextPending: { color: '#fbbf24' },
    meta: { color: '#cbd5e1', fontSize: 13 },
    metaMuted: { color: '#64748b', fontSize: 13, fontStyle: 'italic' },
    creditText: { color: '#fbbf24', fontSize: 12, fontWeight: '600', marginTop: 2 },
    actionsRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
    primaryButton: {
        flex: 1,
        backgroundColor: '#22c55e',
        borderRadius: 10,
        paddingVertical: 11,
        alignItems: 'center',
        justifyContent: 'center',
    },
    primaryButtonText: { color: '#0f172a', fontSize: 14, fontWeight: '700' },
    secondaryButton: {
        flex: 1,
        backgroundColor: '#0f172a',
        borderRadius: 10,
        paddingVertical: 11,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: '#334155',
    },
    secondaryButtonText: { color: '#f8fafc', fontSize: 14, fontWeight: '600' },
    disabled: { opacity: 0.65 },
    emptyCard: {
        backgroundColor: '#1e293b',
        borderRadius: 14,
        padding: 20,
        borderWidth: 1,
        borderColor: '#334155',
        gap: 6,
    },
    emptyTitle: { color: '#f8fafc', fontSize: 16, fontWeight: '700' },
    emptyText: { color: '#94a3b8', fontSize: 13 },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(2, 6, 23, 0.78)',
        justifyContent: 'flex-end',
    },
    modalCard: {
        backgroundColor: '#1e293b',
        borderTopLeftRadius: 20,
        borderTopRightRadius: 20,
        padding: 22,
        gap: 10,
        borderTopWidth: 1,
        borderColor: '#334155',
    },
    modalTitle: { color: '#f8fafc', fontSize: 20, fontWeight: '700' },
    modalSubtitle: { color: '#94a3b8', fontSize: 14, marginTop: -4 },
    label: { color: '#cbd5e1', fontSize: 13, fontWeight: '600', marginTop: 4 },
    input: {
        backgroundColor: '#0f172a',
        color: '#f8fafc',
        borderRadius: 10,
        paddingHorizontal: 14,
        paddingVertical: 11,
        borderWidth: 1,
        borderColor: '#334155',
        fontSize: 14,
    },
    textArea: { minHeight: 74, textAlignVertical: 'top' },
    gpsButton: {
        backgroundColor: '#38bdf8',
        borderRadius: 10,
        paddingVertical: 12,
        alignItems: 'center',
        marginTop: 4,
    },
    gpsButtonText: { color: '#0f172a', fontSize: 14, fontWeight: '700' },
    coordsText: { color: '#4ade80', fontSize: 12, fontWeight: '600' },
});
