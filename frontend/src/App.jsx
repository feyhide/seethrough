import { useEffect, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { clearSession, loadSession } from "./lib/api/auth.js";
import { useToast } from "./hooks/useToast.js";
import AuthDialog from "./features/auth/AuthDialog.jsx";
import Header from "./components/layout/Header.jsx";
import Sidebar from "./components/layout/Sidebar.jsx";
import Icon from "./components/ui/Icon.jsx";

function MobileNavigation({ pathname, openAuth, toast, session }) {
  const navigate = useNavigate();
  const activePath = pathname.startsWith("/watch") ? "/" : pathname;

  return (
    <nav className="bnav" aria-label="Primary">
      <button
        className={activePath === "/" ? "on" : ""}
        onClick={() => navigate("/")}
      >
        <Icon name="home" />
        <span>Home</span>
      </button>
      <button
        onClick={() =>
          toast("Live streaming is planned as an optional extension.")
        }
      >
        <Icon name="live" />
        <span>Live</span>
      </button>
      <button
        onClick={() => (session ? navigate("/studio") : openAuth("in"))}
        aria-label="Create"
      >
        <span className="cb">
          <Icon name="plus" />
        </span>
      </button>
      <button
        className={activePath === "/lab" ? "on" : ""}
        onClick={() => navigate("/lab")}
      >
        <Icon name="flask" />
        <span>Lab</span>
      </button>
      <button onClick={() => openAuth("in")}>
        <Icon name="user" />
        <span>You</span>
      </button>
    </nav>
  );
}

export default function App() {
  const [session, setSession] = useState(loadSession);
  const [authMode, setAuthMode] = useState(null);
  const [theme, setTheme] = useState("dark");
  const [query, setQuery] = useState("");
  const { message, toast } = useToast();
  const location = useLocation();

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [location.pathname]);

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === "Escape") setAuthMode(null);
      if (
        event.key === "/" &&
        !["INPUT", "SELECT", "TEXTAREA"].includes(
          document.activeElement?.tagName,
        )
      ) {
        event.preventDefault();
        document.querySelector(".search input")?.focus();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const outletContext = {
    session,
    toast,
    query,
    requestAuth: (mode) => setAuthMode(mode),
  };

  return (
    <>
      <Header
        openAuth={setAuthMode}
        session={session}
        onSignOut={() => {
          clearSession();
          setSession(null);
          toast("Signed out");
        }}
        onThemeToggle={() =>
          setTheme((current) => (current === "dark" ? "light" : "dark"))
        }
        query={query}
        setQuery={setQuery}
      />
      <Sidebar toast={toast} session={session} />
      <main>
        <Outlet context={outletContext} />
      </main>
      {authMode && (
        <AuthDialog
          key={authMode}
          initialMode={authMode}
          onClose={() => setAuthMode(null)}
          onAuthenticated={(result) => {
            setSession(result);
            setAuthMode(null);
            toast(`Welcome, ${result.user.display_name}`);
          }}
        />
      )}
      <MobileNavigation
        pathname={location.pathname}
        openAuth={setAuthMode}
        toast={toast}
        session={session}
      />
      <div className={`toast ${message ? "on" : ""}`} role="status">
        {message}
      </div>
    </>
  );
}
