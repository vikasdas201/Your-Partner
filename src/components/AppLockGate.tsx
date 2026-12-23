import * as LocalAuthentication from 'expo-local-authentication';
import { type ReactNode, useCallback, useEffect, useState } from 'react';
import {
    AppState,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { DarkPalette } from '../constants/enterpriseTheme';
import { useT } from '../i18n';
import { useSettingsStore } from '../store/useSettingsStore';

interface AppLockGateProps {
    enabled: boolean;
    children: ReactNode;
}

export function AppLockGate({ enabled, children }: AppLockGateProps) {
    const t = useT();
    const biometricEnabled = useSettingsStore((state) => state.biometricEnabled);
    const pinCode = useSettingsStore((state) => state.pinCode);

    const isLockConfigured = enabled && (biometricEnabled || Boolean(pinCode));
    const [locked, setLocked] = useState(isLockConfigured);
    const [pinInput, setPinInput] = useState('');
    const [pinError, setPinError] = useState<string | null>(null);

    const promptBiometrics = useCallback(async () => {
        if (!biometricEnabled) return;
        try {
            const hasHardware = await LocalAuthentication.hasHardwareAsync();
            const isEnrolled = await LocalAuthentication.isEnrolledAsync();
            if (!hasHardware || !isEnrolled) {
                if (!pinCode) setLocked(false);
                return;
            }
            const res = await LocalAuthentication.authenticateAsync({
                promptMessage: t('unlockApp'),
                cancelLabel: t('cancel'),
                disableDeviceFallback: false,
            });
            if (res.success) {
                setLocked(false);
                setPinError(null);
                setPinInput('');
            }
        } catch {
            // Allow PIN fallback if biometrics error out
        }
    }, [biometricEnabled, pinCode, t]);

    useEffect(() => {
        if (!isLockConfigured) {
            return;
        }
        const sub = AppState.addEventListener('change', (nextState) => {
            if (nextState === 'background') {
                setLocked(true);
                setPinInput('');
                setPinError(null);
            }
        });
        return () => sub.remove();
    }, [isLockConfigured]);

    useEffect(() => {
        if (!locked || !biometricEnabled) return;
        let cancelled = false;
        const run = async () => {
            try {
                const hasHardware = await LocalAuthentication.hasHardwareAsync();
                const isEnrolled = await LocalAuthentication.isEnrolledAsync();
                if (cancelled) return;
                if (!hasHardware || !isEnrolled) {
                    if (!pinCode) setLocked(false);
                    return;
                }
                const res = await LocalAuthentication.authenticateAsync({
                    promptMessage: t('unlockApp'),
                    cancelLabel: t('cancel'),
                    disableDeviceFallback: false,
                });
                if (!cancelled && res.success) {
                    setLocked(false);
                    setPinError(null);
                    setPinInput('');
                }
            } catch {
                // Allow PIN fallback
            }
        };
        run();
        return () => {
            cancelled = true;
        };
    }, [locked, biometricEnabled, pinCode, t]);

    const handlePinSubmit = () => {
        if (!pinCode) return;
        if (pinInput.trim() === pinCode) {
            setLocked(false);
            setPinInput('');
            setPinError(null);
        } else {
            setPinError('Incorrect PIN. Try again.');
            setPinInput('');
        }
    };

    if (!isLockConfigured || !locked) {
        return <>{children}</>;
    }

    return (
        <View style={styles.container}>
            <View style={styles.card}>
                <View style={styles.badge}>
                    <Text style={styles.badgeText}>YP</Text>
                </View>
                <Text style={styles.title}>{t('unlockApp')}</Text>

                {pinCode ? (
                    <View style={styles.pinBox}>
                        <TextInput
                            style={styles.pinInput}
                            value={pinInput}
                            onChangeText={(txt) => {
                                setPinInput(txt.replace(/[^\d]/g, '').slice(0, 4));
                                setPinError(null);
                            }}
                            placeholder="••••"
                            placeholderTextColor="#475569"
                            keyboardType="number-pad"
                            secureTextEntry
                            maxLength={4}
                            onSubmitEditing={handlePinSubmit}
                        />
                        {pinError ? <Text style={styles.error}>{pinError}</Text> : null}
                        <Pressable style={styles.primaryBtn} onPress={handlePinSubmit}>
                            <Text style={styles.primaryBtnText}>{t('enterPin')}</Text>
                        </Pressable>
                    </View>
                ) : null}

                {biometricEnabled ? (
                    <Pressable style={styles.secondaryBtn} onPress={promptBiometrics}>
                        <Text style={styles.secondaryBtnText}>{t('useBiometrics')}</Text>
                    </Pressable>
                ) : null}
            </View>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: DarkPalette.bg,
        justifyContent: 'center',
        alignItems: 'center',
        padding: 24,
    },
    card: {
        width: '100%',
        maxWidth: 340,
        backgroundColor: DarkPalette.surface,
        borderRadius: 20,
        padding: 24,
        alignItems: 'center',
        borderWidth: 1,
        borderColor: DarkPalette.border,
        gap: 14,
    },
    badge: {
        width: 56,
        height: 56,
        borderRadius: 16,
        backgroundColor: DarkPalette.primarySoft,
        justifyContent: 'center',
        alignItems: 'center',
    },
    badgeText: {
        color: DarkPalette.primary,
        fontSize: 22,
        fontWeight: '800',
    },
    title: {
        color: DarkPalette.text,
        fontSize: 18,
        fontWeight: '700',
    },
    pinBox: {
        width: '100%',
        gap: 10,
    },
    pinInput: {
        width: '100%',
        backgroundColor: DarkPalette.surfaceMuted,
        borderWidth: 1,
        borderColor: DarkPalette.border,
        borderRadius: 12,
        paddingVertical: 12,
        paddingHorizontal: 16,
        color: DarkPalette.text,
        fontSize: 24,
        fontWeight: '700',
        textAlign: 'center',
        letterSpacing: 10,
    },
    error: {
        color: '#f87171',
        fontSize: 12,
        textAlign: 'center',
    },
    primaryBtn: {
        backgroundColor: DarkPalette.primary,
        borderRadius: 12,
        paddingVertical: 12,
        alignItems: 'center',
    },
    primaryBtnText: {
        color: '#022c22',
        fontWeight: '800',
        fontSize: 14,
    },
    secondaryBtn: {
        width: '100%',
        borderWidth: 1,
        borderColor: DarkPalette.primary,
        borderRadius: 12,
        paddingVertical: 11,
        alignItems: 'center',
    },
    secondaryBtnText: {
        color: DarkPalette.primary,
        fontWeight: '700',
        fontSize: 14,
    },
});
