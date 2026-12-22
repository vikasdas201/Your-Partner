import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Profile, Route } from '../types/partner';

const TOKENS_KEY = 'your-partner-tokens';
const REQUEST_TIMEOUT_MS = 15000;

export const API_BASE_URL = (
    process.env.EXPO_PUBLIC_API_BASE_URL || 'http://localhost:8080'
).replace(/\/+$/, '');

export interface StoredTokens {
    accessToken: string;
    refreshToken: string;
}

export interface AuthResponsePayload {
    access_token: string;
    refresh_token: string;
    expires_in: number;
    profile: Profile;
    routes: Route[];
}

export class ApiError extends Error {
    status: number;

    constructor(status: number, message: string) {
        super(message);
        this.name = 'ApiError';
        this.status = status;
    }
}

let cachedTokens: StoredTokens | null | undefined;
let refreshPromise: Promise<StoredTokens | null> | null = null;

export async function loadTokens(): Promise<StoredTokens | null> {
    if (cachedTokens !== undefined) {
        return cachedTokens;
    }
    const raw = await AsyncStorage.getItem(TOKENS_KEY);
    if (!raw) {
        cachedTokens = null;
        return null;
    }
    try {
        const parsed = JSON.parse(raw) as Partial<StoredTokens>;
        if (parsed.accessToken && parsed.refreshToken) {
            cachedTokens = {
                accessToken: parsed.accessToken,
                refreshToken: parsed.refreshToken,
            };
            return cachedTokens;
        }
    } catch {
        // Corrupted token entry; clear it below
    }
    cachedTokens = null;
    await AsyncStorage.removeItem(TOKENS_KEY);
    return null;
}

export async function saveTokens(tokens: StoredTokens): Promise<void> {
    cachedTokens = tokens;
    await AsyncStorage.setItem(TOKENS_KEY, JSON.stringify(tokens));
}

export async function clearTokens(): Promise<void> {
    cachedTokens = null;
    await AsyncStorage.removeItem(TOKENS_KEY);
}

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
        return await fetch(url, { ...init, signal: controller.signal });
    } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') {
            throw new Error(`Request timed out (${API_BASE_URL})`);
        }
        throw new Error(`Cannot reach server (${API_BASE_URL}). Check Wi-Fi and backend status.`);
    } finally {
        clearTimeout(timer);
    }
}

async function parseErrorMessage(response: Response): Promise<string> {
    try {
        const data = (await response.json()) as { error?: string; message?: string };
        return data.error || data.message || `Request failed (${response.status})`;
    } catch {
        return `Request failed (${response.status})`;
    }
}

async function refreshAccessToken(): Promise<StoredTokens | null> {
    if (refreshPromise) return refreshPromise;

    refreshPromise = (async () => {
        const current = await loadTokens();
        if (!current?.refreshToken) return null;

        const response = await fetchWithTimeout(`${API_BASE_URL}/api/auth/refresh`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ refresh_token: current.refreshToken }),
        });

        if (response.status === 401 || response.status === 403) {
            await clearTokens();
            return null;
        }

        if (!response.ok) {
            throw new ApiError(response.status, await parseErrorMessage(response));
        }

        const data = (await response.json()) as AuthResponsePayload;
        const nextTokens: StoredTokens = {
            accessToken: data.access_token,
            refreshToken: data.refresh_token,
        };
        await saveTokens(nextTokens);
        return nextTokens;
    })().finally(() => {
        refreshPromise = null;
    });

    return refreshPromise;
}

interface RequestOptions {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    auth?: boolean;
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const { method = 'GET', body, auth = true } = options;

    const buildHeaders = (token?: string): Record<string, string> => {
        const headers: Record<string, string> = {};
        if (body !== undefined) {
            headers['Content-Type'] = 'application/json';
        }
        if (token) {
            headers.Authorization = `Bearer ${token}`;
        }
        return headers;
    };

    const tokens = auth ? await loadTokens() : null;
    if (auth && !tokens?.accessToken) {
        throw new ApiError(401, 'Authentication required');
    }

    const url = `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
    const serializedBody = body !== undefined ? JSON.stringify(body) : undefined;

    let response = await fetchWithTimeout(url, {
        method,
        headers: buildHeaders(tokens?.accessToken),
        body: serializedBody,
    });

    if (auth && response.status === 401) {
        const refreshed = await refreshAccessToken();
        if (!refreshed) {
            throw new ApiError(401, 'Session expired. Please sign in again.');
        }
        response = await fetchWithTimeout(url, {
            method,
            headers: buildHeaders(refreshed.accessToken),
            body: serializedBody,
        });
    }

    if (!response.ok) {
        throw new ApiError(response.status, await parseErrorMessage(response));
    }

    if (response.status === 204) {
        return undefined as T;
    }

    return (await response.json()) as T;
}
