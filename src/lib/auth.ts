import { usePartnerStore } from '../store/usePartnerStore';
import type { Profile, Route } from '../types/partner';
import {
    ApiError,
    type AuthResponsePayload,
    apiRequest,
    clearTokens,
    loadTokens,
    saveTokens,
} from './api';

export interface MePayload {
    profile: Profile;
    routes: Route[];
}

export async function loginWithPassword(
    email: string,
    password: string
): Promise<{ profile: Profile; routes: Route[] }> {
    const data = await apiRequest<AuthResponsePayload>('/api/auth/login', {
        method: 'POST',
        body: { email, password },
        auth: false,
    });

    await saveTokens({
        accessToken: data.access_token,
        refreshToken: data.refresh_token,
    });

    return {
        profile: data.profile,
        routes: data.routes ?? [],
    };
}

export async function fetchSessionMe(): Promise<MePayload> {
    const data = await apiRequest<MePayload>('/api/auth/me');
    return {
        profile: data.profile,
        routes: data.routes ?? [],
    };
}

export async function hasStoredSession(): Promise<boolean> {
    const tokens = await loadTokens();
    return Boolean(tokens?.accessToken && tokens?.refreshToken);
}

export function isAuthFailure(err: unknown): boolean {
    return (
        err instanceof ApiError &&
        (err.status === 401 || err.status === 403 || err.status === 404)
    );
}

export function getHomeRouteForRole(role: Profile['role']) {
    if (role === 'admin') return '/(admin)/dashboard' as const;
    if (role === 'order_boy') return '/(order)/routes' as const;
    return '/(delivery)/dispatch' as const;
}

export async function signOutAndClear(): Promise<void> {
    await clearTokens();
    usePartnerStore.getState().clearSession();
}
