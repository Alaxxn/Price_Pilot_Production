import { Navigate } from "react-router";
import { ValidRoutes } from "./ValidRoutes";

export function ProtectedRoute({ authToken, children }) {
  if (!authToken) return <Navigate to={ValidRoutes.LOGIN} replace />;
  return children;
}
