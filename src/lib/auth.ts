import { usePartnerStore } from '../store/usePartnerStore';
import type { Profile, Route } from '../types/partner';
import { supabase } from './supabase';

export class AuthAccountError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'AuthAccountError';
    }
}

export async function fetchProfileAndRoutes(
    userId: string
): Promise<{ profile: Profile; routes: Route[] }> {
    const { data: profileData, error: profileError } = await supabase
        .from('profiles')
        .select('id, full_name, phone, role, is_active')
        .eq('id', userId)
        .single();

    if (profileError) {
        if (profileError.code === 'PGRST116') {
            throw new AuthAccountError(`No profile row found for user ID: ${userId}`);
        }
        throw new Error(`Profile error: ${profileError.message}`);
    }

    if (!profileData) {
        throw new AuthAccountError(`No profile row found for user ID: ${userId}`);
    }

    const profile = profileData as Profile;

    if (!profile.is_active) {
        throw new AuthAccountError('Your account is disabled. Contact the admin.');
    }

    let routesQuery = supabase
        .from('routes')
        .select('id, route_code, name, assigned_order_boy, assigned_delivery_boy')
        .order('route_code', { ascending: true });

    if (profile.role === 'order_boy') {
        routesQuery = routesQuery.eq('assigned_order_boy', profile.id);
    } else if (profile.role === 'delivery_boy') {
        routesQuery = routesQuery.eq('assigned_delivery_boy', profile.id);
    }

    const { data: routesData, error: routesError } = await routesQuery;

    if (routesError) {
        throw new Error(`Route load error: ${routesError.message}`);
    }

    return {
        profile,
        routes: (routesData ?? []) as Route[],
    };
}

export function getHomeRouteForRole(role: Profile['role']) {
    if (role === 'admin') return '/(admin)/dashboard' as const;
    if (role === 'order_boy') return '/(order)/routes' as const;
    return '/(delivery)/dispatch' as const;
}

export async function signOutAndClear(): Promise<void> {
    try {
        await supabase.auth.signOut();
    } finally {
        usePartnerStore.getState().clearSession();
    }
}
