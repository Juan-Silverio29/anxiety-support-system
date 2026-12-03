import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { adminAPI } from '../api/api';
import { getApiErrorMessage } from '../utils/apiErrors';
import AdminFeedbackInbox from './AdminFeedbackInbox';
import AdminPulseSurveys from './AdminPulseSurveys';
import './AdminDashboard.css';

const EMPTY_RESOURCE = {
    name: '',
    phone: '',
    hours: '',
    country_region: ''
};

function AdminDashboard({ user, onLogout }) {
    const navigate = useNavigate();
    const [metrics, setMetrics] = useState(null);
    const [usersPage, setUsersPage] = useState({ items: [], total: 0, skip: 0, limit: 50 });
    const [resources, setResources] = useState([]);
    const [userSkip, setUserSkip] = useState(0);
    const [reloadKey, setReloadKey] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [statusMessage, setStatusMessage] = useState('');
    const [pendingUserStatus, setPendingUserStatus] = useState(null);
    const [pendingResourceStatus, setPendingResourceStatus] = useState(null);
    const [savingStatusId, setSavingStatusId] = useState(null);
    const [form, setForm] = useState(EMPTY_RESOURCE);
    const [editingResourceId, setEditingResourceId] = useState(null);
    const [savingResource, setSavingResource] = useState(false);

    useEffect(() => {
        let active = true;

        Promise.all([
            adminAPI.getMetrics(),
            adminAPI.getUsers({ skip: userSkip, limit: 50 }),
            adminAPI.getSupportResources()
        ])
            .then(([metricsResponse, usersResponse, resourcesResponse]) => {
                if (!active) return;
                setMetrics(metricsResponse.data);
                setUsersPage(usersResponse.data);
                setResources(resourcesResponse.data);
            })
            .catch((requestError) => {
                if (active) {
                    setError(getApiErrorMessage(
                        requestError,
                        'No se pudo cargar el panel. Comprueba tus permisos e inténtalo de nuevo.'
                    ));
                }
            })
            .finally(() => {
                if (active) setLoading(false);
            });

        return () => {
            active = false;
        };
    }, [reloadKey, userSkip]);

    const refresh = () => {
        setError('');
        setLoading(true);
        setReloadKey((current) => current + 1);
    };

    const changeUserPage = (nextSkip) => {
        setError('');
        setLoading(true);
        setUserSkip(nextSkip);
    };

    const confirmUserStatus = async () => {
        if (!pendingUserStatus) return;
        const { id, isActive } = pendingUserStatus;
        setSavingStatusId(id);
        setError('');
        setStatusMessage('');

        try {
            const response = await adminAPI.setUserStatus(id, isActive);
            setUsersPage((current) => ({
                ...current,
                items: current.items.map((item) => item.id === id ? response.data : item)
            }));
            setStatusMessage(isActive ? 'Cuenta activada.' : 'Cuenta desactivada.');
            setPendingUserStatus(null);
        } catch (requestError) {
            setError(getApiErrorMessage(requestError, 'No se pudo actualizar el estado de la cuenta.'));
        } finally {
            setSavingStatusId(null);
        }
    };

    const beginEditResource = (resource) => {
        setError('');
        setStatusMessage('');
        setPendingResourceStatus(null);
        setEditingResourceId(resource.id);
        setForm({
            name: resource.name,
            phone: resource.phone,
            hours: resource.hours,
            country_region: resource.country_region
        });
    };

    const resetResourceForm = () => {
        setForm(EMPTY_RESOURCE);
        setEditingResourceId(null);
    };

    const saveResource = async (event) => {
        event.preventDefault();
        setSavingResource(true);
        setError('');
        setStatusMessage('');

        try {
            const response = editingResourceId
                ? await adminAPI.updateSupportResource(editingResourceId, form)
                : await adminAPI.createSupportResource(form);
            setResources((current) => {
                const updated = editingResourceId
                    ? current.map((resource) => (
                        resource.id === editingResourceId ? response.data : resource
                    ))
                    : [...current, response.data];
                return updated.sort((first, second) => (
                    first.country_region.localeCompare(second.country_region)
                    || first.name.localeCompare(second.name)
                ));
            });
            setStatusMessage(editingResourceId ? 'Recurso actualizado.' : 'Recurso agregado.');
            resetResourceForm();
        } catch (requestError) {
            setError(getApiErrorMessage(requestError, 'No se pudo guardar el recurso.'));
        } finally {
            setSavingResource(false);
        }
    };

    const confirmResourceStatus = async () => {
        if (!pendingResourceStatus) return;
        const { id, isActive } = pendingResourceStatus;
        setSavingStatusId(id);
        setError('');
        setStatusMessage('');

        try {
            const response = await adminAPI.setSupportResourceStatus(id, isActive);
            setResources((current) => current.map((resource) => (
                resource.id === id ? response.data : resource
            )));
            setStatusMessage(isActive ? 'Recurso activado.' : 'Recurso desactivado.');
            setPendingResourceStatus(null);
        } catch (requestError) {
            setError(getApiErrorMessage(requestError, 'No se pudo cambiar el estado del recurso.'));
        } finally {
            setSavingStatusId(null);
        }
    };

    return (
        <main className="admin-dashboard">
            <header className="admin-dashboard__header">
                <div>
                    <p className="admin-dashboard__eyebrow">Administración</p>
                    <h1>Panel de gestión</h1>
                    <p>Sesión de administrador: {user.email}</p>
                </div>
                <div className="admin-dashboard__header-actions">
                    <button type="button" onClick={() => navigate('/dashboard')}>
                        Volver al seguimiento
                    </button>
                    <button type="button" className="admin-dashboard__logout" onClick={onLogout}>
                        Cerrar sesión
                    </button>
                </div>
            </header>

            <p className="admin-dashboard__privacy">
                Privacidad primero: las métricas son agregadas. Esta pantalla no muestra registros
                emocionales, notas ni contactos de confianza.
            </p>

            {error && <p className="admin-dashboard__error" role="alert">{error}</p>}
            {statusMessage && <p className="admin-dashboard__status" role="status">{statusMessage}</p>}
            {loading ? (
                <p className="admin-dashboard__loading" role="status" aria-live="polite">
                    Cargando datos administrativos…
                </p>
            ) : (
                <>
                    <section className="admin-dashboard__section" aria-labelledby="admin-metrics-title">
                        <h2 id="admin-metrics-title">Métricas agregadas</h2>
                        <div className="admin-dashboard__metrics">
                            <article className="admin-metric-card">
                                <h3>Cuentas habilitadas</h3>
                                <p>{metrics?.enabled_accounts ?? 0}</p>
                                <small>{metrics?.total_accounts ?? 0} cuentas registradas</small>
                            </article>
                            <article className="admin-metric-card">
                                <h3>Registros emocionales por semana</h3>
                                <p>{metrics?.average_records_per_week?.toFixed(2) ?? '0.00'}</p>
                                <small>Promedio de los últimos 30 días</small>
                            </article>
                            <article className="admin-metric-card">
                                <h3>Cuentas con promedio elevado</h3>
                                {metrics?.elevated_average_suppressed ? (
                                    <p className="admin-metric-card__suppressed">Dato protegido</p>
                                ) : (
                                    <p>{metrics?.elevated_average_percentage?.toFixed(1)}%</p>
                                )}
                                <small>
                                    {metrics?.elevated_average_suppressed
                                        ? `Se oculta hasta alcanzar ${metrics?.elevated_average_minimum_cohort} cuentas activas con registros.`
                                        : `Promedio individual >6 en los últimos ${metrics?.elevated_average_window_days} días.`}
                                </small>
                            </article>
                        </div>
                    </section>

                    <section className="admin-dashboard__section" aria-labelledby="admin-users-title">
                        <div className="admin-dashboard__section-heading">
                            <div>
                                <h2 id="admin-users-title">Cuentas</h2>
                                <p>Solo se muestran identificador, correo, fecha de alta, estado y rol.</p>
                            </div>
                            <button type="button" onClick={refresh}>Actualizar datos</button>
                        </div>
                        <div className="admin-table-wrap">
                            <table className="admin-table">
                                <thead>
                                    <tr>
                                        <th scope="col">ID</th>
                                        <th scope="col">Correo</th>
                                        <th scope="col">Registro</th>
                                        <th scope="col">Estado</th>
                                        <th scope="col">Rol</th>
                                        <th scope="col">Acción</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {usersPage.items.map((account) => (
                                        <tr key={account.id}>
                                            <td className="admin-table__id">{account.id}</td>
                                            <td>{account.email}</td>
                                            <td>{new Date(account.created_at).toLocaleDateString('es-MX')}</td>
                                            <td>{account.is_active ? 'Habilitada' : 'Desactivada'}</td>
                                            <td>{account.role === 'admin' ? 'Administrador' : 'Usuario'}</td>
                                            <td>
                                                {account.id === user.id ? (
                                                    <span>Tu cuenta</span>
                                                ) : pendingUserStatus?.id === account.id ? (
                                                    <div className="admin-inline-confirm">
                                                        <span>
                                                            ¿{pendingUserStatus.isActive ? 'Activar' : 'Desactivar'} esta cuenta?
                                                        </span>
                                                        <button
                                                            type="button"
                                                            onClick={confirmUserStatus}
                                                            disabled={savingStatusId === account.id}
                                                        >
                                                            Confirmar
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => setPendingUserStatus(null)}
                                                        >
                                                            Cancelar
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        className="admin-table__action"
                                                        onClick={() => setPendingUserStatus({
                                                            id: account.id,
                                                            isActive: !account.is_active
                                                        })}
                                                    >
                                                        {account.is_active ? 'Desactivar' : 'Activar'}
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                    {usersPage.items.length === 0 && (
                                        <tr><td colSpan="6">No hay cuentas en esta página.</td></tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                        <div className="admin-dashboard__pagination">
                            <span>{usersPage.total} cuentas en total</span>
                            <div>
                                <button
                                    type="button"
                                    onClick={() => changeUserPage(Math.max(0, userSkip - usersPage.limit))}
                                    disabled={userSkip === 0}
                                >
                                    Anterior
                                </button>
                                <button
                                    type="button"
                                    onClick={() => changeUserPage(userSkip + usersPage.limit)}
                                    disabled={userSkip + usersPage.limit >= usersPage.total}
                                >
                                    Siguiente
                                </button>
                            </div>
                        </div>
                    </section>

                    <section className="admin-dashboard__section" aria-labelledby="admin-resources-title">
                        <div className="admin-dashboard__section-heading">
                            <div>
                                <h2 id="admin-resources-title">Recursos de apoyo</h2>
                                <p>Los cambios activos se publican en el diálogo de apoyo de los usuarios.</p>
                            </div>
                        </div>

                        <form className="admin-resource-form" onSubmit={saveResource}>
                            <h3>{editingResourceId ? 'Editar recurso' : 'Agregar recurso'}</h3>
                            <div className="admin-resource-form__fields">
                                <label>
                                    Nombre
                                    <input
                                        value={form.name}
                                        onChange={(event) => setForm((current) => ({ ...current, name: event.target.value }))}
                                        maxLength={120}
                                        required
                                    />
                                </label>
                                <label>
                                    Teléfono
                                    <input
                                        value={form.phone}
                                        onChange={(event) => setForm((current) => ({ ...current, phone: event.target.value }))}
                                        placeholder="+52 55 1234 5678"
                                        maxLength={40}
                                        required
                                    />
                                </label>
                                <label>
                                    Horario
                                    <input
                                        value={form.hours}
                                        onChange={(event) => setForm((current) => ({ ...current, hours: event.target.value }))}
                                        placeholder="24/7, días hábiles…"
                                        maxLength={120}
                                        required
                                    />
                                </label>
                                <label>
                                    País o región
                                    <input
                                        value={form.country_region}
                                        onChange={(event) => setForm((current) => ({ ...current, country_region: event.target.value }))}
                                        maxLength={100}
                                        required
                                    />
                                </label>
                            </div>
                            <div className="admin-dashboard__form-actions">
                                <button type="submit" disabled={savingResource}>
                                    {savingResource ? 'Guardando…' : editingResourceId ? 'Guardar cambios' : 'Agregar recurso'}
                                </button>
                                {editingResourceId && (
                                    <button type="button" onClick={resetResourceForm} disabled={savingResource}>
                                        Cancelar edición
                                    </button>
                                )}
                            </div>
                        </form>

                        <div className="admin-table-wrap">
                            <table className="admin-table">
                                <thead>
                                    <tr>
                                        <th scope="col">Recurso</th>
                                        <th scope="col">Teléfono</th>
                                        <th scope="col">Horario</th>
                                        <th scope="col">País / región</th>
                                        <th scope="col">Estado</th>
                                        <th scope="col">Acciones</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {resources.map((resource) => (
                                        <tr key={resource.id}>
                                            <td>{resource.name}</td>
                                            <td>{resource.phone}</td>
                                            <td>{resource.hours}</td>
                                            <td>{resource.country_region}</td>
                                            <td>{resource.is_active ? 'Publicado' : 'Desactivado'}</td>
                                            <td>
                                                {pendingResourceStatus?.id === resource.id ? (
                                                    <div className="admin-inline-confirm">
                                                        <span>
                                                            ¿{pendingResourceStatus.isActive ? 'Publicar' : 'Desactivar'}?
                                                        </span>
                                                        <button
                                                            type="button"
                                                            onClick={confirmResourceStatus}
                                                            disabled={savingStatusId === resource.id}
                                                        >
                                                            Confirmar
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => setPendingResourceStatus(null)}
                                                        >
                                                            Cancelar
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <div className="admin-row-actions">
                                                        <button type="button" onClick={() => beginEditResource(resource)}>
                                                            Editar
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => setPendingResourceStatus({
                                                                id: resource.id,
                                                                isActive: !resource.is_active
                                                            })}
                                                        >
                                                            {resource.is_active ? 'Desactivar' : 'Publicar'}
                                                        </button>
                                                    </div>
                                                )}
                                            </td>
                                        </tr>
                                    ))}
                                    {resources.length === 0 && (
                                        <tr><td colSpan="6">Aún no hay recursos configurados.</td></tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </section>

                    <AdminFeedbackInbox />
                    <AdminPulseSurveys />
                </>
            )}
        </main>
    );
}

export default AdminDashboard;
