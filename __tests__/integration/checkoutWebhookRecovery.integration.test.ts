import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { Database } from '@/database.types';
import { validateLocalSupabaseApiUrl } from './supabaseIntegration';

const integrationUrl = process.env.SUPABASE_INTEGRATION_URL;
const integrationServiceKey = process.env.SUPABASE_INTEGRATION_SERVICE_KEY;
const isConfigured = Boolean(integrationUrl && integrationServiceKey);
const integrationDescribe = isConfigured ? describe : describe.skip;

integrationDescribe('Checkout webhook recovery integration', () => {
    let admin: SupabaseClient<Database>;
    const userId = randomUUID();
    const email = `webhook_recovery_${userId}@example.test`;
    const paymentIntentId = `pi_webhook_recovery_${randomUUID()}`;
    const eventId = `evt_webhook_recovery_${randomUUID()}`;
    let authUserCreated = false;

    const assertNoError = (error: { message: string } | null) => {
        if (error) throw new Error(error.message);
    };

    beforeAll(async () => {
        if (!integrationUrl || !integrationServiceKey)
            throw new Error('Supabase integration test configuration is incomplete.');

        const apiUrl = await validateLocalSupabaseApiUrl(integrationUrl);
        admin = createClient<Database>(apiUrl, integrationServiceKey, {
            auth: { autoRefreshToken: false, persistSession: false },
        });

        const { error: authError } = await admin.auth.admin.createUser({
            id: userId,
            email,
            password: randomUUID(),
            email_confirm: true,
        });
        assertNoError(authError);
        authUserCreated = true;

        const { error: userError } = await admin.from('users').insert({
            id: userId,
            first_name: 'Webhook',
            last_name: 'Recovery',
            date_of_birth: '2000-01-01',
            street_address: '1 Test Street',
            postcode: '00000',
            city: 'Test City',
            country: 'Test Country',
            phone_number: '0000000000',
            username: `webhook_${randomUUID().replaceAll('-', '').slice(0, 20)}`,
        });
        assertNoError(userError);
    });

    afterAll(async () => {
        if (!admin) return;

        const { error: ordersError } = await admin
            .from('orders')
            .delete()
            .eq('stripe_payment_intent_id', paymentIntentId);
        assertNoError(ordersError);

        const { error: eventsError } = await admin
            .from('webhook_events')
            .delete()
            .eq('event_id', eventId);
        assertNoError(eventsError);

        if (authUserCreated) {
            const { error: profileError } = await admin.from('users').delete().eq('id', userId);
            assertNoError(profileError);
            const { error: authError } = await admin.auth.admin.deleteUser(userId);
            assertNoError(authError);
        }
    });

    it('retries an order_not_found event with the same event ID after its order appears', async () => {
        const firstAttempt = await admin.rpc('handle_stripe_webhook_transaction', {
            p_event_id: eventId,
            p_event_type: 'payment_intent.succeeded',
            p_payment_intent_id: paymentIntentId,
        });
        assertNoError(firstAttempt.error);
        expect(firstAttempt.data).toEqual({ success: false, error: 'ORDER_NOT_FOUND' });

        const { data: unmatchedEvent, error: unmatchedEventError } = await admin
            .from('webhook_events')
            .select('status')
            .eq('event_id', eventId)
            .single();
        assertNoError(unmatchedEventError);
        expect(unmatchedEvent?.status).toBe('order_not_found');

        const { error: orderError } = await admin.from('orders').insert({
            user_id: userId,
            total_amount: 10,
            payment_method: 'card',
            stripe_payment_intent_id: paymentIntentId,
        });
        assertNoError(orderError);

        const retry = await admin.rpc('handle_stripe_webhook_transaction', {
            p_event_id: eventId,
            p_event_type: 'payment_intent.succeeded',
            p_payment_intent_id: paymentIntentId,
        });
        assertNoError(retry.error);
        expect(retry.data).toEqual({ success: true });

        const { data: order, error: orderReadError } = await admin
            .from('orders')
            .select('status')
            .eq('stripe_payment_intent_id', paymentIntentId)
            .single();
        assertNoError(orderReadError);
        expect(order?.status).toBe('paid');

        const { data: replayedEvent, error: replayedEventError } = await admin
            .from('webhook_events')
            .select('status')
            .eq('event_id', eventId)
            .single();
        assertNoError(replayedEventError);
        expect(replayedEvent?.status).toBe('completed');
    });
});
