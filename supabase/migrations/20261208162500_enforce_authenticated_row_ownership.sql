DROP POLICY IF EXISTS "Enable insert for authenticated users only"
ON public.book_reviews;

CREATE POLICY "Users can create their own reviews"
ON public.book_reviews
FOR INSERT
TO authenticated
WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Enable insert for authenticated users only"
ON public.shopping_carts;

CREATE POLICY "Users can create their own carts"
ON public.shopping_carts
FOR INSERT
TO authenticated
WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "Enable insert for authenticated users only"
ON public.shopping_cart_items;

CREATE POLICY "Users can create items in their own carts"
ON public.shopping_cart_items
FOR INSERT
TO authenticated
WITH CHECK (
    cart_id IN (
        SELECT id
        FROM public.shopping_carts
        WHERE user_id = (SELECT auth.uid())
    )
);

DROP POLICY IF EXISTS "Allow authenticated users to update their shopping cart items"
ON public.shopping_cart_items;

CREATE POLICY "Allow authenticated users to update their shopping cart items"
ON public.shopping_cart_items
FOR UPDATE
TO authenticated
USING (
    cart_id IN (
        SELECT id
        FROM public.shopping_carts
        WHERE user_id = (SELECT auth.uid())
    )
)
WITH CHECK (
    cart_id IN (
        SELECT id
        FROM public.shopping_carts
        WHERE user_id = (SELECT auth.uid())
    )
);

DROP POLICY IF EXISTS "Enable insert for authenticated users only"
ON public.users;

CREATE POLICY "Users can create their own profile"
ON public.users
FOR INSERT
TO authenticated
WITH CHECK ((SELECT auth.uid()) = id);

DROP POLICY IF EXISTS "Enable insert for authenticated users only"
ON public.wishlist;

CREATE POLICY "Users can add to their own wishlist"
ON public.wishlist
FOR INSERT
TO authenticated
WITH CHECK ((SELECT auth.uid()) = user_id);
