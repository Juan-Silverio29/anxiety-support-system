// Login.js
import React, { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { AUTH_COOKIE_MODE, authAPI } from '../api/api';
import GoogleAuthButton from './GoogleAuthButton';
import PasswordVisibilityToggle from './PasswordVisibilityToggle';


function Login({ onLogin }) {
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const navigate = useNavigate();

    const handleSubmit = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');
        try {
            const response = await authAPI.login({ email, password });
            const { access_token } = response.data;
            if (AUTH_COOKIE_MODE) {
                localStorage.removeItem('access_token');
            } else if (access_token) {
                localStorage.setItem('access_token', access_token);
            }
            const userResponse = await authAPI.getCurrentUser();
            const user = userResponse.data;
            onLogin(access_token, user);
            navigate('/dashboard');
        } catch (err) {
            setError(err.response?.data?.detail || 'Error de inicio de sesión');
            localStorage.removeItem('access_token');
            localStorage.removeItem('user');
        } finally {
            setLoading(false);
        }
    };

    const features = [
        { icon: '📊', title: 'Seguimiento emocional', desc: 'Registra tu estado de ánimo día a día y visualiza tu progreso.' },
        { icon: '🌬️', title: 'Respiración guiada', desc: 'Explora una práctica de respiración a tu propio ritmo.' },
        { icon: '💡', title: 'Resumen personal', desc: 'Revisa los registros y contextos que hayas elegido compartir.' },
        { icon: '💚', title: 'Seguimiento personal', desc: 'Consulta tu historial; las puntuaciones no son un diagnóstico.' },
    ];

    return (
        <div className="login-page">
            <div className="login-left">
                <div className="brand">
                    <div className="brand-dot" />
                    <span className="brand-name">Anxiety Support System</span>
                </div>
                <div className="left-headline">
                    <h2>Tu bienestar<br />emocional, <em>medido</em><br />con claridad.</h2>
                    <p>Registra, analiza y mejora tu estado emocional con herramientas diseñadas para tu día a día.</p>
                </div>
                <div className="features-grid">
                    {features.map((f, i) => (
                        <div className="feature-card" key={i}>
                            <div className="feature-icon">{f.icon}</div>
                            <div className="feature-title">{f.title}</div>
                            <div className="feature-desc">{f.desc}</div>
                        </div>
                    ))}
                </div>
            </div>

            <div className="login-right">
                <div className="login-card">
                    <h1 className="login-title">Bienvenido</h1>
                    <p className="login-subtitle">Inicia sesión para continuar</p>
                    {error && <div className="login-error">⚠️ {error}</div>}
                    <form onSubmit={handleSubmit} className="login-form">
                        <div className="input-group">
                            <label htmlFor="login-email">Correo electrónico</label>
                            <input
                                id="login-email"
                                type="email"
                                placeholder="tu@correo.com"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                            />
                        </div>
                        <div className="input-group">
                            <label htmlFor="login-password">Contraseña</label>
                            <div className="password-input-wrap">
                                <input
                                    id="login-password"
                                    className="password-input"
                                    type={showPassword ? 'text' : 'password'}
                                    placeholder="••••••••"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    autoComplete="current-password"
                                    required
                                />
                                <PasswordVisibilityToggle
                                    inputId="login-password"
                                    isVisible={showPassword}
                                    onToggle={() => setShowPassword((visible) => !visible)}
                                />
                            </div>
                        </div>
                        <button
                            type="submit"
                            className={`login-btn ${loading ? 'loading' : ''}`}
                            disabled={loading}
                        >
                            {loading ? 'Verificando...' : 'Iniciar Sesión →'}
                        </button>
                    </form>
                    <GoogleAuthButton onLogin={onLogin} />
                    <p className="register-link">
                        ¿No tienes cuenta? <Link to="/register">Crear cuenta gratis</Link>
                    </p>
                </div>
            </div>
        </div>
    );
}

export default Login;