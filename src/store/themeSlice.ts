import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { ColorScheme } from '../theme';

const themeSlice = createSlice({
  name: 'theme',
  initialState: { scheme: 'light' as ColorScheme },
  reducers: {
    schemeSet(state, action: PayloadAction<ColorScheme>) {
      state.scheme = action.payload;
    },
  },
});

export const { schemeSet } = themeSlice.actions;
export const themeReducer = themeSlice.reducer;
