import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    KeyboardAvoidingView,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { DarkPalette } from '../../constants/enterpriseTheme';
import { saveBusinessSettings } from '../../lib/adminApi';
import { fetchBusinessSettings } from '../../lib/partnerApi';
import { DEFAULT_BUSINESS_SETTINGS, useSettingsStore } from '../../store/useSettingsStore';
import type { BusinessSettings } from '../../types/partner';

export default function AdminBusinessSettingsScreen() {
    const router = useRouter();
    const setCached = useSettingsStore((s) => s.setBusinessSettings);
    const [form, setForm] = useState<BusinessSettings>(DEFAULT_BUSINESS_SETTINGS);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        let active = true;
        fetchBusinessSettings()
            .then((data) => {
                if (!active) return;
                setForm(data);
                setCached(data);
            })
            .catch(() => {
                const cached = useSettingsStore.getState().businessSettings;
                if (active && cached) setForm(cached);
            })
            .finally(() => {
                if (active) setLoading(false);
            });
        return () => {
            active = false;
        };
    }, [setCached]);

    const setField = (key: keyof BusinessSettings, value: string) =>
        setForm((prev) => ({ ...prev, [key]: value }));

    const handleSave = async () => {
        if (!form.company_name.trim()) {
            Alert.alert('Required', 'Company name is required.');
            return;
        }
        setSaving(true);
        try {
            const saved = await saveBusinessSettings({
                ...form,
                company_name: form.company_name.trim(),
            });
            setForm(saved);
            setCached(saved);
            Alert.alert('Saved', 'Business profile & invoice settings updated.');
        } catch (err) {
            Alert.alert('Save Failed', err instanceof Error ? err.message : 'Try again.');
        } finally {
            setSaving(false);
        }
    };

    return (
        <SafeAreaView style={styles.safeArea} edges={['top']}>
            <StatusBar style="light" />
            <View style={styles.topBar}>
                <Pressable onPress={() => router.back()}>
                    <Text style={styles.backText}>← Back</Text>
                </Pressable>
                <Text style={styles.title}>Business &amp; Invoice Settings</Text>
            </View>

            {loading ? (
                <ActivityIndicator size="large" color={DarkPalette.primary} style={{ marginTop: 60 }} />
            ) : (
                <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
                    <ScrollView contentContainerStyle={styles.content}>
                        <Text style={styles.hint}>
                            These details appear on every GST PDF invoice, WhatsApp reminder, and dynamic UPI QR code.
                        </Text>

                        {[
                            { key: 'company_name', label: 'Company Name *', placeholder: 'e.g. Sri Lakshmi Traders' },
                            { key: 'tagline', label: 'Invoice Tagline', placeholder: 'B2B Wholesale Order & Tax Invoice' },
                            { key: 'gstin', label: 'Seller GSTIN', placeholder: '29ABCDE1234F1Z5' },
                            { key: 'phone', label: 'Phone', placeholder: '+91 98765 43210' },
                            { key: 'email', label: 'Email', placeholder: 'billing@company.com' },
                            { key: 'address', label: 'Registered Address', placeholder: 'Street, City, PIN' },
                            { key: 'state_name', label: 'State Name', placeholder: 'Karnataka' },
                            { key: 'state_code', label: 'State Code', placeholder: '29' },
                            { key: 'upi_id', label: 'UPI ID (for QR collection)', placeholder: 'merchant@upi' },
                            { key: 'upi_payee_name', label: 'UPI Payee Name', placeholder: 'Sri Lakshmi Traders' },
                            { key: 'bank_details', label: 'Bank Details (optional)', placeholder: 'Bank, A/C, IFSC' },
                            { key: 'invoice_footer', label: 'Invoice Footer Note', placeholder: 'Thank you for your business.' },
                        ].map((field) => (
                            <View key={field.key} style={styles.field}>
                                <Text style={styles.label}>{field.label}</Text>
                                <TextInput
                                    style={styles.input}
                                    value={form[field.key as keyof BusinessSettings] ?? ''}
                                    onChangeText={(val) => setField(field.key as keyof BusinessSettings, val)}
                                    placeholder={field.placeholder}
                                    placeholderTextColor="#64748b"
                                />
                            </View>
                        ))}

                        <Pressable style={styles.saveBtn} onPress={handleSave} disabled={saving}>
                            <Text style={styles.saveBtnText}>
                                {saving ? 'Saving...' : 'Save Business Settings'}
                            </Text>
                        </Pressable>
                    </ScrollView>
                </KeyboardAvoidingView>
            )}
        </SafeAreaView>
    );
}

const styles = StyleSheet.create({
    safeArea: { flex: 1, backgroundColor: DarkPalette.bg },
    topBar: {
        paddingHorizontal: 18,
        paddingVertical: 14,
        borderBottomWidth: 1,
        borderBottomColor: DarkPalette.border,
        gap: 4,
    },
    backText: { color: DarkPalette.primary, fontWeight: '700', fontSize: 13 },
    title: { color: DarkPalette.text, fontSize: 20, fontWeight: '800' },
    content: { padding: 18, gap: 14, paddingBottom: 48 },
    hint: { color: DarkPalette.textMuted, fontSize: 13, lineHeight: 19 },
    field: { gap: 6 },
    label: { color: '#cbd5e1', fontSize: 12, fontWeight: '700' },
    input: {
        backgroundColor: DarkPalette.surface,
        borderWidth: 1,
        borderColor: DarkPalette.border,
        borderRadius: 12,
        paddingHorizontal: 14,
        paddingVertical: 11,
        color: DarkPalette.text,
        fontSize: 14,
    },
    saveBtn: {
        backgroundColor: DarkPalette.primary,
        borderRadius: 14,
        paddingVertical: 14,
        alignItems: 'center',
        marginTop: 8,
    },
    saveBtnText: { color: '#022c22', fontWeight: '800', fontSize: 15 },
});
