import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { AppLockGate } from '../components/AppLockGate';
import { LightPalette } from '../constants/enterpriseTheme';
import { useAutoSync } from '../hooks/useAutoSync';
import { usePushNotifications } from '../hooks/usePushNotifications';
import {
    fetchSessionMe,
    hasStoredSession,
    isAuthFailure,
    signOutAndClear,
} from '../lib/auth';
import { fetchBusinessSettings } from '../lib/partnerApi';
import { usePartnerStore } from '../store/usePartnerStore';
import { useSettingsStore } from '../store/useSettingsStore';

export default function RootLayout() {
    const profile = usePartnerStore((state) => state.profile);
    const hasHydrated = usePartnerStore((state) => state.hasHydrated);
    const setHasHydrated = usePartnerStore((state) => state.setHasHydrated);
    const setProfile = usePartnerStore((state) => state.setProfile);
    const setAssignedRoutes = usePartnerStore((state) => state.setAssignedRoutes);
    const clearSession = usePartnerStore((state) => state.clearSession);
    const setBusinessSettings = useSettingsStore((state) => state.setBusinessSettings);

    const [isAuthReady, setIsAuthReady] = useState(false);

    useEffect(() => {
        if (usePartnerStore.persist.hasHydrated()) {
            setHasHydrated(true);
        }
        const unsubHydrate = usePartnerStore.persist.onFinishHydration(() => {
            setHasHydrated(true);
        });
        return unsubHydrate;
    }, [setHasHydrated]);

    useEffect(() => {
        if (!hasHydrated) return;

        let active = true;

        const verifySession = async () => {
            try {
                const hasTokens = await hasStoredSession();
                if (!active) return;

                if (!hasTokens) {
                    clearSession();
                    return;
                }

                try {
                    const result = await fetchSessionMe();
                    if (!active) return;
                    setProfile(result.profile);
                    setAssignedRoutes(result.routes);
                    fetchBusinessSettings()
                        .then((settings) => {
                            if (active) setBusinessSettings(settings);
                        })
                        .catch(() => {
                            // Keep cached settings offline
                        });
                } catch (err) {
                    if (!active) return;
                    if (isAuthFailure(err)) {
                        await signOutAndClear();
                    }
                    // Otherwise likely offline/server unreachable: keep cached profile for offline use
                }
            } finally {
                if (active) {
                    setIsAuthReady(true);
                }
            }
        };

        verifySession();

        return () => {
            active = false;
        };
    }, [hasHydrated, clearSession, setAssignedRoutes, setProfile, setBusinessSettings]);

    const isAuthenticated = Boolean(profile);
    const role = profile?.role ?? null;

    useAutoSync(hasHydrated && isAuthReady && isAuthenticated);
    usePushNotifications(hasHydrated && isAuthReady && isAuthenticated);

    if (!hasHydrated || !isAuthReady) {
        return (
            <View style={styles.loadingContainer}>
                <StatusBar style="dark" />
                <View style={styles.brandMark}>
                    <Text style={styles.brandMarkText}>YP</Text>
                </View>
                <ActivityIndicator size="small" color={LightPalette.primary} />
                <Text style={styles.loadingText}>Starting Your Partner...</Text>
            </View>
        );
    }

    return (
        <AppLockGate enabled={isAuthenticated}>
            <StatusBar style={role === 'admin' ? 'light' : 'dark'} />
            <Stack screenOptions={{ headerShown: false }}>
                <Stack.Screen name="index" />

                <Stack.Protected guard={!isAuthenticated} redirectTo="index">
                    <Stack.Screen name="login" />
                </Stack.Protected>

                <Stack.Protected guard={isAuthenticated} redirectTo="index">
                    <Stack.Screen name="profile" />
                </Stack.Protected>

                <Stack.Protected guard={isAuthenticated && role === 'admin'} redirectTo="index">
                    <Stack.Screen name="(admin)/dashboard" />
                    <Stack.Screen name="(admin)/inventory" />
                    <Stack.Screen name="(admin)/reports" />
                    <Stack.Screen name="(admin)/manage" />
                    <Stack.Screen name="(admin)/settings" />
                </Stack.Protected>

                <Stack.Protected guard={isAuthenticated && role === 'order_boy'} redirectTo="index">
                    <Stack.Screen name="(order)/routes" />
                    <Stack.Screen name="(order)/stores" />
                    <Stack.Screen name="(order)/store-ledger" />
                    <Stack.Screen name="(order)/billing" />
                    <Stack.Screen name="(order)/bills" />
                </Stack.Protected>

                <Stack.Protected
                    guard={isAuthenticated && role === 'delivery_boy'}
                    redirectTo="index"
                >
                    <Stack.Screen name="(delivery)/dispatch" />
                    <Stack.Screen name="(delivery)/stop" />
                    <Stack.Screen name="(delivery)/settlement" />
                </Stack.Protected>
            </Stack>
        </AppLockGate>
    );
}

const styles = StyleSheet.create({
    loadingContainer: {
        flex: 1,
        backgroundColor: LightPalette.bg,
        justifyContent: 'center',
        alignItems: 'center',
        gap: 14,
    },
    brandMark: {
        width: 52,
        height: 52,
        borderRadius: 16,
        backgroundColor: LightPalette.ink,
        justifyContent: 'center',
        alignItems: 'center',
    },
    brandMarkText: {
        color: '#10b981',
        fontSize: 20,
        fontWeight: '800',
        letterSpacing: 0.5,
    },
    loadingText: {
        color: LightPalette.textMuted,
        fontSize: 13,
        fontWeight: '500',
    },
});
