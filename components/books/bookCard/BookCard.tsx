'use client';

import { Card } from '@mui/material';
import Link from 'next/link';
import { BookCardHeader } from './BookCardHeader';
import { BookCardBody } from './BookCardBody';
import { BookCardFooter } from './BookCardFooter';

export const BookCard = ({ book }: { book: Book }) => {
    const isOutOfStock = book.stock_quantity === 0;

    return (
        <Card
            component="article"
            className={`group relative flex h-full w-full flex-col overflow-hidden bg-white transition-all duration-500 hover:shadow-2xl ${isOutOfStock ? 'opacity-90' : 'opacity-100'}`}
            sx={{
                border: '1px solid #f1f5f9',
                borderRadius: '20px',
                boxShadow: '0 10px 30px -15px rgba(0,0,0,0.07)',
                '&:hover': { transform: 'translateY(-6px)' },
            }}
        >
            <BookCardHeader book={book} />
            <Link
                href={`/book/${book.id}`}
                aria-label={`View ${book.title} by ${book.author}`}
                className="flex min-h-0 flex-1 cursor-pointer flex-col focus-visible:z-10 focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-indigo-600"
            >
                <BookCardBody book={book} />
            </Link>
            <BookCardFooter book={book} />
        </Card>
    );
};
