
import "./auth.css";

function AuthLayout({ children, page = "login" }) {
  return (
    <main className="auth-page">
      <section className="auth-brand-panel">
        <div className="brand-content">
          <div className="brand-logo">
            <span className="brand-icon">F</span>
            <span>FinFlow</span>
          </div>

          <div className="brand-message">
            <span className="brand-tagline">
              SMARTER BANKING. BETTER CONTROL.
            </span>

            <h1>
              Your money.
              <br />
              Your future.
              <br />
              <span>In control.</span>
            </h1>

            <p>
              Manage your finances, track transactions and
              make smarter financial decisions with FinFlow.
            </p>
          </div>

          <div className="brand-bottom">
            <div className="brand-feature">
              <span>✓</span>
              Secure account access
            </div>
            <div className="brand-feature">
              <span>✓</span>
              Simple financial management
            </div>
          </div>
        </div>

        <div className="brand-decoration decoration-one" />
        <div className="brand-decoration decoration-two" />
      </section>

      <section className="auth-form-panel">
        <div className="auth-mobile-logo">
          <span className="brand-icon">F</span>
          FinFlow
        </div>

        <div className="auth-form-wrapper">
          {children}
        </div>

        <footer className="auth-footer">
          © {new Date().getFullYear()} FinFlow. All rights reserved.
        </footer>
      </section>
    </main>
  );
}

export default AuthLayout;
