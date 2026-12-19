import { useState, useEffect, useCallback } from 'react';
import api from '../services/api';

/**
 * Reusable hook for fetching and managing savings balance, goals, and ledger history.
 */
export function useSavingsData() {
  const [loading, setLoading] = useState(true);
  const [balanceData, setBalanceData] = useState({
    balance: 0,
    totalDeposits: 0,
    totalWithdrawals: 0,
    totalGoalAllocated: 0,
    generalSavings: 0,
    goalsCount: 0,
  });
  const [goals, setGoals] = useState([]);
  const [history, setHistory] = useState([]);
  const [historyFilter, setHistoryFilter] = useState('all');

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const [balRes, goalsRes, histRes] = await Promise.all([
        api.get('/savings/balance'),
        api.get('/savings/goals'),
        api.get('/savings/history', {
          params: {
            type: historyFilter !== 'all' ? historyFilter : undefined,
          },
        }),
      ]);

      setBalanceData(balRes.data);
      setGoals(goalsRes.data.goals || []);
      setHistory(histRes.data.transactions || []);
    } catch (err) {
      console.error('Failed to fetch savings data:', err);
    } finally {
      setLoading(false);
    }
  }, [historyFilter]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return {
    loading,
    balanceData,
    goals,
    history,
    historyFilter,
    setHistoryFilter,
    fetchData,
  };
}
