
import { useState, useEffect } from "react";
import { useDispatch } from "react-redux";
import { useNavigate } from "react-router-dom";

import {
  UserRound,
  Mail,
  ShieldCheck,
  LockKeyhole,
  CalendarDays,
  Eye,
  EyeOff,
  Save,
  LoaderCircle,
} from "lucide-react";

import toast from "react-hot-toast";

import {
  getMyProfile,
  updateMyProfile,
  changeMyPassword,
} from "./profileService";

import {
  setUser,
  clearAuth,
} from "../auth/authSlice";

import {
  invalidatePendingRefresh,
} from "../../services/apiClient";

import "./profile.css";

const initialPasswords = {
  currentPassword: "",
  newPassword: "",
  confirmPassword: "",
};

const getErrorMessage = (error) =>
  error.response?.data?.errors?.[0]?.message ||
  error.response?.data?.message ||
  error.message ||
  "Something went wrong.";

function PasswordField({
  label,
  name,
  value,
  autoComplete,
  onChange,
}) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="ff-profile-field">
      <label htmlFor={name}>{label}</label>

      <div className="ff-profile-password">
        <input
          id={name}
          name={name}
          type={visible ? "text" : "password"}
          value={value}
          onChange={onChange}
          autoComplete={autoComplete}
          placeholder={`Enter ${label.toLowerCase()}`}
          maxLength={72}
          required
        />

        <button
          type="button"
          aria-label={
            visible ? `Hide ${label}` : `Show ${label}`
          }
          aria-pressed={visible}
          onClick={() => setVisible((prev) => !prev)}
        >
          {visible
            ? <EyeOff size={18} />
            : <Eye size={18} />}
        </button>
      </div>
    </div>
  );
}

export default function Profile() {
  const dispatch = useDispatch();
  const navigate = useNavigate();

  const [profile, setProfile] = useState(null);
  const [name, setName] = useState("");

  const [passwords, setPasswords] =
    useState(initialPasswords);

  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const [error, setError] = useState("");
  const [profileError, setProfileError] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  // Fetch profile when the page opens
  useEffect(() => {
    const controller = new AbortController();

    const loadProfile = async () => {
      setLoading(true);
      setError("");

      try {
        const data = await getMyProfile(controller.signal);

        if (controller.signal.aborted) return;

        setProfile(data);
        setName(data.name);
        dispatch(setUser(data));

      } catch (err) {
        if (!controller.signal.aborted) {
          setError(getErrorMessage(err));
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };

    loadProfile();

    return () => controller.abort();
  }, [dispatch, reloadKey]);

  // Update profile
  const handleUpdateProfile = async (event) => {
    event.preventDefault();

    if (savingProfile || savingPassword) return;

    setProfileError("");

    try {
      setSavingProfile(true);

      const result = await updateMyProfile({
        name: name.trim(),
      });

      setProfile(result.data);
      setName(result.data.name);

      // Header and sidebar profile update immediately
      dispatch(setUser(result.data));

      toast.success(result.message);

    } catch (err) {
      setProfileError(getErrorMessage(err));
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordChange = (event) => {
    const { name, value } = event.target;

    setPasswords((prev) => ({
      ...prev,
      [name]: value,
    }));
  };

  // Change password
  const handleUpdatePassword = async (event) => {
    event.preventDefault();

    if (savingPassword || savingProfile) return;

    setPasswordError("");

    if (passwords.newPassword !== passwords.confirmPassword) {
      setPasswordError("Passwords do not match");
      return;
    }

    if (passwords.currentPassword === passwords.newPassword) {
      setPasswordError("New password must be different");
      return;
    }

    try {
      setSavingPassword(true);

      const result = await changeMyPassword({
        currentPassword: passwords.currentPassword,
        newPassword: passwords.newPassword,
      });

      setPasswords(initialPasswords);

      invalidatePendingRefresh();

      // Reset auth state and admin state
      dispatch(clearAuth());

      toast.success(result.message);

      navigate("/login", { replace: true });

    } catch (err) {
      setPasswordError(getErrorMessage(err));
    } finally {
      setSavingPassword(false);
    }
  };

  if (loading) {
    return (
      <div className="ff-profile-loading" role="status">
        <LoaderCircle
          size={32}
          className="ff-profile-spin"
        />
        <p>Loading your profile...</p>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="ff-profile-loading">
        <p role="alert">
          {error || "Unable to load profile."}
        </p>

        <button
          className="ff-profile-primary"
          onClick={() => setReloadKey((prev) => prev + 1)}
        >
          Try again
        </button>
      </div>
    );
  }

  const initials = profile.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0].toUpperCase())
    .join("");

  const joinedDate = profile.createdAt
    ? new Intl.DateTimeFormat("en-IN", {
        day: "2-digit",
        month: "long",
        year: "numeric",
      }).format(new Date(profile.createdAt))
    : "—";

  const accountType = profile.role === "ADMIN"
    ? "Administrator"
    : "Personal Account";

  return (
    <main className="ff-profile-page">

      <header className="ff-profile-heading">
        <h1>My Profile</h1>
        <p>Manage your personal information and account security.</p>
      </header>

      {/* Account overview */}
      <section className="ff-profile-hero">

        <div className="ff-profile-hero-info">

          <div className="ff-profile-avatar">
            {initials}
          </div>

          <div className="ff-profile-identity">
            <h2>{profile.name}</h2>
            <p>{profile.email}</p>

            <div className="ff-profile-badges">
              <span className="ff-profile-role">
                <ShieldCheck size={14} />
                {accountType}
              </span>

              <span
                className={`ff-profile-status ${
                  profile.status.toLowerCase()
                }`}
              >
                {profile.status}
              </span>
            </div>
          </div>

        </div>

        <div className="ff-profile-meta">
          <CalendarDays size={19} />

          <div>
            <span>Member since</span>
            <strong>{joinedDate}</strong>
          </div>
        </div>

      </section>

      <div className="ff-profile-grid">

        {/* Personal information */}
        <section className="ff-profile-card">

          <div className="ff-profile-card-heading">
            <div className="ff-profile-icon">
              <UserRound size={22} />
            </div>

            <div>
              <h2>Personal information</h2>
              <p>Update your basic account details.</p>
            </div>
          </div>

          {profileError && (
            <div className="ff-profile-error" role="alert">
              {profileError}
            </div>
          )}

          <form
            className="ff-profile-form"
            onSubmit={handleUpdateProfile}
          >
            <div className="ff-profile-field">
              <label htmlFor="profile-name">
                Full name
              </label>

              <input
                id="profile-name"
                type="text"
                value={name}
                onChange={(event) =>
                  setName(event.target.value)
                }
                autoComplete="name"
                minLength={2}
                maxLength={80}
                required
              />
            </div>

            <div className="ff-profile-field">
              <label htmlFor="profile-email">
                Email address
              </label>

              <div className="ff-profile-readonly">
                <Mail size={18} />

                <input
                  id="profile-email"
                  value={profile.email}
                  type="email"
                  readOnly
                />
              </div>

              <small>Email changes are not available yet.</small>
            </div>

            <div className="ff-profile-field">
              <label htmlFor="profile-role">
                Account type
              </label>

              <input
                id="profile-role"
                type="text"
                value={accountType}
                readOnly
              />
            </div>

            <div className="ff-profile-card-footer">
              <button
                className="ff-profile-secondary"
                type="button"
                disabled={
                  savingProfile ||
                  savingPassword ||
                  name === profile.name
                }
                onClick={() => {
                  setName(profile.name);
                  setProfileError("");
                }}
              >
                Cancel
              </button>

              <button
                className="ff-profile-primary"
                type="submit"
                disabled={
                  savingProfile ||
                  savingPassword ||
                  name.trim() === profile.name
                }
              >
                {savingProfile ? (
                  <LoaderCircle
                    className="ff-profile-spin"
                    size={17}
                  />
                ) : (
                  <Save size={17} />
                )}

                {savingProfile ? "Saving..." : "Save changes"}
              </button>
            </div>

          </form>
        </section>

        {/* Security */}
        <section className="ff-profile-card">

          <div className="ff-profile-card-heading">
            <div className="ff-profile-icon">
              <LockKeyhole size={22} />
            </div>

            <div>
              <h2>Account security</h2>
              <p>Change your account password.</p>
            </div>
          </div>

          {passwordError && (
            <div className="ff-profile-error" role="alert">
              {passwordError}
            </div>
          )}

          <form
            className="ff-profile-form"
            onSubmit={handleUpdatePassword}
          >
            <PasswordField
              label="Current password"
              name="currentPassword"
              value={passwords.currentPassword}
              autoComplete="current-password"
              onChange={handlePasswordChange}
            />

            <PasswordField
              label="New password"
              name="newPassword"
              value={passwords.newPassword}
              autoComplete="new-password"
              onChange={handlePasswordChange}
            />

            <PasswordField
              label="Confirm password"
              name="confirmPassword"
              value={passwords.confirmPassword}
              autoComplete="new-password"
              onChange={handlePasswordChange}
            />

            <p className="ff-profile-hint">
              Use at least 8 characters, including uppercase,
              lowercase, a number and a special character.
            </p>

            <div className="ff-profile-security-note">
              <ShieldCheck size={20} />

              <span>
                Changing your password will sign you out
                of all existing sessions.
              </span>
            </div>

            <button
              className="ff-profile-primary"
              type="submit"
              disabled={savingPassword || savingProfile}
            >
              {savingPassword ? (
                <LoaderCircle
                  size={17}
                  className="ff-profile-spin"
                />
              ) : (
                <LockKeyhole size={17} />
              )}

              {savingPassword
                ? "Updating..."
                : "Update password"}
            </button>

          </form>
        </section>

      </div>
    </main>
  );
}
