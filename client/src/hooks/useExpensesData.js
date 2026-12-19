import { useState, useEffect, useCallback } from 'react';
import api from '../services/api';

const DEFAULT_CATEGORIES = [
  'Food',
  'Groceries',
  'Transport',
  'Shopping',
  'Bills',
  'Education',
  'Entertainment',
  'Healthcare',
  'Subscriptions',
  'Other',
];

/**
 * Reusable hook for fetching expenses, monthly budget summary, and category options.
 */
export function useExpensesData({
  selectedDate,
  selectedCategory,
  selectedPaymentMethod,
  search,
  sortBy,
  sortOrder,
}) {
  const [loading, setLoading] = useState(true);
  const [expenses, setExpenses] = useState([]);
  const [summary, setSummary] = useState(null);
  const [categoriesBreakdown, setCategoriesBreakdown] = useState([]);
  const [expenseCategories, setExpenseCategories] = useState(DEFAULT_CATEGORIES);

  useEffect(() => {
    api
      .get('/categories', { params: { type: 'expense' } })
      .then(({ data }) => {
        const names = (data.categories || []).map((c) => c.name);
        if (names.length > 0) setExpenseCategories(names);
      })
      .catch(() => {});
  }, []);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const [expRes, sumRes] = await Promise.all([
        api.get('/expenses', {
          params: {
            month: selectedDate.month,
            year: selectedDate.year,
            category: selectedCategory !== 'All' ? selectedCategory : undefined,
            paymentMethod: selectedPaymentMethod !== 'All' ? selectedPaymentMethod : undefined,
            search: search.trim() || undefined,
            sortBy,
            order: sortOrder,
          },
        }),
        api.get('/expenses/summary', {
          params: {
            month: selectedDate.month,
            year: selectedDate.year,
          },
        }),
      ]);

      setExpenses(expRes.data.expenses || []);
      setSummary(sumRes.data);
      setCategoriesBreakdown(sumRes.data.categories || []);
    } catch (err) {
      console.error('Failed to fetch expenses data:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedDate, selectedCategory, selectedPaymentMethod, search, sortBy, sortOrder]);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchData();
    }, search ? 300 : 0);
    return () => clearTimeout(timer);
  }, [fetchData, search]);

  return {
    loading,
    expenses,
    summary,
    categoriesBreakdown,
    expenseCategories,
    fetchData,
  };
}
