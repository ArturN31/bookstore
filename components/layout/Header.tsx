'use client';

import Image from 'next/image';
import logo from '@/public/logo.jpg';
import { UserNavbar } from '@/components/layout/UserNavbar/UserNavbar';
import Link from 'next/link';
import { FilterBar } from '@/components/layout/FilterBar/FilterBar';
import { useEffect, useState, useRef } from 'react';

export const Header = () => {
    const [isVisible, setIsVisible] = useState<boolean>(true);
    const lastScrollY = useRef<number>(0);
    const headerRef = useRef<HTMLElement>(null);

    useEffect(() => {
        const updateHeaderHeight = () => {
            if (headerRef.current) {
                const height = headerRef.current.getBoundingClientRect().height;
                document.documentElement.style.setProperty('--header-height', `${height}px`);
            }
        };

        updateHeaderHeight();

        const resizeObserver = new ResizeObserver(updateHeaderHeight);
        if (headerRef.current) resizeObserver.observe(headerRef.current);

        return () => resizeObserver.disconnect();
    }, []);

    useEffect(() => {
        const handleScroll = () => {
            const currentScrollY = window.scrollY;

            if (headerRef.current?.contains(document.activeElement)) {
                setIsVisible(true);
            } else if (currentScrollY <= 50) {
                setIsVisible(true);
            } else if (currentScrollY > lastScrollY.current && currentScrollY > 100) {
                setIsVisible(false);
            } else if (currentScrollY < lastScrollY.current) {
                setIsVisible(true);
            }

            lastScrollY.current = currentScrollY;
        };

        const handleFocusIn = (event: FocusEvent) => {
            if (headerRef.current?.contains(event.target as Node)) setIsVisible(true);
        };

        window.addEventListener('scroll', handleScroll, { passive: true });
        document.addEventListener('focusin', handleFocusIn);

        return () => {
            window.removeEventListener('scroll', handleScroll);
            document.removeEventListener('focusin', handleFocusIn);
        };
    }, []);

    return (
        <header
            ref={headerRef}
            className={`fixed top-0 right-0 left-0 z-45 transition-transform duration-300 ease-in-out ${
                isVisible ? 'translate-y-0' : '-translate-y-full'
            }`}
        >
            <nav data-testid="header">
                <div className="bg-gunmetal grid justify-center gap-8 select-none lg:flex lg:justify-between lg:gap-0">
                    <div className="grid items-center gap-0 px-5 md:flex md:gap-5">
                        <Link
                            data-testid="header-logo"
                            aria-label="Books 4 You Home"
                            className="flex shrink-0 rounded-full hover:cursor-pointer"
                            href="/"
                        >
                            <Image
                                className="m-auto rounded-full"
                                src={logo}
                                width={150}
                                height={150}
                                alt="Books 4 You Logo"
                                priority
                                fetchPriority="high"
                                decoding="sync"
                            />
                        </Link>
                        <div className="text-center text-3xl text-white">
                            <p>Easy Reading,</p>
                            <p>Endless Possibilities.</p>
                        </div>
                    </div>
                    <div className="grid items-center px-8 pb-8 lg:pb-0">
                        <UserNavbar />
                    </div>
                </div>
                <div className="bg-moonstone">
                    <FilterBar />
                </div>
            </nav>
        </header>
    );
};
