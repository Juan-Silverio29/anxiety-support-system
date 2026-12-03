import { useEffect, useState } from 'react';
import { adminAPI } from '../api/api';
import { getApiErrorMessage } from '../utils/apiErrors';

const FEEDBACK_CATEGORIES = [
    'Sugerencia de mejora',
    'Reportar un problema',
    'Comentario general'
];
const FEEDBACK_STATUSES = [
    { value: 'pending', label: 'Pendiente' },
    { value: 'reviewed', label: 'Revisado' },
    { value: 'resolved', label: 'Resuelto' }
];

function AdminFeedbackInbox() {
    const [page, setPage] = useState({ items: [], total: 0, skip: 0, limit: 25 });
    const [category, setCategory] = useState('');
    const [status, setStatus] = useState('');
    const [statusSelections, setStatusSelections] = useState({});
    const [reloadKey, setReloadKey] = useState(0);
    const [loading, setLoading] = useState(true);
    const [savingId, setSavingId] = useState(null);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');

    useEffect(() => {
        let mounted = true;
        setLoading(true);
        adminAPI.getFeedback({
            category: category || undefined,
            status: status || undefined,
            skip: page.skip,
            limit: page.limit
        })
            .then(({ data }) => {
                if (!mounted) return;
                setPage(data);
                setStatusSelections((current) => ({
                    ...current,
                    ...Object.fromEntries(data.items.map((item) => [item.id, item.status]))
                }));
                setError('');
            })
            .catch((requestError) => {
                if (mounted) {
                    setError(getApiErrorMessage(requestError, 'No se pudieron cargar los comentarios.'));
                }
            })
            .finally(() => {
                if (mounted) setLoading(false);
            });
        return () => {
            mounted = false;
        };
    }, [category, status, page.skip, page.limit, reloadKey]);

    const saveStatus = async (feedbackId) => {
        const nextStatus = statusSelections[feedbackId];
        setSavingId(feedbackId);
        setError('');
        setNotice('');
        try {
            const { data } = await adminAPI.setFeedbackStatus(feedbackId, nextStatus);
            setPage((current) => ({
                ...current,
                items: current.items.map((item) => item.id === feedbackId ? data : item)
            }));
            setNotice('Estado del comentario actualizado.');
        } catch (requestError) {
            setError(getApiErrorMessage(requestError, 'No se pudo actualizar el estado.'));
        } finally {
            setSavingId(null);
        }
    };

    return (
        <section className="admin-dashboard__section" aria-labelledby="admin-feedback-title">
            <div className="admin-dashboard__section-heading">
                <div>
                    <h2 id="admin-feedback-title">Comentarios y sugerencias</h2>
                    <p>Los comentarios anónimos no incluyen identificador de cuenta ni correo.</p>
                </div>
                <button type="button" onClick={() => setReloadKey((value) => value + 1)}>
                    Actualizar
                </button>
            </div>

            <div className="admin-feedback-filters">
                <label>
                    Categoría
                    <select
                        value={category}
                        onChange={(event) => {
                            setPage((current) => ({ ...current, skip: 0 }));
                            setCategory(event.target.value);
                        }}
                    >
                        <option value="">Todas</option>
                        {FEEDBACK_CATEGORIES.map((item) => <option key={item}>{item}</option>)}
                    </select>
                </label>
                <label>
                    Estado
                    <select
                        value={status}
                        onChange={(event) => {
                            setPage((current) => ({ ...current, skip: 0 }));
                            setStatus(event.target.value);
                        }}
                    >
                        <option value="">Todos</option>
                        {FEEDBACK_STATUSES.map((item) => (
                            <option key={item.value} value={item.value}>{item.label}</option>
                        ))}
                    </select>
                </label>
            </div>

            {error && <p className="admin-dashboard__error" role="alert">{error}</p>}
            {notice && <p className="admin-dashboard__status" role="status">{notice}</p>}
            {loading ? (
                <p className="admin-dashboard__loading" role="status">Cargando comentarios…</p>
            ) : (
                <>
                    <div className="admin-feedback-list">
                        {page.items.map((item) => (
                            <article className="admin-feedback-item" key={item.id}>
                                <div className="admin-feedback-item__meta">
                                    <strong>{item.category}</strong>
                                    <time dateTime={item.created_at}>
                                        {new Date(item.created_at).toLocaleString('es-MX')}
                                    </time>
                                </div>
                                <p className="admin-feedback-item__message">{item.message}</p>
                                <p className="admin-feedback-item__contact">
                                    {item.contact_email
                                        ? `Pidió seguimiento: ${item.contact_email}`
                                        : 'Enviado anónimamente'}
                                </p>
                                <div className="admin-feedback-item__actions">
                                    <label htmlFor={`feedback-status-${item.id}`}>Estado</label>
                                    <select
                                        id={`feedback-status-${item.id}`}
                                        value={statusSelections[item.id] ?? item.status}
                                        onChange={(event) => setStatusSelections((current) => ({
                                            ...current,
                                            [item.id]: event.target.value
                                        }))}
                                    >
                                        {FEEDBACK_STATUSES.map((option) => (
                                            <option key={option.value} value={option.value}>
                                                {option.label}
                                            </option>
                                        ))}
                                    </select>
                                    <button
                                        type="button"
                                        onClick={() => saveStatus(item.id)}
                                        disabled={
                                            savingId === item.id
                                            || (statusSelections[item.id] ?? item.status) === item.status
                                        }
                                    >
                                        {savingId === item.id ? 'Guardando…' : 'Guardar estado'}
                                    </button>
                                </div>
                            </article>
                        ))}
                        {page.items.length === 0 && (
                            <p className="admin-feedback-empty">No hay comentarios que coincidan con los filtros.</p>
                        )}
                    </div>
                    <div className="admin-dashboard__pagination">
                        <span>{page.total} comentarios</span>
                        <div>
                            <button
                                type="button"
                                onClick={() => setPage((current) => ({
                                    ...current,
                                    skip: Math.max(0, current.skip - current.limit)
                                }))}
                                disabled={page.skip === 0}
                            >
                                Anterior
                            </button>
                            <button
                                type="button"
                                onClick={() => setPage((current) => ({
                                    ...current,
                                    skip: current.skip + current.limit
                                }))}
                                disabled={page.skip + page.limit >= page.total}
                            >
                                Siguiente
                            </button>
                        </div>
                    </div>
                </>
            )}
        </section>
    );
}

export default AdminFeedbackInbox;
