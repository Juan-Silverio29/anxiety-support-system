import { useState } from 'react';
import { GoogleLogin, GoogleOAuthProvider } from '@react-oauth/google';
import { useNavigate } from 'react-router-dom';
import { AUTH_COOKIE_MODE, authAPI } from '../api/api';
import { getApiErrorMessage } from '../utils/apiErrors';
import './GoogleAuthButton.css';

function GoogleAuthButton({ onLogin }) {
    const [isLoading, setIsLoading] = useState(false);
    const [errorMessage, setErrorMessage] = useState('');
    const navigate = useNavigate();
    const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim();

    const handleGoogleSuccess = async (credentialResponse) => {
        if (!credentialResponse.credential) {
            setErrorMessage('Google no devolvió una credencial. Inténtalo de nuevo.');
            return;
        }

        setIsLoading(true);
        setErrorMessage('');
        try {
            const { data: session } = await authAPI.googleLogin({
                credential: credentialResponse.credential
            });
            if (AUTH_COOKIE_MODE) {
                localStorage.removeItem('access_token');
            } else if (session.access_token) {
                localStorage.setItem('access_token', session.access_token);
            } else {
                throw new Error('El servidor no devolvió un token de sesión.');
            }

            const { data: user } = await authAPI.getCurrentUser();
            onLogin(session.access_token, user);
            navigate('/dashboard');
        } catch (error) {
            localStorage.removeItem('access_token');
            setErrorMessage(getApiErrorMessage(
                error,
                'No se pudo iniciar sesión con Google. Inténtalo de nuevo.'
            ));
        } finally {
            setIsLoading(false);
        }
    };

    if (!clientId) return null;

    return (
        <div className="google-auth">
            <div className="google-auth__divider" aria-hidden="true">
                <span>o continúa con</span>
            </div>
            <div className="google-auth__widget" aria-busy={isLoading}>
                <GoogleOAuthProvider clientId={clientId}>
                    <GoogleLogin
                        onSuccess={handleGoogleSuccess}
                        onError={() => setErrorMessage('Google no pudo completar el inicio de sesión.')}
                        text="continue_with"
                        locale="es"
                        theme="outline"
                        size="large"
                        shape="rectangular"
                    />
                </GoogleOAuthProvider>
            </div>
            {isLoading && <p className="google-auth__status" role="status">Conectando con Google…</p>}
            {errorMessage && <p className="google-auth__error" role="alert">{errorMessage}</p>}
        </div>
    );
}

export default GoogleAuthButton;
