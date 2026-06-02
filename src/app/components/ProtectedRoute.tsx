import { Navigate } from "react-router";
import { useAuth, UserRole } from "../contexts/AuthContext";

interface ProtectedRouteProps {
  children: React.ReactNode;
  allowedRoles: UserRole[];
}

export default function ProtectedRoute({ children, allowedRoles }: ProtectedRouteProps) {
  const { user, isAuthenticated } = useAuth();

  // Si no está autenticado, redirigir al login
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }

  // Si el rol no está permitido, redirigir a su propio dashboard
  if (!allowedRoles.includes(user?.role ?? null)) {
    switch (user?.role) {
      case "niño":
        return <Navigate to="/dashboard/nino" replace />;
      case "tutor":
        return <Navigate to="/dashboard/tutor" replace />;
      case "admin":
        return <Navigate to="/dashboard/admin" replace />;
      default:
        return <Navigate to="/" replace />;
    }
  }

  return <>{children}</>;
}