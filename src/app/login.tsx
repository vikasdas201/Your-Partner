import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { cardElevation, LightPalette } from '../constants/enterpriseTheme';
import { API_BASE_URL } from '../lib/api';
import { getHomeRouteForRole, loginWithPassword } from '../lib/auth';
import { usePartnerStore } from '../store/usePartnerStore';

export default function LoginScreen() {
    const router = useRouter();
    const setProfile = usePartnerStore((state) => state.setProfile);
    const setAssignedRoutes = usePartnerStore((state) => state.setAssignedRoutes);

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [loading, setLoading] = useState(false);

    const handleLogin = async () => {
        const cleanEmail = email.trim().toLowerCase();
        if (!cleanEmail || !password) {
            Alert.alert('Missing Details', 'Please enter both email and password.');
            return;
        }

        setLoading(true);
        try {
            const { profile, routes } = await loginWithPassword(cleanEmail, password);
            setProfile(profile);
            setAssignedRoutes(routes);
            router.replace(getHomeRouteForRole(profile.role));
        } catch (err) {
            Alert.alert(
                'Sign In Failed',
                err instanceof Error ? err.message : 'Something went wrong.'
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <SafeAreaView style={styles.safeArea}>
            <StatusBar style="dark" />
            <KeyboardAvoidingView
                style={styles.container}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                <View style={styles.inner}>
                    <View style={styles.brandBlock}>
                        <View style={styles.logoBox}>
                            <Text style={styles.logoText}>YP</Text>
                        </View>
                        <Text style={styles.title}>Your Partner</Text>
                        <Text style={styles.subtitle}>
                            Wholesale order &amp; delivery platform
                        </Text>
                    </View>

                    <View style={styles.formCard}>
                        <View style={styles.field}>
                            <Text style={styles.label}>Work Email</Text>
                            <TextInput
                                style={styles.input}
                                placeholder="worker@yourpartner.in"
                                placeholderTextColor={LightPalette.textFaint}
                                autoCapitalize="none"
                                autoCorrect={false}
                                keyboardType="email-address"
                                returnKeyType="next"
                                value={email}
                                onChangeText={setEmail}
                            />
                        </View>

                        <View style={styles.field}>
                            <View style={styles.labelRow}>
                                <Text style={styles.label}>Password</Text>
                                <Pressable onPress={() => setShowPassword((v) => !v)}>
                                    <Text style={styles.toggleText}>
                                        {showPassword ? 'Hide' : 'Show'}
                                    </Text>
                                </Pressable>
                            </View>
                            <TextInput
                                style={styles.input}
                                placeholder="Enter password"
                                placeholderTextColor={LightPalette.textFaint}
                                secureTextEntry={!showPassword}
                                returnKeyType="done"
                                onSubmitEditing={handleLogin}
                                value={password}
                                onChangeText={setPassword}
                            />
                        </View>

                        <Pressable
                            style={[styles.button, loading && styles.buttonDisabled]}
                            onPress={handleLogin}
                            disabled={loading}
                        >
                            {loading ? (
                                <ActivityIndicator color="#ffffff" />
                            ) : (
                                <Text style={styles.buttonText}>Sign In</Text>
                            )}
                        </Pressable>
                    </View>

                    <View style={styles.footer}>
                        <View style={styles.statusRow}>
                            <View style={styles.statusDot} />
                            <Text style={styles.statusText}>Spring Boot API ready</Text>
                        </View>
                        <Text style={styles.serverHint}>{API_BASE_URL}</Text>
                    </View>
                </View>
            </KeyboardAvoidingView>
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: {
        flex: 1,
        backgroundColor: LightPalette.bg,
    },
    container: {
        flex: 1,
        justifyContent: 'center',
        paddingHorizontal: 24,
    },
    inner: {
        gap: 28,
    },
    brandBlock: {
        gap: 8,
    },
    logoBox: {
        width: 52,
        height: 52,
        borderRadius: 16,
        backgroundColor: LightPalette.ink,
        justifyContent: 'center',
        alignItems: 'center',
        marginBottom: 4,
    },
    logoText: {
        color: '#10b981',
        fontSize: 20,
        fontWeight: '800',
        letterSpacing: 0.5,
    },
    title: {
        fontSize: 28,
        fontWeight: '700',
        color: LightPalette.text,
        letterSpacing: -0.5,
    },
    subtitle: {
        fontSize: 14,
        color: LightPalette.textMuted,
    },
    formCard: {
        backgroundColor: LightPalette.surface,
        borderRadius: 18,
        padding: 20,
        borderWidth: 1,
        borderColor: LightPalette.border,
        gap: 16,
        ...cardElevation,
    },
    field: {
        gap: 6,
    },
    labelRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    label: {
        fontSize: 13,
        fontWeight: '600',
        color: LightPalette.textSecondary,
    },
    toggleText: {
        fontSize: 12,
        fontWeight: '600',
        color: LightPalette.primaryText,
    },
    input: {
        backgroundColor: LightPalette.bg,
        color: LightPalette.text,
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 13,
        borderWidth: 1,
        borderColor: LightPalette.border,
        fontSize: 15,
    },
    button: {
        backgroundColor: LightPalette.primary,
        borderRadius: 12,
        paddingVertical: 14,
        alignItems: 'center',
        marginTop: 4,
    },
    buttonDisabled: {
        opacity: 0.7,
    },
    buttonText: {
        color: '#ffffff',
        fontSize: 15,
        fontWeight: '700',
        letterSpacing: 0.2,
    },
    footer: {
        alignItems: 'center',
        gap: 4,
        paddingTop: 12,
        borderTopWidth: 1,
        borderTopColor: LightPalette.border,
    },
    statusRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    statusDot: {
        width: 8,
        height: 8,
        borderRadius: 999,
        backgroundColor: LightPalette.primary,
    },
    statusText: {
        fontSize: 12,
        fontWeight: '500',
        color: LightPalette.textSecondary,
    },
    serverHint: {
        fontSize: 11,
        color: LightPalette.textFaint,
    },
});
