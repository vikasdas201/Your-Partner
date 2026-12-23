import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Image,
    Linking,
    Modal,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { SafeAreaView } from 'react-native-safe-area-context';
import { SignaturePad } from '../../components/SignaturePad';
import { UpiQrCode } from '../../components/UpiQrCode';
import { cardElevation, LightPalette } from '../../constants/enterpriseTheme';
import { ApiError } from '../../lib/api';
import { exportAndShareBillPdf } from '../../lib/billPdf';
import {
    buildUpiUri,
    cancelBill,
    fetchBillDetail,
    formatCurrency,
    generateClientSyncId,
    haversineMeters,
    openWhatsAppMessage,
    recordBillReturn,
    recordPayment,
    submitBillPod,
    updateBillStatus,
} from '../../lib/partnerApi';
import { usePartnerStore } from '../../store/usePartnerStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import type { BillDetail, BillItemDetail, PaymentMode } from '../../types/partner';

const PAYMENT_MODES: PaymentMode[] = ['cash', 'upi', 'cheque', 'credit'];

export default function DeliveryStopScreen() {
    const router = useRouter();
    const { billId } = useLocalSearchParams<{ billId: string }>();
    const profile = usePartnerStore((state) => state.profile);
    const enqueueAction = usePartnerStore((state) => state.enqueueAction);
    const business = useSettingsStore((state) => state.businessSettings);

    const [qrOpen, setQrOpen] = useState(false);
    const [podOpen, setPodOpen] = useState(false);
    const [podReceiver, setPodReceiver] = useState('');
    const [podPhotoUri, setPodPhotoUri] = useState<string | null>(null);
    const [podSignature, setPodSignature] = useState('');
    const [podCoords, setPodCoords] = useState<{ latitude: number; longitude: number } | null>(null);
    const [savingPod, setSavingPod] = useState(false);

    const [cancelOpen, setCancelOpen] = useState(false);
    const [cancelReason, setCancelReason] = useState('');
    const [cancelling, setCancelling] = useState(false);

    const [bill, setBill] = useState<BillDetail | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [mode, setMode] = useState<PaymentMode>('cash');
    const [amountText, setAmountText] = useState('');
    const [refNo, setRefNo] = useState('');
    const [savingPay, setSavingPay] = useState(false);
    const [updatingStatus, setUpdatingStatus] = useState(false);

    const [returnItem, setReturnItem] = useState<BillItemDetail | null>(null);
    const [returnQty, setReturnQty] = useState('1');
    const [savingReturn, setSavingReturn] = useState(false);

    const applyBill = useCallback((data: BillDetail) => {
        setBill(data);
        const remaining = Math.max(Number(data.grand_total) - Number(data.paid_amount), 0);
        setAmountText(remaining > 0 ? String(remaining.toFixed(2)) : '');
    }, []);

    useEffect(() => {
        if (!billId) return;
        let active = true;
        fetchBillDetail(billId)
            .then((data) => {
                if (!active) return;
                applyBill(data);
                setError(null);
            })
            .catch((err) => {
                if (!active) return;
                setError(err instanceof Error ? err.message : 'Unable to load bill.');
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, [billId, applyBill]);

    const handleNavigate = () => {
        if (!bill || bill.store_latitude === null || bill.store_longitude === null) {
            Alert.alert('No GPS Pin', 'Ask the Order Boy to capture this store location first.');
            return;
        }
        const lat = bill.store_latitude;
        const lng = bill.store_longitude;
        const url =
            Platform.OS === 'ios'
                ? `http://maps.apple.com/?daddr=${lat},${lng}`
                : `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
        Linking.openURL(url).catch(() =>
            Alert.alert('Maps Error', 'Could not open maps application.')
        );
    };

    const handleSharePdf = async () => {
        if (!bill) return;
        try {
            await exportAndShareBillPdf({
                billNumber: bill.bill_number,
                billedAt: new Date(bill.billed_at).toLocaleString(),
                routeCode: bill.route_code,
                routeName: bill.route_name,
                storeName: bill.store_name,
                storePhone: bill.store_phone,
                storeGstin: bill.store_gstin,
                storeAddress: bill.store_address,
                salespersonName: profile?.full_name ?? 'Delivery Staff',
                status: bill.status,
                subtotal: Number(bill.subtotal),
                discountTotal: Number(bill.discount_total),
                cgstTotal: Number(bill.cgst_total),
                sgstTotal: Number(bill.sgst_total),
                grandTotal: Number(bill.grand_total),
                paidAmount: Number(bill.paid_amount),
                podReceiverName: bill.pod_receiver_name,
                cancelReason: bill.cancel_reason,
                lines: bill.items.map((it) => ({
                    name: it.name,
                    sku: it.sku,
                    hsnCode: it.hsn_code,
                    qty: it.qty,
                    unit: it.unit,
                    unitPrice: Number(it.unit_price),
                    gstRate: Number(it.gst_rate),
                    discount: 0,
                    lineTax: Number(it.tax_amount),
                    lineTotal: Number(it.line_total),
                })),
            });
        } catch (err) {
            Alert.alert('PDF Error', err instanceof Error ? err.message : 'Could not export PDF.');
        }
    };

    const handleStatusUpdate = async (next: 'dispatched' | 'delivered') => {
        if (!bill) return;
        setUpdatingStatus(true);
        try {
            const updated = await updateBillStatus(bill.id, next);
            applyBill(updated);
            Alert.alert('Status Updated', `Bill marked as ${next.toUpperCase()}.`);
        } catch (err) {
            if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
                Alert.alert('Update Failed', err.message);
                return;
            }
            enqueueAction({
                id: generateClientSyncId('status'),
                type: 'UPDATE_BILL_STATUS',
                createdAt: new Date().toISOString(),
                payload: { bill_id: bill.id, status: next },
            });
            setBill({ ...bill, status: next });
            Alert.alert('Saved Offline', `Status queued as ${next.toUpperCase()} for auto-sync.`);
        } finally {
            setUpdatingStatus(false);
        }
    };

    const handleRecordPayment = async () => {
        if (!bill) return;
        const remaining = Math.max(Number(bill.grand_total) - Number(bill.paid_amount), 0);
        const amount = parseFloat(amountText);
        if (!Number.isFinite(amount) || amount <= 0) {
            Alert.alert('Invalid Amount', 'Enter a payment amount greater than 0.');
            return;
        }
        if (amount > remaining + 0.001) {
            Alert.alert(
                'Amount Too High',
                `Remaining balance is ${formatCurrency(remaining)}.`
            );
            return;
        }

        setSavingPay(true);
        try {
            const updated = await recordPayment(bill.id, {
                mode,
                amount,
                reference_no: refNo.trim() || undefined,
            });
            applyBill(updated);
            setRefNo('');
            const left = Math.max(Number(updated.grand_total) - Number(updated.paid_amount), 0);
            Alert.alert(
                left === 0 ? 'Bill Fully Settled' : 'Payment Recorded',
                left === 0
                    ? `${updated.bill_number} is paid in full and marked Delivered.`
                    : `Collected ${formatCurrency(amount)}. Remaining due: ${formatCurrency(left)}.`
            );
        } catch (err) {
            if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
                Alert.alert('Payment Failed', err.message);
                return;
            }
            enqueueAction({
                id: generateClientSyncId('pay'),
                type: 'RECORD_PAYMENT',
                createdAt: new Date().toISOString(),
                payload: {
                    bill_id: bill.id,
                    mode,
                    amount,
                    reference_no: refNo.trim() || undefined,
                },
            });
            const nextPaid = Number(bill.paid_amount) + amount;
            applyBill({ ...bill, paid_amount: nextPaid });
            setRefNo('');
            Alert.alert(
                'Saved Offline',
                `${formatCurrency(amount)} (${mode.toUpperCase()}) queued and will auto-sync when online.`
            );
        } finally {
            setSavingPay(false);
        }
    };

    const handleSaveReturn = async () => {
        if (!bill || !returnItem) return;
        const qty = parseInt(returnQty, 10);
        if (!Number.isFinite(qty) || qty <= 0 || qty > returnItem.qty) {
            Alert.alert('Invalid Quantity', `Enter 1 to ${returnItem.qty}.`);
            return;
        }

        setSavingReturn(true);
        try {
            const updated = await recordBillReturn(bill.id, {
                inventory_id: returnItem.inventory_id,
                qty,
            });
            applyBill(updated);
            setReturnItem(null);
            setReturnQty('1');
            Alert.alert(
                'Stock Returned',
                `Added ${qty} × ${returnItem.name} back to warehouse inventory.`
            );
        } catch (err) {
            if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
                Alert.alert('Return Failed', err.message);
                return;
            }
            enqueueAction({
                id: generateClientSyncId('ret'),
                type: 'RECORD_RETURN',
                createdAt: new Date().toISOString(),
                payload: {
                    bill_id: bill.id,
                    inventory_id: returnItem.inventory_id,
                    qty,
                },
            });
            setReturnItem(null);
            setReturnQty('1');
            Alert.alert('Saved Offline', 'Stock return queued and will auto-sync when online.');
        } finally {
            setSavingReturn(false);
        }
    };

    const handleCapturePodPhoto = async () => {
        const perm = await ImagePicker.requestCameraPermissionsAsync();
        if (!perm.granted) {
            Alert.alert('Camera Permission', 'Allow camera access to capture proof of delivery photo.');
            return;
        }
        const res = await ImagePicker.launchCameraAsync({ quality: 0.4, allowsEditing: false });
        if (!res.canceled && res.assets[0]?.uri) {
            setPodPhotoUri(res.assets[0].uri);
        }
    };

    const handleCapturePodGps = async () => {
        const perm = await Location.requestForegroundPermissionsAsync();
        if (!perm.granted) {
            Alert.alert('Location Permission', 'Allow location to verify delivery proximity.');
            return;
        }
        const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        setPodCoords({ latitude: pos.coords.latitude, longitude: pos.coords.longitude });
    };

    const handleSavePod = async () => {
        if (!bill) return;
        if (!podReceiver.trim()) {
            Alert.alert('Receiver Required', 'Enter the name of the person receiving goods.');
            return;
        }
        setSavingPod(true);
        const payload = {
            receiver_name: podReceiver.trim(),
            photo_uri: podPhotoUri ?? undefined,
            signature_svg: podSignature || undefined,
            latitude: podCoords?.latitude,
            longitude: podCoords?.longitude,
        };
        try {
            const updated = await submitBillPod(bill.id, payload);
            applyBill(updated);
            setPodOpen(false);
            Alert.alert(
                'POD Saved',
                updated.pod_verified
                    ? 'Delivery verified with Proof of Delivery!'
                    : 'Proof of Delivery saved.'
            );
        } catch (err) {
            if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
                Alert.alert('POD Error', err.message);
                return;
            }
            enqueueAction({
                id: generateClientSyncId('pod'),
                type: 'SUBMIT_POD',
                createdAt: new Date().toISOString(),
                payload: { bill_id: bill.id, ...payload },
            });
            setPodOpen(false);
            Alert.alert('Saved Offline', 'Proof of Delivery queued for sync.');
        } finally {
            setSavingPod(false);
        }
    };

    const handleCancelBill = async () => {
        if (!bill) return;
        if (!cancelReason.trim()) {
            Alert.alert('Reason Required', 'Please provide a cancellation reason.');
            return;
        }
        setCancelling(true);
        try {
            const updated = await cancelBill(bill.id, cancelReason.trim());
            applyBill(updated);
            setCancelOpen(false);
            Alert.alert('Cancelled', 'Bill voided; stock & credit balance restored.');
        } catch (err) {
            if (err instanceof ApiError && err.status >= 400 && err.status < 500) {
                Alert.alert('Cancel Failed', err.message);
                return;
            }
            enqueueAction({
                id: generateClientSyncId('cancel'),
                type: 'CANCEL_BILL',
                createdAt: new Date().toISOString(),
                payload: { bill_id: bill.id, reason: cancelReason.trim() },
            });
            setCancelOpen(false);
            Alert.alert('Saved Offline', 'Bill cancellation queued for sync.');
        } finally {
            setCancelling(false);
        }
    };

    if (loading) {
        return (
            <SafeAreaView style={styles.safeArea}>
                <StatusBar style="dark" />
                <View style={styles.centered}>
                    <ActivityIndicator color={LightPalette.primary} size="large" />
                </View>
            </SafeAreaView>
        );
    }

    if (error || !bill) {
        return (
            <SafeAreaView style={styles.safeArea}>
                <StatusBar style="dark" />
                <View style={styles.centered}>
                    <Text style={styles.errorTitle}>{error ?? 'Bill not found'}</Text>
                    <Pressable style={styles.primaryBtn} onPress={() => router.back()}>
                        <Text style={styles.primaryBtnText}>Back to Dispatch</Text>
                    </Pressable>
                </View>
            </SafeAreaView>
        );
    }

    const total = Number(bill.grand_total);
    const paid = Number(bill.paid_amount);
    const remaining = Math.max(total - paid, 0);
    const isSettled = remaining === 0;
    const progressPct = total > 0 ? Math.min((paid / total) * 100, 100) : 0;
    const hasCoords = bill.store_latitude !== null && bill.store_longitude !== null;

    return (
        <SafeAreaView style={styles.safeArea} edges={['top']}>
            <StatusBar style="dark" />
            <View style={styles.topBar}>
                <View style={styles.topLeft}>
                    <Pressable onPress={() => router.back()}>
                        <Text style={styles.backText}>← Dispatch</Text>
                    </Pressable>
                    <Text style={styles.topTitle} numberOfLines={1}>
                        {bill.store_name}
                    </Text>
                </View>
                <Pressable style={styles.pdfBtn} onPress={handleSharePdf}>
                    <Text style={styles.pdfBtnText}>PDF</Text>
                </Pressable>
            </View>

            <ScrollView contentContainerStyle={styles.content}>
                {/* Map Preview */}
                {hasCoords ? (
                    <View style={styles.mapCard}>
                        <MapView
                            style={styles.map}
                            initialRegion={{
                                latitude: bill.store_latitude!,
                                longitude: bill.store_longitude!,
                                latitudeDelta: 0.01,
                                longitudeDelta: 0.01,
                            }}
                        >
                            <Marker
                                coordinate={{
                                    latitude: bill.store_latitude!,
                                    longitude: bill.store_longitude!,
                                }}
                                title={bill.store_name}
                                description={bill.store_address ?? undefined}
                            />
                        </MapView>
                        <View style={styles.mapFooter}>
                            <View style={styles.mapInfo}>
                                <Text style={styles.mapAddr} numberOfLines={1}>
                                    {bill.store_address ?? 'Pinned store location'}
                                </Text>
                                <Text style={styles.coords}>
                                    {bill.store_latitude!.toFixed(5)},{' '}
                                    {bill.store_longitude!.toFixed(5)}
                                </Text>
                            </View>
                            <Pressable style={styles.navBtn} onPress={handleNavigate}>
                                <Text style={styles.navBtnText}>Navigate ↗</Text>
                            </Pressable>
                        </View>
                    </View>
                ) : (
                    <View style={styles.noMapCard}>
                        <Text style={styles.noMapTitle}>No GPS coordinates saved</Text>
                        <Text style={styles.noMapSub}>
                            {bill.store_address ?? 'Ask Order Boy to capture store pin on visit.'}
                        </Text>
                    </View>
                )}

                {/* Balance Card */}
                <View style={styles.card}>
                    <View style={styles.rowBetween}>
                        <Text style={styles.sectionLabel}>{bill.bill_number}</Text>
                        <View
                            style={[
                                styles.badge,
                                isSettled ? styles.badgePaid : styles.badgePending,
                            ]}
                        >
                            <Text
                                style={[
                                    styles.badgeText,
                                    isSettled ? styles.badgeTextPaid : styles.badgeTextPending,
                                ]}
                            >
                                {isSettled ? 'Settled' : 'Pending'}
                            </Text>
                        </View>
                    </View>

                    <View style={styles.rowBetween}>
                        <Text style={styles.metaLabel}>Invoice Total</Text>
                        <Text style={styles.metaVal}>{formatCurrency(total)}</Text>
                    </View>
                    <View style={styles.rowBetween}>
                        <Text style={styles.metaLabel}>Collected So Far</Text>
                        <Text style={styles.paidVal}>{formatCurrency(paid)}</Text>
                    </View>

                    <View style={styles.progressTrack}>
                        <View style={[styles.progressFill, { width: `${progressPct}%` }]} />
                    </View>

                    <View style={styles.rowBetween}>
                        <Text style={styles.remLabel}>Remaining Due</Text>
                        <Text style={[styles.remVal, isSettled && styles.paidVal]}>
                            {formatCurrency(remaining)}
                        </Text>
                    </View>
                </View>

                {/* Delivery Status */}
                <View style={styles.card}>
                    <Text style={styles.sectionLabel}>
                        Delivery Status · {bill.status.toUpperCase()}
                    </Text>
                    <View style={styles.statusRow}>
                        <Pressable
                            style={[styles.secondaryBtn, updatingStatus && styles.disabled]}
                            onPress={() => handleStatusUpdate('dispatched')}
                            disabled={updatingStatus || bill.status === 'dispatched' || bill.status === 'cancelled'}
                        >
                            <Text style={styles.secondaryBtnText}>Out for Delivery</Text>
                        </Pressable>
                        <Pressable
                            style={[styles.darkBtn, updatingStatus && styles.disabled]}
                            onPress={() => setPodOpen(true)}
                            disabled={updatingStatus || bill.status === 'cancelled'}
                        >
                            <Text style={styles.darkBtnText}>
                                {bill.pod_verified ? 'POD Verified ✓' : 'Proof of Delivery'}
                            </Text>
                        </Pressable>
                    </View>
                    <View style={[styles.statusRow, { marginTop: 4 }]}>
                        <Pressable
                            style={[styles.secondaryBtn, { backgroundColor: '#dcfce7', borderColor: '#86efac' }]}
                            onPress={() => {
                                const msg =
                                    `Hello ${bill.store_name},\n` +
                                    `Bill ${bill.bill_number} from ${business?.company_name ?? 'Your Partner'}\n` +
                                    `Total: ${formatCurrency(total)} | Paid: ${formatCurrency(paid)} | Balance Due: ${formatCurrency(remaining)}` +
                                    `${business?.upi_id && remaining > 0 ? `\nUPI ID: ${business.upi_id}` : ''}\nThank you!`;
                                openWhatsAppMessage(bill.store_phone, msg);
                            }}
                        >
                            <Text style={[styles.secondaryBtnText, { color: '#166534' }]}>WhatsApp</Text>
                        </Pressable>
                        {!isSettled && bill.status !== 'cancelled' ? (
                            <Pressable
                                style={[styles.secondaryBtn, { backgroundColor: '#eff6ff', borderColor: '#93c5fd' }]}
                                onPress={() => setQrOpen(true)}
                            >
                                <Text style={[styles.secondaryBtnText, { color: '#1d4ed8' }]}>UPI QR</Text>
                            </Pressable>
                        ) : null}
                        {bill.status !== 'cancelled' ? (
                            <Pressable
                                style={[styles.secondaryBtn, { backgroundColor: '#fef2f2', borderColor: '#fecaca' }]}
                                onPress={() => {
                                    setCancelReason('');
                                    setCancelOpen(true);
                                }}
                            >
                                <Text style={[styles.secondaryBtnText, { color: '#b91c1c' }]}>Cancel</Text>
                            </Pressable>
                        ) : null}
                    </View>
                    {bill.pod_receiver_name ? (
                        <Text style={styles.lineMeta}>
                            Received by: {bill.pod_receiver_name}
                            {bill.pod_distance_m !== null && bill.pod_distance_m !== undefined
                                ? ` · ${bill.pod_distance_m}m from store pin`
                                : ''}
                        </Text>
                    ) : null}
                </View>

                {/* Collect Payment */}
                {!isSettled && (
                    <View style={styles.card}>
                        <Text style={styles.sectionLabel}>Collect Payment</Text>
                        <View style={styles.modeGrid}>
                            {PAYMENT_MODES.map((m) => {
                                const active = mode === m;
                                return (
                                    <Pressable
                                        key={m}
                                        style={[styles.modeBtn, active && styles.modeBtnActive]}
                                        onPress={() => setMode(m)}
                                    >
                                        <Text
                                            style={[
                                                styles.modeText,
                                                active && styles.modeTextActive,
                                            ]}
                                        >
                                            {m.toUpperCase()}
                                        </Text>
                                    </Pressable>
                                );
                            })}
                        </View>

                        <View style={styles.quickRow}>
                            {[500, 1000].map((preset) => (
                                <Pressable
                                    key={preset}
                                    style={styles.quickBtn}
                                    onPress={() =>
                                        setAmountText(String(Math.min(preset, remaining).toFixed(2)))
                                    }
                                >
                                    <Text style={styles.quickText}>₹{preset}</Text>
                                </Pressable>
                            ))}
                            <Pressable
                                style={styles.quickBtn}
                                onPress={() => setAmountText(String(remaining.toFixed(2)))}
                            >
                                <Text style={styles.quickText}>Full</Text>
                            </Pressable>
                        </View>

                        <TextInput
                            style={styles.input}
                            placeholder="Amount (₹)"
                            placeholderTextColor={LightPalette.textFaint}
                            keyboardType="decimal-pad"
                            value={amountText}
                            onChangeText={setAmountText}
                        />

                        {(mode === 'upi' || mode === 'cheque') && (
                            <TextInput
                                style={styles.input}
                                placeholder={
                                    mode === 'upi' ? 'UPI Reference / UTR (optional)' : 'Cheque No.'
                                }
                                placeholderTextColor={LightPalette.textFaint}
                                value={refNo}
                                onChangeText={setRefNo}
                            />
                        )}

                        <Pressable
                            style={[styles.primaryBtn, savingPay && styles.disabled]}
                            onPress={handleRecordPayment}
                            disabled={savingPay}
                        >
                            {savingPay ? (
                                <ActivityIndicator color="#ffffff" size="small" />
                            ) : (
                                <Text style={styles.primaryBtnText}>
                                    Record {mode.toUpperCase()} Payment
                                </Text>
                            )}
                        </Pressable>
                        <Text style={styles.hint}>
                            Bill stays Pending until remaining balance reaches ₹0.00.
                        </Text>
                    </View>
                )}

                {/* Items + Return to Stock */}
                <View style={styles.card}>
                    <Text style={styles.sectionLabel}>Items ({bill.items.length})</Text>
                    {bill.items.map((it) => (
                        <View key={it.id} style={styles.lineRow}>
                            <View style={styles.lineInfo}>
                                <Text style={styles.lineName}>{it.name}</Text>
                                <Text style={styles.lineMeta}>
                                    {it.qty} {it.unit} × {formatCurrency(it.unit_price)} · GST{' '}
                                    {Number(it.gst_rate).toFixed(0)}%
                                </Text>
                            </View>
                            <View style={styles.lineRight}>
                                <Text style={styles.lineTotal}>
                                    {formatCurrency(it.line_total)}
                                </Text>
                                <Pressable
                                    onPress={() => {
                                        setReturnItem(it);
                                        setReturnQty('1');
                                    }}
                                >
                                    <Text style={styles.returnLink}>Return</Text>
                                </Pressable>
                            </View>
                        </View>
                    ))}
                </View>

                {/* Payment History */}
                {bill.payments.length > 0 && (
                    <View style={styles.card}>
                        <Text style={styles.sectionLabel}>
                            Payment History ({bill.payments.length})
                        </Text>
                        {bill.payments.map((p) => (
                            <View key={p.id} style={styles.rowBetween}>
                                <View>
                                    <Text style={styles.lineName}>{p.mode.toUpperCase()}</Text>
                                    <Text style={styles.lineMeta}>
                                        {new Date(p.collected_at).toLocaleString()}
                                        {p.reference_no ? ` · ${p.reference_no}` : ''}
                                    </Text>
                                </View>
                                <Text style={styles.paidVal}>{formatCurrency(p.amount)}</Text>
                            </View>
                        ))}
                    </View>
                )}
            </ScrollView>

            {/* Return Stock Modal */}
            <Modal visible={Boolean(returnItem)} transparent animationType="slide">
                <View style={styles.modalOverlay}>
                    <View style={styles.modalCard}>
                        <Text style={styles.modalTitle}>Return to Warehouse Stock</Text>
                        <Text style={styles.lineMeta}>
                            {returnItem?.name} (max {returnItem?.qty} {returnItem?.unit})
                        </Text>
                        <TextInput
                            style={styles.input}
                            keyboardType="number-pad"
                            value={returnQty}
                            onChangeText={setReturnQty}
                        />
                        <View style={styles.statusRow}>
                            <Pressable
                                style={styles.secondaryBtn}
                                onPress={() => setReturnItem(null)}
                            >
                                <Text style={styles.secondaryBtnText}>Cancel</Text>
                            </Pressable>
                            <Pressable
                                style={[styles.darkBtn, savingReturn && styles.disabled]}
                                onPress={handleSaveReturn}
                                disabled={savingReturn}
                            >
                                {savingReturn ? (
                                    <ActivityIndicator color="#ffffff" size="small" />
                                ) : (
                                    <Text style={styles.darkBtnText}>Confirm Return</Text>
                                )}
                            </Pressable>
                        </View>
                    </View>
                </View>
            </Modal>

            {/* Dynamic UPI QR Modal */}
            <Modal visible={qrOpen} transparent animationType="fade" onRequestClose={() => setQrOpen(false)}>
                <View style={styles.modalOverlay}>
                    <View style={[styles.modalCard, { alignItems: 'center', gap: 12 }]}>
                        <Text style={styles.modalTitle}>Scan &amp; Pay via UPI</Text>
                        {business?.upi_id ? (
                            <>
                                <UpiQrCode
                                    value={buildUpiUri({
                                        upiId: business.upi_id,
                                        payeeName: business.upi_payee_name || business.company_name,
                                        amount: Math.max(Number(amountText) || remaining, 0.01),
                                        note: bill.bill_number,
                                    })}
                                    size={210}
                                />
                                <Text style={{ fontSize: 22, fontWeight: '800', color: LightPalette.ink }}>
                                    {formatCurrency(Number(amountText) || remaining)}
                                </Text>
                                <Text style={styles.lineMeta}>
                                    {business.upi_id} · Bill {bill.bill_number}
                                </Text>
                            </>
                        ) : (
                            <Text style={[styles.lineMeta, { textAlign: 'center' }]}>
                                Ask your Admin to configure UPI ID in Business Settings first.
                            </Text>
                        )}
                        <Pressable style={[styles.darkBtn, { width: '100%' }]} onPress={() => setQrOpen(false)}>
                            <Text style={styles.darkBtnText}>Close</Text>
                        </Pressable>
                    </View>
                </View>
            </Modal>

            {/* Proof of Delivery (POD) Modal */}
            <Modal visible={podOpen} transparent animationType="slide" onRequestClose={() => setPodOpen(false)}>
                <View style={styles.modalOverlay}>
                    <ScrollView contentContainerStyle={styles.modalCard}>
                        <Text style={styles.modalTitle}>Proof of Delivery (POD)</Text>
                        <TextInput
                            style={styles.input}
                            value={podReceiver}
                            onChangeText={setPodReceiver}
                            placeholder="Receiver Name *"
                            placeholderTextColor={LightPalette.textFaint}
                        />
                        <SignaturePad value={podSignature} onChange={setPodSignature} height={140} />
                        <View style={styles.statusRow}>
                            <Pressable style={styles.secondaryBtn} onPress={handleCapturePodPhoto}>
                                <Text style={styles.secondaryBtnText}>
                                    {podPhotoUri ? 'Retake Photo ✓' : 'Take Photo'}
                                </Text>
                            </Pressable>
                            <Pressable style={styles.secondaryBtn} onPress={handleCapturePodGps}>
                                <Text style={styles.secondaryBtnText}>
                                    {podCoords ? 'GPS Locked ✓' : 'Verify GPS'}
                                </Text>
                            </Pressable>
                        </View>
                        {podPhotoUri ? (
                            <Image
                                source={{ uri: podPhotoUri }}
                                style={{ width: '100%', height: 120, borderRadius: 10 }}
                            />
                        ) : null}
                        {podCoords && hasCoords ? (
                            <Text style={styles.lineMeta}>
                                Distance from store pin:{' '}
                                {haversineMeters(
                                    bill.store_latitude!,
                                    bill.store_longitude!,
                                    podCoords.latitude,
                                    podCoords.longitude
                                )}
                                m
                            </Text>
                        ) : null}
                        <View style={styles.statusRow}>
                            <Pressable style={styles.secondaryBtn} onPress={() => setPodOpen(false)}>
                                <Text style={styles.secondaryBtnText}>Cancel</Text>
                            </Pressable>
                            <Pressable
                                style={[styles.darkBtn, savingPod && styles.disabled]}
                                onPress={handleSavePod}
                                disabled={savingPod}
                            >
                                <Text style={styles.darkBtnText}>
                                    {savingPod ? 'Saving...' : 'Save POD & Deliver'}
                                </Text>
                            </Pressable>
                        </View>
                    </ScrollView>
                </View>
            </Modal>

            {/* Cancel Bill Modal */}
            <Modal visible={cancelOpen} transparent animationType="fade" onRequestClose={() => setCancelOpen(false)}>
                <View style={styles.modalOverlay}>
                    <View style={styles.modalCard}>
                        <Text style={styles.modalTitle}>Cancel {bill.bill_number}?</Text>
                        <Text style={styles.lineMeta}>
                            Stock will be restored and unpaid credit reversed automatically.
                        </Text>
                        <TextInput
                            style={styles.input}
                            value={cancelReason}
                            onChangeText={setCancelReason}
                            placeholder="Reason for cancellation *"
                            placeholderTextColor={LightPalette.textFaint}
                        />
                        <View style={styles.statusRow}>
                            <Pressable style={styles.secondaryBtn} onPress={() => setCancelOpen(false)}>
                                <Text style={styles.secondaryBtnText}>Back</Text>
                            </Pressable>
                            <Pressable
                                style={[styles.darkBtn, { backgroundColor: '#dc2626' }, cancelling && styles.disabled]}
                                onPress={handleCancelBill}
                                disabled={cancelling}
                            >
                                <Text style={styles.darkBtnText}>
                                    {cancelling ? 'Cancelling...' : 'Confirm Cancel'}
                                </Text>
                            </Pressable>
                        </View>
                    </View>
                </View>
            </Modal>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: LightPalette.bg },
    centered: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 20, gap: 12 },
    errorTitle: { color: LightPalette.dangerText, fontSize: 15, fontWeight: '600' },
    topBar: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingHorizontal: 16,
        paddingVertical: 10,
        gap: 12,
    },
    topLeft: { flex: 1 },
    backText: { color: LightPalette.primaryText, fontSize: 12, fontWeight: '600' },
    topTitle: { color: LightPalette.text, fontSize: 19, fontWeight: '700' },
    pdfBtn: {
        backgroundColor: LightPalette.surface,
        borderWidth: 1,
        borderColor: LightPalette.border,
        paddingHorizontal: 14,
        paddingVertical: 8,
        borderRadius: 10,
    },
    pdfBtnText: { color: LightPalette.text, fontSize: 12, fontWeight: '700' },
    content: { padding: 16, gap: 12, paddingBottom: 40 },
    mapCard: {
        backgroundColor: LightPalette.surface,
        borderRadius: 16,
        overflow: 'hidden',
        borderWidth: 1,
        borderColor: LightPalette.border,
        ...cardElevation,
    },
    map: { width: '100%', height: 180 },
    mapFooter: {
        flexDirection: 'row',
        alignItems: 'center',
        padding: 12,
        gap: 10,
    },
    mapInfo: { flex: 1, gap: 2 },
    mapAddr: { color: LightPalette.text, fontSize: 13, fontWeight: '600' },
    coords: {
        color: LightPalette.textMuted,
        fontSize: 11,
        fontVariant: ['tabular-nums'],
    },
    navBtn: {
        backgroundColor: LightPalette.info,
        paddingHorizontal: 12,
        paddingVertical: 9,
        borderRadius: 10,
    },
    navBtnText: { color: '#ffffff', fontSize: 12, fontWeight: '700' },
    noMapCard: {
        backgroundColor: LightPalette.surface,
        borderRadius: 14,
        padding: 14,
        borderWidth: 1,
        borderStyle: 'dashed',
        borderColor: LightPalette.borderStrong,
        gap: 2,
    },
    noMapTitle: { color: LightPalette.text, fontSize: 13, fontWeight: '700' },
    noMapSub: { color: LightPalette.textMuted, fontSize: 12 },
    card: {
        backgroundColor: LightPalette.surface,
        borderRadius: 16,
        padding: 16,
        borderWidth: 1,
        borderColor: LightPalette.border,
        gap: 10,
        ...cardElevation,
    },
    sectionLabel: {
        fontSize: 11,
        fontWeight: '700',
        color: LightPalette.textMuted,
        textTransform: 'uppercase',
        letterSpacing: 0.6,
    },
    rowBetween: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: 8,
    },
    badge: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, borderWidth: 1 },
    badgePaid: {
        backgroundColor: LightPalette.primarySoft,
        borderColor: LightPalette.primaryBorder,
    },
    badgePending: {
        backgroundColor: LightPalette.warningSoft,
        borderColor: LightPalette.warningBorder,
    },
    badgeText: { fontSize: 11, fontWeight: '700' },
    badgeTextPaid: { color: LightPalette.primaryText },
    badgeTextPending: { color: LightPalette.warningText },
    metaLabel: { color: LightPalette.textMuted, fontSize: 13 },
    metaVal: {
        color: LightPalette.text,
        fontSize: 13,
        fontWeight: '600',
        fontVariant: ['tabular-nums'],
    },
    paidVal: {
        color: LightPalette.primaryText,
        fontSize: 13,
        fontWeight: '700',
        fontVariant: ['tabular-nums'],
    },
    progressTrack: {
        height: 6,
        borderRadius: 999,
        backgroundColor: LightPalette.surfaceMuted,
        overflow: 'hidden',
    },
    progressFill: { height: '100%', backgroundColor: LightPalette.primary, borderRadius: 999 },
    remLabel: { color: LightPalette.text, fontSize: 14, fontWeight: '700' },
    remVal: {
        color: LightPalette.warningText,
        fontSize: 19,
        fontWeight: '800',
        fontVariant: ['tabular-nums'],
    },
    statusRow: { flexDirection: 'row', gap: 10 },
    modeGrid: { flexDirection: 'row', gap: 6 },
    modeBtn: {
        flex: 1,
        backgroundColor: LightPalette.bg,
        borderWidth: 1,
        borderColor: LightPalette.border,
        borderRadius: 9,
        paddingVertical: 9,
        alignItems: 'center',
    },
    modeBtnActive: {
        backgroundColor: LightPalette.ink,
        borderColor: LightPalette.ink,
    },
    modeText: { color: LightPalette.textSecondary, fontSize: 11, fontWeight: '700' },
    modeTextActive: { color: '#ffffff' },
    quickRow: { flexDirection: 'row', gap: 8 },
    quickBtn: {
        flex: 1,
        backgroundColor: LightPalette.surfaceMuted,
        borderRadius: 9,
        paddingVertical: 8,
        alignItems: 'center',
    },
    quickText: {
        color: LightPalette.text,
        fontSize: 12,
        fontWeight: '700',
        fontVariant: ['tabular-nums'],
    },
    input: {
        backgroundColor: LightPalette.bg,
        color: LightPalette.text,
        borderRadius: 11,
        paddingHorizontal: 14,
        paddingVertical: 11,
        borderWidth: 1,
        borderColor: LightPalette.border,
        fontSize: 15,
        fontVariant: ['tabular-nums'],
    },
    primaryBtn: {
        backgroundColor: LightPalette.primary,
        borderRadius: 11,
        paddingVertical: 13,
        alignItems: 'center',
    },
    primaryBtnText: { color: '#ffffff', fontSize: 14, fontWeight: '700' },
    darkBtn: {
        flex: 1,
        backgroundColor: LightPalette.ink,
        borderRadius: 11,
        paddingVertical: 11,
        alignItems: 'center',
    },
    darkBtnText: { color: '#ffffff', fontSize: 13, fontWeight: '700' },
    secondaryBtn: {
        flex: 1,
        backgroundColor: LightPalette.surface,
        borderWidth: 1,
        borderColor: LightPalette.border,
        borderRadius: 11,
        paddingVertical: 11,
        alignItems: 'center',
    },
    secondaryBtnText: { color: LightPalette.textSecondary, fontSize: 13, fontWeight: '600' },
    disabled: { opacity: 0.55 },
    hint: { color: LightPalette.textMuted, fontSize: 11, textAlign: 'center' },
    lineRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingVertical: 8,
        borderTopWidth: 1,
        borderTopColor: LightPalette.surfaceMuted,
        gap: 10,
    },
    lineInfo: { flex: 1, gap: 2 },
    lineName: { color: LightPalette.text, fontSize: 13, fontWeight: '600' },
    lineMeta: { color: LightPalette.textMuted, fontSize: 11 },
    lineRight: { alignItems: 'flex-end', gap: 3 },
    lineTotal: {
        color: LightPalette.text,
        fontSize: 13,
        fontWeight: '700',
        fontVariant: ['tabular-nums'],
    },
    returnLink: { color: LightPalette.dangerText, fontSize: 11, fontWeight: '700' },
    modalOverlay: {
        flex: 1,
        backgroundColor: 'rgba(15, 23, 42, 0.5)',
        justifyContent: 'flex-end',
    },
    modalCard: {
        backgroundColor: LightPalette.surface,
        borderTopLeftRadius: 24,
        borderTopRightRadius: 24,
        padding: 22,
        gap: 12,
    },
    modalTitle: { color: LightPalette.text, fontSize: 18, fontWeight: '700' },
});
