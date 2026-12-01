import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, type ReactNode } from 'react';
import { refreshSheetStyles } from './DraggableBottomSheet';
import { refreshHallStyles } from './HallHeroBanner';
import { refreshProfileStyles } from './MemberProfileSheet';
import { applyPalette, type ColorScheme } from './theme';
import { useAppDispatch, useAppSelector } from './store';
import { schemeSet } from './store/themeSlice';
import { refreshChromeStyles } from './ui';

const KEY = 'ap.theme';

function paint(scheme: ColorScheme) {
  applyPalette(scheme);
  refreshChromeStyles();
  refreshSheetStyles();
  refreshHallStyles();
  refreshProfileStyles();
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const dispatch = useAppDispatch();
  useEffect(() => {
    void AsyncStorage.getItem(KEY).then((saved) => {
      if (saved !== 'dark' && saved !== 'light') return;
      paint(saved);
      dispatch(schemeSet(saved));
    });
  }, [dispatch]);
  return children;
}

export function useTheme() {
  const scheme = useAppSelector((state) => state.theme.scheme);
  const dispatch = useAppDispatch();
  const setScheme = (next: ColorScheme) => {
    paint(next);
    dispatch(schemeSet(next));
    void AsyncStorage.setItem(KEY, next);
  };
  return { scheme, setScheme };
}
