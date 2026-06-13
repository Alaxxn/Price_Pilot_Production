import { Link } from "react-router";
import Logo from "/PP_up.svg";
import { ValidRoutes } from "./ValidRoutes";
import "./css/home.css";

export function HomePage() {
  return (
    <div className="home-page">
      <img src={Logo} className="home-logo" alt="Price Pilot Logo" />
      <h1 className="home-title">Price Pilot</h1>
      <p className="home-subtitle">Find out what your item is worth on eBay in seconds.</p>
      <Link to={ValidRoutes.UPLOAD} className="home-cta">
        Analyze an Item →
      </Link>
    </div>
  );
}
