
import { createSlice } from "@reduxjs/toolkit";

const initialState = {
  user: null,
  accessToken: null,
  isAuthenticated: false,
  isInitializing: true,
};

const authSlice = createSlice({
  name: "auth",

  initialState,

  reducers: {
    setAuth: (state, action) => {
      state.user = action.payload.user;
      state.accessToken = action.payload.accessToken;
      state.isAuthenticated = true;
      state.isInitializing = false;
    },

    setAccessToken: (state, action) => {
      state.accessToken = action.payload;
    },

    setUser: (state, action) => {
      state.user = action.payload;
    },

    finishInitialization: (state) => {
      state.isInitializing = false;
    },

    clearAuth: () => ({
      ...initialState,
      isInitializing: false,
    }),
  },
});

export const {
  setAuth,
  setAccessToken,
  setUser,
  finishInitialization,
  clearAuth,
} = authSlice.actions;

export const selectCurrentUser = (state) =>
  state.auth.user;

export const selectIsAuthenticated = (state) =>
  state.auth.isAuthenticated;

export const selectUserRole = (state) =>
  state.auth.user?.role;

export default authSlice.reducer;
