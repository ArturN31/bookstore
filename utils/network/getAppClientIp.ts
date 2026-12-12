import { headers } from 'next/headers';
import { isIP } from 'node:net';

function normalizeIp(value: string | null): string | null {
    const candidate = value?.trim();
    if (candidate && isIP(candidate)) return candidate.toLowerCase();
    return null;
}

export function getTrustedClientIpFromHeaders(headerList: Headers): string | null {
    return normalizeIp(headerList.get('x-real-ip'));
}

export async function getAppClientIp(): Promise<string> {
    const headerList = await headers();

    const platformIp = getTrustedClientIpFromHeaders(headerList);
    if (platformIp) return platformIp;

    if (process.env.NODE_ENV === 'production')
        throw new Error(
            'No trusted client IP header was provided. Configure Vercel to provide x-real-ip.',
        );

    return 'unknown';
}
