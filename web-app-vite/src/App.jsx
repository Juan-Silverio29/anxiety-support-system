// App.jsx
import React, { useState, useEffect } from "react";
import { BrowserRouter as Router, Routes, Route, Navigate } from "react-router-dom";

import Login from "./pages/Login";
import Register from "./pages/Register";
import Dashboard from "./pages/Dashboard";

import "./App.css";

function App() {

    const [token, setToken] = useState(localStorage.getItem("access_token"));
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);

    // Cargar usuario si existe token
    useEffect(() => {

    const initializeAuth = async () => {

        const storedToken = localStorage.getItem("access_token");

        if (!storedToken) {

            setLoading(false);
            return;

        }

        try {

            const response = await fetch(`${import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000'}/api/auth/me`, {
                headers: {
                    Authorization: `Bearer ${storedToken}`
                }
            });

            if (!response.ok) {
                throw new Error("Token inválido");
            }

            const userData = await response.json();

            setToken(storedToken);
            setUser(userData);

            localStorage.setItem("user", JSON.stringify(userData));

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

    // LOGIN
    const handleLogin = (newToken, userData) => {

        localStorage.setItem("access_token", newToken);
        localStorage.setItem("user", JSON.stringify(userData));

        setToken(newToken);
        setUser(userData);

    };

    // LOGOUT
    const handleLogout = () => {

        localStorage.removeItem("access_token");
        localStorage.removeItem("user");

        setToken(null);
        setUser(null);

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
                            : <Register />
                    }
                />

                {/* DASHBOARD */}
                <Route
                    path="/dashboard"
                    element={
                        token
                            ? <Dashboard user={user} onLogout={handleLogout} />
                            : <Navigate to="/login" />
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