import { useEffect, useState } from 'react';
import './InstallAppPrompt.css';

const detectInstallState = () => {
    if (typeof window === 'undefined') return { isIOS: false, isInstalled: false };
    const userAgent = window.navigator.userAgent;
    const isAppleMobile = /iPad|iPhone|iPod/.test(userAgent)
        || (window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1);
    const isInstalled = window.matchMedia('(display-mode: standalone)').matches
        || window.navigator.standalone === true;
    return { isIOS: isAppleMobile && !isInstalled, isInstalled };
};

function InstallAppPrompt({ installPrompt, onInstallPromptConsumed }) {
    const [deviceState, setDeviceState] = useState(detectInstallState);
    const [showIOSGuide, setShowIOSGuide] = useState(false);
    const [statusMessage, setStatusMessage] = useState('');
    const { isIOS, isInstalled } = deviceState;

    useEffect(() => {
        const handleInstalled = () => {
            setDeviceState({ isIOS: false, isInstalled: true });
            onInstallPromptConsumed();
            setShowIOSGuide(false);
            setStatusMessage('La aplicación quedó instalada en este dispositivo.');
        };

        window.addEventListener('appinstalled', handleInstalled);
        return () => {
            window.removeEventListener('appinstalled', handleInstalled);
        };
    }, [onInstallPromptConsumed]);

    const handleInstall = async () => {
        if (isIOS) {
            setShowIOSGuide(true);
            return;
        }
        if (!installPrompt) return;

        try {
            await installPrompt.prompt();
            const choice = await installPrompt.userChoice;
            onInstallPromptConsumed();
            if (choice.outcome === 'accepted') {
                setDeviceState({ isIOS: false, isInstalled: true });
            }
            setStatusMessage(
                choice.outcome === 'accepted'
                    ? 'Gracias. La instalación se inició.'
                    : 'Puedes instalarla más tarde desde el menú del navegador.'
            );
        } catch (error) {
            console.error('No se pudo abrir la instalación de la PWA:', error);
            onInstallPromptConsumed();
            setStatusMessage('No se pudo abrir la instalación. Prueba desde el menú del navegador.');
        }
    };

    if (isInstalled || (!isIOS && !installPrompt)) return null;

    return (
        <div className="install-app-prompt">
            <button
                type="button"
                className="install-app-prompt__button"
                aria-controls={isIOS ? 'ios-install-guide' : undefined}
                aria-expanded={isIOS ? showIOSGuide : undefined}
                onClick={handleInstall}
            >
                📲 Instalar App
            </button>
            {isIOS && showIOSGuide && (
                <div id="ios-install-guide" className="install-app-prompt__guide" role="note" aria-labelledby="ios-install-title">
                    <div>
                        <h2 id="ios-install-title">Instalar en iPhone</h2>
                        <p>En Safari, toca <strong>Compartir</strong> y luego <strong>Agregar a pantalla de inicio</strong>.</p>
                    </div>
                    <button
                        type="button"
                        className="install-app-prompt__dismiss"
                        aria-label="Ocultar instrucciones de instalación"
                        onClick={() => setShowIOSGuide(false)}
                    >
                        Cerrar
                    </button>
                </div>
            )}
            {statusMessage && <p className="install-app-prompt__status" role="status">{statusMessage}</p>}
        </div>
    );
}

export default InstallAppPrompt;
