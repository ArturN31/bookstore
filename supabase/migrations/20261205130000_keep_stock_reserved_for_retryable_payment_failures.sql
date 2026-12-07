CREATE OR REPLACE FUNCTION public.handle_stripe_webhook_transaction(
    p_event_id text,
    p_event_type text,
    p_payment_intent_id text
) RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_order record;
    v_item record;
    v_cart record;
    v_event_status text;
BEGIN
    INSERT INTO public.webhook_events (event_id, event_type, status)
    VALUES (p_event_id, p_event_type, 'processing')
    ON CONFLICT (event_id) DO NOTHING;

    IF NOT FOUND THEN
        SELECT status
        INTO v_event_status
        FROM public.webhook_events
        WHERE event_id = p_event_id
        FOR UPDATE;

        IF v_event_status IS DISTINCT FROM 'order_not_found' THEN
            RETURN jsonb_build_object('success', true, 'idempotent_skip', true);
        END IF;

        UPDATE public.webhook_events
        SET event_type = p_event_type,
            status = 'processing',
            created_at = now()
        WHERE event_id = p_event_id;
    END IF;

    SELECT id, user_id, status, inventory_restored
    INTO v_order
    FROM public.orders
    WHERE stripe_payment_intent_id = p_payment_intent_id
    FOR UPDATE;

    IF NOT FOUND THEN
        UPDATE public.webhook_events
        SET status = 'order_not_found'
        WHERE event_id = p_event_id;
        RETURN jsonb_build_object('success', false, 'error', 'ORDER_NOT_FOUND');
    END IF;

    IF p_event_type = 'payment_intent.succeeded' THEN
        IF v_order.status = 'paid' THEN
            UPDATE public.webhook_events
            SET status = 'processed_idempotent'
            WHERE event_id = p_event_id;
            RETURN jsonb_build_object('success', true, 'idempotent_skip', true);
        END IF;

        IF v_order.status <> 'pending' THEN
            UPDATE public.webhook_events
            SET status = 'invalid_state_transition'
            WHERE event_id = p_event_id;
            RETURN jsonb_build_object('success', false, 'error', 'INVALID_STATE_TRANSITION');
        END IF;

        UPDATE public.orders
        SET status = 'paid'
        WHERE id = v_order.id;

        SELECT id
        INTO v_cart
        FROM public.shopping_carts
        WHERE user_id = v_order.user_id;

        IF FOUND THEN
            DELETE FROM public.shopping_cart_items
            WHERE cart_id = v_cart.id;
        END IF;
    ELSIF p_event_type = 'payment_intent.payment_failed' THEN
        IF v_order.status = 'paid' THEN
            UPDATE public.webhook_events
            SET status = 'ignored_paid_order'
            WHERE event_id = p_event_id;
            RETURN jsonb_build_object('success', true, 'ignored', true);
        END IF;

        IF v_order.status IN ('failed', 'cancelled') THEN
            UPDATE public.webhook_events
            SET status = 'ignored_terminal_order'
            WHERE event_id = p_event_id;
            RETURN jsonb_build_object('success', true, 'ignored', true);
        END IF;

        UPDATE public.webhook_events
        SET status = 'payment_failed_retryable'
        WHERE event_id = p_event_id;
        RETURN jsonb_build_object('success', true, 'retryable', true);
    ELSIF p_event_type = 'payment_intent.canceled' THEN
        IF v_order.status = 'paid' THEN
            UPDATE public.webhook_events
            SET status = 'ignored_paid_order'
            WHERE event_id = p_event_id;
            RETURN jsonb_build_object('success', true, 'ignored', true);
        END IF;

        IF v_order.status = 'cancelled' THEN
            UPDATE public.webhook_events
            SET status = 'processed_idempotent'
            WHERE event_id = p_event_id;
            RETURN jsonb_build_object('success', true, 'idempotent_skip', true);
        END IF;

        UPDATE public.orders
        SET status = 'cancelled'
        WHERE id = v_order.id;

        IF NOT v_order.inventory_restored THEN
            FOR v_item IN
                SELECT book_id, quantity
                FROM public.order_items
                WHERE order_id = v_order.id
            LOOP
                UPDATE public.books
                SET stock_quantity = stock_quantity + v_item.quantity,
                    sales_count = GREATEST(0, COALESCE(sales_count, 0) - v_item.quantity),
                    updated_at = (now() AT TIME ZONE 'utc'::text)
                WHERE id = v_item.book_id;
            END LOOP;

            UPDATE public.orders
            SET inventory_restored = true
            WHERE id = v_order.id;
        END IF;
    END IF;

    UPDATE public.webhook_events
    SET status = 'completed'
    WHERE event_id = p_event_id;

    RETURN jsonb_build_object('success', true);
END;
$function$;
