import { useEffect, useRef, useState } from 'react';
import { supportResourcesAPI } from '../api/api';
import { getApiErrorMessage } from '../utils/apiErrors';
import TrustedContactsPanel from './TrustedContactsPanel';
import './SupportResourcesDialog.css';

function SupportResourcesDialog({ onClose, darkMode }) {
    const dialogRef = useRef(null);
    const [supportResources, setSupportResources] = useState([]);
    const [resourcesLoading, setResourcesLoading] = useState(true);
    const [resourcesError, setResourcesError] = useState('');
    const [retryCount, setRetryCount] = useState(0);

    useEffect(() => {
        const dialog = dialogRef.current;
        if (dialog && !dialog.open) dialog.showModal();
    }, []);

    useEffect(() => {
        let active = true;

        supportResourcesAPI.list()
            .then(({ data }) => {
                if (active) setSupportResources(data);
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
    }, [retryCount]);

    return (
        <dialog
            ref={dialogRef}
            id="support-resources-dialog"
            className={`support-dialog${darkMode ? ' support-dialog--dark' : ''}`}
            aria-labelledby="support-dialog-title"
            aria-describedby="support-dialog-description"
            onKeyDown={(event) => {
                if (event.key === 'Escape') {
                    event.preventDefault();
                    dialogRef.current?.close();
                }
            }}
            onClose={onClose}
        >
            <header className="support-dialog__header">
                <h2 id="support-dialog-title">Opciones de apoyo</h2>
                <button
                    type="button"
                    className="support-dialog__close"
                    onClick={() => dialogRef.current?.close()}
                    aria-label="Cerrar opciones de apoyo"
                    autoFocus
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
                {!resourcesLoading && !resourcesError && supportResources.length > 0 && (
                    <ul className="support-dialog__links">
                        {supportResources.map((resource) => {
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
                {!resourcesLoading && !resourcesError && supportResources.length === 0 && (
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
                    onClick={() => dialogRef.current?.close()}
                >
                    Cerrar
                </button>
            </footer>
        </dialog>
    );
}

export default SupportResourcesDialog;
