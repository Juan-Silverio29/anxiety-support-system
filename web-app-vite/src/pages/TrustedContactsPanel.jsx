import { useEffect, useState } from 'react';
import { trustedContactsAPI } from '../api/api';
import { getApiErrorMessage } from '../utils/apiErrors';
import './TrustedContactsPanel.css';

const EMPTY_CONTACT = {
    name: '',
    relationship: '',
    phone: '',
    note: ''
};

const DEFAULT_MESSAGE = 'Hola, hoy estoy pasando por un día difícil y me gustaría hablar un momento.';

const isTrustedContact = (contact) => (
    contact !== null
    && typeof contact === 'object'
    && typeof contact.id === 'string'
    && typeof contact.slot === 'number'
    && typeof contact.name === 'string'
    && typeof contact.relationship === 'string'
    && typeof contact.phone === 'string'
    && (
        typeof contact.note === 'string'
        || contact.note === null
        || typeof contact.note === 'undefined'
    )
);

function TrustedContactsPanel() {
    const [contacts, setContacts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [reloadCount, setReloadCount] = useState(0);
    const [requestError, setRequestError] = useState('');
    const [formError, setFormError] = useState('');
    const [statusMessage, setStatusMessage] = useState('');
    const [formOpen, setFormOpen] = useState(false);
    const [form, setForm] = useState(EMPTY_CONTACT);
    const [editingId, setEditingId] = useState(null);
    const [saving, setSaving] = useState(false);
    const [deleteCandidate, setDeleteCandidate] = useState(null);
    const [pendingAction, setPendingAction] = useState(null);
    const [message, setMessage] = useState(DEFAULT_MESSAGE);

    useEffect(() => {
        let active = true;
        setLoading(true);
        setRequestError('');

        trustedContactsAPI.list()
            .then(({ data }) => {
                if (!active) return;

                const receivedContacts = Array.isArray(data) ? data : [];
                const validContacts = receivedContacts
                    .filter(isTrustedContact)
                    .map((contact) => ({
                        ...contact,
                        note: typeof contact.note === 'string' ? contact.note : ''
                    }));
                setContacts(validContacts);

                if (!Array.isArray(data) || validContacts.length !== receivedContacts.length) {
                    setRequestError('La respuesta de contactos no tuvo el formato esperado. Inténtalo de nuevo.');
                }
            })
            .catch((error) => {
                if (active) {
                    setRequestError(getApiErrorMessage(
                        error,
                        'No se pudieron cargar tus contactos. Inténtalo de nuevo.'
                    ));
                }
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
        };
    }, [reloadCount]);

    const resetForm = () => {
        setForm(EMPTY_CONTACT);
        setEditingId(null);
        setFormError('');
        setFormOpen(false);
    };

    const openNewContactForm = () => {
        setStatusMessage('');
        setPendingAction(null);
        setDeleteCandidate(null);
        setForm(EMPTY_CONTACT);
        setEditingId(null);
        setFormError('');
        setFormOpen(true);
    };

    const editContact = (contact) => {
        setStatusMessage('');
        setPendingAction(null);
        setDeleteCandidate(null);
        setForm({
            name: contact.name,
            relationship: contact.relationship,
            phone: contact.phone,
            note: contact.note
        });
        setEditingId(contact.id);
        setFormError('');
        setFormOpen(true);
    };

    const handleSave = async (event) => {
        event.preventDefault();
        setSaving(true);
        setFormError('');
        setStatusMessage('');

        try {
            const response = editingId
                ? await trustedContactsAPI.update(editingId, form)
                : await trustedContactsAPI.create(form);

            setContacts((currentContacts) => {
                const nextContacts = editingId
                    ? currentContacts.map((contact) => (
                        contact.id === editingId ? response.data : contact
                    ))
                    : [...currentContacts, response.data];
                return nextContacts.sort((first, second) => first.slot - second.slot);
            });
            setStatusMessage(editingId ? 'Contacto actualizado.' : 'Contacto guardado.');
            resetForm();
        } catch (error) {
            setFormError(getApiErrorMessage(error, 'No se pudo guardar el contacto. Revisa los datos e inténtalo de nuevo.'));
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (contact) => {
        setRequestError('');
        setStatusMessage('');

        try {
            await trustedContactsAPI.delete(contact.id);
            setContacts((currentContacts) => currentContacts.filter((item) => item.id !== contact.id));
            setDeleteCandidate(null);
            setPendingAction(null);
            setStatusMessage('Contacto eliminado.');
        } catch (error) {
            setRequestError(getApiErrorMessage(error, 'No se pudo eliminar el contacto. Inténtalo de nuevo.'));
        }
    };

    const startAction = (contact, kind) => {
        setStatusMessage('');
        setDeleteCandidate(null);
        setPendingAction({ contactId: contact.id, kind });
        setMessage(DEFAULT_MESSAGE);
    };

    const safeContacts = Array.isArray(contacts)
        ? contacts.filter(isTrustedContact)
        : [];

    return (
        <section className="trusted-contacts-panel" aria-labelledby="trusted-contacts-title">
            <header className="trusted-contacts-panel__header">
                <div>
                    <h3 id="trusted-contacts-title">Contactos de confianza ({safeContacts.length}/3)</h3>
                    <p>
                        Es totalmente opcional. Tus datos se guardan cifrados y vinculados a tu cuenta;
                        nadie será contactado automáticamente.
                    </p>
                </div>
                {!loading && safeContacts.length < 3 && !formOpen && (
                    <button
                        type="button"
                        className="trusted-contact-button trusted-contact-button--primary"
                        onClick={openNewContactForm}
                        disabled={Boolean(requestError)}
                    >
                        Agregar contacto
                    </button>
                )}
            </header>

            <p className="trusted-contacts-panel__privacy">
                Solo tú puedes consultar y administrar estos contactos al iniciar sesión.
            </p>

            {requestError && (
                <div className="trusted-contacts-panel__error" role="alert">
                    <span>{requestError}</span>
                    <button
                        type="button"
                        className="trusted-contact-button"
                        onClick={() => setReloadCount((count) => count + 1)}
                    >
                        Reintentar
                    </button>
                </div>
            )}

            {loading ? (
                <p role="status" aria-live="polite">Cargando contactos…</p>
            ) : safeContacts.length === 0 && !formOpen ? (
                <div className="trusted-contacts-panel__empty">
                    <p>Aún no has agregado a nadie. Puedes hacerlo ahora o dejarlo para después.</p>
                    <button
                        type="button"
                        className="trusted-contact-button trusted-contact-button--primary"
                        onClick={openNewContactForm}
                        disabled={Boolean(requestError)}
                    >
                        Agregar un contacto
                    </button>
                </div>
            ) : (
                <ul className="trusted-contact-list">
                    {safeContacts.map((contact) => {
                        const action = pendingAction?.contactId === contact.id ? pendingAction.kind : null;
                        const phoneDigits = contact.phone.replace(/\D/g, '');
                        const whatsappUrl = `https://wa.me/${phoneDigits}?text=${encodeURIComponent(message.trim())}`;

                        return (
                            <li className="trusted-contact-card" key={contact.id}>
                                <div className="trusted-contact-card__details">
                                    <h4>{contact.name}</h4>
                                    <p className="trusted-contact-card__relationship">{contact.relationship}</p>
                                    <p className="trusted-contact-card__phone">{contact.phone}</p>
                                    {contact.note && (
                                        <p className="trusted-contact-card__note">{contact.note}</p>
                                    )}
                                </div>

                                {!formOpen && (
                                    <div className="trusted-contact-card__actions">
                                        <button
                                            type="button"
                                            className="trusted-contact-button"
                                            onClick={() => startAction(contact, 'call')}
                                        >
                                            Llamar
                                        </button>
                                        <button
                                            type="button"
                                            className="trusted-contact-button"
                                            onClick={() => startAction(contact, 'whatsapp')}
                                        >
                                            WhatsApp
                                        </button>
                                        <button
                                            type="button"
                                            className="trusted-contact-button"
                                            onClick={() => editContact(contact)}
                                        >
                                            Editar
                                        </button>
                                        <button
                                            type="button"
                                            className="trusted-contact-button trusted-contact-button--quiet"
                                            onClick={() => {
                                                setPendingAction(null);
                                                setDeleteCandidate(contact);
                                            }}
                                        >
                                            Eliminar
                                        </button>
                                    </div>
                                )}

                                {deleteCandidate?.id === contact.id && !formOpen && (
                                    <div className="trusted-contact-confirmation" role="group" aria-labelledby={`delete-contact-${contact.id}`}>
                                        <p id={`delete-contact-${contact.id}`}>
                                            ¿Quieres eliminar a {contact.name} de tus contactos guardados?
                                        </p>
                                        <button
                                            type="button"
                                            className="trusted-contact-button trusted-contact-button--danger"
                                            onClick={() => handleDelete(contact)}
                                        >
                                            Sí, eliminar
                                        </button>
                                        <button
                                            type="button"
                                            className="trusted-contact-button"
                                            onClick={() => setDeleteCandidate(null)}
                                        >
                                            Cancelar
                                        </button>
                                    </div>
                                )}

                                {action === 'call' && (
                                    <div className="trusted-contact-confirmation" role="group" aria-labelledby={`call-contact-${contact.id}`}>
                                        <p id={`call-contact-${contact.id}`}>
                                            Se abrirá la aplicación de llamadas para {contact.name}. Confirma solo si te sientes cómodo/a.
                                        </p>
                                        <a
                                            className="trusted-contact-button trusted-contact-button--primary"
                                            href={`tel:+${phoneDigits}`}
                                        >
                                            Continuar a llamada
                                        </a>
                                        <button
                                            type="button"
                                            className="trusted-contact-button"
                                            onClick={() => setPendingAction(null)}
                                        >
                                            Cancelar
                                        </button>
                                    </div>
                                )}

                                {action === 'whatsapp' && (
                                    <div className="trusted-contact-confirmation" role="group" aria-labelledby={`message-contact-${contact.id}`}>
                                        <label id={`message-contact-${contact.id}`} htmlFor={`message-${contact.id}`}>
                                            Revisa o edita el mensaje antes de abrir WhatsApp
                                        </label>
                                        <textarea
                                            id={`message-${contact.id}`}
                                            value={message}
                                            maxLength={500}
                                            rows={3}
                                            onChange={(event) => setMessage(event.target.value)}
                                        />
                                        <div className="trusted-contact-card__actions">
                                            {message.trim() ? (
                                                <a
                                                    className="trusted-contact-button trusted-contact-button--primary"
                                                    href={whatsappUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                >
                                                    Revisar y abrir WhatsApp
                                                </a>
                                            ) : (
                                                <button type="button" className="trusted-contact-button" disabled>
                                                    Escribe un mensaje para continuar
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                className="trusted-contact-button"
                                                onClick={() => setPendingAction(null)}
                                            >
                                                Cancelar
                                            </button>
                                        </div>
                                        <p className="trusted-contact-card__note">
                                            WhatsApp abrirá el texto como borrador; tendrás que enviarlo tú.
                                        </p>
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}

            {statusMessage && <p className="trusted-contacts-panel__status" role="status">{statusMessage}</p>}

            {formOpen && (
                <form className="trusted-contact-form" onSubmit={handleSave} aria-labelledby="trusted-contact-form-title">
                    <h4 id="trusted-contact-form-title">{editingId ? 'Editar contacto' : 'Agregar contacto'}</h4>
                    {formError && <p className="trusted-contacts-panel__error" role="alert">{formError}</p>}

                    <div className="trusted-contact-form__fields">
                        <div>
                            <label htmlFor="trusted-contact-name">Nombre</label>
                            <input
                                id="trusted-contact-name"
                                value={form.name}
                                maxLength={100}
                                autoComplete="name"
                                onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                                required
                            />
                        </div>
                        <div>
                            <label htmlFor="trusted-contact-relationship">Relación</label>
                            <input
                                id="trusted-contact-relationship"
                                value={form.relationship}
                                maxLength={80}
                                placeholder="Amistad, familiar…"
                                onChange={(event) => setForm((current) => ({ ...current, relationship: event.target.value }))}
                                required
                            />
                        </div>
                        <div>
                            <label htmlFor="trusted-contact-phone">Teléfono / WhatsApp</label>
                            <input
                                id="trusted-contact-phone"
                                type="tel"
                                value={form.phone}
                                maxLength={32}
                                autoComplete="tel"
                                placeholder="+52 55 1234 5678"
                                aria-describedby="trusted-contact-phone-help"
                                onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value }))}
                                required
                            />
                            <small id="trusted-contact-phone-help">
                                Incluye el signo + y el código de país para que WhatsApp encuentre el número.
                            </small>
                        </div>
                        <div>
                            <label htmlFor="trusted-contact-note">Nota opcional</label>
                            <textarea
                                id="trusted-contact-note"
                                value={form.note}
                                maxLength={500}
                                rows={3}
                                placeholder="¿Qué tipo de apoyo prefieres pedirle?"
                                onChange={(event) => setForm((current) => ({ ...current, note: event.target.value }))}
                            />
                        </div>
                    </div>

                    <div className="trusted-contact-card__actions">
                        <button
                            type="submit"
                            className="trusted-contact-button trusted-contact-button--primary"
                            disabled={saving}
                        >
                            {saving ? 'Guardando…' : 'Guardar contacto'}
                        </button>
                        <button type="button" className="trusted-contact-button" onClick={resetForm} disabled={saving}>
                            Cancelar
                        </button>
                    </div>
                </form>
            )}
        </section>
    );
}

export default TrustedContactsPanel;
