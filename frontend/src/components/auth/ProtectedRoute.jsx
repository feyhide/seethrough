import { useEffect } from "react";
import { useNavigate, useOutletContext } from "react-router-dom";

export default function ProtectedRoute({ children }) {
  const navigate = useNavigate();
  const { session, requestAuth } = useOutletContext();

  useEffect(() => {
    if (!session?.token) {
      requestAuth("in");
      navigate("/");
    }
  }, [session, requestAuth, navigate]);

  if (!session?.token) {
    return null;
  }

  return children;
}
