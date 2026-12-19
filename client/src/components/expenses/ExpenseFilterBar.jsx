import React from 'react';
import { Search, ArrowUpDown } from 'lucide-react';

export const ExpenseFilterBar = ({
  search,
  setSearch,
  selectedCategory,
  setSelectedCategory,
  expenseCategories = [],
  selectedPaymentMethod,
  setSelectedPaymentMethod,
  paymentMethods = [],
  sortBy,
  setSortBy,
  sortOrder,
  setSortOrder,
}) => {
  return (
    <div className="p-3.5 sm:p-4 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border-subtle)] space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {/* Search */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[var(--color-text-subtle)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search expenses..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder-[var(--color-text-subtle)] focus:outline-none focus:border-[var(--color-primary)] transition-colors"
          />
        </div>

        {/* Category Filter */}
        <div>
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-2.5 py-1.5 text-xs text-[var(--color-text)] focus:outline-none focus:border-[var(--color-primary)] cursor-pointer"
          >
            <option value="All" className="bg-[var(--color-surface)]">All Categories</option>
            {expenseCategories.map((cat) => (
              <option key={cat} value={cat} className="bg-[var(--color-surface)]">
                {cat}
              </option>
            ))}
          </select>
        </div>

        {/* Payment Method Filter */}
        <div>
          <select
            value={selectedPaymentMethod}
            onChange={(e) => setSelectedPaymentMethod(e.target.value)}
            className="w-full bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-2.5 py-1.5 text-xs text-[var(--color-text)] focus:outline-none focus:border-[var(--color-primary)] cursor-pointer"
          >
            <option value="All" className="bg-[var(--color-surface)]">All Payment Methods</option>
            {paymentMethods.map((pm) => (
              <option key={pm} value={pm} className="bg-[var(--color-surface)]">
                {pm}
              </option>
            ))}
          </select>
        </div>

        {/* Sort By */}
        <div className="flex gap-2">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="flex-1 bg-[var(--color-bg)] border border-[var(--color-border-strong)] rounded-lg px-2.5 py-1.5 text-xs text-[var(--color-text)] focus:outline-none focus:border-[var(--color-primary)] cursor-pointer"
          >
            <option value="date" className="bg-[var(--color-surface)]">Date</option>
            <option value="amount" className="bg-[var(--color-surface)]">Amount</option>
            <option value="title" className="bg-[var(--color-surface)]">Title</option>
          </select>

          <button
            onClick={() => setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')}
            className="p-1.5 rounded-lg bg-[var(--color-bg)] border border-[var(--color-border-muted)] text-[var(--color-text-muted)] hover:text-white"
            title="Toggle sort direction"
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
};

export default ExpenseFilterBar;
