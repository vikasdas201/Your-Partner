import { CameraView, useCameraPermissions } from 'expo-camera';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';

interface BarcodeScannerModalProps {
    visible: boolean;
    title?: string;
    onScanned: (code: string) => void;
    onClose: () => void;
}

export function BarcodeScannerModal({
    visible,
    title = 'Scan Barcode / QR',
    onScanned,
    onClose,
}: BarcodeScannerModalProps) {
    const [permission, requestPermission] = useCameraPermissions();
    const [locked, setLocked] = useState(false);

    const handleBarcode = ({ data }: { data: string }) => {
        if (locked || !data) return;
        setLocked(true);
        onScanned(data.trim());
        onClose();
        setTimeout(() => setLocked(false), 600);
    };

    return (
        <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
            <View style={styles.container}>
                <View style={styles.topBar}>
                    <Text style={styles.title}>{title}</Text>
                    <Pressable style={styles.closeBtn} onPress={onClose}>
                        <Text style={styles.closeText}>Close</Text>
                    </Pressable>
                </View>

                {!permission ? (
                    <View style={styles.center}>
                        <Text style={styles.info}>Checking camera permission...</Text>
                    </View>
                ) : !permission.granted ? (
                    <View style={styles.center}>
                        <Text style={styles.info}>
                            Camera access is required to scan product barcodes.
                        </Text>
                        <Pressable style={styles.permBtn} onPress={requestPermission}>
                            <Text style={styles.permText}>Allow Camera</Text>
                        </Pressable>
                    </View>
                ) : (
                    <View style={styles.cameraWrap}>
                        <CameraView
                            style={StyleSheet.absoluteFill}
                            facing="back"
                            barcodeScannerSettings={{
                                barcodeTypes: [
                                    'ean13',
                                    'ean8',
                                    'upc_a',
                                    'upc_e',
                                    'code128',
                                    'code39',
                                    'qr',
                                ],
                            }}
                            onBarcodeScanned={handleBarcode}
                        />
                        <View style={styles.reticle} />
                        <Text style={styles.hint}>Align barcode inside the frame</Text>
                    </View>
                )}
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#020617',
    },
    topBar: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingTop: 54,
        paddingBottom: 16,
        paddingHorizontal: 20,
        backgroundColor: '#0f172a',
    },
    title: {
        color: '#f8fafc',
        fontSize: 17,
        fontWeight: '700',
    },
    closeBtn: {
        backgroundColor: 'rgba(148,163,184,0.2)',
        paddingHorizontal: 14,
        paddingVertical: 7,
        borderRadius: 999,
    },
    closeText: {
        color: '#f8fafc',
        fontWeight: '600',
        fontSize: 13,
    },
    center: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 28,
        gap: 16,
    },
    info: {
        color: '#cbd5e1',
        textAlign: 'center',
        fontSize: 15,
    },
    permBtn: {
        backgroundColor: '#10b981',
        paddingHorizontal: 22,
        paddingVertical: 12,
        borderRadius: 12,
    },
    permText: {
        color: '#022c22',
        fontWeight: '800',
        fontSize: 14,
    },
    cameraWrap: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    reticle: {
        width: 240,
        height: 160,
        borderRadius: 16,
        borderWidth: 3,
        borderColor: '#10b981',
        backgroundColor: 'transparent',
    },
    hint: {
        marginTop: 18,
        color: '#f8fafc',
        fontSize: 13,
        fontWeight: '600',
        backgroundColor: 'rgba(2,6,23,0.65)',
        paddingHorizontal: 14,
        paddingVertical: 6,
        borderRadius: 999,
    },
});
