'use client';

import { useActionState, useEffect } from 'react';
import { sysLog } from '../SystemLog/useSystemLogic';
import { fullResetAction, systemCommandAction } from '../../actions/DevToolsActions';
import * as service from '../../actions/DevToolsService';

interface SeedControlProps {
    type:
        | 'reset'
        | 'add_sales'
        | 'seed_discounts'
        | 'stock_purge'
        | 'review_bomb'
        | 'add_carts'
        | 'add_wishlists'
        | 'add_books';
    description?: string;
}

const initialState: service.CommandResponse = { message: '', success: false };

export function SeedControl({ type, description }: SeedControlProps) {
    const actionToRun = type === 'reset' ? fullResetAction : systemCommandAction;
    const [state, formAction, isPending] = useActionState(actionToRun, initialState);

    useEffect(() => {
        const telemetryUnit = document.getElementById('telemetry-unit');

        if (isPending) {
            sysLog(`Initiating ${type.toUpperCase()} sequence...`, 'info');
            if (type === 'reset' && telemetryUnit) {
                telemetryUnit.classList.add('animate-system-shake');
                sysLog('ALERT: Magnetic interference detected during wipe.', 'warning');
            }
        } else {
            telemetryUnit?.classList.remove('animate-system-shake');
        }
    }, [isPending, type]);

    useEffect(() => {
        if (state?.message && state.message !== '') {
            sysLog(state.message, state.success ? 'success' : 'error');
        }
    }, [state]);

    const handleAction = (formData: FormData) => {
        const warnings: Record<string, string> = {
            reset: 'CRITICAL: Atomic Reset?',
            add_sales: 'Inject 50 Sales?',
            seed_discounts: 'Generate 5 Discounts?',
            stock_purge: 'Kill 50% of Stock?',
            review_bomb: 'Inject 50 Reviews?',
            add_carts: 'Inject 15 Carts?',
            add_wishlists: 'Inject 10 Wishlists?',
            add_books: 'Inject 50 Books?',
        };

        if (window.confirm(warnings[type] || 'Execute command?')) {
            sysLog(`User authorized ${type.toUpperCase()}.`, 'system');
            if (type !== 'reset') formData.append('command', type);
            formAction(formData);
        } else {
            sysLog('Action aborted.', 'warning');
        }
    };

    const styles =
        type === 'reset' || type === 'stock_purge'
            ? 'bg-yellow text-gunmetal border-yellow hover:bg-gunmetal hover:text-yellow shadow-[4px_4px_0px_0px_rgba(247,203,21,0.2)]'
            : 'bg-gunmetal text-white border-gunmetal hover:bg-white hover:text-gunmetal shadow-[4px_4px_0px_0px_rgba(32,39,47,0.1)]';

    return (
        <form action={handleAction}>
            <button
                type="submit"
                disabled={isPending}
                aria-label={
                    type === 'reset'
                        ? 'Initiate full database reset'
                        : `Initiate ${type.replaceAll('_', ' ')}`
                }
                aria-describedby={description ? `seed-control-description-${type}` : undefined}
                className={`${styles} w-full cursor-pointer border-2 py-3 text-[11px] font-black tracking-[0.2em] uppercase transition-all active:translate-x-0.5 active:translate-y-0.5 disabled:opacity-30`}
            >
                {isPending ? 'Executing...' : `Initiate ${type.replace('_', ' ')}`}
            </button>
            <p
                role="status"
                aria-live="polite"
                aria-atomic="true"
                className={
                    state?.message
                        ? 'mt-3 font-mono text-[10px] font-bold text-slate-600'
                        : 'sr-only'
                }
            >
                {state?.message || ''}
            </p>
        </form>
    );
}
