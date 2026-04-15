// Dashboard.jsx
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { moodAPI, breathingAPI } from '../api/api';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { exportToCSV } from '../utils/exportData';
import './Dashboard.css';
function Dashboard({ user, onLogout }) {
    // ========== STATES ==========
    const [moodLogs, setMoodLogs] = useState([]);
    const [statistics, setStatistics] = useState(null);
    const [showForm, setShowForm] = useState(false);
    const [newMood, setNewMood] = useState({ intensity_level: 5, context: '', notes: '' });
    const [breathingSessions, setBreathingSessions] = useState([]);
    const [showBreathingForm, setShowBreathingForm] = useState(false);
    const [newSession, setNewSession] = useState({ duration_seconds: 180 });
    const [loading, setLoading] = useState(true);
    const [editingLog, setEditingLog] = useState(null);
    const [filter, setFilter] = useState("7days");
    const [darkMode, setDarkMode] = useState(() => localStorage.getItem('darkMode') === 'true');
    
    // === ESTADOS DE RESPIRACIÓN 4-7-8 PRO ===
    const [isBreathing, setIsBreathing] = useState(false);
    const [breathingPhase, setBreathingPhase] = useState('');
    const [currentInstruction, setCurrentInstruction] = useState('');
    const [breathingText, setBreathingText] = useState('');
    const [timer, setTimer] = useState('');
    
    // Refs para los timers
    const inhaleTimerRef = useRef(null);
    const holdTimerRef = useRef(null);
    const exhaleTimerRef = useRef(null);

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

    const calcularBienestar = () => {
        if (moodLogs.length === 0) return 10;
        const suma = moodLogs.reduce((acc, log) => acc + log.intensity_level, 0);
        const promedioAnsiedad = suma / moodLogs.length;
        const bienestar = 10 - promedioAnsiedad;
        return parseFloat(bienestar.toFixed(1));
    };

    const obtenerColorBienestar = () => {
        const nivel = calcularBienestar();
        if (nivel >= 7) return "#4CAF50";
        if (nivel >= 4) return "#FFC107";
        return "#F44336";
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
            const date = new Date(log.timestamp).toISOString().split("T")[0];
            if (!map[date]) map[date] = [];
            map[date].push(log.intensity_level);
        });
        return Object.entries(map).map(([date, values]) => ({
            date,
            avg: values.reduce((a, b) => a + b, 0) / values.length
        }));
    };

    // ========== OPTIMIZACIONES CON useMemo ==========
    const chartData = useMemo(() => {
        return Object.values(
            moodLogs.reduce((acc, log) => {
                const date = new Date(log.timestamp).toLocaleDateString('es-MX', {
                    timeZone: 'America/Mexico_City',
                    day: '2-digit',
                    month: 'short'
                });
                if (!acc[date]) acc[date] = { date, total: 0, count: 0 };
                acc[date].total += log.intensity_level;
                acc[date].count++;
                return acc;
            }, {})
        ).map(day => ({
            date: day.date,
            intensity: (day.total / day.count).toFixed(1)
        }));
    }, [moodLogs]);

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

    // ========== FUNCIONES DE CARGA ==========
    const loadMoodLogs = async () => {
        try {
            const response = await moodAPI.getLogs();
            setMoodLogs(response.data);
        } catch (err) {
            console.error('Error cargando logs:', err);
        }
    };

    const loadStatistics = async () => {
        try {
            const response = await moodAPI.getStatistics();
            setStatistics(response.data);
        } catch (err) {
            console.error('Error cargando estadísticas:', err);
        }
    };

    const loadBreathingSessions = async () => {
        try {
            const response = await breathingAPI.getSessions();
            setBreathingSessions(response.data);
        } catch (err) {
            console.error('Error cargando sesiones:', err);
        }
    };

    const loadData = async () => {
        setLoading(true);
        try {
            await Promise.all([
                loadMoodLogs(),
                loadStatistics(),
                loadBreathingSessions()
            ]);
        } catch (error) {
            console.error('Error cargando datos:', error);
        } finally {
            setLoading(false);
        }
    };

    // ========== CRUD Mood Logs ==========
    const handleCreateMoodLog = async (e) => {
        e.preventDefault();
        try {
            if (editingLog) {
                await moodAPI.updateLog(editingLog.id, newMood);
            } else {
                await moodAPI.createLog(newMood);
            }
            await loadMoodLogs();
            await loadStatistics();
            setShowForm(false);
            setEditingLog(null);
            setNewMood({ intensity_level: 5, context: '', notes: '' });
        } catch (err) {
            console.error('Error guardando registro:', err);
            alert('Error al guardar');
        }
    };

    const handleDeleteLog = async (id) => {
        if (!window.confirm('¿Estás seguro de eliminar este registro?')) return;
        try {
            await moodAPI.deleteLog(id);
            await loadMoodLogs();
            await loadStatistics();
        } catch (err) {
            console.error('Error eliminando log:', err);
            alert('Error al eliminar el registro');
        }
    };

    const handleEditLog = (log) => {
        setEditingLog(log);
        setNewMood({ intensity_level: log.intensity_level, context: log.context, notes: log.notes });
        setShowForm(true);
    };

    // ========== CRUD Breathing Sessions ==========
    const handleCreateBreathingSession = async (e) => {
        e.preventDefault();
        try {
            await breathingAPI.createSession(newSession);
            await loadBreathingSessions();
            setShowBreathingForm(false);
            setNewSession({ duration_seconds: 180 });
        } catch (err) {
            console.error('Error creando sesión:', err);
            alert('Error al crear la sesión');
        }
    };

    const handleCompleteSession = async (id) => {
        try {
            await breathingAPI.completeSession(id);
            await loadBreathingSessions();
        } catch (err) {
            console.error('Error completando sesión:', err);
            alert('Error al completar la sesión');
        }
    };

    // ========== RESPIRACIÓN 4-7-8 PRO ==========
    const exhale = () => {
        setBreathingPhase('breathing-out');
        setCurrentInstruction('😮‍💨 Exhala por la boca...');
        let count = 8;
        exhaleTimerRef.current = setInterval(() => {
            setTimer(count);
            setBreathingText('😮‍💨');
            count--;
            if (count < 0) {
                clearInterval(exhaleTimerRef.current);
                if (isBreathing) {
                    setTimeout(breathingCycle, 500);
                }
            }
        }, 1000);
    };

    const holdBreath = () => {
        setBreathingPhase('breathing-hold');
        setCurrentInstruction('🧘 Retén el aire...');
        let count = 7;
        holdTimerRef.current = setInterval(() => {
            setTimer(count);
            setBreathingText('🧘');
            count--;
            if (count < 0) {
                clearInterval(holdTimerRef.current);
                exhale();
            }
        }, 1000);
    };

    const breathingCycle = () => {
        setBreathingPhase('breathing-in');
        setCurrentInstruction('🌬️ Inhala por la nariz...');
        let count = 4;
        inhaleTimerRef.current = setInterval(() => {
            setTimer(count);
            setBreathingText('🌬️');
            count--;
            if (count < 0) {
                clearInterval(inhaleTimerRef.current);
                holdBreath();
            }
        }, 1000);
    };

    const startBreathing = () => {
        setIsBreathing(true);
        setBreathingText('🌬️');
        breathingCycle();
    };

    const stopBreathing = () => {
        setIsBreathing(false);
        setBreathingPhase('');
        setCurrentInstruction('');
        setBreathingText('');
        setTimer('');
        if (inhaleTimerRef.current) clearInterval(inhaleTimerRef.current);
        if (holdTimerRef.current) clearInterval(holdTimerRef.current);
        if (exhaleTimerRef.current) clearInterval(exhaleTimerRef.current);
    };

    // ========== INSIGHTS Y RECOMENDACIONES ==========
    const getRecommendation = () => {
        if (!statistics) return "Cargando recomendaciones...";
        const avg = statistics.average_intensity || 0;
        if (avg <= 3) return "Tu nivel de ansiedad es bajo. ¡Excelente trabajo! Continúa con tus hábitos saludables.";
        if (avg <= 6) return "Tu ansiedad es moderada. Te recomendamos realizar ejercicios de respiración o salir a caminar.";
        return "Tu ansiedad es alta. Considera descansar, respirar profundamente o hablar con un profesional.";
    };

    const getInsights = () => {
        if (!statistics) return [];
        const insights = [];
        if (statistics.average_intensity > 7) insights.push("⚠️ Tu ansiedad promedio ha sido alta.");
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
    }, []);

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
            if (inhaleTimerRef.current) clearInterval(inhaleTimerRef.current);
            if (holdTimerRef.current) clearInterval(holdTimerRef.current);
            if (exhaleTimerRef.current) clearInterval(exhaleTimerRef.current);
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
                    <h1 className="greeting">{greeting}, <span className="username">{user?.username || user?.email}</span>!</h1>
                    <div className="header-meta">
                        <span className="last-log">📅 Último registro: {getLastLogDate()}</span>
                        <span className="total-logs">📊 {moodLogs.length} registros totales</span>
                    </div>
                </div>
                <div className="header-right">
                    <button onClick={() => setDarkMode(!darkMode)} className="theme-toggle" title="Cambiar tema">
                        {darkMode ? '☀️' : '🌙'}
                    </button>
                    <button onClick={onLogout} className="logout-btn">🚪 Cerrar Sesión</button>
                </div>
            </header>

            {/* KPI PRINCIPAL */}
            <section className="hero-kpi">
                <div className="kpi-container">
                    <div className="kpi-circle" style={{
                        background: `conic-gradient(${obtenerColorBienestar()} 0deg, ${obtenerColorBienestar()} ${calcularBienestar() * 36}deg, #e2e8f0 ${calcularBienestar() * 36}deg, #e2e8f0 360deg)`
                    }}>
                        <div className="kpi-inner">
                            <div className="kpi-score">{calcularBienestar()}</div>
                            <div className="kpi-label">/ 10</div>
                        </div>
                    </div>
                    <h2 className="kpi-title">Bienestar Emocional</h2>
                    <p className="kpi-subtitle">
                        {calcularBienestar() >= 7 ? "😊 Estado saludable" : 
                         calcularBienestar() >= 4 ? "😐 Ansiedad moderada" : "😟 Ansiedad elevada"}
                    </p>
                </div>
            </section>

            {/* RECOMENDACIÓN PERSONALIZADA */}
            <section className="recommendation-card">
                <div className="rec-icon">💡</div>
                <h3>Tu recomendación personalizada</h3>
                <p className="rec-text">{getRecommendation()}</p>
                <div className="rec-actions">
                    <button className="btn-breathing" onClick={startBreathing}>
                        🌬️ Respirar Ahora (4-7-8)
                    </button>
                </div>
            </section>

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
                    <StatCard icon="📈" title="Ansiedad Promedio" value={statistics?.average_intensity?.toFixed(1) || 'N/A'} />
                    <StatCard icon="📅" title="Esta Semana" value={statistics?.logs_this_week || 0} />
                    <StatCard icon="📆" title="Este Mes" value={statistics?.logs_this_month || 0} />
                </div>
            </section>

            {/* HEATMAP EMOCIONAL */}
            <section className="heatmap-section">
                <h2 className="section-title">🗓️ Mapa Emocional (últimos 30 días)</h2>
                <div className="heatmap-container">
                    <div className="heatmap-grid">
                        {generateHeatmapData().slice(-30).map((day, i) => {
                            let color = "#10b981";
                            if (day.avg > 6) color = "#ef4444";
                            else if (day.avg > 3) color = "#f59e0b";
                            return (
                                <div
                                    key={`${day.date}-${i}`}
                                    className="heatmap-day"
                                    style={{ backgroundColor: color }}
                                    title={`${day.date}: ansiedad ${day.avg.toFixed(1)}/10`}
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
                            <Tooltip />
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
            <section className="mood-tracker-section">
                <div className="section-header">
                    <h2>📝 Registro de Estado de Ánimo</h2>
                    <div className="section-actions">
                        <button onClick={() => exportToCSV(moodLogs)} className="btn-export">📤 Exportar</button>
                        <button onClick={() => setShowForm(!showForm)} className="btn-add">
                            {showForm ? '❌ Cancelar' : '+ Nuevo'}
                        </button>
                    </div>
                </div>

                {showForm && (
                    <form onSubmit={handleCreateMoodLog} className="mood-form">
                        <div className="form-group">
                            <label>Intensidad de Ansiedad (1-10)</label>
                            <input
                                type="number"
                                min="1"
                                max="10"
                                value={newMood.intensity_level}
                                onChange={(e) => setNewMood({ ...newMood, intensity_level: parseInt(e.target.value) })}
                                required
                            />
                            <span className="intensity-badge" style={{ backgroundColor: getIntensityColor(newMood.intensity_level) }}>
                                {getIntensityLabel(newMood.intensity_level)} {getMoodEmoji(newMood.intensity_level)}
                            </span>
                        </div>
                        <div className="form-group">
                            <label>Contexto</label>
                            <input
                                type="text"
                                placeholder="Ej: Trabajo, Estudio, Descanso, Familia"
                                value={newMood.context}
                                onChange={(e) => setNewMood({ ...newMood, context: e.target.value })}
                            />
                        </div>
                        <div className="form-group">
                            <label>Notas</label>
                            <textarea
                                placeholder="Escribe tus pensamientos o lo que estás sintiendo..."
                                value={newMood.notes}
                                onChange={(e) => setNewMood({ ...newMood, notes: e.target.value })}
                                rows="3"
                            />
                        </div>
                        <button type="submit" className="submit-btn">
                            {editingLog ? '✏️ Actualizar Registro' : '💾 Guardar Registro'}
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
            <section className="breathing-section">
                <div className="section-header">
                    <h2>🌬️ Respiración Guiada 4-7-8</h2>
                    <button onClick={() => setShowBreathingForm(!showBreathingForm)} className="btn-add">
                        {showBreathingForm ? '❌ Cancelar' : '+ Sesión'}
                    </button>
                </div>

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
                    
                    <div className="breathing-text">
                        {isBreathing ? currentInstruction : "Técnica 4-7-8 para reducir ansiedad"}
                    </div>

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
                            disabled={isBreathing}
                        >
                            🧘 Iniciar 4-7-8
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
                </div>
                {showBreathingForm && (
                    <form onSubmit={handleCreateBreathingSession} className="breathing-form">
                        <div className="form-group">
                            <label>Duración de la Sesión (segundos)</label>
                            <input
                                type="number"
                                min="60"
                                max="600"
                                value={newSession.duration_seconds}
                                onChange={(e) => setNewSession({ ...newSession, duration_seconds: parseInt(e.target.value) })}
                                required
                            />
                            <small>⏱️ Recomendado: 180 segundos (3 minutos)</small>
                        </div>
                        <button type="submit" className="submit-btn">✨ Crear Sesión</button>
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
                                    {session.completed ? '✅ Completada' : '⏳ Pendiente'}
                                </span>
                                {!session.completed && (
                                    <button onClick={() => handleCompleteSession(session.id)} className="complete-btn">
                                        ✔️ Marcar Completada
                                    </button>
                                )}
                            </div>
                        ))
                    )}
                </div>
            </section>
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