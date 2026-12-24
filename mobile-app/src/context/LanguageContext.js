import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import { TRANSLATIONS } from '../i18n/translations';

const LANG_STORAGE_KEY = 'pp_app_language';
const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState('en');

  useEffect(() => {
    SecureStore.getItemAsync(LANG_STORAGE_KEY)
      .then((saved) => {
        if (saved === 'hi' || saved === 'en') {
          setLanguageState(saved);
        }
      })
      .catch(() => {});
  }, []);

  const setLanguage = useCallback(async (lang) => {
    const next = lang === 'hi' ? 'hi' : 'en';
    setLanguageState(next);
    try {
      await SecureStore.setItemAsync(LANG_STORAGE_KEY, next);
    } catch {
      // ignore storage error
    }
  }, []);

  const t = useCallback(
    (key) => {
      const dict = TRANSLATIONS[language] || TRANSLATIONS.en;
      return dict[key] ?? TRANSLATIONS.en[key] ?? key;
    },
    [language]
  );

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
