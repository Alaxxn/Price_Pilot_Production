import { useState, useEffect } from "react";
import { Routes, Route } from "react-router";
import { ValidRoutes } from "./ValidRoutes";
import { ProtectedRoute } from "./ProtectedRoute";
import { Header } from "./Header";
import { HomePage } from "./HomePage";
import { Dashboard } from "./Dashboard";
import { HistoryPage } from "./HistoryPage";
import { LoginPage } from "./LoginPage";
import "./css/app.css";

const API = "http://localhost:8000";

function App() {
  const [user, setUser]             = useState("");
  const [authToken, setAuthToken]   = useState("");
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [authReady, setAuthReady]   = useState(false);

  useEffect(() => {
    const token = localStorage.getItem("auth_token");
    const email = localStorage.getItem("auth_email");
    if (!token) { setAuthReady(true); return; }

    fetch(`${API}/api/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then(res => {
        if (res.ok) {
          setAuthToken(token);
          setUser(email || "");
          setIsLoggedIn(true);
        } else {
          localStorage.removeItem("auth_token");
          localStorage.removeItem("auth_email");
        }
      })
      .catch(() => {
        localStorage.removeItem("auth_token");
        localStorage.removeItem("auth_email");
      })
      .finally(() => setAuthReady(true));
  }, []);

  if (!authReady) return null;

  function handleLogout() {
    localStorage.removeItem("auth_token");
    localStorage.removeItem("auth_email");
    setUser("");
    setAuthToken("");
    setIsLoggedIn(false);
  }

  return (
    <>
      <Header
        user={user}
        isLoggedIn={isLoggedIn}
        onLogout={handleLogout}
      />
      <Routes>
        <Route path={ValidRoutes.HOME} element={<HomePage />} />

        <Route path={ValidRoutes.LOGIN} element={
          <LoginPage
            isRegistering={false}
            updateUser={setUser}
            updateLogin={setIsLoggedIn}
            updateToken={setAuthToken}
          />
        } />

        <Route path={ValidRoutes.REGISTER} element={
          <LoginPage
            isRegistering={true}
            updateUser={setUser}
            updateLogin={setIsLoggedIn}
            updateToken={setAuthToken}
          />
        } />

        <Route path={ValidRoutes.UPLOAD} element={
          <ProtectedRoute authToken={authToken}>
            <Dashboard authToken={authToken} />
          </ProtectedRoute>
        } />

        <Route path={ValidRoutes.PROFILE} element={
          <ProtectedRoute authToken={authToken}>
            <HistoryPage authToken={authToken} />
          </ProtectedRoute>
        } />
      </Routes>
    </>
  );
}

export default App;
