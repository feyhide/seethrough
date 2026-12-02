import { createBrowserRouter, Navigate } from "react-router-dom";
import App from "./App.jsx";
import HomePage from "./features/home/HomePage.jsx";
import WatchPage from "./features/watch/WatchPage.jsx";
import StudioPage from "./features/studio/StudioPage.jsx";
import NetworkLabPage from "./features/network/NetworkLabPage.jsx";
import HistoryPage from "./features/history/HistoryPage.jsx";
import ProtectedRoute from "./components/auth/ProtectedRoute.jsx";

export const router = createBrowserRouter([
  {
    path: "/",
    element: <App />,
    children: [
      { index: true, element: <HomePage /> },
      { path: "watch/:videoId", element: <WatchPage /> },
      {
        path: "studio",
        element: (
          <ProtectedRoute>
            <StudioPage />
          </ProtectedRoute>
        ),
      },
      {
        path: "history",
        element: (
          <ProtectedRoute>
            <HistoryPage />
          </ProtectedRoute>
        ),
      },
      { path: "lab", element: <NetworkLabPage /> },
      { path: "*", element: <Navigate to="/" replace /> },
    ],
  },
]);
