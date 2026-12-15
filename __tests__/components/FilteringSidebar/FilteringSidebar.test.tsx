import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { FilteringSidebar } from '@/components/FilteringSidebar/FilteringSidebar';
import { useBookFilter } from '@/providers/advancedFiltering/BookAdvancedFilteringProvider';

jest.mock('@/providers/advancedFiltering/BookAdvancedFilteringProvider', () => ({
    useBookFilter: jest.fn(),
}));

jest.mock('@/components/FilteringSidebar/FilteringSidebarSkeleton', () => ({
    FilteringSidebarSkeleton: () => <div data-testid="sidebar-skeleton" />,
}));

jest.mock('@/components/FilteringSidebar/Sections/FilteringSidebarButton', () => ({
    FilteringSidebarButton: ({ handleOpen }: { handleOpen: () => void }) => (
        <button
            data-testid="sidebar-button"
            onClick={handleOpen}
        >
            Open Filters
        </button>
    ),
}));

jest.mock('@/components/FilteringSidebar/Sections/FilteringSidebarHeader', () => ({
    FilteringSidebarHeader: ({ handleClose }: { handleClose: () => void }) => (
        <div data-testid="sidebar-header">
            <button
                data-testid="header-close-button"
                onClick={handleClose}
            >
                Close
            </button>
        </div>
    ),
}));

jest.mock('@/components/FilteringSidebar/Sections/FilteringSidebarResetButtonSection', () => ({
    FilteringSidebarResetButtonSection: () => <div data-testid="reset-button-section" />,
}));

jest.mock('@/components/FilteringSidebar/Sections/FilteringSidebarCategoriesContainer', () => ({
    FilteringSidebarCategoriesContainer: () => <div data-testid="categories-container" />,
}));

describe('FilteringSidebar', () => {
    const mockUseBookFilter = useBookFilter as jest.Mock;

    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('should render sidebar button and open/close drawer when isLoading is false', async () => {
        mockUseBookFilter.mockReturnValue({
            isLoading: false,
            isOpen: false,
            handleOpen: jest.fn(),
            handleClose: jest.fn(),
        });

        render(<FilteringSidebar />);

        const openButton = screen.getByTestId('sidebar-button');
        expect(openButton).toBeInTheDocument();

        expect(screen.queryByTestId('sidebar-header')).not.toBeInTheDocument();

        act(() => {
            fireEvent.click(openButton);
        });
        expect(screen.getByTestId('sidebar-header')).toBeInTheDocument();
        expect(screen.getByTestId('reset-button-section')).toBeInTheDocument();
        expect(screen.getByTestId('categories-container')).toBeInTheDocument();

        const closeButton = screen.getByTestId('header-close-button');
        act(() => {
            fireEvent.click(closeButton);
        });

        await waitFor(() => {
            expect(screen.queryByTestId('sidebar-header')).not.toBeInTheDocument();
        });
    });

    it('should render skeleton when isLoading is true and drawer is open', () => {
        mockUseBookFilter.mockReturnValue({
            isLoading: true,
            isOpen: false,
            handleOpen: jest.fn(),
            handleClose: jest.fn(),
        });

        render(<FilteringSidebar />);

        const openButton = screen.getByTestId('sidebar-button');
        act(() => {
            fireEvent.click(openButton);
        });

        expect(screen.getByTestId('sidebar-skeleton')).toBeInTheDocument();
        expect(screen.queryByTestId('sidebar-header')).not.toBeInTheDocument();
    });

    it('should close the filter drawer with Escape and restore focus to its trigger', async () => {
        mockUseBookFilter.mockReturnValue({
            isLoading: false,
            isOpen: false,
            handleOpen: jest.fn(),
            handleClose: jest.fn(),
        });

        render(<FilteringSidebar />);

        const openButton = screen.getByTestId('sidebar-button');
        openButton.focus();
        fireEvent.click(openButton);

        const dialog = await screen.findByRole('dialog');
        fireEvent.keyDown(dialog, { key: 'Escape' });

        await waitFor(() => {
            expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
            expect(openButton).toHaveFocus();
        });
    });
});
