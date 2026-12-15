'use client';

import { ChangeEvent, useId } from 'react';
import { SearchInput } from '@/components/layout/UserNavbar/SearchBar/SearchInput';
import { SearchOutput } from '@/components/layout/UserNavbar/SearchBar/SearchOutput';
import { useBookSearch } from '@/hooks/SearchBar/useBookSearch';
import { useSearchNavigation } from '@/hooks/SearchBar/useSearchNavigation';

export const SearchBar = () => {
    const { input, searchResults, errorMessage, isLoading, handleInputChange, clearSearch } =
        useBookSearch();

    const {
        isDropdownVisible,
        setIsDropdownVisible,
        activeIndex,
        setActiveIndex,
        handleKeyDown,
        handleBlur,
    } = useSearchNavigation(searchResults, clearSearch);
    const listboxId = `${useId().replaceAll(':', '')}-search-results`;
    const isExpanded = Boolean(input.trim() && isDropdownVisible && !errorMessage);
    const activeOptionId =
        isExpanded && activeIndex >= 0 && searchResults[activeIndex]
            ? `${listboxId}-option-${activeIndex}`
            : undefined;

    const onInputChange = (e: ChangeEvent<HTMLInputElement>) => {
        handleInputChange(e);
        setActiveIndex(-1);
        setIsDropdownVisible(Boolean(e.target.value.trim()));
    };

    return (
        <div
            className="relative"
            data-testid="searchbar"
            onBlur={handleBlur}
        >
            <SearchInput
                input={input}
                handleInput={onInputChange}
                handleKeyDown={handleKeyDown}
                isExpanded={isExpanded}
                listboxId={listboxId}
                activeOptionId={activeOptionId}
            />
            <div
                aria-live="polite"
                className="relative min-h-10 w-75"
            >
                {input && isDropdownVisible && (
                    <SearchOutput
                        books={searchResults}
                        errorMessage={errorMessage}
                        activeIndex={activeIndex}
                        onClose={clearSearch}
                        isLoading={isLoading}
                        listboxId={listboxId}
                    />
                )}
            </div>
        </div>
    );
};
