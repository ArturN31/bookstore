import { ChangeEvent, KeyboardEvent } from 'react';

export const SearchInput = ({
    input,
    handleInput,
    handleKeyDown,
    isExpanded,
    listboxId,
    activeOptionId,
}: {
    input: string;
    handleInput: (e: ChangeEvent<HTMLInputElement>) => void;
    handleKeyDown: (e: KeyboardEvent<HTMLInputElement>) => void;
    isExpanded: boolean;
    listboxId: string;
    activeOptionId?: string;
}) => {
    return (
        <div className="relative flex items-center">
            <input
                data-testid="searchbar-searchinput"
                aria-label="Search books"
                role="combobox"
                aria-haspopup="listbox"
                aria-autocomplete="list"
                aria-expanded={isExpanded}
                aria-controls={isExpanded ? listboxId : undefined}
                aria-activedescendant={activeOptionId}
                className="focus:outline-yellow h-12 w-75 rounded-md bg-white px-3 py-2 pr-14 text-slate-900 placeholder:text-slate-600"
                type="search"
                placeholder="Search B4U"
                value={input}
                onChange={handleInput}
                onKeyDown={handleKeyDown}
            />
            <div className="pointer-events-none absolute right-0 grid h-full w-12 place-items-center rounded-r-md border-l border-gray-300">
                <svg
                    width="24"
                    height="24"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="text-gray-500"
                >
                    <circle
                        cx="10"
                        cy="10"
                        r="6"
                    />
                    <line
                        x1="21"
                        y1="21"
                        x2="17"
                        y2="17"
                    />
                </svg>
            </div>
        </div>
    );
};
