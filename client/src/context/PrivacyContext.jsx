import React, { createContext, useContext, useState, useEffect } from 'react';
import { formatCurrency } from '../utils/currency';

const PrivacyContext = createContext(null);

export const PrivacyProvider = ({ children }) => {
  const [privacyMode, setPrivacyMode] = useState(() => {
    return localStorage.getItem('expensetrack_privacy_mode') === 'true';
  });

  const togglePrivacyMode = () => {
    setPrivacyMode((prev) => {
      const next = !prev;
      localStorage.setItem('expensetrack_privacy_mode', String(next));
      return next;
    });
  };

  /**
   * Format money that masks with bullet points when privacyMode is enabled
   */
  const formatMoney = (amount, currencyCode = 'INR', showDecimal = false) => {
    if (privacyMode) {
      const symbol = currencyCode === 'INR' ? '₹' : '$';
      return `${symbol}•••••`;
    }
    return formatCurrency(amount, currencyCode, showDecimal);
  };

  return (
    <PrivacyContext.Provider
      value={{
        privacyMode,
        togglePrivacyMode,
        formatMoney,
      }}
    >
      {children}
    </PrivacyContext.Provider>
  );
};

export const usePrivacy = () => {
  const context = useContext(PrivacyContext);
  if (!context) {
    throw new Error('usePrivacy must be used within a PrivacyProvider');
  }
  return context;
};
