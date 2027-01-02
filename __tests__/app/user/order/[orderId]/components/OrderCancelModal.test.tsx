import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { OrderCancelModal } from '@/app/user/order/[orderId]/components/OrderCancelModal';
import { cancelOrderAction } from '@/data/orders/OrderCancelAction';

const mockRefresh = jest.fn();
jest.mock('next/navigation', () => ({
    useRouter: () => ({
        refresh: mockRefresh,
    }),
}));

jest.mock('@/data/orders/OrderCancelAction', () => ({
    cancelOrderAction: jest.fn(),
}));

describe('OrderCancelModal', () => {
    const mockCancelOrderAction = jest.mocked(cancelOrderAction);

    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('returns null when orderStatus is not pending', () => {
        const { container } = render(
            <OrderCancelModal
                orderId="order-123"
                orderStatus="paid"
            />,
        );
        expect(container).toBeEmptyDOMElement();
    });

    it('renders cancel order button when status is pending', () => {
        render(
            <OrderCancelModal
                orderId="order-123"
                orderStatus="pending"
            />,
        );
        expect(screen.getByRole('button', { name: 'Cancel Order' })).toBeInTheDocument();
        expect(
            screen.getByText('You can cancel this order while it is still pending processing.'),
        ).toBeInTheDocument();
    });

    it('opens a named confirmation dialog and focuses the safer action', async () => {
        render(
            <OrderCancelModal
                orderId="order-123"
                orderStatus="pending"
            />,
        );

        fireEvent.click(screen.getByRole('button', { name: 'Cancel Order' }));

        const dialog = screen.getByRole('dialog', { name: 'Confirm Order Cancellation' });
        const keepOrderButton = screen.getByRole('button', { name: 'Keep Order' });
        await waitFor(() => expect(keepOrderButton).toHaveFocus());
        expect(dialog).toHaveAttribute('aria-modal', 'true');
        expect(
            screen.getByText(/Are you sure you want to cancel this order?/i),
        ).toBeInTheDocument();
    });

    it('traps Tab navigation and restores focus after keeping the order', async () => {
        render(
            <OrderCancelModal
                orderId="order-123"
                orderStatus="pending"
            />,
        );

        fireEvent.click(screen.getByRole('button', { name: 'Cancel Order' }));
        const dialog = screen.getByRole('dialog', { name: 'Confirm Order Cancellation' });
        const keepOrderButton = screen.getByRole('button', { name: 'Keep Order' });
        const confirmButton = screen.getByRole('button', { name: 'Yes, Cancel Order' });

        await waitFor(() => expect(keepOrderButton).toHaveFocus());
        fireEvent.keyDown(keepOrderButton, { key: 'Tab', shiftKey: true });
        expect(confirmButton).toHaveFocus();
        fireEvent.keyDown(confirmButton, { key: 'Tab' });
        expect(keepOrderButton).toHaveFocus();

        fireEvent.click(keepOrderButton);
        await waitFor(() => {
            expect(dialog).not.toBeInTheDocument();
            expect(screen.getByRole('button', { name: 'Cancel Order' })).toHaveFocus();
        });
    });

    it('closes on Escape and restores focus to the opener', async () => {
        render(
            <OrderCancelModal
                orderId="order-123"
                orderStatus="pending"
            />,
        );

        const trigger = screen.getByRole('button', { name: 'Cancel Order' });
        fireEvent.click(trigger);
        const dialog = screen.getByRole('dialog', { name: 'Confirm Order Cancellation' });
        await waitFor(() =>
            expect(screen.getByRole('button', { name: 'Keep Order' })).toHaveFocus(),
        );

        fireEvent.keyDown(dialog, { key: 'Escape' });

        await waitFor(() => {
            expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
            expect(trigger).toHaveFocus();
        });
    });

    it('does not dismiss while cancellation is pending', async () => {
        let resolveCancellation: ((result: { success: boolean }) => void) | undefined;
        mockCancelOrderAction.mockReturnValue(
            new Promise((resolve) => {
                resolveCancellation = resolve;
            }),
        );

        render(
            <OrderCancelModal
                orderId="order-123"
                orderStatus="pending"
            />,
        );

        fireEvent.click(screen.getByRole('button', { name: 'Cancel Order' }));
        const dialog = screen.getByRole('dialog', { name: 'Confirm Order Cancellation' });
        fireEvent.click(screen.getByRole('button', { name: 'Yes, Cancel Order' }));
        await waitFor(() => {
            expect(screen.getByRole('button', { name: 'Cancelling...' })).toBeDisabled();
        });

        fireEvent.keyDown(dialog, { key: 'Escape' });
        expect(
            screen.getByRole('dialog', { name: 'Confirm Order Cancellation' }),
        ).toBeInTheDocument();

        resolveCancellation?.({ success: false });
        expect(await screen.findByText('An unexpected error occurred.')).toBeInTheDocument();
    });

    it('redirects programmatic focus attempts back into the open dialog', async () => {
        render(
            <OrderCancelModal
                orderId="order-123"
                orderStatus="pending"
            />,
        );

        fireEvent.click(screen.getByRole('button', { name: 'Cancel Order' }));
        const keepOrderButton = screen.getByRole('button', { name: 'Keep Order' });
        await waitFor(() => expect(keepOrderButton).toHaveFocus());

        const outsideButton = document.createElement('button');
        document.body.appendChild(outsideButton);
        outsideButton.focus();

        expect(keepOrderButton).toHaveFocus();
        outsideButton.remove();
    });

    it('handles successful order cancellation', async () => {
        mockCancelOrderAction.mockResolvedValueOnce({ success: true });

        render(
            <OrderCancelModal
                orderId="order-123"
                orderStatus="pending"
            />,
        );

        fireEvent.click(screen.getByRole('button', { name: 'Cancel Order' }));
        fireEvent.click(screen.getByRole('button', { name: /yes, cancel order/i }));

        await waitFor(() => {
            expect(mockCancelOrderAction).toHaveBeenCalledWith('order-123');
            expect(mockRefresh).toHaveBeenCalledTimes(1);
            expect(screen.getByRole('button', { name: 'Cancel Order' })).toHaveFocus();
        });
    });

    it('displays error message when cancellation fails', async () => {
        mockCancelOrderAction.mockResolvedValueOnce({
            success: false,
            error: 'Only pending orders can be cancelled.',
        });

        render(
            <OrderCancelModal
                orderId="order-123"
                orderStatus="pending"
            />,
        );

        fireEvent.click(screen.getByRole('button', { name: 'Cancel Order' }));
        fireEvent.click(screen.getByRole('button', { name: /yes, cancel order/i }));

        await waitFor(() => {
            expect(screen.getByText('Only pending orders can be cancelled.')).toBeInTheDocument();
        });
    });

    it('displays fallback error message when cancellation fails without a specific error', async () => {
        mockCancelOrderAction.mockResolvedValueOnce({
            success: false,
            error: undefined,
        });

        render(
            <OrderCancelModal
                orderId="order-123"
                orderStatus="pending"
            />,
        );

        fireEvent.click(screen.getByRole('button', { name: 'Cancel Order' }));
        fireEvent.click(screen.getByRole('button', { name: /yes, cancel order/i }));

        await waitFor(() => {
            expect(screen.getByText('An unexpected error occurred.')).toBeInTheDocument();
        });
    });
});
