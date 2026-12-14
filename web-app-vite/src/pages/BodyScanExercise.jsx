import { useEffect, useRef, useState } from 'react';
import './BodyScanExercise.css';

const DURATION_SECONDS = 30;
const STEP_SECONDS = 6;

const bodyAreas = [
    { id: 'head', label: 'Cabeza / Mandíbula', icon: '🙂' },
    { id: 'neck', label: 'Cuello / Hombros', icon: '🧘' },
    { id: 'chest', label: 'Pecho / Respiración', icon: '🌿' },
    { id: 'stomach', label: 'Estómago', icon: '🌱' },
    { id: 'hands-legs', label: 'Manos / Piernas', icon: '🤲' },
];

const guidedSteps = [
    (area) => `Nota con amabilidad cómo se siente ${area}. No hace falta cambiar nada todavía.`,
    () => 'Inhala con suavidad, sin forzar ni contener el aire.',
    (area) => `Al exhalar, permite que ${area} se afloje solo un poco, si se siente cómodo.`,
    () => 'Deja que tu siguiente exhalación sea tranquila. Puedes volver a respirar con naturalidad.',
    () => 'Descansa un instante y observa cualquier cambio, sin juzgarlo.',
];

function BodyScanExercise() {
    const [selectedArea, setSelectedArea] = useState('');
    const [secondsRemaining, setSecondsRemaining] = useState(DURATION_SECONDS);
    const [isActive, setIsActive] = useState(false);
    const [isComplete, setIsComplete] = useState(false);
    const secondsRemainingRef = useRef(DURATION_SECONDS);
    const selectedAreaLabel = bodyAreas.find((area) => area.id === selectedArea)?.label;
    const currentStep = Math.min(
        Math.floor((DURATION_SECONDS - secondsRemaining) / STEP_SECONDS),
        guidedSteps.length - 1
    );

    useEffect(() => {
        if (!isActive) return undefined;

        const intervalId = window.setInterval(() => {
            const nextRemaining = secondsRemainingRef.current - 1;
            secondsRemainingRef.current = nextRemaining;
            setSecondsRemaining(nextRemaining);
            if (nextRemaining === 0) {
                window.clearInterval(intervalId);
                setIsActive(false);
                setIsComplete(true);
            }
        }, 1000);
        return () => window.clearInterval(intervalId);
    }, [isActive]);

    const startExercise = () => {
        secondsRemainingRef.current = DURATION_SECONDS;
        setSecondsRemaining(DURATION_SECONDS);
        setIsComplete(false);
        setIsActive(true);
    };

    const stopExercise = () => {
        secondsRemainingRef.current = DURATION_SECONDS;
        setIsActive(false);
        setSecondsRemaining(DURATION_SECONDS);
        setIsComplete(false);
    };

    return (
        <section className="body-scan" aria-labelledby="body-scan-title">
            <div className="body-scan__heading">
                <div>
                    <p className="body-scan__eyebrow">Herramienta de calma</p>
                    <h3 id="body-scan-title">Escaneo Corporal Guiado</h3>
                    <p>Elige una zona y acompáñala durante 30 segundos, sin forzar.</p>
                </div>
            </div>

            <div className="body-scan__areas" role="group" aria-label="Zona donde notas tensión">
                {bodyAreas.map((area) => (
                    <button
                        key={area.id}
                        type="button"
                        className={`body-scan__area${selectedArea === area.id ? ' is-selected' : ''}`}
                        aria-pressed={selectedArea === area.id}
                        disabled={isActive}
                        onClick={() => {
                            setSelectedArea(area.id);
                            setIsComplete(false);
                        }}
                    >
                        <span aria-hidden="true">{area.icon}</span>
                        {area.label}
                    </button>
                ))}
            </div>

            {!isActive && !isComplete && (
                <button
                    type="button"
                    className="body-scan__start"
                    disabled={!selectedArea}
                    onClick={startExercise}
                >
                    Iniciar guía de 30 segundos
                </button>
            )}

            {isActive && (
                <div className="body-scan__guide">
                    <div
                        className="body-scan__progress"
                        role="progressbar"
                        aria-label="Progreso de la guía corporal"
                        aria-valuemin={0}
                        aria-valuemax={DURATION_SECONDS}
                        aria-valuenow={DURATION_SECONDS - secondsRemaining}
                    >
                        <span style={{ width: `${((DURATION_SECONDS - secondsRemaining) / DURATION_SECONDS) * 100}%` }} />
                    </div>
                    <p className="body-scan__timer" aria-label={`${secondsRemaining} segundos restantes`}>
                        {secondsRemaining} segundos restantes
                    </p>
                    <p className="body-scan__instruction" aria-live="polite">
                        Paso {currentStep + 1} de 5: {guidedSteps[currentStep](selectedAreaLabel)}
                    </p>
                    <button type="button" className="body-scan__stop" onClick={stopExercise}>
                        Terminar antes
                    </button>
                </div>
            )}

            {isComplete && (
                <div className="body-scan__complete" role="status" aria-live="polite">
                    <p>Terminaste los 30 segundos. Gracias por darte este momento.</p>
                    <button type="button" className="body-scan__start" onClick={startExercise}>
                        Repetir guía
                    </button>
                </div>
            )}
        </section>
    );
}

export default BodyScanExercise;
