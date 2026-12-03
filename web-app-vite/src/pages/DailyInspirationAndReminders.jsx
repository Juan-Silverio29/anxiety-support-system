import { useEffect, useState } from 'react';
import './DailyInspirationAndReminders.css';

const inspirationLines = [
    'Avanzar despacio también es avanzar.',
    'No tienes que resolverlo todo en este momento.',
    'Respira como te resulte cómodo; no hay una forma perfecta.',
    'Puedes tomar una pausa sin tener que justificarla.',
    'Lo que sientes merece espacio, y puede cambiar.',
    'Un paso pequeño también cuenta.',
    'Está bien pedir compañía.',
    'Hoy puedes ir a tu ritmo.',
    'No tienes que sentirte bien para tratarte con amabilidad.',
    'Un momento difícil no define todo tu camino.',
    'Puedes volver al presente con algo pequeño que notes.',
    'Descansar también forma parte de seguir.',
    'Tu valor no depende de cuánto logres hoy.',
    'Es válido no tener todas las respuestas.',
    'Estás haciendo lo que puedes con lo que tienes.',
    'Un poco de calma también puede empezar con silencio.',
    'Puedes dejar una tarea para después.',
    'No necesitas comparar tu proceso con el de nadie.',
    'Puedes elegir un siguiente paso que se sienta posible.',
    'A veces, cuidarse es bajar la exigencia.',
    'Este día no tiene que ser perfecto para tener un momento amable.',
    'Pausar y continuar pueden ser parte del mismo camino.',
    'Puedes respirar naturalmente y darte unos segundos.',
    'La paciencia contigo también es cuidado.'
];

const dateKeyFor = (date) => [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')
].join('-');

const formatIcsDate = (date) => [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0')
].join('') + `T${String(date.getHours()).padStart(2, '0')}${String(date.getMinutes()).padStart(2, '0')}00`;

const getSavedTime = (key) => {
    const savedTime = window.localStorage.getItem(key);
    return savedTime && /^([01]\d|2[0-3]):[0-5]\d$/.test(savedTime) ? savedTime : '20:00';
};

function DailyInspirationAndReminders({ userId }) {
    const storagePrefix = `anxiety-support-reminder-${userId || 'local'}`;
    const timeStorageKey = `${storagePrefix}-time`;
    const enabledStorageKey = `${storagePrefix}-enabled`;
    const lastAttemptStorageKey = `${storagePrefix}-last-attempt`;
    const [currentDate, setCurrentDate] = useState(() => dateKeyFor(new Date()));
    const [phraseOffset, setPhraseOffset] = useState(0);
    const [reminderTime, setReminderTime] = useState(() => getSavedTime(timeStorageKey));
    const [reminderEnabled, setReminderEnabled] = useState(
        () => window.localStorage.getItem(enabledStorageKey) === 'true'
    );
    const notificationSupported = typeof window !== 'undefined'
        && window.isSecureContext
        && 'Notification' in window;
    const [notificationPermission, setNotificationPermission] = useState(
        () => notificationSupported ? window.Notification.permission : 'unsupported'
    );
    const [reminderStatus, setReminderStatus] = useState('');
    const dailyIndex = Number(currentDate.replaceAll('-', '')) % inspirationLines.length;
    const displayedPhrase = inspirationLines[(dailyIndex + phraseOffset) % inspirationLines.length];

    useEffect(() => {
        const checkDate = () => {
            const nextDate = dateKeyFor(new Date());
            if (nextDate !== currentDate) {
                setCurrentDate(nextDate);
                setPhraseOffset(0);
            }
        };
        const interval = window.setInterval(checkDate, 60_000);
        return () => window.clearInterval(interval);
    }, [currentDate]);

    useEffect(() => {
        if (!reminderEnabled || notificationPermission !== 'granted') return undefined;

        const checkReminder = async () => {
            const now = new Date();
            const today = dateKeyFor(now);
            const nowTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
            if (nowTime !== reminderTime || window.localStorage.getItem(lastAttemptStorageKey) === today) return;

            window.localStorage.setItem(lastAttemptStorageKey, today);
            try {
                const title = 'Un momento para ti';
                const options = {
                    body: 'Si te sirve, tómate una pausa amable. No hay nada que tengas que completar.',
                    tag: 'anxiety-support-daily-reminder'
                };
                const registration = 'serviceWorker' in navigator
                    ? await navigator.serviceWorker.getRegistration()
                    : null;
                if (registration) {
                    await registration.showNotification(title, options);
                } else {
                    new window.Notification(title, options);
                }
                setReminderStatus('Tu recordatorio amable se mostró en este dispositivo.');
            } catch (error) {
                console.error('No se pudo mostrar el recordatorio:', error);
                setReminderStatus('No se pudo mostrar la notificación. Puedes usar el recordatorio del calendario.');
            }
        };

        const interval = window.setInterval(() => {
            void checkReminder();
        }, 30_000);
        void checkReminder();
        return () => window.clearInterval(interval);
    }, [lastAttemptStorageKey, notificationPermission, reminderEnabled, reminderTime]);

    const enableReminder = async () => {
        if (!notificationSupported) {
            setReminderStatus('Este navegador no permite notificaciones. Puedes guardar el evento en tu calendario.');
            return;
        }

        setReminderStatus('');
        try {
            const permission = window.Notification.permission === 'default'
                ? await window.Notification.requestPermission()
                : window.Notification.permission;
            setNotificationPermission(permission);
            if (permission !== 'granted') {
                setReminderEnabled(false);
                window.localStorage.setItem(enabledStorageKey, 'false');
                setReminderStatus(
                    permission === 'denied'
                        ? 'El permiso está bloqueado. Puedes cambiarlo en la configuración del navegador.'
                        : 'No se activó el recordatorio; puedes intentarlo cuando quieras.'
                );
                return;
            }

            window.localStorage.setItem(timeStorageKey, reminderTime);
            window.localStorage.setItem(enabledStorageKey, 'true');
            setReminderEnabled(true);
            setReminderStatus(`Recordatorio activado para las ${reminderTime}, mientras la app esté abierta.`);
        } catch (error) {
            console.error('No se pudo activar el recordatorio:', error);
            setReminderStatus('No se pudo activar el recordatorio en este navegador.');
        }
    };

    const disableReminder = () => {
        window.localStorage.setItem(enabledStorageKey, 'false');
        setReminderEnabled(false);
        setReminderStatus('Recordatorio desactivado.');
    };

    const updateReminderTime = (event) => {
        const nextTime = event.target.value;
        setReminderTime(nextTime);
        window.localStorage.setItem(timeStorageKey, nextTime);
        if (reminderEnabled) {
            setReminderStatus(`Horario actualizado a las ${nextTime}.`);
        }
    };

    const saveCalendarReminder = () => {
        const [hours, minutes] = reminderTime.split(':').map(Number);
        const start = new Date();
        start.setHours(hours, minutes, 0, 0);
        if (start <= new Date()) start.setDate(start.getDate() + 1);

        const uid = window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`;
        const timestamp = new Date().toISOString().replace(/[-:]|\.\d{3}/g, '');
        const calendarEvent = [
            'BEGIN:VCALENDAR',
            'VERSION:2.0',
            'PRODID:-//Anxiety Support System//Pausa Amable//ES',
            'CALSCALE:GREGORIAN',
            'BEGIN:VEVENT',
            `UID:${uid}@anxiety-support`,
            `DTSTAMP:${timestamp}`,
            `DTSTART:${formatIcsDate(start)}`,
            'DURATION:PT5M',
            'RRULE:FREQ=DAILY',
            'SUMMARY:Una pausa amable',
            'DESCRIPTION:Un momento opcional para revisar cómo estás. No hay ninguna tarea que cumplir.',
            'BEGIN:VALARM',
            'TRIGGER:PT0M',
            'ACTION:DISPLAY',
            'DESCRIPTION:Es momento de una pausa amable.',
            'END:VALARM',
            'END:VEVENT',
            'END:VCALENDAR',
            ''
        ].join('\r\n');
        const file = new Blob([calendarEvent], { type: 'text/calendar;charset=utf-8' });
        const fileUrl = URL.createObjectURL(file);
        const downloadLink = document.createElement('a');
        downloadLink.href = fileUrl;
        downloadLink.download = 'recordatorio-pausa-amable.ics';
        document.body.appendChild(downloadLink);
        downloadLink.click();
        downloadLink.remove();
        window.setTimeout(() => URL.revokeObjectURL(fileUrl), 1000);
        setReminderStatus('Descargamos el archivo .ics. Ábrelo en tu calendario para confirmar el evento diario.');
    };

    return (
        <section className="daily-inspiration" aria-labelledby="daily-inspiration-title">
            <div className="daily-inspiration__quote">
                <p className="daily-inspiration__eyebrow">Un momento para ti</p>
                <h2 id="daily-inspiration-title">Una frase de calma</h2>
                <blockquote aria-live="polite">{displayedPhrase}</blockquote>
                <button
                    type="button"
                    className="daily-inspiration__another"
                    onClick={() => setPhraseOffset((offset) => (offset + 1) % inspirationLines.length)}
                >
                    Ver otra frase
                </button>
            </div>

            <div className="daily-inspiration__reminder">
                <h3>Recordatorios voluntarios</h3>
                <p>Elige una hora amable para hacer una pausa. Puedes apagarlo cuando quieras.</p>
                <label htmlFor="daily-reminder-time">Hora del recordatorio</label>
                <input
                    id="daily-reminder-time"
                    type="time"
                    value={reminderTime}
                    onChange={updateReminderTime}
                />
                {!reminderEnabled ? (
                    <button
                        type="button"
                        className="daily-inspiration__enable"
                        onClick={enableReminder}
                        disabled={!notificationSupported}
                    >
                        Activar notificación
                    </button>
                ) : (
                    <button
                        type="button"
                        className="daily-inspiration__disable"
                        onClick={disableReminder}
                    >
                        Desactivar notificación
                    </button>
                )}
                {!notificationSupported && (
                    <p className="daily-inspiration__hint">
                        Las notificaciones no están disponibles aquí; puedes usar la opción de calendario.
                    </p>
                )}
                <p className="daily-inspiration__hint">
                    Las notificaciones del navegador son una ayuda mientras la app o PWA puede ejecutarse. Para recibir un aviso con la app cerrada, importa el evento del calendario.
                </p>
                <button
                    type="button"
                    className="daily-inspiration__calendar"
                    onClick={saveCalendarReminder}
                >
                    📅 Guardar recordatorio en mi Calendario
                </button>
                {reminderStatus && <p className="daily-inspiration__status" role="status" aria-live="polite">{reminderStatus}</p>}
            </div>
        </section>
    );
}

export default DailyInspirationAndReminders;
