// Dashboard.jsx
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { moodAPI, breathingAPI } from '../api/api';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { exportToCSV } from '../utils/exportData';
import { getApiErrorMessage } from '../utils/apiErrors';
import { authAPI } from '../api/api';
import SupportResourcesDialog from './SupportResourcesDialog';
import FeedbackAndPulse from './FeedbackAndPulse';
import GroundingExercise from './GroundingExercise';
import CalmingBubbles from './CalmingBubbles';
import BodyScanExercise from './BodyScanExercise';
import ThoughtReframer from './ThoughtReframer';
import AmbientSoundControl from './AmbientSoundControl';
import InstallAppPrompt from './InstallAppPrompt';
import DailyInspirationAndReminders from './DailyInspirationAndReminders';
import './Dashboard.css';

const ELEVATED_AVERAGE_THRESHOLD = 6;

// Muestra un nombre amigable: si el username llega con formato google_<hash>,
// usa la parte antes del @ del correo como respaldo.
const getFriendlyName = (user) => {
    const username = user?.username || '';
    if (/^google_[0-9a-f]{8,}$/i.test(username)) {
        return (user?.email || '').split('@')[0] || 'Usuario';
    }
    return username || (user?.email || '').split('@')[0] || 'Usuario';
};

function Dashboard({ user, onLogout, installPrompt, onInstallPromptConsumed }) {
    const navigate = useNavigate();
    // ========== STATES ==========
    const [moodLogs, setMoodLogs] = useState([]);
    const [statistics, setStatistics] = useState(null);
    const [showForm, setShowForm] = useState(false);
    const [newMood, setNewMood] = useState({ intensity_level: 5, context: '', notes: '' });
    const [moodFormError, setMoodFormError] = useState('');
    const [isSavingMood, setIsSavingMood] = useState(false);
    const [breathingSessions, setBreathingSessions] = useState([]);
    const [loadError, setLoadError] = useState('');
    const [breathingError, setBreathingError] = useState('');
    const [sessionToRetry, setSessionToRetry] = useState(null);
    const [showBreathingForm, setShowBreathingForm] = useState(false);
    const [newSession, setNewSession] = useState({ duration_seconds: 180 });
    const [loading, setLoading] = useState(true);
    const [editingLog, setEditingLog] = useState(null);
    const [filter, setFilter] = useState("7days");
    const [darkMode, setDarkMode] = useState(() => localStorage.getItem('darkMode') === 'true');
    const [showCrisis, setShowCrisis] = useState(false);
    const [displayName, setDisplayName] = useState(getFriendlyName(user));
    const [editingName, setEditingName] = useState(false);
    const [nameDraft, setNameDraft] = useState('');
    const [nameError, setNameError] = useState('');
    const [isSavingName, setIsSavingName] = useState(false);
    const breathingSectionRef = useRef(null);
    const moodSectionRef = useRef(null);

    const openSupportDialog = useCallback(() => setShowCrisis(true), []);
    const closeSupportDialog = useCallback(() => setShowCrisis(false), []);
    const focusBreathingSection = () => {
        const section = breathingSectionRef.current;
        if (!section) return;

        const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        section.scrollIntoView({
            behavior: prefersReducedMotion ? 'auto' : 'smooth',
            block: 'center'
        });
        section.focus({ preventScroll: true });
    };

    // Protocolo de crisis: ansiedad >= 9 en alguno de los 3 últimos registros
    const crisisDetected = moodLogs.slice(0, 3).some(log => log.intensity_level >= 9);
    const elevatedAverage = statistics?.average_intensity != null
        && statistics.average_intensity > ELEVATED_AVERAGE_THRESHOLD;
    
    // === ESTADOS DE RESPIRACIÓN 4-7-8 PRO ===
    const [isBreathing, setIsBreathing] = useState(false);
    const [isStartingBreathing, setIsStartingBreathing] = useState(false);
    const [sessionSecondsRemaining, setSessionSecondsRemaining] = useState(null);
    const [breathingPhase, setBreathingPhase] = useState('');
    const [currentInstruction, setCurrentInstruction] = useState('');
    const [breathingText, setBreathingText] = useState('');
    const [timer, setTimer] = useState('');
    
    // Refs para los timers
    const breathingIntervalRef = useRef(null);
    const breathingStepRef = useRef(0);
    const breathingSecondsRef = useRef(4);
    const sessionSecondsRef = useRef(0);
    const isStartingBreathingRef = useRef(false);

    // ========== UTILIDADES ==========
    const formatDate = (date) => {
        const d = new Date(date);
        const day = d.getDate().toString().padStart(2, '0');
        const month = (d.getMonth() + 1).toString().padStart(2, '0');
        const year = d.getFullYear();
        const hours = d.getHours().toString().padStart(2, '0');
        const minutes = d.getMinutes().toString().padStart(2, '0');
        return `${day}/${month}/${year} ${hours}:${minutes}`;
    };

    const getAverageIntensity = () => {
        if (!statistics || statistics.total_logs === 0 || statistics.average_intensity == null) {
            return null;
        }
        return Number(statistics.average_intensity.toFixed(1));
    };

    const getIntensityColor = (level) => {
        if (level <= 3) return '#4CAF50';
        if (level <= 6) return '#FFC107';
        return '#F44336';
    };

    const getIntensityLabel = (level) => {
        if (level <= 3) return 'Baja';
        if (level <= 6) return 'Moderada';
        return 'Alta';
    };

    const getMoodEmoji = (level) => {
        if (level <= 3) return "😊";
        if (level <= 6) return "😐";
        if (level <= 8) return "😟";
        return "😰";
    };

    const getLastLogDate = () => {
        if (moodLogs.length === 0) return "Sin registros";
        const last = moodLogs[0];
        return new Date(last.timestamp).toLocaleDateString('es-MX', {
            day: '2-digit', month: 'short', year: 'numeric'
        });
    };

    const generateHeatmapData = () => {
        const map = {};
        moodLogs.forEach(log => {
            const date = new Date(log.timestamp).toLocaleDateString('sv-SE');
            if (!map[date]) map[date] = [];
            map[date].push(log.intensity_level);
        });
        const today = new Date();
        return Array.from({ length: 30 }, (_, index) => {
            const day = new Date(today);
            day.setDate(today.getDate() - (29 - index));
            const date = day.toLocaleDateString('sv-SE');
            const values = map[date] || [];
            return {
                date,
                avg: values.length ? values.reduce((a, b) => a + b, 0) / values.length : null
            };
        });
    };

    // ========== OPTIMIZACIONES CON useMemo ==========
    const filteredLogs = useMemo(() => {
        const now = new Date();
        return moodLogs.filter(log => {
            const logDate = new Date(log.timestamp);
            if (filter === "today") return logDate.toDateString() === now.toDateString();
            if (filter === "7days") {
                const lastWeek = new Date();
                lastWeek.setDate(now.getDate() - 7);
                return logDate >= lastWeek;
            }
            if (filter === "30days") {
                const lastMonth = new Date();
                lastMonth.setDate(now.getDate() - 30);
                return logDate >= lastMonth;
            }
            return true;
        });
    }, [moodLogs, filter]);

    const chartData = useMemo(() => {
        return Object.values(
            filteredLogs.reduce((acc, log) => {
                const timestamp = new Date(log.timestamp);
                const dateKey = timestamp.toLocaleDateString('sv-SE');
                if (!acc[dateKey]) {
                    acc[dateKey] = {
                        date: timestamp.toLocaleDateString('es-MX', {
                            day: '2-digit',
                            month: 'short',
                            year: 'numeric'
                        }),
                        total: 0,
                        count: 0,
                        dateKey
                    };
                }
                acc[dateKey].total += log.intensity_level;
                acc[dateKey].count++;
                return acc;
            }, {})
        ).map(day => ({
            date: day.date,
            intensity: Number((day.total / day.count).toFixed(1)),
            dateKey: day.dateKey
        })).sort((a, b) => a.dateKey.localeCompare(b.dateKey));
    }, [filteredLogs]);

    // ========== FUNCIONES DE CARGA ==========
    const loadMoodLogs = useCallback(async () => {
        const logs = await moodAPI.getAllLogs();
        setMoodLogs(logs);
    }, []);

    const loadStatistics = useCallback(async () => {
        const response = await moodAPI.getStatistics();
        setStatistics(response.data);
    }, []);

    const loadBreathingSessions = useCallback(async () => {
        const sessions = await breathingAPI.getAllSessions();
        setBreathingSessions(sessions);
    }, []);

    const loadData = useCallback(async () => {
        setLoading(true);
        setLoadError('');
        try {
            await Promise.all([
                loadMoodLogs(),
                loadStatistics(),
                loadBreathingSessions()
            ]);
        } catch (error) {
            console.error('Error cargando datos:', error);
            setLoadError('No se pudieron cargar tus datos. Comprueba tu conexión e inténtalo de nuevo.');
        } finally {
            setLoading(false);
        }
    }, [loadMoodLogs, loadStatistics, loadBreathingSessions]);

    // ========== CRUD Mood Logs ==========
    const handleCreateMoodLog = async (e) => {
        e.preventDefault();
        setMoodFormError('');
        setIsSavingMood(true);
        try {
            if (editingLog) {
                await moodAPI.updateLog(editingLog.id, newMood);
            } else {
                await moodAPI.createLog(newMood);
            }
            setShowForm(false);
            setEditingLog(null);
            setNewMood({ intensity_level: 5, context: '', notes: '' });
            setMoodFormError('');
            try {
                await Promise.all([loadMoodLogs(), loadStatistics()]);
                setLoadError('');
            } catch (refreshError) {
                console.error('Registro guardado, pero no se pudo actualizar el tablero:', refreshError);
                setLoadError('El registro se guardó, pero no se pudo actualizar el tablero. Usa “Reintentar”.');
            }
        } catch (err) {
            console.error('Error guardando registro:', err);
            setMoodFormError(getApiErrorMessage(err, 'No se pudo guardar el registro. Inténtalo de nuevo.'));
        } finally {
            setIsSavingMood(false);
        }
    };

    const handleDeleteLog = async (id) => {
        if (!window.confirm('¿Estás seguro de eliminar este registro?')) return;
        try {
            await moodAPI.deleteLog(id);
            try {
                await Promise.all([loadMoodLogs(), loadStatistics()]);
                setLoadError('');
            } catch (refreshError) {
                console.error('Registro eliminado, pero no se pudo actualizar el tablero:', refreshError);
                setLoadError('El registro se eliminó, pero no se pudo actualizar el tablero. Usa “Reintentar”.');
            }
        } catch (err) {
            console.error('Error eliminando log:', err);
            setLoadError(getApiErrorMessage(err, 'No se pudo eliminar el registro. Inténtalo de nuevo.'));
        }
    };

    const handleEditLog = (log) => {
        setEditingLog(log);
        setNewMood({ intensity_level: log.intensity_level, context: log.context, notes: log.notes });
        setMoodFormError('');
        setShowForm(true);
    };

    const handleGroundingReflection = (intensityLevel) => {
        setEditingLog(null);
        setNewMood({
            intensity_level: intensityLevel,
            context: 'Después del grounding 5-4-3-2-1',
            notes: ''
        });
        setMoodFormError('');
        setShowForm(true);
        window.requestAnimationFrame(() => {
            const section = moodSectionRef.current;
            if (!section) return;
            const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
            section.scrollIntoView({
                behavior: prefersReducedMotion ? 'auto' : 'smooth',
                block: 'start'
            });
            section.querySelector('#mood-intensity')?.focus({ preventScroll: true });
        });
    };

    // ========== CRUD Breathing Sessions ==========
    const handleSaveBreathingSettings = (e) => {
        e.preventDefault();
        setShowBreathingForm(false);
    };

    const handleCompleteSession = async (id) => {
        try {
            const response = await breathingAPI.completeSession(id);
            setBreathingSessions(sessions => sessions.map(session =>
                session.id === id ? response.data : session
            ));
            setSessionToRetry(null);
            setBreathingError('');
        } catch (error) {
            console.error('Error completando sesión:', error);
            setSessionToRetry(id);
            setBreathingError('La sesión terminó, pero no se pudo guardar. Inténtalo de nuevo más tarde.');
        }
    };

    // ========== RESPIRACIÓN 4-7-8 PRO ==========
    const breathingSteps = [
        { phase: 'breathing-in', instruction: '🌬️ Inhala por la nariz...', emoji: '🌬️', seconds: 4 },
        { phase: 'breathing-hold', instruction: '🧘 Retén el aire...', emoji: '🧘', seconds: 7 },
        { phase: 'breathing-out', instruction: '😮‍💨 Exhala por la boca...', emoji: '😮‍💨', seconds: 8 }
    ];

    const showBreathingStep = (stepIndex) => {
        const step = breathingSteps[stepIndex];
        breathingStepRef.current = stepIndex;
        breathingSecondsRef.current = step.seconds;
        setBreathingPhase(step.phase);
        setCurrentInstruction(step.instruction);
        setBreathingText(step.emoji);
        setTimer(step.seconds);
    };

    const startBreathing = async () => {
        focusBreathingSection();
        if (breathingIntervalRef.current || isStartingBreathingRef.current) return;
        isStartingBreathingRef.current = true;
        setIsStartingBreathing(true);
        setBreathingError('');
        try {
            const response = await breathingAPI.createSession(newSession);
            const sessionId = response.data.id;
            sessionSecondsRef.current = response.data.duration_seconds;
            setSessionSecondsRemaining(response.data.duration_seconds);
            setBreathingSessions(sessions => [response.data, ...sessions]);
            setIsBreathing(true);
            showBreathingStep(0);
            breathingIntervalRef.current = setInterval(() => {
                if (sessionSecondsRef.current <= 1) {
                    clearInterval(breathingIntervalRef.current);
                    breathingIntervalRef.current = null;
                    sessionSecondsRef.current = 0;
                    setSessionSecondsRemaining(0);
                    setIsBreathing(false);
                    setBreathingPhase('');
                    setBreathingText('');
                    setTimer('');
                    setCurrentInstruction('Sesión completada. Si quieres, registra cómo te sientes ahora.');
                    handleCompleteSession(sessionId);
                    return;
                }
                sessionSecondsRef.current -= 1;
                setSessionSecondsRemaining(sessionSecondsRef.current);
                if (breathingSecondsRef.current > 1) {
                    breathingSecondsRef.current -= 1;
                    setTimer(breathingSecondsRef.current);
                    return;
                }
                showBreathingStep((breathingStepRef.current + 1) % breathingSteps.length);
            }, 1000);
        } catch (error) {
            console.error('Error iniciando sesión de respiración:', error);
            setBreathingError('No se pudo iniciar la sesión. Comprueba tu conexión e inténtalo de nuevo.');
        } finally {
            isStartingBreathingRef.current = false;
            setIsStartingBreathing(false);
        }
    };

    const stopBreathing = () => {
        if (breathingIntervalRef.current) clearInterval(breathingIntervalRef.current);
        breathingIntervalRef.current = null;
        sessionSecondsRef.current = 0;
        setSessionSecondsRemaining(null);
        setIsBreathing(false);
        setBreathingPhase('');
        setCurrentInstruction('');
        setBreathingText('');
        setTimer('');
    };

    // ========== INSIGHTS Y RECOMENDACIONES ==========
    const getRecommendation = () => {
        if (!statistics) return "Cargando recomendaciones...";
        if (statistics.total_logs === 0 || statistics.average_intensity == null) {
            return "Aún no hay registros suficientes para mostrar tendencias. Si quieres, registra cómo te sientes hoy.";
        }
        const avg = statistics.average_intensity;
        if (avg <= 3) return "Tus registros muestran una intensidad promedio baja. Puedes seguir observando cómo cambia con el tiempo.";
        if (avg <= ELEVATED_AVERAGE_THRESHOLD) return "Tus registros muestran una intensidad promedio intermedia. Si te resulta útil, prueba una herramienta de apoyo y registra cómo te sientes después.";
        return "Tus registros muestran una intensidad promedio elevada. Considera contactar a alguien de confianza o a un profesional de salud mental.";
    };

    const getInsights = () => {
        if (!statistics) return [];
        if (statistics.total_logs === 0) {
            return ["Aún no hay registros para mostrar patrones. Puedes empezar cuando quieras."];
        }
        const insights = [];
        if (statistics.average_intensity != null && statistics.average_intensity > ELEVATED_AVERAGE_THRESHOLD) {
            insights.push("⚠️ Tus registros muestran una intensidad promedio elevada.");
        }
        if (statistics.logs_this_week > 5) insights.push("📝 Has registrado tu estado emocional frecuentemente esta semana.");
        if (breathingSessions.filter(s => s.completed).length > 3) insights.push("🌬️ Has realizado varias sesiones de respiración. ¡Buen progreso!");
        if (insights.length === 0) insights.push("✨ ¡Sigue así! Mantén el hábito de registrar tu estado emocional.");
        return insights;
    };

    const getMostStressfulContext = () => {
        if (moodLogs.length === 0) return null;
        const contexts = {};
        moodLogs.forEach(log => {
            const context = log.context || "Sin contexto";
            if (!contexts[context]) contexts[context] = { total: 0, count: 0 };
            contexts[context].total += log.intensity_level;
            contexts[context].count++;
        });
        let worstContext = null;
        let highestAvg = 0;
        Object.entries(contexts).forEach(([context, data]) => {
            const avg = data.total / data.count;
            if (avg > highestAvg) { highestAvg = avg; worstContext = context; }
        });
        return { context: worstContext, average: highestAvg.toFixed(1) };
    };

    // ========== EFECTOS ==========
    useEffect(() => {
        loadData();
    }, [loadData]);

    useEffect(() => {
        localStorage.setItem('darkMode', darkMode);
        if (darkMode) {
            document.body.style.background = '#121212';
            document.body.style.color = '#e0e0e0';
        } else {
            document.body.style.background = '#f4f6fb';
            document.body.style.color = '#1a1a2e';
        }
    }, [darkMode]);

    // Limpiar timers al desmontar
    useEffect(() => {
        return () => {
            if (breathingIntervalRef.current) clearInterval(breathingIntervalRef.current);
        };
    }, []);

    const hour = new Date().getHours();
    let greeting = "Hola";
    if (hour < 12) greeting = "Buenos días";
    else if (hour < 18) greeting = "Buenas tardes";
    else greeting = "Buenas noches";

    // ========== RENDER ==========
    if (loading) {
        return (
            <div className={`dashboard-loading ${darkMode ? 'dark' : ''}`}>
                <div className="spinner" />
                <p>Cargando tu dashboard...</p>
            </div>
        );
    }

    return (
        <div className={`dashboard ${darkMode ? 'dark' : ''}`}>
            {/* HEADER */}
            <header className="dashboard-header">
                <div className="header-left">
                    <h1 className="greeting">
                        {greeting},{' '}
                        <span className="username">{displayName}</span>
                        <button
                            type="button"
                            className="edit-name-btn"
                            title="Cambiar cómo te llamamos"
                            aria-label="Editar nombre visible"
                            onClick={() => { setNameDraft(displayName); setNameError(''); setEditingName(true); }}
                        >
                            ✏️
                        </button>!
                    </h1>
                    {editingName && (
                        <form
                            className="edit-name-form"
                            onSubmit={async (e) => {
                                e.preventDefault();
                                const trimmed = nameDraft.trim();
                                if (trimmed.length < 3 || trimmed.length > 100) {
                                    setNameError('El nombre debe tener entre 3 y 100 caracteres.');
                                    return;
                                }
                                setIsSavingName(true);
                                setNameError('');
                                try {
                                    const response = await authAPI.updateUsername({ username: trimmed });
                                    setDisplayName(response.data.username);
                                    setEditingName(false);
                                } catch (err) {
                                    setNameError(getApiErrorMessage(err, 'No se pudo guardar el nombre. Inténtalo de nuevo.'));
                                } finally {
                                    setIsSavingName(false);
                                }
                            }}
                        >
                            <input
                                type="text"
                                value={nameDraft}
                                maxLength={100}
                                autoFocus
                                onChange={(e) => setNameDraft(e.target.value)}
                                aria-label="Nombre visible"
                            />
                            <button type="submit" className="btn-add" disabled={isSavingName}>
                                {isSavingName ? 'Guardando...' : 'Guardar'}
                            </button>
                            <button type="button" className="btn-export" onClick={() => setEditingName(false)}>
                                Cancelar
                            </button>
                            {nameError && <span className="login-error" role="alert">{nameError}</span>}
                        </form>
                    )}
                    <div className="header-meta">
                        <span className="last-log">📅 Último registro: {getLastLogDate()}</span>
                        <span className="total-logs">📊 {statistics?.total_logs ?? moodLogs.length} registros totales</span>
                    </div>
                </div>
                <div className="header-right">
                    <button onClick={() => setDarkMode(!darkMode)} className="theme-toggle" title="Cambiar tema">
                        {darkMode ? '☀️' : '🌙'}
                    </button>
                    <InstallAppPrompt
                        installPrompt={installPrompt}
                        onInstallPromptConsumed={onInstallPromptConsumed}
                    />
                    {user?.role === 'admin' && (
                        <button
                            type="button"
                            className="admin-panel-link"
                            onClick={() => navigate('/admin')}
                        >
                            Panel de administración
                        </button>
                    )}
                    <button
                        type="button"
                        className="support-settings-btn"
                        onClick={openSupportDialog}
                        aria-haspopup="dialog"
                        aria-controls="support-resources-dialog"
                    >
                        🤝 Contactos de confianza
                    </button>
                    <button onClick={onLogout} className="logout-btn">🚪 Cerrar Sesión</button>
                </div>
            </header>

            {/* BANNER DE CRISIS */}
            {crisisDetected && (
                <section className="support-alert" role="region" aria-labelledby="support-alert-title">
                    <h3 id="support-alert-title">Un registro reciente fue alto</h3>
                    <p>Si te sirve, puedes revisar opciones de apoyo sin compromiso.</p>
                    <button
                        type="button"
                        className="support-alert__button"
                        onClick={openSupportDialog}
                        aria-haspopup="dialog"
                        aria-controls="support-resources-dialog"
                    >
                        Ver opciones de apoyo
                    </button>
                </section>
            )}

            <SupportResourcesDialog
                isOpen={showCrisis}
                darkMode={darkMode}
                onClose={closeSupportDialog}
            />

            {/* KPI PRINCIPAL */}
            <section className="hero-kpi">
                {getAverageIntensity() === null ? (
                    <div className="kpi-container">
                        <h2 className="kpi-title">Aún no hay registros</h2>
                        <p className="kpi-subtitle">Registra cómo te sientes para ver un promedio orientativo. Esto no es un diagnóstico.</p>
                    </div>
                ) : (
                    <div className="kpi-container">
                        <div className="kpi-circle" style={{
                            background: `conic-gradient(${getIntensityColor(getAverageIntensity())} 0deg, ${getIntensityColor(getAverageIntensity())} ${getAverageIntensity() * 36}deg, #e2e8f0 ${getAverageIntensity() * 36}deg, #e2e8f0 360deg)`
                        }}>
                            <div className="kpi-inner">
                                <div className="kpi-score">{getAverageIntensity()}</div>
                                <div className="kpi-label">/ 10</div>
                            </div>
                        </div>
                        <h2 className="kpi-title">Ansiedad registrada</h2>
                        <p className="kpi-subtitle">Promedio de tus registros; no es una evaluación clínica.</p>
                    </div>
                )}
            </section>

            {loadError && (
                <div className="login-error" role="alert">
                    {loadError} <button type="button" onClick={loadData}>Reintentar</button>
                </div>
            )}

            {/* RECOMENDACIÓN PERSONALIZADA */}
            <section className="recommendation-card">
                <div className="rec-icon">💡</div>
                <h3>Una idea para acompañarte</h3>
                <p className="rec-text" aria-live="polite">{getRecommendation()}</p>
                <div className="rec-actions">
                    <button type="button" className="btn-breathing" onClick={startBreathing}>
                        🌬️ Respirar Ahora (4-7-8)
                    </button>
                    {elevatedAverage && (
                        <button
                            type="button"
                            className="support-alert__button"
                            onClick={openSupportDialog}
                            aria-haspopup="dialog"
                            aria-controls="support-resources-dialog"
                        >
                            Ver opciones de apoyo
                        </button>
                    )}
                </div>
            </section>

            <DailyInspirationAndReminders userId={user?.id} />

            {/* INSIGHTS */}
            <section className="insights-section">
                <h2 className="section-title">🔍 Insights</h2>
                <ul className="insights-list">
                    {getInsights().map((insight, index) => (
                        <li key={index}>{insight}</li>
                    ))}
                </ul>
                {getMostStressfulContext() && (
                    <div className="stressful-context">
                        ⚠️ Contexto con mayor ansiedad: <strong>{getMostStressfulContext().context}</strong> (promedio {getMostStressfulContext().average}/10)
                    </div>
                )}
            </section>

            {/* STATS GRID */}
            <section className="stats-section">
                <h2 className="section-title">📊 Tu Progreso</h2>
                <div className="stats-grid">
                    <StatCard icon="📝" title="Total Registros" value={statistics?.total_logs || 0} />
                    <StatCard icon="📈" title="Promedio histórico (orientativo)" value={statistics?.average_intensity?.toFixed(1) || 'N/A'} />
                    <StatCard icon="📅" title="Esta Semana" value={statistics?.logs_this_week || 0} />
                    <StatCard icon="📆" title="Este Mes" value={statistics?.logs_this_month || 0} />
                </div>
            </section>

            {/* HEATMAP EMOCIONAL */}
            <section className="heatmap-section">
                <h2 className="section-title">🗓️ Mapa Emocional (últimos 30 días)</h2>
                <div className="heatmap-container">
                    <div className="heatmap-grid">
                        {generateHeatmapData().map((day, i) => {
                            let color = "#10b981";
                            if (day.avg === null) color = "#e5e7eb";
                            else if (day.avg > 6) color = "#ef4444";
                            else if (day.avg > 3) color = "#f59e0b";
                            return (
                                <div
                                    key={`${day.date}-${i}`}
                                    className="heatmap-day"
                                    style={{ backgroundColor: color }}
                                    title={day.avg === null ? `${day.date}: sin registro` : `${day.date}: intensidad ${day.avg.toFixed(1)}/10`}
                                />
                            );
                        })}
                    </div>
                </div>
            </section>

            {/* CHART DE TENDENCIA */}
            <section className="chart-section">
                <div className="section-header">
                    <h2>📉 Tendencia de Ansiedad</h2>
                    <select value={filter} onChange={(e) => setFilter(e.target.value)} className="filter-select">
                        <option value="7days">7 días</option>
                        <option value="30days">30 días</option>
                        <option value="all">Todo</option>
                    </select>
                </div>
                <div className="chart-container">
                    <ResponsiveContainer width="100%" height={350}>
                        <LineChart data={chartData}>
                            <defs>
                                <linearGradient id="intensityGradient" x1="0" y1="0" x2="1" y2="1">
                                    <stop offset="0%" stopColor="#3b82f6" />
                                    <stop offset="100%" stopColor="#1d4ed8" />
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} />
                            <XAxis dataKey="date" axisLine={false} tickLine={false} />
                            <YAxis domain={[0, 10]} axisLine={false} tickLine={false} />
                            <Tooltip formatter={(value) => [`${value}/10`, 'Promedio diario']} />
                            <Line 
                                type="monotone" 
                                dataKey="intensity" 
                                stroke="url(#intensityGradient)" 
                                strokeWidth={4}
                                dot={{ fill: '#3b82f6', strokeWidth: 2, r: 6 }}
                                activeDot={{ r: 8 }}
                            />
                        </LineChart>
                    </ResponsiveContainer>
                </div>
            </section>

            {/* FORMULARIO DE REGISTRO DE ÁNIMO */}
            <section ref={moodSectionRef} className="mood-tracker-section">
                <div className="section-header">
                    <h2>📝 Registro de Estado de Ánimo</h2>
                    <div className="section-actions">
                        <button onClick={() => exportToCSV(moodLogs)} className="btn-export" disabled={moodLogs.length === 0}>📤 Exportar</button>
                        <button onClick={() => setShowForm(!showForm)} className="btn-add">
                            {showForm ? '❌ Cancelar' : '+ Nuevo'}
                        </button>
                    </div>
                </div>

                {showForm && (
                    <form onSubmit={handleCreateMoodLog} className="mood-form">
                        {moodFormError && <p className="login-error" role="alert">{moodFormError}</p>}
                        <div className="form-group">
                            <label htmlFor="mood-intensity">Intensidad que sientes ahora (1-10)</label>
                            <input
                                id="mood-intensity"
                                type="number"
                                min="1"
                                max="10"
                                step="1"
                                value={newMood.intensity_level}
                                onChange={(e) => setNewMood({ ...newMood, intensity_level: e.target.value === '' ? '' : Number(e.target.value) })}
                                required
                            />
                            {newMood.intensity_level >= 1 && newMood.intensity_level <= 10 && (
                                <span className="intensity-badge" style={{ backgroundColor: getIntensityColor(newMood.intensity_level) }}>
                                    {getIntensityLabel(newMood.intensity_level)} {getMoodEmoji(newMood.intensity_level)}
                                </span>
                            )}
                        </div>
                        <div className="form-group">
                            <label htmlFor="mood-context">Contexto (opcional)</label>
                            <input
                                id="mood-context"
                                type="text"
                                maxLength="100"
                                placeholder="Ej: estudio, trabajo, descanso"
                                value={newMood.context}
                                onChange={(e) => setNewMood({ ...newMood, context: e.target.value })}
                            />
                        </div>
                        <div className="form-group">
                            <label htmlFor="mood-notes">Notas (opcional, máximo 2000 caracteres)</label>
                            <textarea
                                id="mood-notes"
                                maxLength="2000"
                                placeholder="Solo comparte lo que te sientas cómodo guardando."
                                value={newMood.notes}
                                onChange={(e) => setNewMood({ ...newMood, notes: e.target.value })}
                                rows="3"
                            />
                        </div>
                        <button type="submit" className="submit-btn" disabled={isSavingMood}>
                            {isSavingMood ? 'Guardando...' : editingLog ? '✏️ Actualizar Registro' : '💾 Guardar Registro'}
                        </button>
                    </form>
                )}

                <div className="filters">
                    <button className={filter === "today" ? "active" : ""} onClick={() => setFilter("today")}>Hoy</button>
                    <button className={filter === "7days" ? "active" : ""} onClick={() => setFilter("7days")}>7 días</button>
                    <button className={filter === "30days" ? "active" : ""} onClick={() => setFilter("30days")}>30 días</button>
                    <button className={filter === "all" ? "active" : ""} onClick={() => setFilter("all")}>Todo</button>
                </div>

                <div className="logs-list">
                    {filteredLogs.length === 0 ? (
                        <div className="empty-state">
                            <p>👋 No hay registros en este período.</p>
                            <p>¡Comienza a monitorear tu estado de ánimo!</p>
                        </div>
                    ) : (
                        filteredLogs.map((log) => (
                            <div key={log.id} className="log-item" style={{ borderLeftColor: getIntensityColor(log.intensity_level) }}>
                                <div className="log-header">
                                    <span className="log-intensity">
                                        {getMoodEmoji(log.intensity_level)} {log.intensity_level}/10
                                    </span>
                                    <span className="log-date">{formatDate(log.timestamp)}</span>
                                </div>
                                {log.context && (
                                    <div className="log-context">
                                        📍 <strong>Contexto:</strong> {log.context}
                                    </div>
                                )}
                                {log.notes && (
                                    <div className="log-notes">
                                        📝 <strong>Notas:</strong> {log.notes}
                                    </div>
                                )}
                                <div className="log-actions">
                                    <button onClick={() => handleEditLog(log)} className="edit-btn">✏️ Editar</button>
                                    <button onClick={() => handleDeleteLog(log.id)} className="delete-btn">🗑️ Eliminar</button>
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </section>

            {/* RESPIRACIÓN GUIADA 4-7-8 PRO */}
            <section
                ref={breathingSectionRef}
                className="breathing-section"
                tabIndex={-1}
                aria-labelledby="breathing-section-title"
            >
                <div className="section-header">
                    <h2 id="breathing-section-title">🌬️ Respiración Guiada 4-7-8</h2>
                    <button onClick={() => setShowBreathingForm(!showBreathingForm)} className="btn-add">
                        {showBreathingForm ? '❌ Cancelar' : '+ Sesión'}
                    </button>
                </div>

                <div className="calm-tools-grid">
                    <GroundingExercise onRecordFeeling={handleGroundingReflection} />
                    <CalmingBubbles />
                    <BodyScanExercise />
                    <ThoughtReframer />
                    {/* CÍRCULO ANIMADO 4-7-8 */}
                    <div className="breathing-container">
                        <div className={`breathing-circle ${breathingPhase}`}>
                            <div className="breathing-circle-inner">
                                <div style={{ fontSize: '2rem' }}>{isBreathing ? breathingText : "🌬️"}</div>
                                <div className="breathing-timer">
                                    {isBreathing ? timer : "4-7-8"}
                                </div>
                            </div>
                        </div>

                        <div className="breathing-text" role="status" aria-live="polite">
                            {isBreathing ? currentInstruction : "Práctica opcional de respiración 4-7-8"}
                        </div>
                        <p>Adapta el ritmo a tu comodidad. Si retener el aire o continuar te incomoda, detente y respira con naturalidad.</p>

                        {/* Indicadores de fase */}
                        <div className="breathing-phase-indicator">
                            <div className={`phase-dot ${breathingPhase === 'breathing-in' ? 'active' : ''}`} title="Inhalar" />
                            <div className={`phase-dot ${breathingPhase === 'breathing-hold' ? 'active' : ''}`} title="Retener" />
                            <div className={`phase-dot ${breathingPhase === 'breathing-out' ? 'active' : ''}`} title="Exhalar" />
                        </div>

                        {/* BOTONES - Asegúrate que los className sean correctos */}
                        <div className="breathing-controls">
                            <button 
                                className="btn-breathing-start"
                                onClick={startBreathing}
                                disabled={isBreathing || isStartingBreathing}
                            >
                                {isStartingBreathing ? 'Preparando sesión...' : '🧘 Iniciar 4-7-8'}
                            </button>
                            {isBreathing && (
                                <button
                                    className="btn-breathing-stop"
                                    onClick={stopBreathing}
                                >
                                    ⏹️ Parar
                                </button>
                            )}
                        </div>
                        <AmbientSoundControl />
                        {isBreathing && (
                            <p role="status">Tiempo restante de sesión: {sessionSecondsRemaining} segundos</p>
                        )}
                    </div>
                </div>
                {breathingError && <p className="login-error" role="alert">{breathingError}</p>}
                {showBreathingForm && (
                    <form onSubmit={handleSaveBreathingSettings} className="breathing-form">
                        <div className="form-group">
                            <label htmlFor="breathing-duration">Duración de la Sesión (segundos)</label>
                            <input
                                id="breathing-duration"
                                type="number"
                                min="60"
                                max="600"
                                value={newSession.duration_seconds}
                                onChange={(e) => setNewSession({ ...newSession, duration_seconds: e.target.value === '' ? '' : Number(e.target.value) })}
                                required
                            />
                            <small>⏱️ Recomendado: 180 segundos (3 minutos)</small>
                        </div>
                        <button type="submit" className="submit-btn">Guardar duración</button>
                    </form>
                )}

                <div className="sessions-list">
                    {breathingSessions.length === 0 ? (
                        <div className="empty-state">
                            <p>🌬️ No hay sesiones registradas.</p>
                            <p>¡Comienza con ejercicios de respiración!</p>
                        </div>
                    ) : (
                        breathingSessions.map((session) => (
                            <div key={session.id} className="session-item">
                                <div className="session-info">
                                    <span className="session-duration">⏱️ {session.duration_seconds} segundos</span>
                                    <span className="session-date">{formatDate(session.created_at)}</span>
                                </div>
                                <span className={`session-status ${session.completed ? 'completed' : 'pending'}`}>
                                    {session.completed ? '✅ Completada' : '⏳ No completada'}
                                </span>
                                {session.id === sessionToRetry && (
                                    <button
                                        type="button"
                                        className="complete-btn"
                                        onClick={() => handleCompleteSession(session.id)}
                                    >
                                        Reintentar guardar
                                    </button>
                                )}
                            </div>
                        ))
                    )}
                </div>
            </section>
            <FeedbackAndPulse user={user} />
            {/* FOOTER */}
            <footer className="dashboard-footer">
                <p>© 2024 Anxiety Support System - Monitoreo de Bienestar Emocional</p>
                <p className="disclaimer">⚠️ Este sistema no sustituye el consejo médico profesional.</p>
            </footer>
        </div>
    );
}

// ========== COMPONENTE REUTILIZABLE ==========
const StatCard = ({ icon, title, value }) => (
    <div className="stat-card">
        <div className="stat-icon">{icon}</div>
        <div className="stat-content">
            <h3>{title}</h3>
            <div className="stat-value">{value}</div>
        </div>
    </div>
);

export default Dashboard;