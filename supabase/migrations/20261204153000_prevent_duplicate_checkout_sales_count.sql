CREATE OR REPLACE FUNCTION public.process_order_transaction(p_payload jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
AS $function$
DECLARE
    v_user_id uuid;
    v_total_amount numeric;
    v_subtotal numeric;
    v_discount_amount numeric;
    v_shipping_cost numeric;
    v_tax_amount numeric;
    v_shipping_method_id text;
    v_shipping_method_name text;
    v_payment_method text;
    v_discount_id uuid;
    v_payment_intent_id text;
    v_order_id uuid;
    v_item jsonb;
    v_book_id uuid;
    v_quantity smallint;
    v_price numeric;
    v_current_stock smallint;
    v_is_active boolean;
    v_shipping_address jsonb;
BEGIN
    v_user_id := (p_payload->>'user_id')::uuid;
    v_total_amount := (p_payload->>'total_amount')::numeric;
    v_subtotal := COALESCE((p_payload->>'subtotal')::numeric, 0.00);
    v_discount_amount := COALESCE((p_payload->>'discount_amount')::numeric, 0.00);
    v_shipping_cost := COALESCE((p_payload->>'shipping_cost')::numeric, 0.00);
    v_tax_amount := COALESCE((p_payload->>'tax_amount')::numeric, 0.00);
    v_shipping_method_id := COALESCE(p_payload->>'shipping_method_id', 'royal_mail_standard');
    v_shipping_method_name := COALESCE(p_payload->>'shipping_method_name', 'Royal Mail Standard');
    v_payment_method := p_payload->>'payment_method';
    v_payment_intent_id := p_payload->>'payment_intent_id';
    v_shipping_address := p_payload->'shipping_address';

    IF p_payload->>'discount_id' IS NOT NULL AND p_payload->>'discount_id' <> '' THEN
        v_discount_id := (p_payload->>'discount_id')::uuid;
    ELSE
        v_discount_id := NULL;
    END IF;

    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'CHECKOUT_LOGIN_REQUIRED';
    END IF;

    IF v_total_amount IS NULL OR v_total_amount <= 0 THEN
        RAISE EXCEPTION 'ORDER_CREATION_FAILED';
    END IF;

    IF v_payment_intent_id IS NULL OR v_payment_intent_id = '' THEN
        RAISE EXCEPTION 'PAYMENT_PROCESSING_FAILED';
    END IF;

    IF jsonb_array_length(p_payload->'items') = 0 THEN
        RAISE EXCEPTION 'EMPTY_CART_CHECKOUT';
    END IF;

    FOR v_item IN SELECT * FROM jsonb_array_elements(p_payload->'items')
    LOOP
        v_book_id := (v_item->>'book_id')::uuid;
        v_quantity := (v_item->>'quantity')::smallint;

        IF v_quantity <= 0 THEN
            RAISE EXCEPTION 'ORDER_CREATION_FAILED';
        END IF;

        SELECT stock_quantity, is_active
        INTO v_current_stock, v_is_active
        FROM public.books
        WHERE id = v_book_id
        FOR UPDATE;

        IF NOT FOUND OR NOT v_is_active OR v_current_stock < v_quantity THEN
            RAISE EXCEPTION 'INSUFFICIENT_STOCK';
        END IF;
    END LOOP;

    INSERT INTO public.orders (
        user_id,
        subtotal,
        discount_amount,
        shipping_cost,
        tax_amount,
        total_amount,
        shipping_method_id,
        shipping_method_name,
        status,
        payment_method,
        stripe_payment_intent_id
    ) VALUES (
        v_user_id,
        v_subtotal,
        v_discount_amount,
        v_shipping_cost,
        v_tax_amount,
        v_total_amount,
        v_shipping_method_id,
        v_shipping_method_name,
        'pending',
        v_payment_method,
        v_payment_intent_id
    ) RETURNING id INTO v_order_id;

    IF v_shipping_address IS NOT NULL THEN
        INSERT INTO public.order_addresses (
            order_id,
            address_type,
            first_name,
            last_name,
            street_address,
            city,
            postcode,
            country,
            phone_number
        ) VALUES (
            v_order_id,
            'shipping',
            COALESCE(v_shipping_address->>'firstName', ''),
            COALESCE(v_shipping_address->>'lastName', ''),
            COALESCE(v_shipping_address->>'streetAddress', ''),
            COALESCE(v_shipping_address->>'city', ''),
            COALESCE(v_shipping_address->>'postcode', ''),
            COALESCE(v_shipping_address->>'country', 'United Kingdom'),
            COALESCE(v_shipping_address->>'phoneNumber', '')
        );
    END IF;

    FOR v_item IN SELECT * FROM jsonb_array_elements(p_payload->'items')
    LOOP
        v_book_id := (v_item->>'book_id')::uuid;
        v_quantity := (v_item->>'quantity')::smallint;
        v_price := (v_item->>'price')::numeric;

        INSERT INTO public.order_items (order_id, book_id, quantity, price)
        VALUES (v_order_id, v_book_id, v_quantity, v_price);

        UPDATE public.books
        SET stock_quantity = stock_quantity - v_quantity,
            updated_at = (now() AT TIME ZONE 'utc'::text)
        WHERE id = v_book_id;
    END LOOP;

    IF v_discount_id IS NOT NULL THEN
        INSERT INTO public.order_discounts (order_id, discount_id)
        VALUES (v_order_id, v_discount_id);
    END IF;

    RETURN jsonb_build_object('success', true, 'order_id', v_order_id);
END;
$function$;
