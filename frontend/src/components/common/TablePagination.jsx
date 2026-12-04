import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export const DEFAULT_PAGE_SIZE = 10;

/**
 * Slice a list into a single page of `pageSize` items and return safe bounds metadata.
 */
export const paginateItems = (items = [], currentPage = 1, pageSize = DEFAULT_PAGE_SIZE) => {
  const safeList = Array.isArray(items) ? items : [];
  const totalItems = safeList.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, Number(currentPage) || 1), totalPages);
  const startIndex = (safePage - 1) * pageSize;
  const paginatedItems = safeList.slice(startIndex, startIndex + pageSize);
  const endIndex = Math.min(startIndex + pageSize, totalItems);
  return {
    paginatedItems,
    currentPage: safePage,
    totalPages,
    totalItems,
    startIndex,
    endIndex,
  };
};

const buildPageNumbers = (currentPage, totalPages) => {
  const pages = [];
  if (totalPages <= 7) {
    for (let i = 1; i <= totalPages; i += 1) pages.push(i);
    return pages;
  }
  pages.push(1);
  if (currentPage > 3) pages.push('...');
  for (let i = Math.max(2, currentPage - 1); i <= Math.min(totalPages - 1, currentPage + 1); i += 1) {
    pages.push(i);
  }
  if (currentPage < totalPages - 2) pages.push('...');
  pages.push(totalPages);
  return pages;
};

/**
 * Standardized Government-green pagination footer bar (10 records per page by default).
 */
export const TablePagination = ({
  totalItems,
  currentPage,
  pageSize = DEFAULT_PAGE_SIZE,
  onPageChange,
  isRTL = false,
  className = '',
  itemLabel = 'records',
}) => {
  if (!totalItems) return null;

  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
  const safePage = Math.min(Math.max(1, currentPage), totalPages);
  const startIndex = (safePage - 1) * pageSize + 1;
  const endIndex = Math.min(safePage * pageSize, totalItems);
  const pages = buildPageNumbers(safePage, totalPages);

  return (
    <div
      className={`bg-white px-4 py-3 border-t border-[#E2E8F0] flex flex-col sm:flex-row items-center justify-between gap-3 ${className}`}
    >
      <div className="text-xs text-[#64748B] font-medium">
        {isRTL ? 'ریکارڈز:' : 'Showing'}{' '}
        <span className="font-bold text-[#0F172A]">{startIndex}</span> –{' '}
        <span className="font-bold text-[#0F172A]">{endIndex}</span>{' '}
        {isRTL ? 'از' : 'of'}{' '}
        <span className="font-bold text-[#0F172A]">{totalItems}</span>{' '}
        {!isRTL && itemLabel}
        <span className="ml-1.5 text-[11px] text-[#64748B]">({pageSize}/page)</span>
      </div>

      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(safePage - 1, 1))}
          disabled={safePage === 1}
          className="px-2.5 py-1.5 rounded-md text-xs font-semibold bg-white border border-[#CBD5E1] text-[#334155] hover:bg-[#F1F5F9] disabled:opacity-40 cursor-pointer flex items-center gap-1"
        >
          <ChevronLeft className={`h-3.5 w-3.5 ${isRTL ? 'rotate-180' : ''}`} />
          <span>{isRTL ? 'پچھلا' : 'Previous'}</span>
        </button>

        <div className="flex items-center gap-1">
          {pages.map((page, idx) =>
            page === '...' ? (
              <span key={`ellipsis-${idx}`} className="px-2 py-1 text-[#64748B] text-xs font-semibold">
                ...
              </span>
            ) : (
              <button
                key={page}
                type="button"
                onClick={() => onPageChange(page)}
                className={`min-w-7 h-7 px-2 rounded-md text-xs font-semibold transition cursor-pointer ${
                  safePage === page
                    ? 'bg-[#064E3B] text-white'
                    : 'bg-white hover:bg-[#ECFDF5] text-[#334155] border border-[#CBD5E1]'
                }`}
              >
                {page}
              </button>
            )
          )}
        </div>

        <button
          type="button"
          onClick={() => onPageChange(Math.min(safePage + 1, totalPages))}
          disabled={safePage === totalPages}
          className="px-2.5 py-1.5 rounded-md text-xs font-semibold bg-white border border-[#CBD5E1] text-[#334155] hover:bg-[#F1F5F9] disabled:opacity-40 cursor-pointer flex items-center gap-1"
        >
          <span>{isRTL ? 'اگلا' : 'Next'}</span>
          <ChevronRight className={`h-3.5 w-3.5 ${isRTL ? 'rotate-180' : ''}`} />
        </button>
      </div>
    </div>
  );
};
