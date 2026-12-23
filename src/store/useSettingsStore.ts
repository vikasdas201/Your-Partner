import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { BusinessSettings } from '../types/partner';

export type AppLanguage = 'en' | 'kn' | 'hi';

interface SettingsState {
    language: AppLanguage;
    biometricEnabled: boolean;
    pinCode: string | null;
    businessSettings: BusinessSettings | null;
    setLanguage: (language: AppLanguage) => void;
    setBiometricEnabled: (enabled: boolean) => void;
    setPinCode: (pin: string | null) => void;
    setBusinessSettings: (settings: BusinessSettings | null) => void;
}

export const DEFAULT_BUSINESS_SETTINGS: BusinessSettings = {
    company_name: 'YOUR PARTNER',
    tagline: 'B2B Wholesale Order & Tax Invoice',
    gstin: null,
    phone: null,
    email: null,
    address: null,
    state_name: null,
    state_code: null,
    upi_id: null,
    upi_payee_name: null,
    bank_details: null,
    invoice_footer: 'Thank you for your business.',
};

export const useSettingsStore = create<SettingsState>()(
    persist(
        (set) => ({
            language: 'en',
            biometricEnabled: false,
            pinCode: null,
            businessSettings: null,
            setLanguage: (language) => set({ language }),
            setBiometricEnabled: (biometricEnabled) => set({ biometricEnabled }),
            setPinCode: (pinCode) => set({ pinCode }),
            setBusinessSettings: (businessSettings) => set({ businessSettings }),
        }),
        {
            name: 'your-partner-settings',
            storage: createJSONStorage(() => AsyncStorage),
        }
    )
);
