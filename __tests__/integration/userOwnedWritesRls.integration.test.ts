import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { Database } from '@/database.types';
import { validateLocalSupabaseApiUrl } from './supabaseIntegration';

const integrationUrl = process.env.SUPABASE_INTEGRATION_URL;
const integrationAnonKey = process.env.SUPABASE_INTEGRATION_ANON_KEY;
const integrationServiceKey = process.env.SUPABASE_INTEGRATION_SERVICE_KEY;
const isConfigured = Boolean(integrationUrl && integrationAnonKey && integrationServiceKey);

const integrationDescribe = isConfigured ? describe : describe.skip;

integrationDescribe('User-owned write RLS integration', () => {
    let admin: SupabaseClient<Database>;
    let authenticated: SupabaseClient<Database>;
    const ownerEmail = `rls_owner_${randomUUID()}@example.test`;
    const ownerPassword = randomUUID();
    const ownerUsername = `rls_owner_${randomUUID().replaceAll('-', '').slice(0, 16)}`;
    const otherUserId = randomUUID();
    const profileOnlyUserId = randomUUID();
    const ownerId = randomUUID();
    const bookId = randomUUID();
    let authUserIds: string[] = [];
    let ownerCartId = '';
    let otherCartId = '';
    let cartItemId = 0;

    const assertNoError = (error: { message: string } | null) => {
        if (error) throw new Error(error.message);
    };

    registerIntegrationHooks();

    function registerIntegrationHooks() {
        beforeAll(async () => {
            if (!integrationUrl || !integrationAnonKey || !integrationServiceKey)
                throw new Error('Supabase integration test configuration is incomplete.');

            const apiUrl = await validateLocalSupabaseApiUrl(integrationUrl);
            admin = createClient<Database>(apiUrl, integrationServiceKey, {
                auth: { autoRefreshToken: false, persistSession: false },
            });
            authenticated = createClient<Database>(apiUrl, integrationAnonKey, {
                auth: { autoRefreshToken: false, persistSession: false },
            });

            const owner = await admin.auth.admin.createUser({
                id: ownerId,
                email: ownerEmail,
                password: ownerPassword,
                email_confirm: true,
            });
            if (owner.error) throw new Error(owner.error.message);
            authUserIds.push(ownerId);

            const otherUser = await admin.auth.admin.createUser({
                id: otherUserId,
                email: `rls_other_${randomUUID()}@example.test`,
                password: randomUUID(),
                email_confirm: true,
            });
            if (otherUser.error) throw new Error(otherUser.error.message);
            authUserIds.push(otherUserId);

            const profileOnlyUser = await admin.auth.admin.createUser({
                id: profileOnlyUserId,
                email: `rls_profile_only_${randomUUID()}@example.test`,
                password: randomUUID(),
                email_confirm: true,
            });
            if (profileOnlyUser.error) throw new Error(profileOnlyUser.error.message);
            authUserIds.push(profileOnlyUserId);

            const { error: signInError } = await authenticated.auth.signInWithPassword({
                email: ownerEmail,
                password: ownerPassword,
            });
            assertNoError(signInError);

            const profileRows = [ownerId, otherUserId].map((id, index) => ({
                id,
                first_name: 'RLS',
                last_name: index === 0 ? 'Owner' : 'Other',
                date_of_birth: '2000-01-01',
                street_address: '1 Test Street',
                postcode: '00000',
                city: 'Test City',
                country: 'Test Country',
                phone_number: '0000000000',
                username: index === 0 ? ownerUsername : `rls_other_${randomUUID()}`,
                is_profile_public: false,
                is_wishlist_public: false,
                are_reviews_public: false,
            }));
            const { error: profilesError } = await admin.from('users').insert(profileRows);
            assertNoError(profilesError);

            const { error: bookError } = await admin.from('books').insert({
                id: bookId,
                title: `RLS Test Book ${randomUUID()}`,
                author: 'Test Author',
                genre: 'Test',
                publisher: 'Test Publisher',
                publication_date: '2020-01-01',
                price: '10.00',
                description: 'RLS integration test fixture',
                format: 'Paperback',
                page_count: 100,
                image_url: '',
                stock_quantity: 1,
                is_active: true,
            });
            assertNoError(bookError);

            const { data: carts, error: cartsError } = await admin
                .from('shopping_carts')
                .insert([{ user_id: ownerId }, { user_id: otherUserId }])
                .select('id, user_id');
            assertNoError(cartsError);
            if (!carts || carts.length !== 2) throw new Error('RLS test cart setup failed.');

            const ownerCart = carts.find(({ user_id }) => user_id === ownerId);
            const otherCart = carts.find(({ user_id }) => user_id === otherUserId);
            if (!ownerCart || !otherCart) throw new Error('RLS test cart setup failed.');
            ownerCartId = ownerCart.id;
            otherCartId = otherCart.id;

            const { data: cartItem, error: cartItemError } = await admin
                .from('shopping_cart_items')
                .insert({ cart_id: ownerCartId, book_id: bookId, quantity: 1 })
                .select('id')
                .single();
            assertNoError(cartItemError);
            if (!cartItem) throw new Error('RLS test cart item setup failed.');
            cartItemId = cartItem.id;
        });

        afterAll(async () => {
            if (!admin) return;

            const { error: reviewsError } = await admin
                .from('book_reviews')
                .delete()
                .in('user_id', [ownerId, otherUserId, profileOnlyUserId]);
            assertNoError(reviewsError);

            const { error: wishlistError } = await admin
                .from('wishlist')
                .delete()
                .in('user_id', [ownerId, otherUserId, profileOnlyUserId]);
            assertNoError(wishlistError);

            const { error: cartItemsError } = await admin
                .from('shopping_cart_items')
                .delete()
                .in('cart_id', [ownerCartId, otherCartId].filter((id) => id !== ''));
            assertNoError(cartItemsError);

            const { error: cartsError } = await admin
                .from('shopping_carts')
                .delete()
                .in('user_id', [ownerId, otherUserId, profileOnlyUserId]);
            assertNoError(cartsError);

            const { error: profilesError } = await admin
                .from('users')
                .delete()
                .in('id', [ownerId, otherUserId, profileOnlyUserId]);
            assertNoError(profilesError);

            const { error: booksError } = await admin.from('books').delete().eq('id', bookId);
            assertNoError(booksError);

            for (const authUserId of authUserIds) {
                const { error } = await admin.auth.admin.deleteUser(authUserId);
                assertNoError(error);
            }
        });
    }

    it('allows writes to rows owned by the authenticated user', async () => {
        const { error: ownCartError } = await authenticated
            .from('shopping_carts')
            .insert({ user_id: ownerId });
        assertNoError(ownCartError);

        const { error: itemError } = await authenticated
            .from('shopping_cart_items')
            .upsert(
                { cart_id: ownerCartId, book_id: bookId, quantity: 2 },
                { onConflict: 'cart_id,book_id' },
            );
        assertNoError(itemError);

        const { error: ownReviewError } = await authenticated.from('book_reviews').insert({
            book_id: bookId,
            user_id: ownerId,
            username: ownerUsername,
            rating: 5,
            review: 'Owner review',
        });
        assertNoError(ownReviewError);
        const { error: ownWishlistError } = await authenticated.from('wishlist').insert({
            user_id: ownerId,
            book_id: bookId,
        });
        assertNoError(ownWishlistError);
    });

    it('rejects inserts and updates targeting another user', async () => {
        const results = await Promise.all([
            authenticated.from('shopping_carts').insert({ user_id: otherUserId }),
            authenticated.from('shopping_cart_items').insert({
                cart_id: otherCartId,
                book_id: bookId,
                quantity: 1,
            }),
            authenticated
                .from('shopping_cart_items')
                .update({ cart_id: otherCartId })
                .eq('id', cartItemId),
            authenticated.from('book_reviews').insert({
                book_id: bookId,
                user_id: otherUserId,
                username: ownerUsername,
                rating: 5,
                review: 'Foreign review attempt',
            }),
            authenticated.from('wishlist').insert({
                user_id: otherUserId,
                book_id: bookId,
            }),
            authenticated.from('users').insert({
                id: profileOnlyUserId,
                first_name: 'RLS',
                last_name: 'Impersonation',
                date_of_birth: '2000-01-01',
                street_address: '1 Test Street',
                postcode: '00000',
                city: 'Test City',
                country: 'Test Country',
                phone_number: '0000000000',
                username: `rls_impersonation_${randomUUID().replaceAll('-', '').slice(0, 12)}`,
                is_profile_public: false,
                is_wishlist_public: false,
                are_reviews_public: false,
            }),
        ]);

        expect(results.map(({ error }) => error?.code)).toEqual([
            '42501',
            '42501',
            '42501',
            '42501',
            '42501',
            '42501',
        ]);
    });
});
