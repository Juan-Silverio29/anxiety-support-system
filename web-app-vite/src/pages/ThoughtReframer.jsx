import { useState } from 'react';
import { aiGuideAPI } from '../api/api';
import { getApiErrorMessage } from '../utils/apiErrors';
import './ThoughtReframer.css';

function ThoughtReframer() {
    const [thought, setThought] = useState('');
    const [result, setResult] = useState(null);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const handleSubmit = async (event) => {
        event.preventDefault();
        const trimmedThought = thought.trim();
        if (trimmedThought.length < 10 || trimmedThought.length > 400) {
            setError('Escribe entre 10 y 400 caracteres para continuar.');
            return;
        }

        setLoading(true);
        setError('');
        setResult(null);
        try {
            const response = await aiGuideAPI.reframe(trimmedThought);
            setResult(response.data);
        } catch (requestError) {
            setError(getApiErrorMessage(
                requestError,
                'No pudimos preparar una reflexión ahora. Inténtalo más tarde.'
            ));
        } finally {
            setLoading(false);
        }
    };

    return (
        <section className="thought-reframer" aria-labelledby="thought-reframer-title">
            <p className="thought-reframer__eyebrow">Herramienta de calma</p>
            <h3 id="thought-reframer-title">Desenreda un pensamiento (Guía IA)</h3>
            <p className="thought-reframer__intro">
                Comparte brevemente qué te preocupa y exploraremos una perspectiva amable, sin juicios ni diagnósticos.
            </p>
            <form className="thought-reframer__form" onSubmit={handleSubmit}>
                <label htmlFor="thought-reframer-input">¿Qué pensamiento te gustaría mirar con más calma?</label>
                <textarea
                    id="thought-reframer-input"
                    value={thought}
                    onChange={(event) => setThought(event.target.value)}
                    minLength={10}
                    maxLength={400}
                    rows={4}
                    placeholder="Por ejemplo: Me preocupa no poder terminar todo lo que tengo pendiente."
                    disabled={loading}
                    aria-describedby="thought-reframer-help thought-reframer-count"
                    required
                />
                <div className="thought-reframer__meta">
                    <span id="thought-reframer-help">
                        De 10 a 400 caracteres. Tu texto se envía a Google Gemini para generar la respuesta y no se guarda en la app.
                    </span>
                    <span id="thought-reframer-count" aria-live="off">{thought.length}/400</span>
                </div>
                <button type="submit" className="thought-reframer__submit" disabled={loading}>
                    {loading ? 'Preparando reflexión…' : 'Explorar con calma'}
                </button>
            </form>

            {error && <p className="thought-reframer__error" role="alert">{error}</p>}

            {result?.is_crisis ? (
                <div className="thought-reframer__crisis" role="alert">
                    <h4>Busca apoyo ahora</h4>
                    <p>{result.response}</p>
                    <ul>
                        {result.support_resources.map((resource) => (
                            <li key={resource.name}>
                                <strong>{resource.name}:</strong>{' '}
                                <a href={`tel:${resource.phone.replace(/[^\d+]/g, '')}`}>{resource.phone}</a>
                                {resource.description ? ` — ${resource.description}` : ''}
                            </li>
                        ))}
                    </ul>
                </div>
            ) : result?.response ? (
                <div className="thought-reframer__response" aria-live="polite">
                    <h4>Una reflexión para este momento</h4>
                    <p>{result.response}</p>
                    <p className="thought-reframer__disclaimer">
                        Esta guía es de bienestar emocional y no sustituye apoyo profesional.
                    </p>
                </div>
            ) : null}
        </section>
    );
}

export default ThoughtReframer;
