import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications/build/NotificationChannelManager.types';
import { useEffect } from 'react';
import { Platform } from 'react-native';
import { apiRequest } from '../lib/api';

Notifications.setNotificationHandler({
    handleNotification: async () => ({
        shouldPlaySound: true,
        shouldSetBadge: true,
        shouldShowBanner: true,
        shouldShowList: true,
    }),
});

export function usePushNotifications(enabled: boolean) {
    useEffect(() => {
        if (!enabled || Platform.OS === 'web') return;

        let active = true;

        const register = async () => {
            try {
                // Skip remote push token registration in Expo Go on Android (unsupported in newer SDKs)
                if (Constants.appOwnership === 'expo' && Platform.OS === 'android') {
                    return;
                }
                if (!Device.isDevice) {
                    return;
                }

                if (Platform.OS === 'android') {
                    await Notifications.setNotificationChannelAsync('default', {
                        name: 'default',
                        importance: AndroidImportance.DEFAULT,
                    });
                }

                const existing = await Notifications.getPermissionsAsync();
                let finalStatus = existing.status;
                if (existing.status !== 'granted') {
                    const requested = await Notifications.requestPermissionsAsync();
                    finalStatus = requested.status;
                }
                if (finalStatus !== 'granted' || !active) return;

                const projectId =
                    Constants.expoConfig?.extra?.eas?.projectId ??
                    Constants.easConfig?.projectId;
                const tokenResp = await Notifications.getExpoPushTokenAsync(
                    projectId ? { projectId } : undefined
                );
                if (!active || !tokenResp.data) return;

                await apiRequest('/api/auth/push-token', {
                    method: 'POST',
                    body: {
                        expo_push_token: tokenResp.data,
                        platform: Platform.OS,
                    },
                });
            } catch {
                // Gracefully ignore when push credentials / dev build aren't configured
            }
        };

        register();
        return () => {
            active = false;
        };
    }, [enabled]);
}
