import { CartSidebar } from '@/components/CartSidebar/CartSidebar';
import { useCartState } from '@/providers/cart/utils/useCart';
import { useUserState } from '@/providers/user/utils/useUser';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { useRouter } from 'next/navigation';
import * as React from 'react';

const mockUseSyncExternalStore = jest.fn();

jest.mock('react', () => {
    const actualReact = jest.requireActual('react');
    return {
        ...actualReact,
        useSyncExternalStore: (...args: Parameters<typeof actualReact.useSyncExternalStore>) =>
            mockUseSyncExternalStore(...args),
    };
});

jest.mock('@/utils/security/securityAuditLogger', () => ({
    recordSecurityAuditLog: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('next/navigation', () => ({
    useRouter: jest.fn(),
}));

jest.mock('@/providers/cart/utils/useCart', () => ({
    useCartState: jest.fn(),
    useCartActions: jest.fn(() => ({
        refreshCart: jest.fn(),
    })),
}));

jest.mock('@/providers/user/utils/useUser', () => ({
    useUserState: jest.fn(() => ({
        user: { id: 'user-1' },
        loggedIn: true,
        profileExists: true,
    })),
}));

jest.mock('@/data/cart/CartAction', () => ({
    CartAction: jest.fn(),
}));

jest.mock('@/components/CartSidebar/CartItem/CartItem', () => ({
    CartItem: ({ book }: { book: { id?: string; title: string } }) => (
        <div data-testid="cart-item">{book.title}</div>
    ),
}));

jest.mock('@/components/CartSidebar/CartSummary', () => ({
    CartSummary: () => <div>Summary</div>,
}));

describe('APP - CartSidebar', () => {
    const mockPush = jest.fn();
    const mockSetOpenCart = jest.fn();
    const mockUseRouter = jest.mocked(useRouter);
    const mockUseCartState = jest.mocked(useCartState);

    beforeEach(() => {
        jest.clearAllMocks();
        mockUseRouter.mockReturnValue({
            push: mockPush,
        } as unknown as ReturnType<typeof useRouter>);
        const actualReact = jest.requireActual('react');
        mockUseSyncExternalStore.mockImplementation((...args) =>
            actualReact.useSyncExternalStore(...args),
        );
    });

    it('should return null when not mounted', () => {
        mockUseSyncExternalStore.mockReturnValue(false);
        mockUseCartState.mockReturnValue({
            cartBooks: [],
        } as unknown as ReturnType<typeof useCartState>);

        const { container } = render(
            <CartSidebar
                openCart={true}
                setOpenCart={mockSetOpenCart}
            />,
        );

        expect(container).toBeEmptyDOMElement();
    });

    it('should show empty state when cartBooks is null or empty', () => {
        mockUseCartState.mockReturnValue({
            cartBooks: null,
        } as unknown as ReturnType<typeof useCartState>);
        const { rerender } = render(
            <CartSidebar
                openCart={true}
                setOpenCart={mockSetOpenCart}
            />,
        );
        expect(screen.getByText(/your cart is currently empty/i)).toBeInTheDocument();

        mockUseCartState.mockReturnValue({
            cartBooks: [],
        } as unknown as ReturnType<typeof useCartState>);
        rerender(
            <CartSidebar
                openCart={true}
                setOpenCart={mockSetOpenCart}
            />,
        );
        expect(screen.getByText(/your cart is currently empty/i)).toBeInTheDocument();
    });

    it('should name the cart dialog from its visible heading', () => {
        mockUseCartState.mockReturnValue({
            cartBooks: [],
        } as unknown as ReturnType<typeof useCartState>);

        render(
            <CartSidebar
                openCart={true}
                setOpenCart={mockSetOpenCart}
            />,
        );

        expect(screen.getByRole('dialog', { name: 'Your Cart' })).toBeInTheDocument();
    });

    it('sets initial focus, supports Escape, traps Tab, and restores focus to the trigger', async () => {
        mockUseCartState.mockReturnValue({
            cartBooks: [],
        } as unknown as ReturnType<typeof useCartState>);

        const trigger = document.createElement('button');
        trigger.textContent = 'Open cart';
        document.body.appendChild(trigger);
        const triggerRef = { current: trigger };

        render(
            <CartSidebar
                openCart={true}
                setOpenCart={mockSetOpenCart}
                triggerRef={triggerRef}
            />,
        );

        const closeButton = screen.getByRole('button', { name: 'Close cart' });
        await waitFor(() => expect(closeButton).toHaveFocus());

        fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
        expect(closeButton).toHaveFocus();

        fireEvent.keyDown(document, { key: 'Escape' });
        expect(mockSetOpenCart).toHaveBeenCalledWith(false);
        expect(trigger).toHaveFocus();

        trigger.remove();
    });

    it('wraps forward Tab focus and restores focus when it escapes the dialog', async () => {
        mockUseCartState.mockReturnValue({
            cartBooks: [],
        } as unknown as ReturnType<typeof useCartState>);

        const outsideButton = document.createElement('button');
        document.body.appendChild(outsideButton);

        render(
            <CartSidebar
                openCart={true}
                setOpenCart={mockSetOpenCart}
            />,
        );

        const closeButton = screen.getByRole('button', { name: 'Close cart' });
        await waitFor(() => expect(closeButton).toHaveFocus());

        const nonTabEvent = new KeyboardEvent('keydown', {
            key: 'ArrowRight',
            bubbles: true,
            cancelable: true,
        });
        document.dispatchEvent(nonTabEvent);
        expect(nonTabEvent.defaultPrevented).toBe(false);

        const tabEvent = new KeyboardEvent('keydown', {
            key: 'Tab',
            bubbles: true,
            cancelable: true,
        });
        document.dispatchEvent(tabEvent);
        expect(tabEvent.defaultPrevented).toBe(true);
        expect(closeButton).toHaveFocus();

        outsideButton.focus();
        expect(closeButton).toHaveFocus();
        outsideButton.remove();
    });

    it('prevents Tab from escaping when the open dialog has no focusable elements', async () => {
        mockUseCartState.mockReturnValue({
            cartBooks: [],
        } as unknown as ReturnType<typeof useCartState>);

        render(
            <CartSidebar
                openCart={true}
                setOpenCart={mockSetOpenCart}
            />,
        );

        const sidebar = screen.getByTestId('cart-sidebar');
        const querySelectorAll = jest
            .spyOn(sidebar, 'querySelectorAll')
            .mockReturnValue([] as unknown as NodeListOf<HTMLElement>);
        const tabEvent = new KeyboardEvent('keydown', {
            key: 'Tab',
            bubbles: true,
            cancelable: true,
        });

        document.dispatchEvent(tabEvent);

        expect(tabEvent.defaultPrevented).toBe(true);
        querySelectorAll.mockRestore();
    });

    it('closes the cart from the backdrop and restores trigger focus', () => {
        mockUseCartState.mockReturnValue({
            cartBooks: [],
        } as unknown as ReturnType<typeof useCartState>);

        const trigger = document.createElement('button');
        document.body.appendChild(trigger);
        const triggerRef = { current: trigger };

        render(
            <CartSidebar
                openCart={true}
                setOpenCart={mockSetOpenCart}
                triggerRef={triggerRef}
            />,
        );

        fireEvent.click(screen.getByTestId('cart-backdrop'));

        expect(mockSetOpenCart).toHaveBeenCalledWith(false);
        expect(trigger).toHaveFocus();
        trigger.remove();
    });

    it('keeps the closed cart inert and hidden from the accessibility tree while preserving its exit transition', () => {
        mockUseCartState.mockReturnValue({
            cartBooks: [],
        } as unknown as ReturnType<typeof useCartState>);

        render(
            <CartSidebar
                openCart={false}
                setOpenCart={mockSetOpenCart}
            />,
        );

        const sidebar = screen.getByTestId('cart-sidebar');
        expect(sidebar).toHaveAttribute('aria-hidden', 'true');
        expect(sidebar).toHaveAttribute('inert');
        expect(sidebar).not.toHaveAttribute('role', 'dialog');
        expect(sidebar).toHaveClass('translate-x-full');
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: 'Close cart' })).not.toBeInTheDocument();
    });

    it('should render a list of items and separators when cart has books', () => {
        const mockBooks = [
            { id: '1', title: 'Book 1' },
            { id: '2', title: 'Book 2' },
        ];
        mockUseCartState.mockReturnValue({
            cartBooks: mockBooks,
        } as unknown as ReturnType<typeof useCartState>);

        render(
            <CartSidebar
                openCart={true}
                setOpenCart={mockSetOpenCart}
            />,
        );

        const items = screen.getAllByTestId('cart-item');
        expect(items).toHaveLength(2);

        const separators = document.body.querySelectorAll('hr');
        expect(separators).toHaveLength(1);
    });

    it('should blur focus from the cart before closing it', () => {
        mockUseCartState.mockReturnValue({
            cartBooks: [],
        } as unknown as ReturnType<typeof useCartState>);
        const { rerender } = render(
            <CartSidebar
                openCart={true}
                setOpenCart={mockSetOpenCart}
            />,
        );

        const closeButton = screen.getByRole('button', { name: 'Close cart' });
        closeButton.focus();
        expect(closeButton).toHaveFocus();

        fireEvent.click(closeButton);
        expect(mockSetOpenCart).toHaveBeenCalledWith(false);
        expect(closeButton).not.toHaveFocus();

        rerender(
            <CartSidebar
                openCart={false}
                setOpenCart={mockSetOpenCart}
            />,
        );

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(screen.getByTestId('cart-sidebar')).toHaveAttribute('inert');
    });

    it('should navigate to checkout when proceed button is clicked', () => {
        mockUseCartState.mockReturnValue({
            cartBooks: [{ id: '1' }],
        } as unknown as ReturnType<typeof useCartState>);
        render(
            <CartSidebar
                openCart={true}
                setOpenCart={mockSetOpenCart}
            />,
        );

        fireEvent.click(screen.getByRole('button', { name: /proceed to checkout/i }));
        expect(mockPush).toHaveBeenCalledWith('/checkout');
    });

    it('should use fallback key when book id is missing', () => {
        const mockBooks = [{ title: 'Book No ID' }];
        mockUseCartState.mockReturnValue({
            cartBooks: mockBooks,
        } as unknown as ReturnType<typeof useCartState>);

        render(
            <CartSidebar
                openCart={true}
                setOpenCart={mockSetOpenCart}
            />,
        );

        expect(screen.getByTestId('cart-item')).toHaveTextContent('Book No ID');
    });
});
