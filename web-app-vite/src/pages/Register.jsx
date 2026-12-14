import React, { useState, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { authAPI } from '../api/api';
import { getApiErrorMessage } from '../utils/apiErrors';
import GoogleAuthButton from './GoogleAuthButton';
import PasswordVisibilityToggle from './PasswordVisibilityToggle';
import './Register.css'; // Asegúrate de tener los estilos

function Register({ onLogin }) {
    const [formData, setFormData] = useState({
        email: '',
        username: '',
        password: '',
        password_confirm: ''
    });
    const [errors, setErrors] = useState({});
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [showPasswordConfirm, setShowPasswordConfirm] = useState(false);
    const navigate = useNavigate();

    const validateForm = useCallback(() => {
        const newErrors = {};

        // Validación email
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!formData.email) {
            newErrors.email = 'El email es requerido';
        } else if (!emailRegex.test(formData.email)) {
            newErrors.email = 'Email inválido';
        }

        // Validación username
        if (!formData.username) {
            newErrors.username = 'El usuario es requerido';
        } else if (formData.username.length < 3) {
            newErrors.username = 'El usuario debe tener al menos 3 caracteres';
        }

        // Validación password
        if (!formData.password) {
            newErrors.password = 'La contraseña es requerida';
        } else if (formData.password.length < 8) {
            newErrors.password = 'La contraseña debe tener al menos 8 caracteres';
        }

        // Validación confirm password
        if (formData.password !== formData.password_confirm) {
            newErrors.password_confirm = 'Las contraseñas no coinciden';
        }

        return newErrors;
    }, [formData]);

    const handleChange = useCallback((e) => {
        const { name, value } = e.target;
        setFormData(prev => ({ ...prev, [name]: value }));
        
        // Limpiar error específico al escribir
        if (errors[name]) {
            setErrors(prev => ({ ...prev, [name]: '' }));
        }
    }, [errors]);

    const handleSubmit = async (e) => {
        e.preventDefault();
        const formErrors = validateForm();
        
        if (Object.keys(formErrors).length > 0) {
            setErrors(formErrors);
            return;
        }

        setLoading(true);
        setErrors({});

        try {
            await authAPI.register(formData);
            navigate('/login', { 
                state: { 
                    message: '¡Cuenta creada exitosamente! Inicia sesión.' 
                } 
            });
        } catch (err) {
            setErrors({
                general: getApiErrorMessage(err, 'Error en el registro. Inténtalo de nuevo.')
            });
        } finally {
            setLoading(false);
        }
    };

    const features = [
        { icon: '📊', title: 'Seguimiento emocional', desc: 'Registra tu estado de ánimo y ansiedad.' },
        { icon: '🌬️', title: 'Respiración guiada', desc: 'Explora una práctica a tu propio ritmo.' },
        { icon: '💡', title: 'Resumen personal', desc: 'Revisa tus registros a lo largo del tiempo.' },
        { icon: '💚', title: 'Seguimiento', desc: 'Consulta tu historial; no es una evaluación clínica.' },
    ];

    return (
        <div className="register-page">
            {/* LEFT SIDE */}
            <div className="register-left">
                <div className="brand">
                    <div className="brand-dot" />
                    <span className="brand-name">Anxiety Support System</span>
                </div>

                <div className="left-headline">
                    <h2>
                        Crea tu cuenta<br />
                        y comienza a <em>cuidarte</em>
                    </h2>
                    <p>
                        Registra, analiza y mejora tu estado emocional con herramientas inteligentes.
                    </p>
                </div>

                <div className="features-grid">
                    {features.map((feature) => (
                        <div className="feature-card" key={feature.title}>
                            <div className="feature-icon" aria-hidden="true">
                                {feature.icon}
                            </div>
                            <h4 className="feature-title">{feature.title}</h4>
                            <p className="feature-desc">{feature.desc}</p>
                        </div>
                    ))}
                </div>
            </div>

            {/* RIGHT SIDE */}
            <div className="register-right">
                <div className="register-card">
                    <header className="register-header">
                        <h1 className="register-title">Crear cuenta</h1>
                        <p className="register-subtitle">Regístrate para comenzar tu viaje</p>
                    </header>

                    <form onSubmit={handleSubmit} className="register-form" noValidate>
                        {errors.general && (
                            <div className="error-general" role="alert">
                                ⚠️ {errors.general}
                            </div>
                        )}

                        <div className="input-group">
                            <label htmlFor="email">Correo electrónico</label>
                            <input
                                id="email"
                                type="email"
                                name="email"
                                maxLength="255"
                                autoComplete="email"
                                className={errors.email ? 'error' : ''}
                                placeholder="tu@correo.com"
                                value={formData.email}
                                onChange={handleChange}
                                disabled={loading}
                                aria-describedby={errors.email ? "email-error" : undefined}
                                required
                            />
                            {errors.email && (
                                <span id="email-error" className="field-error">
                                    {errors.email}
                                </span>
                            )}
                        </div>

                        <div className="input-group">
                            <label htmlFor="username">Usuario</label>
                            <input
                                id="username"
                                type="text"
                                name="username"
                                minLength="3"
                                maxLength="100"
                                autoComplete="username"
                                className={errors.username ? 'error' : ''}
                                placeholder="juan123"
                                value={formData.username}
                                onChange={handleChange}
                                disabled={loading}
                                aria-describedby={errors.username ? "username-error" : undefined}
                                required
                            />
                            {errors.username && (
                                <span id="username-error" className="field-error">
                                    {errors.username}
                                </span>
                            )}
                        </div>

                        <div className="input-group">
                            <label htmlFor="password">Contraseña</label>
                            <div className="password-input-wrap">
                                <input
                                    id="password"
                                    type={showPassword ? 'text' : 'password'}
                                    name="password"
                                    minLength="8"
                                    maxLength="256"
                                    autoComplete="new-password"
                                    className={`password-input${errors.password ? ' error' : ''}`}
                                    placeholder="••••••••"
                                    value={formData.password}
                                    onChange={handleChange}
                                    disabled={loading}
                                    aria-describedby={errors.password ? "password-error" : undefined}
                                    required
                                />
                                <PasswordVisibilityToggle
                                    inputId="password"
                                    isVisible={showPassword}
                                    onToggle={() => setShowPassword((visible) => !visible)}
                                />
                            </div>
                            {errors.password && (
                                <span id="password-error" className="field-error">
                                    {errors.password}
                                </span>
                            )}
                        </div>

                        <div className="input-group">
                            <label htmlFor="password_confirm">Confirmar contraseña</label>
                            <div className="password-input-wrap">
                                <input
                                    id="password_confirm"
                                    type={showPasswordConfirm ? 'text' : 'password'}
                                    name="password_confirm"
                                    maxLength="256"
                                    autoComplete="new-password"
                                    className={`password-input${errors.password_confirm ? ' error' : ''}`}
                                    placeholder="••••••••"
                                    value={formData.password_confirm}
                                    onChange={handleChange}
                                    disabled={loading}
                                    aria-describedby={errors.password_confirm ? "confirm-password-error" : undefined}
                                    required
                                />
                                <PasswordVisibilityToggle
                                    inputId="password_confirm"
                                    isVisible={showPasswordConfirm}
                                    onToggle={() => setShowPasswordConfirm((visible) => !visible)}
                                />
                            </div>
                            {errors.password_confirm && (
                                <span id="confirm-password-error" className="field-error">
                                    {errors.password_confirm}
                                </span>
                            )}
                        </div>

                        <button
                            type="submit"
                            className={`submit-btn ${loading ? 'loading' : ''}`}
                            disabled={loading}
                            aria-busy={loading}
                        >
                            <span className="btn-content">
                                {loading ? (
                                    <>
                                        <span className="spinner" aria-hidden="true" />
                                        Creando cuenta...
                                    </>
                                ) : (
                                    'Registrarse →'
                                )}
                            </span>
                        </button>
                    </form>

                    <GoogleAuthButton onLogin={onLogin} />

                    <footer className="register-footer">
                        <p>
                            ¿Ya tienes cuenta?{' '}
                            <Link to="/login" className="login-link">
                                Inicia sesión
                            </Link>
                        </p>
                    </footer>
                </div>
            </div>
        </div>
    );
}

export default React.memo(Register);