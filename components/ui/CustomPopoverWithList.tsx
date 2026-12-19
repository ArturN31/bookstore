'use client';

import { Popover } from '@mui/material';
import React, { KeyboardEvent, ReactNode, useRef, useState } from 'react';

type ButtonContent = {
    btnText: string;
    btnIcon: ReactNode | undefined;
    btnAriaLabel?: string;
    listToRender: string[] | undefined;
    listIcons: ReactNode[] | undefined;
    message: string | undefined;
    listItemOnClick: (listItem: string) => void;
};

export const CustomPopoverWithList = ({
    btnText,
    btnIcon,
    btnAriaLabel,
    listToRender,
    listIcons,
    message,
    listItemOnClick,
}: ButtonContent) => {
    const [anchorEl, setAnchorEl] = useState<HTMLButtonElement | null>(null);
    const [focusedIndex, setFocusedIndex] = useState(0);
    const [showFocusedHighlight, setShowFocusedHighlight] = useState(false);
    const menuItemsRef = useRef<Array<HTMLButtonElement | null>>([]);
    const triggerRef = useRef<HTMLButtonElement | null>(null);

    const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
        setShowFocusedHighlight(false);
        setFocusedIndex(0);
        triggerRef.current = event.currentTarget;
        setAnchorEl(event.currentTarget);
    };

    const handleTriggerKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;

        event.preventDefault();
        const lastIndex = Math.max((listToRender?.length ?? 0) - 1, 0);
        const nextFocusedIndex = event.key === 'ArrowUp' ? lastIndex : 0;
        setShowFocusedHighlight(true);
        setFocusedIndex(nextFocusedIndex);
        triggerRef.current = event.currentTarget;
        setAnchorEl(event.currentTarget);
    };

    const handleClose = () => {
        setAnchorEl(null);
    };

    const handleMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        const items = menuItemsRef.current.filter(
            (item): item is HTMLButtonElement => item !== null,
        );
        const activeIndex = items.indexOf(document.activeElement as HTMLButtonElement);

        if (event.key === 'Escape') {
            event.preventDefault();
            handleClose();
            return;
        }

        if (items.length === 0) return;

        let nextIndex: number | undefined;
        if (event.key === 'ArrowDown')
            nextIndex = activeIndex < 0 ? 0 : (activeIndex + 1) % items.length;
        else if (event.key === 'ArrowUp')
            nextIndex =
                activeIndex < 0
                    ? items.length - 1
                    : (activeIndex - 1 + items.length) % items.length;
        else if (event.key === 'Home') nextIndex = 0;
        else if (event.key === 'End') nextIndex = items.length - 1;

        if (nextIndex !== undefined) {
            event.preventDefault();
            setShowFocusedHighlight(true);
            setFocusedIndex(nextIndex);
            items[nextIndex].focus();
        }
    };

    const open = Boolean(anchorEl);
    const isTextMode = btnText && btnText.trim() !== '';
    const baseId = isTextMode ? btnText.toLocaleLowerCase().replaceAll(' ', '-') : 'icon';
    const id = `popover-${baseId}`;
    const ariaLabel = btnAriaLabel ?? (isTextMode ? `${btnText} menu` : `Open menu`);

    return (
        <>
            <button
                type="button"
                data-testid={`${id}-btn`}
                id={`${id}-trigger`}
                ref={triggerRef}
                aria-controls={open ? id : undefined}
                aria-haspopup="menu"
                aria-expanded={open}
                aria-label={ariaLabel}
                onClick={handleClick}
                onKeyDown={handleTriggerKeyDown}
                className={
                    btnText
                        ? 'px-2 py-1.5 font-semibold text-[#364153] capitalize transition-colors duration-200 hover:bg-transparent hover:text-[#155dfc] hover:underline active:bg-transparent'
                        : 'group bg-yellow grid h-12 min-h-0 w-12 min-w-0 cursor-pointer place-items-center rounded-full p-0 text-black shadow-[0_4px_6px_-1px_rgba(0,0,0,1)] transition-all duration-200 hover:border hover:border-black hover:bg-[#f7cb1580]'
                }
            >
                {btnText ? btnText : btnIcon}
            </button>

            <Popover
                data-testid={`${id}-list`}
                open={open}
                anchorEl={anchorEl}
                onClose={handleClose}
                anchorOrigin={{
                    vertical: 'bottom',
                    horizontal: 'left',
                }}
                slotProps={{
                    paper: {
                        id,
                        role: 'menu',
                        'aria-labelledby': `${id}-trigger`,
                        onKeyDown: handleMenuKeyDown,
                        sx: {
                            minWidth: '150px',
                            maxHeight: '250px',
                            marginTop: '4px',
                            overflowY: 'auto',
                            borderRadius: '8px',
                            boxShadow: '0 4px 16px rgba(0, 0, 0, 0.3)',
                            padding: '4px',
                        },
                    },
                    transition: {
                        onEntered: () => {
                            setShowFocusedHighlight(true);
                            menuItemsRef.current[focusedIndex]?.focus();
                        },
                        onExited: () => triggerRef.current?.focus(),
                    },
                }}
            >
                {listToRender?.map((listItem, index) => {
                    const cleanChoiceId = listItem.toLocaleLowerCase().replaceAll(' ', '-');
                    return (
                        <button
                            type="button"
                            data-testid={`${id}-choice-${cleanChoiceId}`}
                            key={listItem}
                            role="menuitem"
                            tabIndex={index === focusedIndex ? 0 : -1}
                            ref={(element) => {
                                menuItemsRef.current[index] = element;
                            }}
                            onClick={() => {
                                listItemOnClick(listItem);
                                handleClose();
                            }}
                            onMouseEnter={() => setShowFocusedHighlight(false)}
                            className={`hover:border-yellow! hover:bg-gunmetal! flex w-full cursor-pointer items-center justify-between rounded-md border-l-4 border-transparent px-3 py-3 text-sm font-medium text-[#364153] capitalize transition-all duration-150 hover:border-l-4 hover:text-white! focus-visible:outline-none ${
                                showFocusedHighlight && index === focusedIndex
                                    ? 'border-yellow ring-yellow bg-gunmetal! text-white! ring-2'
                                    : ''
                            }`}
                        >
                            <span>{listItem}</span>
                            {listIcons && listIcons[index] && (
                                <span className="ml-2 flex items-center">{listIcons[index]}</span>
                            )}
                        </button>
                    );
                })}

                {message && (
                    <p
                        role="alert"
                        className="p-2 text-sm text-gray-500"
                    >
                        {message}
                    </p>
                )}
            </Popover>
        </>
    );
};
