import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import { AuthAccountError, fetchProfileAndRoutes, signOutAndClear } from '../lib/auth';
import { supabase } from '../lib/supabase';
import { usePartnerStore } from '../store/usePartnerStore';

export default function RootLayout() {
    const profile = usePartnerStore((state) => state.profile);
    const hasHydrated = usePartnerStore((state) => state.hasHydrated);
    const setHasHydrated = usePartnerStore((state) => state.setHasHydrated);
    const setProfile = usePartnerStore((state) => state.setProfile);
    const setAssignedRoutes = usePartnerStore((state) => state.setAssignedRoutes);
    const clearSession = usePartnerStore((state) => state.clearSession);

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
                const { data, error } = await supabase.auth.getSession();
                if (!active) return;

                if (error || !data.session?.user) {
                    clearSession();
                    return;
                }

                const userId = data.session.user.id;
                try {
                    const result = await fetchProfileAndRoutes(userId);
                    if (!active) return;
                    setProfile(result.profile);
                    setAssignedRoutes(result.routes);
                } catch (err) {
                    if (!active) return;
                    if (err instanceof AuthAccountError) {
                        await signOutAndClear();
                    } else {
                        // Likely offline: keep cached profile only if it matches the active session user
                        const cached = usePartnerStore.getState().profile;
                        if (!cached || cached.id !== userId) {
                            clearSession();
                        }
                    }
                }
            } finally {
                if (active) {
                    setIsAuthReady(true);
                }
            }
        };

        verifySession();

        const {
            data: { subscription },
        } = supabase.auth.onAuthStateChange((event, session) => {
            if (event === 'SIGNED_OUT' || !session) {
                clearSession();
            } else if (event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
                fetchProfileAndRoutes(session.user.id)
                    .then((result) => {
                        setProfile(result.profile);
                        setAssignedRoutes(result.routes);
                    })
                    .catch(async (err) => {
                        if (err instanceof AuthAccountError) {
                            await signOutAndClear();
                        }
                    });
            }
        });

        return () => {
            active = false;
            subscription.unsubscribe();
        };
    }, [hasHydrated, clearSession, setAssignedRoutes, setProfile]);

    if (!hasHydrated || !isAuthReady) {
        return (
            <View style={styles.loadingContainer}>
                <StatusBar style="light" />
                <ActivityIndicator size="large" color="#22c55e" />
                <Text style={styles.loadingText}>Starting Your Partner...</Text>
            </View>
        );
    }

    const isAuthenticated = Boolean(profile);
    const role = profile?.role ?? null;

    return (
        <>
            <StatusBar style="light" />
            <Stack screenOptions={{ headerShown: false }}>
                <Stack.Screen name="index" />

                <Stack.Protected guard={!isAuthenticated} redirectTo="index">
                    <Stack.Screen name="login" />
                </Stack.Protected>

                <Stack.Protected guard={isAuthenticated && role === 'admin'} redirectTo="index">
                    <Stack.Screen name="(admin)/dashboard" />
                </Stack.Protected>

                <Stack.Protected guard={isAuthenticated && role === 'order_boy'} redirectTo="index">
                    <Stack.Screen name="(order)/routes" />
                </Stack.Protected>

                <Stack.Protected
                    guard={isAuthenticated && role === 'delivery_boy'}
                    redirectTo="index"
                >
                    <Stack.Screen name="(delivery)/dispatch" />
                </Stack.Protected>
            </Stack>
        </>
    );
}

const styles = StyleSheet.create({
    loadingContainer: {
        flex: 1,
        backgroundColor: '#0f172a',
        justifyContent: 'center',
        alignItems: 'center',
        gap: 12,
    },
    loadingText: {
        color: '#94a3b8',
        fontSize: 14,
        fontWeight: '500',
    },
});
