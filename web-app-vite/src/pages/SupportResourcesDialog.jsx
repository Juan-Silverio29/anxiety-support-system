import { useEffect, useRef, useState } from 'react';
import * as ReactDOM from 'react-dom';
import { supportResourcesAPI } from '../api/api';
import { getApiErrorMessage } from '../utils/apiErrors';
import TrustedContactsPanel from './TrustedContactsPanel';
import './SupportResourcesDialog.css';

const isSupportResource = (resource) => (
    resource !== null
    && typeof resource === 'object'
    && typeof resource.id === 'string'
    && typeof resource.name === 'string'
    && typeof resource.phone === 'string'
    && typeof resource.country_region === 'string'
    && typeof resource.hours === 'string'
);

function SupportResourcesDialog({ isOpen, onClose, darkMode }) {
    const dialogRef = useRef(null);
    const closeButtonRef = useRef(null);
    const [supportResources, setSupportResources] = useState([]);
    const [resourcesLoading, setResourcesLoading] = useState(true);
    const [resourcesError, setResourcesError] = useState('');
    const [retryCount, setRetryCount] = useState(0);

    useEffect(() => {
        if (!isOpen) return undefined;

        const previouslyFocused = document.activeElement;
        const previousBodyOverflow = document.body.style.overflow;
        const dialog = dialogRef.current;
        document.body.style.overflow = 'hidden';
        closeButtonRef.current?.focus();

        const handleKeyDown = (event) => {
            if (event.key === 'Escape') {
                event.preventDefault();
                onClose();
                return;
            }
            if (event.key !== 'Tab' || !dialog) return;

            const focusableElements = Array.from(dialog.querySelectorAll(
                'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
            ));
            if (focusableElements.length === 0) {
                event.preventDefault();
                dialog.focus();
                return;
            }

            const firstElement = focusableElements[0];
            const lastElement = focusableElements[focusableElements.length - 1];
            if (event.shiftKey && (
                document.activeElement === firstElement || !dialog.contains(document.activeElement)
            )) {
                event.preventDefault();
                lastElement.focus();
            } else if (!event.shiftKey && (
                document.activeElement === lastElement || !dialog.contains(document.activeElement)
            )) {
                event.preventDefault();
                firstElement.focus();
            }
        };

        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('keydown', handleKeyDown);
            document.body.style.overflow = previousBodyOverflow;
            if (previouslyFocused instanceof HTMLElement && previouslyFocused.isConnected) {
                previouslyFocused.focus();
            }
        };
    }, [isOpen, onClose]);

    useEffect(() => {
        if (!isOpen) return undefined;
        let active = true;

        supportResourcesAPI.list()
            .then(({ data }) => {
                if (!active) return;

                const resources = Array.isArray(data) ? data : [];
                const validResources = resources.filter(isSupportResource);
                setSupportResources(validResources);

                if (!Array.isArray(data) || validResources.length !== resources.length) {
                    setResourcesError('La respuesta de recursos no tuvo el formato esperado. Inténtalo de nuevo.');
                } else {
                    setResourcesError('');
                }
            })
            .catch((error) => {
                if (active) {
                    setResourcesError(getApiErrorMessage(
                        error,
                        'No se pudieron cargar los recursos. Inténtalo de nuevo.'
                    ));
                }
            })
            .finally(() => {
                if (active) setResourcesLoading(false);
            });

        return () => {
            active = false;
        };
    }, [isOpen, retryCount]);

    if (!isOpen || typeof document === 'undefined') return null;

    const safeSupportResources = Array.isArray(supportResources)
        ? supportResources.filter(isSupportResource)
        : [];

    return ReactDOM.createPortal(
        <div
            className="support-dialog-backdrop"
            onClick={(event) => {
                if (event.target === event.currentTarget) onClose();
            }}
        >
            <div
                ref={dialogRef}
                id="support-resources-dialog"
                className={`support-dialog${darkMode ? ' support-dialog--dark' : ''}`}
                role="dialog"
                aria-modal="true"
                aria-labelledby="support-dialog-title"
                aria-describedby="support-dialog-description"
                tabIndex={-1}
            >
                <header className="support-dialog__header">
                    <h2 id="support-dialog-title">Opciones de apoyo</h2>
                    <button
                        ref={closeButtonRef}
                        type="button"
                        className="support-dialog__close"
                        onClick={onClose}
                        aria-label="Cerrar opciones de apoyo"
                    >
                        ×
                    </button>
                </header>

                <p id="support-dialog-description">
                    Si este momento se siente difícil, puedes elegir lo que te resulte cómodo.
                    No tienes que hacer nada ahora.
                </p>

                <TrustedContactsPanel />

                <section className="support-dialog__section" aria-labelledby="support-people-title">
                    <h3 id="support-people-title">Líneas y recursos de apoyo</h3>
                    <p>Elige una opción disponible para tu país o región:</p>
                    {resourcesLoading && (
                        <p role="status" aria-live="polite">Cargando recursos de apoyo…</p>
                    )}
                    {resourcesError && (
                        <div className="support-dialog__resource-error" role="alert">
                            <p>{resourcesError}</p>
                            <button
                                type="button"
                                onClick={() => {
                                    setResourcesLoading(true);
                                    setResourcesError('');
                                    setRetryCount((count) => count + 1);
                                }}
                            >
                                Reintentar
                            </button>
                        </div>
                    )}
                    {!resourcesLoading && safeSupportResources.length > 0 && (
                        <ul className="support-dialog__links">
                            {safeSupportResources.map((resource) => {
                                const phoneForLink = resource.phone.replace(/[^\d+]/g, '');
                                return (
                                    <li key={resource.id}>
                                        <a href={`tel:${phoneForLink}`}>
                                            {resource.name}: {resource.phone}
                                        </a>
                                        <span className="support-dialog__resource-meta">
                                            {resource.country_region} · {resource.hours}
                                        </span>
                                    </li>
                                );
                            })}
                        </ul>
                    )}
                    {!resourcesLoading && !resourcesError && safeSupportResources.length === 0 && (
                        <p className="support-dialog__note">
                            Aún no hay líneas publicadas. Si necesitas ayuda inmediata, contacta los servicios
                            de emergencia de tu región.
                        </p>
                    )}
                    <p className="support-dialog__note">
                        Revisa el país y el horario antes de llamar. No se iniciará ninguna llamada ni mensaje
                        sin que tú lo elijas.
                    </p>
                </section>

                <section className="support-dialog__section" aria-labelledby="grounding-title">
                    <h3 id="grounding-title">Prueba una pausa sensorial</h3>
                    <ol>
                        <li>Nombra 5 cosas que puedas ver.</li>
                        <li>Nota 4 cosas que puedas sentir con el tacto.</li>
                        <li>Identifica 3 sonidos que puedas escuchar.</li>
                        <li>Reconoce 2 olores y 1 sabor, si te resulta cómodo.</li>
                    </ol>
                    <p className="support-dialog__note">
                        Respira con naturalidad. Puedes detener este ejercicio cuando quieras.
                    </p>
                </section>

                <footer className="support-dialog__footer">
                    <button
                        type="button"
                        className="support-dialog__done"
                        onClick={onClose}
                    >
                        Cerrar
                    </button>
                </footer>
            </div>
        </div>,
        document.body
    );
}

export default SupportResourcesDialog;
