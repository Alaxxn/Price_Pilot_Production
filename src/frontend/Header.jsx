import { NavLink, Link } from "react-router";
import { ValidRoutes } from "./ValidRoutes";
import Logo from "/PP_up.svg";
import "./css/header.css";

export function Header({ user, isLoggedIn, onLogout }) {
  return (
    <header className="header">
      <Link to={ValidRoutes.HOME} className="header-brand">
        <img src={Logo} className="header-brand-logo" alt="Price Pilot" />
        Price Pilot
      </Link>

      {isLoggedIn && (
        <nav className="header-nav">
          <NavLink
            to={ValidRoutes.UPLOAD}
            className={({ isActive }) => "header-link" + (isActive ? " active" : "")}
          >
            Analyze
          </NavLink>
          <NavLink
            to={ValidRoutes.PROFILE}
            className={({ isActive }) => "header-link" + (isActive ? " active" : "")}
          >
            History
          </NavLink>
        </nav>
      )}

      <div className="header-actions">
        {isLoggedIn ? (
          <>
            <span className="header-email">{user}</span>
            <button className="header-btn-ghost" onClick={onLogout}>Log out</button>
          </>
        ) : (
          <>
            <Link to={ValidRoutes.LOGIN} className="header-btn-ghost">Log in</Link>
            <Link to={ValidRoutes.REGISTER} className="header-btn-primary">Sign up</Link>
          </>
        )}
      </div>
    </header>
  );
}
