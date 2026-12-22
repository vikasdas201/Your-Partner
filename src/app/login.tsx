import { useRouter } from 'expo-router';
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
import { supabase } from '../lib/supabase';
import { usePartnerStore } from '../store/usePartnerStore';
import type { Profile } from '../types/partner';

export default function LoginScreen() {
    const router = useRouter();
    const setProfile = usePartnerStore((state) => state.setProfile);

    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [loading, setLoading] = useState(false);

    const handleLogin = async () => {
        const cleanEmail = email.trim().toLowerCase();
        if (!cleanEmail || !password) {
            Alert.alert('Missing Details', 'Please enter both email and password.');
            return;
        }

        setLoading(true);
        try {
            // 1. Sign in with Supabase Auth
            const { data: authData, error: authError } =
                await supabase.auth.signInWithPassword({
                    email: cleanEmail,
                    password,
                });

            if (authError || !authData.user) {
                throw authError ?? new Error('Unable to sign in.');
            }

            // 2. Fetch user's role from public.profiles
            const { data: profileData, error: profileError } = await supabase
                .from('profiles')
                .select('id, full_name, phone, role, is_active')
                .eq('id', authData.user.id)
                .single();

            if (profileError) {
                throw new Error(`Profile error: ${profileError.message}`);
            }
            if (!profileData) {
                throw new Error(`No profile row for user ID: ${authData.user.id}`);
            }
            const profile = profileData as Profile;

            if (!profile.is_active) {
                await supabase.auth.signOut();
                throw new Error('Your account is disabled. Contact the admin.');
            }

            // 3. Save profile in Zustand (persisted in AsyncStorage)
            setProfile(profile);

            // 4. Route based on role
            if (profile.role === 'admin') {
                router.replace('/(admin)/dashboard');
            } else if (profile.role === 'order_boy') {
                router.replace('/(order)/routes');
            } else {
                router.replace('/(delivery)/dispatch');
            }
        } catch (err) {
            Alert.alert(
                'Login Failed',
                err instanceof Error ? err.message : 'Something went wrong.'
            );
        } finally {
            setLoading(false);
        }
    };

    return (
        <KeyboardAvoidingView
            style={styles.container}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
            <View style={styles.card}>
                <Text style={styles.title}>Your Partner</Text>
                <Text style={styles.subtitle}>Warehouse & Delivery Portal</Text>

                <Text style={styles.label}>Email</Text>
                <TextInput
                    style={styles.input}
                    placeholder="worker@yourpartner.com"
                    placeholderTextColor="#94a3b8"
                    autoCapitalize="none"
                    keyboardType="email-address"
                    value={email}
                    onChangeText={setEmail}
                />

                <Text style={styles.label}>Password</Text>
                <TextInput
                    style={styles.input}
                    placeholder="Enter password"
                    placeholderTextColor="#94a3b8"
                    secureTextEntry
                    value={password}
                    onChangeText={setPassword}
                />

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
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#0f172a',
        justifyContent: 'center',
        padding: 20,
    },
    card: {
        backgroundColor: '#1e293b',
        borderRadius: 16,
        padding: 24,
        borderWidth: 1,
        borderColor: '#334155',
    },
    title: {
        fontSize: 28,
        fontWeight: '700',
        color: '#f8fafc',
        textAlign: 'center',
    },
    subtitle: {
        fontSize: 14,
        color: '#94a3b8',
        textAlign: 'center',
        marginTop: 4,
        marginBottom: 24,
    },
    label: {
        fontSize: 13,
        fontWeight: '600',
        color: '#cbd5e1',
        marginBottom: 6,
    },
    input: {
        backgroundColor: '#0f172a',
        color: '#f8fafc',
        borderRadius: 10,
        paddingHorizontal: 14,
        paddingVertical: 12,
        borderWidth: 1,
        borderColor: '#334155',
        marginBottom: 16,
        fontSize: 15,
    },
    button: {
        backgroundColor: '#22c55e',
        borderRadius: 10,
        paddingVertical: 14,
        alignItems: 'center',
        marginTop: 8,
    },
    buttonDisabled: {
        opacity: 0.7,
    },
    buttonText: {
        color: '#0f172a',
        fontSize: 16,
        fontWeight: '700',
    },
});