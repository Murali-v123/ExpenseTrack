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
    <div className="p-3.5 sm:p-4 rounded-xl bg-[#1a1a1a] border border-[#262626] space-y-3">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
        {/* Search */}
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[#6b7280] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search expenses..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full bg-[#141414] border border-[#7a7a7a] rounded-lg pl-8 pr-3 py-1.5 text-xs text-white placeholder-[#6b7280] focus:outline-none focus:border-[#10b981] transition-colors"
          />
        </div>

        {/* Category Filter */}
        <div>
          <select
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            className="w-full bg-[#141414] border border-[#7a7a7a] rounded-lg px-2.5 py-1.5 text-xs text-[#f5f5f5] focus:outline-none focus:border-[#10b981] cursor-pointer"
          >
            <option value="All" className="bg-[#1a1a1a]">All Categories</option>
            {expenseCategories.map((cat) => (
              <option key={cat} value={cat} className="bg-[#1a1a1a]">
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
            className="w-full bg-[#141414] border border-[#7a7a7a] rounded-lg px-2.5 py-1.5 text-xs text-[#f5f5f5] focus:outline-none focus:border-[#10b981] cursor-pointer"
          >
            <option value="All" className="bg-[#1a1a1a]">All Payment Methods</option>
            {paymentMethods.map((pm) => (
              <option key={pm} value={pm} className="bg-[#1a1a1a]">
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
            className="flex-1 bg-[#141414] border border-[#7a7a7a] rounded-lg px-2.5 py-1.5 text-xs text-[#f5f5f5] focus:outline-none focus:border-[#10b981] cursor-pointer"
          >
            <option value="date" className="bg-[#1a1a1a]">Date</option>
            <option value="amount" className="bg-[#1a1a1a]">Amount</option>
            <option value="title" className="bg-[#1a1a1a]">Title</option>
          </select>

          <button
            onClick={() => setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc')}
            className="p-1.5 rounded-lg bg-[#141414] border border-[#2e2e2e] text-[#9ca3af] hover:text-white"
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
