// App.jsx
import React, { useState, useEffect, useCallback } from "react";
import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom";

import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";
import AdminDashboard from "./pages/AdminDashboard";
import { AUTH_COOKIE_MODE, authAPI } from "./api/api";

import "./App.css";

const COOKIE_SESSION_MARKER = "cookie-session";

function App() {

    const [token, setToken] = useState(
        AUTH_COOKIE_MODE ? COOKIE_SESSION_MARKER : localStorage.getItem("access_token")
    );
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const [installPrompt, setInstallPrompt] = useState(null);
    const clearInstallPrompt = useCallback(() => setInstallPrompt(null), []);

    // Cargar usuario si existe token
    useEffect(() => {

    const initializeAuth = async () => {

        const storedToken = AUTH_COOKIE_MODE
            ? COOKIE_SESSION_MARKER
            : localStorage.getItem("access_token");

        if (!AUTH_COOKIE_MODE && !storedToken) {

            setLoading(false);
            return;

        }

        if (AUTH_COOKIE_MODE) localStorage.removeItem("access_token");

        try {

            const response = await authAPI.getCurrentUser();
            const userData = response.data;

            setToken(storedToken);
            setUser(userData);

        } catch {

            console.error("Token inválido o expirado");

            localStorage.removeItem("access_token");
            localStorage.removeItem("user");

            setToken(null);
            setUser(null);

        }

        setLoading(false);

    };

    initializeAuth();

    }, []);

    useEffect(() => {
        const handleBeforeInstallPrompt = (event) => {
            event.preventDefault();
            setInstallPrompt(event);
        };
        window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
        return () => window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    }, []);

    // LOGIN
    const handleLogin = (newToken, userData) => {

        if (AUTH_COOKIE_MODE) {
            localStorage.removeItem("access_token");
        } else {
            localStorage.setItem("access_token", newToken);
        }

        setToken(AUTH_COOKIE_MODE ? COOKIE_SESSION_MARKER : newToken);
        setUser(userData);

    };

    // LOGOUT
    const handleLogout = async () => {

        try {
            await authAPI.logout();
        } catch (error) {
            console.error("No se pudo confirmar el cierre de sesión en el servidor:", error);
        } finally {
            localStorage.removeItem("access_token");
            localStorage.removeItem("user");

            setToken(null);
            setUser(null);
        }

    };

    if (loading) {

        return (
            <div style={{ textAlign: "center", marginTop: "50px" }}>
                <h2>Cargando aplicación...</h2>
            </div>
        );

    }

    return (

        <Router>

            <Routes>

                {/* LOGIN */}
                <Route
                    path="/login"
                    element={
                        token
                            ? <Navigate to="/dashboard" />
                            : <Login onLogin={handleLogin} />
                    }
                />

                {/* REGISTER */}
                <Route
                    path="/register"
                    element={
                        token
                            ? <Navigate to="/dashboard" />
                            : <Register onLogin={handleLogin} />
                    }
                />

                {/* DASHBOARD */}
                <Route
                    path="/dashboard"
                    element={
                        token
                            ? (
                                <Dashboard
                                    user={user}
                                    onLogout={handleLogout}
                                    installPrompt={installPrompt}
                                    onInstallPromptConsumed={clearInstallPrompt}
                                />
                            )
                            : <Navigate to="/login" />
                    }
                />

                <Route
                    path="/admin"
                    element={
                        token
                            ? user?.role === "admin"
                                ? <AdminDashboard user={user} onLogout={handleLogout} />
                                : <Navigate to="/dashboard" replace />
                            : <Navigate to="/login" replace />
                    }
                />

                {/* DEFAULT */}
                <Route
                    path="/"
                    element={
                        token
                            ? <Navigate to="/dashboard" />
                            : <Navigate to="/login" />
                    }
                />

                {/* RUTAS NO EXISTENTES */}
                <Route
                    path="*"
                    element={<Navigate to="/" />}
                />

            </Routes>

        </Router>

    );
}

export default App;