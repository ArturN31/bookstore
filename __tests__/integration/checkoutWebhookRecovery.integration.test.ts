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
    const bookId = randomUUID();
    const paymentIntentIds = [
        `pi_webhook_recovery_${randomUUID()}`,
        `pi_webhook_recovery_${randomUUID()}`,
        `pi_webhook_recovery_${randomUUID()}`,
        `pi_webhook_recovery_${randomUUID()}`,
    ];
    const eventIds = [
        `evt_webhook_recovery_${randomUUID()}`,
        `evt_webhook_recovery_${randomUUID()}`,
        `evt_webhook_recovery_${randomUUID()}`,
        `evt_webhook_recovery_${randomUUID()}`,
        `evt_webhook_recovery_${randomUUID()}`,
        `evt_webhook_recovery_${randomUUID()}`,
        `evt_webhook_recovery_${randomUUID()}`,
    ];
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

        const { error: bookError } = await admin.from('books').insert({
            id: bookId,
            title: `Webhook Recovery Test ${bookId}`,
            author: 'Test Author',
            genre: 'Test',
            publisher: 'Test Publisher',
            publication_date: '2020-01-01',
            price: '10.00',
            description: 'Webhook recovery integration fixture',
            format: 'Paperback',
            page_count: 100,
            image_url: '',
            stock_quantity: 10,
            is_active: true,
        });
        assertNoError(bookError);
    });

    afterAll(async () => {
        if (!admin) return;

        const { error: ordersError } = await admin
            .from('orders')
            .delete()
            .in('stripe_payment_intent_id', paymentIntentIds);
        assertNoError(ordersError);

        const { error: eventsError } = await admin
            .from('webhook_events')
            .delete()
            .in('event_id', eventIds);
        assertNoError(eventsError);

        const { error: bookError } = await admin.from('books').delete().eq('id', bookId);
        assertNoError(bookError);

        if (authUserCreated) {
            const { error: profileError } = await admin.from('users').delete().eq('id', userId);
            assertNoError(profileError);
            const { error: authError } = await admin.auth.admin.deleteUser(userId);
            assertNoError(authError);
        }
    });

    it('retries an order_not_found event with the same event ID after its order appears', async () => {
        const paymentIntentId = paymentIntentIds[0];
        const eventId = eventIds[0];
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

    it('keeps the order and inventory reserved when a failed payment attempt later succeeds', async () => {
        const paymentIntentId = paymentIntentIds[1];
        const eventId = eventIds[1];
        const { data: initialBook, error: initialBookError } = await admin
            .from('books')
            .select('stock_quantity, sales_count')
            .eq('id', bookId)
            .single();
        assertNoError(initialBookError);
        if (!initialBook) throw new Error('Webhook recovery book fixture was not found.');

        const { data: createdOrder, error: createOrderError } = await admin.rpc(
            'process_order_transaction',
            {
                p_payload: {
                    user_id: userId,
                    subtotal: 20,
                    discount_amount: 0,
                    shipping_cost: 0,
                    tax_amount: 0,
                    total_amount: 20,
                    shipping_method_id: 'test',
                    shipping_method_name: 'Test',
                    payment_method: 'card',
                    payment_intent_id: paymentIntentId,
                    shipping_address: null,
                    items: [{ book_id: bookId, quantity: 2, price: 10 }],
                },
            },
        );
        assertNoError(createOrderError);
        if (
            !createdOrder ||
            typeof createdOrder !== 'object' ||
            Array.isArray(createdOrder) ||
            typeof createdOrder.order_id !== 'string'
        )
            throw new Error('Checkout RPC did not return an order ID.');

        const { data: reservedBook, error: reservedBookError } = await admin
            .from('books')
            .select('stock_quantity, sales_count')
            .eq('id', bookId)
            .single();
        assertNoError(reservedBookError);
        expect(reservedBook).toMatchObject({
            stock_quantity: initialBook.stock_quantity - 2,
            sales_count: (initialBook.sales_count ?? 0) + 2,
        });

        const failPayment = () =>
            admin.rpc('handle_stripe_webhook_transaction', {
                p_event_id: eventId,
                p_event_type: 'payment_intent.payment_failed',
                p_payment_intent_id: paymentIntentId,
            });
        const firstFailure = await failPayment();
        assertNoError(firstFailure.error);
        expect(firstFailure.data).toEqual({ success: true, retryable: true });

        const duplicateFailure = await failPayment();
        assertNoError(duplicateFailure.error);
        expect(duplicateFailure.data).toEqual({ success: true, idempotent_skip: true });

        const { data: retryableOrder, error: retryableOrderError } = await admin
            .from('orders')
            .select('status, inventory_restored')
            .eq('stripe_payment_intent_id', paymentIntentId)
            .single();
        assertNoError(retryableOrderError);
        expect(retryableOrder).toMatchObject({ status: 'pending', inventory_restored: false });

        const succeeded = await admin.rpc('handle_stripe_webhook_transaction', {
            p_event_id: eventIds[2],
            p_event_type: 'payment_intent.succeeded',
            p_payment_intent_id: paymentIntentId,
        });
        assertNoError(succeeded.error);
        expect(succeeded.data).toEqual({ success: true });

        const { data: paidOrder, error: paidOrderError } = await admin
            .from('orders')
            .select('status, inventory_restored')
            .eq('stripe_payment_intent_id', paymentIntentId)
            .single();
        assertNoError(paidOrderError);
        expect(paidOrder).toMatchObject({ status: 'paid', inventory_restored: false });

        const { data: stillReservedBook, error: stillReservedBookError } = await admin
            .from('books')
            .select('stock_quantity, sales_count')
            .eq('id', bookId)
            .single();
        assertNoError(stillReservedBookError);
        expect(stillReservedBook).toMatchObject({
            stock_quantity: initialBook.stock_quantity - 2,
            sales_count: (initialBook.sales_count ?? 0) + 2,
        });

        const { data: event, error: eventError } = await admin
            .from('webhook_events')
            .select('status')
            .eq('event_id', eventId)
            .single();
        assertNoError(eventError);
        expect(event?.status).toBe('payment_failed_retryable');
    });

    it('releases inventory once when a failed payment intent is canceled', async () => {
        const paymentIntentId = paymentIntentIds[2];
        const paymentFailedEventId = eventIds[3];
        const canceledEventId = eventIds[4];
        const { data: initialBook, error: initialBookError } = await admin
            .from('books')
            .select('stock_quantity, sales_count')
            .eq('id', bookId)
            .single();
        assertNoError(initialBookError);
        if (!initialBook) throw new Error('Webhook recovery book fixture was not found.');

        const { error: createOrderError } = await admin.rpc('process_order_transaction', {
            p_payload: {
                user_id: userId,
                subtotal: 20,
                discount_amount: 0,
                shipping_cost: 0,
                tax_amount: 0,
                total_amount: 20,
                shipping_method_id: 'test',
                shipping_method_name: 'Test',
                payment_method: 'card',
                payment_intent_id: paymentIntentId,
                shipping_address: null,
                items: [{ book_id: bookId, quantity: 2, price: 10 }],
            },
        });
        assertNoError(createOrderError);

        const paymentFailed = await admin.rpc('handle_stripe_webhook_transaction', {
            p_event_id: paymentFailedEventId,
            p_event_type: 'payment_intent.payment_failed',
            p_payment_intent_id: paymentIntentId,
        });
        assertNoError(paymentFailed.error);
        expect(paymentFailed.data).toEqual({ success: true, retryable: true });

        const canceled = await admin.rpc('handle_stripe_webhook_transaction', {
            p_event_id: canceledEventId,
            p_event_type: 'payment_intent.canceled',
            p_payment_intent_id: paymentIntentId,
        });
        assertNoError(canceled.error);
        expect(canceled.data).toEqual({ success: true });

        const duplicateCanceled = await admin.rpc('handle_stripe_webhook_transaction', {
            p_event_id: canceledEventId,
            p_event_type: 'payment_intent.canceled',
            p_payment_intent_id: paymentIntentId,
        });
        assertNoError(duplicateCanceled.error);
        expect(duplicateCanceled.data).toEqual({ success: true, idempotent_skip: true });

        const { data: order, error: orderError } = await admin
            .from('orders')
            .select('status, inventory_restored')
            .eq('stripe_payment_intent_id', paymentIntentId)
            .single();
        assertNoError(orderError);
        expect(order).toMatchObject({ status: 'cancelled', inventory_restored: true });

        const { data: restoredBook, error: restoredBookError } = await admin
            .from('books')
            .select('stock_quantity, sales_count')
            .eq('id', bookId)
            .single();
        assertNoError(restoredBookError);
        expect(restoredBook).toMatchObject({
            stock_quantity: initialBook.stock_quantity,
            sales_count: initialBook.sales_count,
        });
    });

    it('does not let a later cancellation webhook reverse a paid order', async () => {
        const paymentIntentId = paymentIntentIds[3];
        const successEventId = eventIds[5];
        const cancellationEventId = eventIds[6];
        const { data: initialBook, error: initialBookError } = await admin
            .from('books')
            .select('stock_quantity, sales_count')
            .eq('id', bookId)
            .single();
        assertNoError(initialBookError);
        if (!initialBook) throw new Error('Webhook recovery book fixture was not found.');

        const { data: createdOrder, error: createOrderError } = await admin.rpc(
            'process_order_transaction',
            {
                p_payload: {
                    user_id: userId,
                    subtotal: 10,
                    discount_amount: 0,
                    shipping_cost: 0,
                    tax_amount: 0,
                    total_amount: 10,
                    shipping_method_id: 'test',
                    shipping_method_name: 'Test',
                    payment_method: 'card',
                    payment_intent_id: paymentIntentId,
                    shipping_address: null,
                    items: [{ book_id: bookId, quantity: 1, price: 10 }],
                },
            },
        );
        assertNoError(createOrderError);
        if (
            !createdOrder ||
            typeof createdOrder !== 'object' ||
            Array.isArray(createdOrder) ||
            typeof createdOrder.order_id !== 'string'
        )
            throw new Error('Checkout RPC did not return an order ID.');

        const succeeded = await admin.rpc('handle_stripe_webhook_transaction', {
            p_event_id: successEventId,
            p_event_type: 'payment_intent.succeeded',
            p_payment_intent_id: paymentIntentId,
        });
        assertNoError(succeeded.error);
        expect(succeeded.data).toEqual({ success: true });

        const cancelled = await admin.rpc('handle_stripe_webhook_transaction', {
            p_event_id: cancellationEventId,
            p_event_type: 'payment_intent.canceled',
            p_payment_intent_id: paymentIntentId,
        });
        assertNoError(cancelled.error);
        expect(cancelled.data).toEqual({ success: true, ignored: true });

        const { data: order, error: orderError } = await admin
            .from('orders')
            .select('status, inventory_restored')
            .eq('stripe_payment_intent_id', paymentIntentId)
            .single();
        assertNoError(orderError);
        expect(order).toMatchObject({ status: 'paid', inventory_restored: false });

        const { data: book, error: bookError } = await admin
            .from('books')
            .select('stock_quantity, sales_count')
            .eq('id', bookId)
            .single();
        assertNoError(bookError);
        expect(book).toMatchObject({
            stock_quantity: initialBook.stock_quantity - 1,
            sales_count: (initialBook.sales_count ?? 0) + 1,
        });
    });
});
