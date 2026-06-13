import { useActionState } from "react";
import { Link, useNavigate } from "react-router";
import { ValidRoutes } from "./ValidRoutes";
import Logo from "/PP_up.svg";
import "./css/auth.css";

const API = "http://localhost:8000";

export function LoginPage({ isRegistering, updateUser, updateLogin, updateToken }) {
  const navigate = useNavigate();

  async function handleRegister(email, password) {
    const res = await fetch(`${API}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    if (res.ok) {
      const data = await res.json();
      localStorage.setItem("auth_token", data.access_token);
      localStorage.setItem("auth_email", data.email);
      updateLogin(true);
      updateUser(data.email);
      updateToken(data.access_token);
      navigate(ValidRoutes.UPLOAD);
      return { error: false, message: `Welcome, ${data.email}` };
    }
    const err = await res.json();
    return { error: true, message: err.detail || "Registration failed." };
  }

  async function handleLogin(email, password) {
    const res = await fetch(`${API}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password }),
    });
    if (res.ok) {
      const data = await res.json();
      localStorage.setItem("auth_token", data.access_token);
      localStorage.setItem("auth_email", data.email);
      updateLogin(true);
      updateUser(data.email);
      updateToken(data.access_token);
      navigate(ValidRoutes.UPLOAD);
      return { error: false, message: `Welcome back, ${data.email}` };
    }
    const err = await res.json();
    return { error: true, message: err.detail || "Login failed." };
  }

  const [result, submitAction, isPending] = useActionState(
    async (_prev, formData) => {
      const email    = formData.get("email");
      const password = formData.get("password");
      try {
        return isRegistering
          ? await handleRegister(email, password)
          : await handleLogin(email, password);
      } catch {
        return { error: true, message: "Network error. Please try again." };
      }
    },
    null
  );

  return (
    <div className="auth-page">
      <div className="auth-card">
        <img src={Logo} className="auth-logo" alt="Price Pilot" />
        <h1 className="auth-title">{isRegistering ? "Create an account" : "Welcome back"}</h1>
        <p className="auth-subtitle">
          {isRegistering ? "Start analyzing items for free" : "Sign in to your account"}
        </p>

        <form action={submitAction} className="auth-form">
          <div className="auth-field">
            <label className="auth-label">Email</label>
            <input
              className="auth-input"
              name="email"
              type="email"
              placeholder="you@example.com"
              disabled={isPending}
              required
            />
          </div>
          <div className="auth-field">
            <label className="auth-label">Password</label>
            <input
              className="auth-input"
              name="password"
              type="password"
              placeholder="••••••••"
              disabled={isPending}
              required
            />
          </div>

          <div aria-live="polite">
            {isPending && <p className="auth-error">Loading…</p>}
            {result?.message && (
              <p className={result.error ? "auth-error" : "auth-success"}>
                {result.message}
              </p>
            )}
          </div>

          <button className="auth-submit" type="submit" disabled={isPending}>
            {isPending ? "Please wait…" : isRegistering ? "Create account" : "Sign in"}
          </button>
        </form>

        <p className="auth-footer">
          {isRegistering ? (
            <>Already have an account? <Link to={ValidRoutes.LOGIN}>Sign in</Link></>
          ) : (
            <>Don't have an account? <Link to={ValidRoutes.REGISTER}>Sign up</Link></>
          )}
        </p>
      </div>
    </div>
  );
}
