import { BookCard } from '@/components/books/bookCard/BookCard';
import { render, screen } from '@testing-library/react';
import { createBackendClient } from '@/utils/db/server';
import { useCartActions, useCartState } from '@/providers/cart/utils/useCart';

const mockedBook: Book = {
    id: 'mock-book-id-123',
    created_at: new Date().getUTCDate().toString(),
    updated_at: new Date().getUTCDate().toString(),
    title: 'The Mock Book',
    author: 'A. Test Author',
    genre: 'Fiction',
    publisher: 'Mock Publisher',
    publication_date: '2023-01-01',
    price: '19.99',
    description: 'A mock description.',
    format: 'Hardcover',
    page_count: 300,
    image_url: 'http://example.com/mock.jpg',
    stock_quantity: 10,
    is_active: true,
    reviews: [],
    rating: 5,
    sales_count: 100,
    stripe_price_id: null,
    stripe_product_id: null,
};

jest.mock('@/utils/db/server', () => ({
    createBackendClient: jest.fn(),
}));

jest.mock('@/data/user/wishlist/WishlistAction', () => ({
    WishlistAction: jest.fn(),
}));

jest.mock('next/cache', () => ({
    revalidatePath: jest.fn(),
}));

jest.mock('@/providers/user/utils/useUser', () => ({
    useUserState: jest.fn(() => ({
        username: 'testuser',
    })),
}));

jest.mock('@/providers/cart/utils/useCart', () => ({
    useCartState: jest.fn(),
    useCartActions: jest.fn(),
}));

jest.mock('next/link', () => {
    const MockLink = ({
        children,
        href,
        ...props
    }: {
        children: React.ReactNode;
        href: string;
    }) => (
        <a
            href={href}
            {...props}
        >
            {children}
        </a>
    );

    MockLink.displayName = 'MockLink';

    return MockLink;
});

describe('APP - BookCard', () => {
    const mockedCreateClient = createBackendClient as jest.MockedFunction<
        typeof createBackendClient
    >;
    const mockUseCartState = useCartState as jest.MockedFunction<typeof useCartState>;
    const mockUseCartActions = useCartActions as jest.MockedFunction<typeof useCartActions>;

    beforeEach(() => {
        jest.clearAllMocks();

        mockUseCartState.mockReturnValue({
            cartBooks: [],
            cartItemsAmount: 0,
            cartBooksAmount: 0,
            cartTotal: 0,
            cartID: 'mock-cart-id',
            loading: false,
        });

        mockUseCartActions.mockReturnValue({
            refreshCart: jest.fn(),
            resetCart: jest.fn(),
        });
    });

    it('Should render component', () => {
        mockedCreateClient.mockResolvedValue({
            auth: {
                getSession: jest.fn().mockResolvedValue({
                    data: { session: { user: { email: 'test@test.com' } } },
                    error: null,
                }),
            },
        } as unknown as Awaited<ReturnType<typeof createBackendClient>>);

        render(<BookCard book={mockedBook} />);
    });

    it('Should render with out of stock styling when stock_quantity is 0', () => {
        const outOfStockBook = { ...mockedBook, stock_quantity: 0 };

        const { container } = render(<BookCard book={outOfStockBook} />);

        const card = container.querySelector('.MuiCard-root');
        expect(card).toHaveClass('opacity-90');
    });

    it('renders the book content as a keyboard-accessible link outside the cart actions', () => {
        render(<BookCard book={mockedBook} />);

        const link = screen.getByRole('link', {
            name: `View ${mockedBook.title} by ${mockedBook.author}`,
        });
        const article = screen.getByRole('article');

        expect(link).toHaveAttribute('href', `/book/${mockedBook.id}`);
        expect(article).toContainElement(link);
        expect(link).not.toContainElement(screen.getByRole('button', { name: /cart/i }));
    });
});
