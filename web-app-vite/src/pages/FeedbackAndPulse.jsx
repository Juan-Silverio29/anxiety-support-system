import { useEffect, useState } from 'react';
import { feedbackAPI, pulseSurveyAPI } from '../api/api';
import { getApiErrorMessage } from '../utils/apiErrors';
import './FeedbackAndPulse.css';

const FEEDBACK_CATEGORIES = [
    'Sugerencia de mejora',
    'Reportar un problema',
    'Comentario general'
];

function FeedbackAndPulse({ user }) {
    const [category, setCategory] = useState(FEEDBACK_CATEGORIES[0]);
    const [message, setMessage] = useState('');
    const [contactMode, setContactMode] = useState('anonymous');
    const [contactEmail, setContactEmail] = useState(user?.email ?? '');
    const [sendingFeedback, setSendingFeedback] = useState(false);
    const [feedbackError, setFeedbackError] = useState('');
    const [feedbackStatus, setFeedbackStatus] = useState('');
    const [survey, setSurvey] = useState(null);
    const [surveyLoading, setSurveyLoading] = useState(true);
    const [surveyError, setSurveyError] = useState('');
    const [surveyStatus, setSurveyStatus] = useState('');
    const [submittingAnswer, setSubmittingAnswer] = useState(false);

    useEffect(() => {
        let mounted = true;
        pulseSurveyAPI.getActive()
            .then(({ data }) => {
                if (mounted) setSurvey(data);
            })
            .catch((error) => {
                if (mounted) {
                    setSurveyError(getApiErrorMessage(error, 'No se pudo cargar la encuesta.'));
                }
            })
            .finally(() => {
                if (mounted) setSurveyLoading(false);
            });
        return () => {
            mounted = false;
        };
    }, []);

    const describeFeedbackError = (error) => {
        if (!error) return 'No se pudo enviar el comentario. Inténtalo otra vez.';

        if (error.code === 'ECONNABORTED' || error.message === 'Network Error' || !error.response) {
            return 'El servidor tardó en responder (puede estar despertando tras un periodo de inactividad). Espera unos segundos e inténtalo de nuevo.';
        }

        if (error.response?.status === 401) {
            return 'Tu sesión expiró. Vuelve a iniciar sesión y envía de nuevo tu comentario; el texto sigue aquí.';
        }

        if (error.response?.status === 422) {
            const detail = error.response?.data?.detail;
            if (Array.isArray(detail)) {
                const fieldMessages = detail.map((item) => {
                    const field = item?.loc?.[1];
                    if (field === 'message') {
                        return 'El comentario debe tener al menos 10 caracteres y máximo 2000.';
                    }
                    if (field === 'category') {
                        return 'Elige una categoría válida del formulario.';
                    }
                    if (field === 'contact_email') {
                        return 'El correo para seguimiento no es válido. Escríbelo como nombre@dominio.com o envíalo anónimamente.';
                    }
                    return typeof item?.msg === 'string' ? item.msg : null;
                }).filter(Boolean);
                if (fieldMessages.length) return fieldMessages.join('. ');
            }
        }

        return getApiErrorMessage(error, 'No se pudo enviar el comentario. Inténtalo otra vez.');
    };

    const submitFeedback = async (event) => {
        event.preventDefault();
        setSendingFeedback(true);
        setFeedbackError('');
        setFeedbackStatus('');

        try {
            await feedbackAPI.submit({
                category,
                message: message.trim(),
                contact_email: contactMode === 'email' ? contactEmail.trim() : null
            });
            setMessage('');
            setFeedbackStatus('Gracias por compartirlo. Tu comentario quedó registrado.');
        } catch (error) {
            setFeedbackError(describeFeedbackError(error));
        } finally {
            setSendingFeedback(false);
        }
    };

    const submitAnswer = async (answer) => {
        if (!survey || submittingAnswer || survey.has_voted) return;
        setSubmittingAnswer(true);
        setSurveyError('');
        setSurveyStatus('');
        try {
            await pulseSurveyAPI.vote(survey.id, answer);
            setSurvey((current) => ({ ...current, has_voted: true }));
            setSurveyStatus('Gracias. Tu respuesta se agregó al resultado anónimo.');
        } catch (error) {
            setSurveyError(getApiErrorMessage(error, 'No se pudo guardar la respuesta.'));
        } finally {
            setSubmittingAnswer(false);
        }
    };

    const dismissSurvey = () => {
        if (survey) sessionStorage.setItem('dismissed-pulse-survey', survey.id);
        setSurvey(null);
    };

    const isSurveyDismissed = survey
        && sessionStorage.getItem('dismissed-pulse-survey') === survey.id;

    return (
        <section className="feedback-pulse" aria-label="Comentarios y pulso de la aplicación">
            {!surveyLoading && survey && !isSurveyDismissed && (
                <section className="pulse-card" aria-labelledby="pulse-card-title">
                    <div className="pulse-card__heading">
                        <div>
                            <p className="feedback-pulse__eyebrow">Pulso de la app</p>
                            <h2 id="pulse-card-title">Una pregunta breve</h2>
                            <p>{survey.question}</p>
                        </div>
                        {!survey.has_voted && (
                            <button
                                type="button"
                                className="pulse-card__dismiss"
                                onClick={dismissSurvey}
                                aria-label="Ignorar la encuesta por ahora"
                            >
                                Ahora no
                            </button>
                        )}
                    </div>
                    {survey.has_voted ? (
                        <p className="feedback-pulse__status" role="status">
                            {surveyStatus || 'Gracias; ya registraste tu respuesta.'}
                        </p>
                    ) : (
                        <div className="pulse-card__options" role="group" aria-label="Elige una respuesta">
                            {survey.options.map((option) => (
                                <button
                                    key={option}
                                    type="button"
                                    onClick={() => submitAnswer(option)}
                                    disabled={submittingAnswer}
                                    aria-label={`Responder: ${option}`}
                                >
                                    {option}
                                </button>
                            ))}
                        </div>
                    )}
                    {surveyError && <p className="feedback-pulse__error" role="alert">{surveyError}</p>}
                    {!survey.has_voted && (
                        <p className="feedback-pulse__privacy">
                            Participar es opcional; se cuenta un solo voto por cuenta y solo se muestran totales.
                        </p>
                    )}
                </section>
            )}

            <details className="feedback-form">
                <summary>Enviar comentarios o sugerencias</summary>
                <div className="feedback-form__content">
                    <p id="feedback-privacy-note">
                        Tu comentario es voluntario. Si eliges enviarlo anónimamente, no guardamos tu cuenta ni tu correo.
                        El administrador solo verá tu correo si decides incluirlo para recibir seguimiento.
                    </p>
                    {feedbackError && <p className="feedback-pulse__error" role="alert">{feedbackError}</p>}
                    {feedbackStatus && <p className="feedback-pulse__status" role="status">{feedbackStatus}</p>}
                    <form onSubmit={submitFeedback}>
                        <label htmlFor="feedback-category">Categoría</label>
                        <select
                            id="feedback-category"
                            value={category}
                            onChange={(event) => setCategory(event.target.value)}
                        >
                            {FEEDBACK_CATEGORIES.map((item) => <option key={item}>{item}</option>)}
                        </select>

                        <label htmlFor="feedback-message">Comentario</label>
                        <textarea
                            id="feedback-message"
                            value={message}
                            onChange={(event) => setMessage(event.target.value)}
                            minLength={10}
                            maxLength={2000}
                            rows={5}
                            required
                            aria-describedby="feedback-character-count feedback-privacy-note"
                            placeholder="Cuéntanos qué te gustaría mejorar…"
                        />
                        <span id="feedback-character-count" className="feedback-form__counter">
                            {message.length}/2000
                        </span>

                        <fieldset>
                            <legend>¿Quieres dejar un correo para seguimiento?</legend>
                            <label className="feedback-form__choice">
                                <input
                                    type="radio"
                                    name="feedback-contact-mode"
                                    value="anonymous"
                                    checked={contactMode === 'anonymous'}
                                    onChange={() => setContactMode('anonymous')}
                                />
                                Enviar anónimamente
                            </label>
                            <label className="feedback-form__choice">
                                <input
                                    type="radio"
                                    name="feedback-contact-mode"
                                    value="email"
                                    checked={contactMode === 'email'}
                                    onChange={() => setContactMode('email')}
                                />
                                Incluir mi correo
                            </label>
                        </fieldset>

                        {contactMode === 'email' && (
                            <>
                                <label htmlFor="feedback-email">Correo para seguimiento</label>
                                <input
                                    id="feedback-email"
                                    type="email"
                                    maxLength={255}
                                    autoComplete="email"
                                    required
                                    value={contactEmail}
                                    onChange={(event) => setContactEmail(event.target.value)}
                                />
                            </>
                        )}
                        <button
                            type="submit"
                            disabled={sendingFeedback || message.trim().length < 10}
                            aria-busy={sendingFeedback}
                        >
                            {sendingFeedback
                                ? 'Enviando… puede tardar hasta un minuto si el servidor está despertando.'
                                : 'Enviar comentario'}
                        </button>
                    </form>
                </div>
            </details>

            {surveyError && !survey && !surveyLoading && (
                <p className="feedback-pulse__error" role="status">{surveyError}</p>
            )}
        </section>
    );
}

export default FeedbackAndPulse;
