import { useEffect, useState } from 'react';
import { adminAPI } from '../api/api';
import { getApiErrorMessage } from '../utils/apiErrors';

const INITIAL_OPTIONS = '1\n2\n3\n4\n5';

function AdminPulseSurveys() {
    const [surveys, setSurveys] = useState([]);
    const [question, setQuestion] = useState('');
    const [optionsText, setOptionsText] = useState(INITIAL_OPTIONS);
    const [reloadKey, setReloadKey] = useState(0);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [savingId, setSavingId] = useState(null);
    const [error, setError] = useState('');
    const [notice, setNotice] = useState('');

    useEffect(() => {
        let mounted = true;
        setLoading(true);
        adminAPI.getPulseSurveys()
            .then(({ data }) => {
                if (mounted) {
                    setSurveys(data);
                    setError('');
                }
            })
            .catch((requestError) => {
                if (mounted) {
                    setError(getApiErrorMessage(requestError, 'No se pudieron cargar las encuestas.'));
                }
            })
            .finally(() => {
                if (mounted) setLoading(false);
            });
        return () => {
            mounted = false;
        };
    }, [reloadKey]);

    const createSurvey = async (event) => {
        event.preventDefault();
        setSaving(true);
        setError('');
        setNotice('');
        const options = optionsText.split(/\r?\n/).map((option) => option.trim()).filter(Boolean);
        try {
            await adminAPI.createPulseSurvey({ question: question.trim(), options });
            setQuestion('');
            setOptionsText(INITIAL_OPTIONS);
            setNotice('Encuesta creada y activada. La encuesta activa anterior se pausó.');
            setReloadKey((value) => value + 1);
        } catch (requestError) {
            setError(getApiErrorMessage(
                requestError,
                'No se pudo crear la encuesta. Usa entre 2 y 6 opciones distintas.'
            ));
        } finally {
            setSaving(false);
        }
    };

    const changeSurveyStatus = async (survey) => {
        setSavingId(survey.id);
        setError('');
        setNotice('');
        try {
            await adminAPI.setPulseSurveyStatus(survey.id, !survey.is_active);
            setNotice(survey.is_active ? 'Encuesta pausada.' : 'Encuesta activada.');
            setReloadKey((value) => value + 1);
        } catch (requestError) {
            setError(getApiErrorMessage(requestError, 'No se pudo cambiar el estado de la encuesta.'));
        } finally {
            setSavingId(null);
        }
    };

    return (
        <section className="admin-dashboard__section" aria-labelledby="admin-surveys-title">
            <div className="admin-dashboard__section-heading">
                <div>
                    <h2 id="admin-surveys-title">Pulso de bienestar y uso</h2>
                    <p>Se presenta una encuesta activa a la vez. El panel solo muestra resultados agregados.</p>
                </div>
                <button type="button" onClick={() => setReloadKey((value) => value + 1)}>
                    Actualizar
                </button>
            </div>

            <form className="admin-survey-form" onSubmit={createSurvey}>
                <h3>Crear una encuesta breve</h3>
                <label htmlFor="pulse-survey-question">Pregunta</label>
                <textarea
                    id="pulse-survey-question"
                    rows={2}
                    maxLength={300}
                    minLength={8}
                    required
                    value={question}
                    onChange={(event) => setQuestion(event.target.value)}
                    placeholder="¿Qué tan útil te resulta la app esta semana?"
                />
                <label htmlFor="pulse-survey-options">Opciones (una por línea, de 2 a 6)</label>
                <textarea
                    id="pulse-survey-options"
                    rows={5}
                    maxLength={650}
                    required
                    value={optionsText}
                    onChange={(event) => setOptionsText(event.target.value)}
                />
                <button type="submit" disabled={saving || question.trim().length < 8}>
                    {saving ? 'Creando…' : 'Crear y activar'}
                </button>
            </form>

            {error && <p className="admin-dashboard__error" role="alert">{error}</p>}
            {notice && <p className="admin-dashboard__status" role="status">{notice}</p>}
            {loading ? (
                <p className="admin-dashboard__loading" role="status">Cargando encuestas…</p>
            ) : (
                <div className="admin-survey-list">
                    {surveys.map((survey) => (
                        <article className="admin-survey-item" key={survey.id}>
                            <div className="admin-survey-item__heading">
                                <div>
                                    <h3>{survey.question}</h3>
                                    <p>
                                        {survey.is_active ? 'Activa' : 'Pausada'} · {survey.total_votes} respuestas
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => changeSurveyStatus(survey)}
                                    disabled={savingId === survey.id}
                                >
                                    {savingId === survey.id
                                        ? 'Guardando…'
                                        : survey.is_active ? 'Pausar' : 'Activar'}
                                </button>
                            </div>
                            <ul className="admin-survey-results">
                                {survey.results.map((result) => (
                                    <li key={result.option}>
                                        <div className="admin-survey-results__label">
                                            <span>{result.option}</span>
                                            <span>{result.votes} · {result.percentage.toFixed(1)}%</span>
                                        </div>
                                        <div
                                            className="admin-survey-results__track"
                                            role="progressbar"
                                            aria-label={`${result.option}: ${result.percentage.toFixed(1)} por ciento`}
                                            aria-valuemin="0"
                                            aria-valuemax="100"
                                            aria-valuenow={result.percentage}
                                        >
                                            <span style={{ width: `${result.percentage}%` }} />
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        </article>
                    ))}
                    {surveys.length === 0 && (
                        <p className="admin-feedback-empty">Aún no has creado encuestas.</p>
                    )}
                </div>
            )}
        </section>
    );
}

export default AdminPulseSurveys;
