import { useState } from "react";
import { useDispatch } from "react-redux";
import { Link, useNavigate } from "react-router-dom";

import AuthLayout from "./AuthLayout";
import { setAuth } from "./authSlice";
import { loginUser } from "./authService";

import { getDashboardPath } from
  "../../utils/authRedirect";

import { invalidatePendingRefresh } from
  "../../services/apiClient";

import toast from "react-hot-toast";

function Login() {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const [formData, setFormData] = useState({
    email: "",
    password: "",
  });

  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleChange = (event) => {
    setFormData({
      ...formData,
      [event.target.name]: event.target.value,
    });
  };


  const handleSubmit = async (event) => {
    event.preventDefault();

    if (loading) return;

    try {
      setLoading(true);
      setError("");

      const result = await loginUser({
        email: formData.email.trim(),
        password: formData.password,
      });

      const { accessToken, user } = result;

      if (!accessToken || !user?.role) {
        throw new Error("Invalid login response");
      }

      invalidatePendingRefresh();

      dispatch(
        setAuth({
          accessToken,
          user,
        })
      );

      toast.success(`Welcome back, ${user.name}!`);

      navigate(getDashboardPath(user.role), {
        replace: true,
      });

    } catch (error) {
      const message =
        error.response?.data?.message ||
        error.message ||
        "Unable to login";

      setError(message);
      toast.error(message);

    } finally {
      setLoading(false);
    }
  };


  return (
    <AuthLayout page="login">
      <div className="auth-heading">
        <span className="auth-eyebrow">WELCOME BACK</span>
        <h2>Sign in to FinFlow</h2>
        <p>Enter your details to access your account.</p>
      </div>

      {error && (
        <div className="auth-alert" role="alert">
          <span>!</span>
          {error}
        </div>
      )}

      <form className="auth-form" onSubmit={handleSubmit}>
        <div className="form-group">
          <label htmlFor="email">Email address</label>

          <input
            id="email"
            type="email"
            name="email"
            placeholder="you@example.com"
            value={formData.email}
            onChange={handleChange}
            autoComplete="email"
            required
          />
        </div>

        <div className="form-group">
          <label htmlFor="password">Password</label>

          <div className="password-field">
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              name="password"
              placeholder="Enter your password"
              value={formData.password}
              onChange={handleChange}
              autoComplete="current-password"
              required
            />

            <button
              type="button"
              className="password-toggle"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={
                showPassword ? "Hide password" : "Show password"
              }
            >
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>
        </div>

        <div className="auth-options">
          <label className="remember-option">
            <input type="checkbox" />
            <span>Remember me</span>
          </label>

          <Link to="/forgot-password" className="auth-link">
            Forgot password?
          </Link>
        </div>

        <button
          type="submit"
          className="auth-submit"
          disabled={loading}
        >
          {loading ? (
            <>
              <span className="button-spinner" />
              Signing in...
            </>
          ) : (
            <>
              Sign in
              <span aria-hidden="true">→</span>
            </>
          )}
        </button>
      </form>

      <div className="auth-divider">
        <span>NEW TO FINFLOW?</span>
      </div>

      <p className="auth-switch">
        Don't have an account?
        <Link to="/register"> Create an account</Link>
      </p>

      <div className="security-note">
        <span>♢</span>
        Your account is protected with secure authentication.
      </div>
    </AuthLayout>
  );
}

export default Login;
