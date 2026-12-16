import CloseIcon from '@mui/icons-material/Close';

export const CartHeader = ({ handleCloseCart }: { handleCloseCart: () => void }) => {
    return (
        <div className="bg-gunmetal sticky top-0 flex items-center justify-between border-b border-gray-700 p-4 shadow-md">
            <h2
                id="cart-sidebar-title"
                className="text-xl font-semibold text-white"
            >
                Your Cart
            </h2>
            <button
                className="cursor-pointer rounded-full p-2 text-gray-300 transition-colors duration-200 hover:bg-gray-700 focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                onClick={handleCloseCart}
                aria-label="Close cart"
            >
                <CloseIcon className="text-gray-300" />
            </button>
        </div>
    );
};
