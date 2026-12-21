
import {
  createSlice,
  createAsyncThunk,
} from "@reduxjs/toolkit";

import { clearAuth } from "../auth/authSlice";

import * as adminService from "./adminService";

const getErrorMessage = (error) =>
  error.response?.data?.message ||
  error.message ||
  "Something went wrong";

// Fetch users
export const fetchUsers = createAsyncThunk(
  "admin/fetchUsers",
  async (params, { rejectWithValue, signal }) => {
    try {
      return await adminService.getUsers(params, signal);
    } catch (error) {
      return rejectWithValue(getErrorMessage(error));
    }
  }
);

// Fetch dashboard statistics
export const fetchAdminStats = createAsyncThunk(
  "admin/fetchAdminStats",
  async (_, { rejectWithValue }) => {
    try {
      return await adminService.getAdminStats();
    } catch (error) {
      return rejectWithValue(getErrorMessage(error));
    }
  }
);

// Block or activate user
export const changeUserStatus = createAsyncThunk(
  "admin/changeUserStatus",
  async ({ id, status }, { rejectWithValue }) => {
    try {
      return await adminService.updateUserStatus(id, status);
    } catch (error) {
      return rejectWithValue(getErrorMessage(error));
    }
  }
);

// Promote user
export const changeUserRole = createAsyncThunk(
  "admin/changeUserRole",
  async ({ id, role }, { rejectWithValue }) => {
    try {
      return await adminService.updateUserRole(id, role);
    } catch (error) {
      return rejectWithValue(getErrorMessage(error));
    }
  }
);

const initialState = {
  users: [],
  stats: null,

  pagination: {
    currentPage: 1,
    limit: 10,
    totalUsers: 0,
    totalPages: 0,
    hasNextPage: false,
    hasPreviousPage: false,
  },

  loading: false,
  statsLoading: false,
  actionLoading: false,

  error: null,
  statsError: null,

  currentRequestId: null,
  statsRequestId: null,
};

const adminSlice = createSlice({
  name: "admin",

  initialState,

  reducers: {
    clearAdminError: (state) => {
      state.error = null;
      state.statsError = null;
    },
  },

  extraReducers: (builder) => {
    builder

      // Fetch users
      .addCase(fetchUsers.pending, (state, action) => {
        state.loading = true;
        state.error = null;
        state.currentRequestId = action.meta.requestId;
      })

      .addCase(fetchUsers.fulfilled, (state, action) => {
        if (
          state.currentRequestId !== action.meta.requestId
        ) return;

        state.loading = false;
        state.users = action.payload.data;
        state.pagination = action.payload.pagination;
        state.currentRequestId = null;
      })

      .addCase(fetchUsers.rejected, (state, action) => {
        if (
          state.currentRequestId !== action.meta.requestId
        ) return;

        state.loading = false;
        state.currentRequestId = null;

        if (!action.meta.aborted) {
          state.error = action.payload || action.error.message;
        }
      })

      // Dashboard statistics
      .addCase(fetchAdminStats.pending, (state, action) => {
        state.statsLoading = true;
        state.statsError = null;
        state.statsRequestId = action.meta.requestId;
      })

      .addCase(fetchAdminStats.fulfilled, (state, action) => {
        if (
          state.statsRequestId !== action.meta.requestId
        ) return;

        state.statsLoading = false;
        state.stats = action.payload.data;
        state.statsRequestId = null;
      })

      .addCase(fetchAdminStats.rejected, (state, action) => {
        if (
          state.statsRequestId !== action.meta.requestId
        ) return;

        state.statsLoading = false;
        state.statsError = action.payload;
        state.statsRequestId = null;
      })

      // Change status
      .addCase(changeUserStatus.pending, (state) => {
        state.actionLoading = true;
      })

      .addCase(changeUserStatus.fulfilled, (state) => {
        state.actionLoading = false;
      })

      .addCase(changeUserStatus.rejected, (state) => {
        state.actionLoading = false;
      })

      // Change role
      .addCase(changeUserRole.pending, (state) => {
        state.actionLoading = true;
      })

      .addCase(changeUserRole.fulfilled, (state) => {
        state.actionLoading = false;
      })

      .addCase(changeUserRole.rejected, (state) => {
        state.actionLoading = false;
      })

      // Clear sensitive admin data on logout
      .addCase(clearAuth, () => initialState);
  },
});

export const { clearAdminError } = adminSlice.actions;

export default adminSlice.reducer;
