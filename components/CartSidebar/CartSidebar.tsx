'use client';

import {
    Dispatch,
    RefObject,
    SetStateAction,
    useCallback,
    useEffect,
    useRef,
    useSyncExternalStore,
} from 'react';
import { createPortal } from 'react-dom';
import { CartSummary } from '@/components/CartSidebar/CartSummary';
import { CartHeader } from '@/components/CartSidebar/CartHeader';
import { CartItem } from '@/components/CartSidebar/CartItem/CartItem';
import { ClearCartButton } from '@/components/CartSidebar/ClearCartButton';
import ShoppingCartIcon from '@mui/icons-material/ShoppingCart';
import { useRouter } from 'next/navigation';
import { useCartState } from '@/providers/cart/utils/useCart';

export const CartSidebar = ({
    openCart,
    setOpenCart,
    triggerRef,
}: {
    openCart: boolean;
    setOpenCart: Dispatch<SetStateAction<boolean>>;
    triggerRef?: RefObject<HTMLButtonElement | null>;
}) => {
    const router = useRouter();
    const { cartBooks } = useCartState();
    const sidebarRef = useRef<HTMLDivElement>(null);
    const isClosingRef = useRef(false);

    const mounted = useSyncExternalStore(
        () => () => {},
        () => true,
        () => false,
    );

    const handleCloseCart = useCallback(() => {
        isClosingRef.current = true;
        const activeElement = document.activeElement;
        if (activeElement instanceof HTMLElement && sidebarRef.current?.contains(activeElement)) {
            activeElement.blur();
        }
        setOpenCart(false);
        triggerRef?.current?.focus();
        isClosingRef.current = false;
    }, [setOpenCart, triggerRef]);

    useEffect(() => {
        if (!openCart) return;

        const originalOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';

        const closeButton = sidebarRef.current?.querySelector<HTMLButtonElement>(
            'button[aria-label="Close cart"]',
        );
        closeButton?.focus();

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                handleCloseCart();
                return;
            }

            if (event.key !== 'Tab' || !sidebarRef.current) return;

            const focusableElements = Array.from(
                sidebarRef.current.querySelectorAll<HTMLElement>(
                    'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
                ),
            ).filter((element) => !element.hasAttribute('inert'));

            if (focusableElements.length === 0) {
                event.preventDefault();
                return;
            }

            const firstElement = focusableElements[0];
            const lastElement = focusableElements[focusableElements.length - 1];

            if (event.shiftKey && document.activeElement === firstElement) {
                event.preventDefault();
                lastElement.focus();
            } else if (!event.shiftKey && document.activeElement === lastElement) {
                event.preventDefault();
                firstElement.focus();
            }
        };

        const handleFocusIn = (event: FocusEvent) => {
            if (
                !isClosingRef.current &&
                event.target instanceof Node &&
                sidebarRef.current &&
                !sidebarRef.current.contains(event.target)
            ) {
                closeButton?.focus();
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        document.addEventListener('focusin', handleFocusIn);
        return () => {
            document.removeEventListener('keydown', handleKeyDown);
            document.removeEventListener('focusin', handleFocusIn);
            document.body.style.overflow = originalOverflow;
        };
    }, [handleCloseCart, openCart]);

    const isCartEmpty = !cartBooks || cartBooks.length === 0;

    const handleCheckoutClick = () => {
        handleCloseCart();
        router.push('/checkout');
    };

    if (!mounted) return null;

    return createPortal(
        <>
            {openCart && (
                <div
                    aria-hidden="true"
                    data-testid="cart-backdrop"
                    className="fixed inset-0 z-40 bg-black/50"
                    onClick={handleCloseCart}
                />
            )}
            <div
                ref={sidebarRef}
                id="cart-sidebar-dialog"
                data-testid="cart-sidebar"
                aria-hidden={!openCart}
                aria-modal={openCart ? true : undefined}
                role={openCart ? 'dialog' : undefined}
                aria-labelledby={openCart ? 'cart-sidebar-title' : undefined}
                inert={!openCart}
                className={`fixed top-0 right-0 z-50 flex h-full w-96 max-w-[90vw] flex-col border-l border-black bg-white transition-transform duration-1000 ease-in-out ${openCart ? 'translate-x-0' : 'translate-x-full'}`}
            >
                <CartHeader handleCloseCart={handleCloseCart} />

                {isCartEmpty ? (
                    <div className="grid flex-1 place-content-center gap-3 py-10 text-center">
                        <ShoppingCartIcon sx={{ color: '#6a7282', margin: 'auto' }} />
                        <p className="text-gray-500">Your cart is currently empty.</p>
                    </div>
                ) : (
                    <>
                        <ClearCartButton />

                        <ul className="flex-1 space-y-4 overflow-y-auto p-4">
                            {[...cartBooks].map((book, index) => (
                                <li key={book.id || `cart-item-${index}`}>
                                    <CartItem book={book} />
                                    {index < cartBooks.length - 1 && (
                                        <hr className="my-4 border-t border-gray-200" />
                                    )}
                                </li>
                            ))}
                        </ul>

                        <div className="shrink-0">
                            <div className="w-full bg-gray-50">
                                <CartSummary />
                            </div>
                            <div className="bg-gunmetal w-full p-4">
                                <button
                                    className="text-gunmetal w-full rounded-md bg-white py-3 font-semibold transition-colors duration-200 hover:cursor-pointer hover:bg-gray-100"
                                    onClick={handleCheckoutClick}
                                >
                                    Proceed to Checkout
                                </button>
                            </div>
                        </div>
                    </>
                )}
            </div>
        </>,
        document.body,
    );
};
