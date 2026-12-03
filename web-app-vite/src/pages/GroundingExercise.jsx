import { useEffect, useRef, useState } from 'react';
import './GroundingExercise.css';

const steps = [
    { count: 5, sense: 'vista', title: '5 cosas que ves', icon: '👀', instruction: 'Nombra en silencio cinco cosas que ves a tu alrededor.' },
    { count: 4, sense: 'tacto', title: '4 cosas que sientes', icon: '🤲', instruction: 'Nota cuatro sensaciones de contacto: tus pies, la ropa o la silla.' },
    { count: 3, sense: 'oido', title: '3 sonidos que escuchas', icon: '👂', instruction: 'Escucha tres sonidos cercanos o lejanos, sin tener que identificarlos.' },
    { count: 2, sense: 'olfato', title: '2 aromas que percibes', icon: '🌿', instruction: 'Percibe dos aromas; si no notas alguno, recuerda uno que te resulte agradable.' },
    { count: 1, sense: 'amabilidad', title: '1 cosa buena sobre ti o este momento', icon: '💚', instruction: 'Reconoce una cosa amable sobre ti o algo que esté bien en este momento.' }
];

function GroundingExercise({ onRecordFeeling }) {
    const [isOpen, setIsOpen] = useState(false);
    const [currentStep, setCurrentStep] = useState(0);
    const [selections, setSelections] = useState(() => steps.map(() => []));
    const [isComplete, setIsComplete] = useState(false);
    const [feeling, setFeeling] = useState(5);
    const headingRef = useRef(null);
    const activeStep = steps[currentStep];
    const selectedItems = selections[currentStep];
    const currentCount = activeStep.count;

    useEffect(() => {
        if (isOpen) headingRef.current?.focus();
    }, [currentStep, isComplete, isOpen]);

    const startExercise = () => {
        setCurrentStep(0);
        setSelections(steps.map(() => []));
        setFeeling(5);
        setIsComplete(false);
        setIsOpen(true);
    };

    const toggleItem = (itemIndex) => {
        const alreadySelected = selectedItems.includes(itemIndex);
        if (!alreadySelected && typeof window.navigator?.vibrate === 'function') {
            window.navigator.vibrate(20);
        }

        setSelections((previous) => previous.map((items, stepIndex) => {
            if (stepIndex !== currentStep) return items;
            return alreadySelected
                ? items.filter((item) => item !== itemIndex)
                : [...items, itemIndex];
        }));
    };

    const moveForward = () => {
        if (selectedItems.length < currentCount) return;
        if (currentStep === steps.length - 1) {
            setIsComplete(true);
            return;
        }
        setCurrentStep((stepIndex) => stepIndex + 1);
    };

    return (
        <section className="grounding-exercise" aria-labelledby="grounding-exercise-title">
            <div className="grounding-exercise__heading">
                <div>
                    <p className="grounding-exercise__eyebrow">Herramienta de calma</p>
                    <h3 id="grounding-exercise-title">Grounding 5-4-3-2-1</h3>
                    <p>Un paso a la vez, a tu propio ritmo.</p>
                </div>
                <button
                    type="button"
                    className={isOpen ? 'grounding-exercise__close' : 'grounding-exercise__start'}
                    aria-controls={isOpen ? 'grounding-exercise-panel' : undefined}
                    aria-expanded={isOpen}
                    onClick={isOpen ? () => setIsOpen(false) : startExercise}
                >
                    {isOpen ? 'Cerrar' : 'Empezar'}
                </button>
            </div>

            {isOpen && (
                <div id="grounding-exercise-panel" className="grounding-exercise__panel">
                    {!isComplete ? (
                        <>
                            <div
                                className="grounding-exercise__progress"
                                role="progressbar"
                                aria-label="Progreso del ejercicio"
                                aria-valuemin={1}
                                aria-valuemax={steps.length}
                                aria-valuenow={currentStep + 1}
                            >
                                <span style={{ width: `${((currentStep + 1) / steps.length) * 100}%` }} />
                            </div>
                            <p className="grounding-exercise__step-count">
                                Paso {currentStep + 1} de {steps.length}
                            </p>
                            <div className="grounding-exercise__step">
                                <span className="grounding-exercise__icon" aria-hidden="true">{activeStep.icon}</span>
                                <h4 ref={headingRef} tabIndex={-1}>{activeStep.title}</h4>
                                <p>{activeStep.instruction}</p>
                            </div>
                            <div className="grounding-exercise__targets" role="group" aria-label={`Marca ${currentCount} elementos: ${activeStep.title}`}>
                                {Array.from({ length: currentCount }, (_, index) => {
                                    const isSelected = selectedItems.includes(index);
                                    return (
                                        <button
                                            key={index}
                                            type="button"
                                            className={`grounding-exercise__target${isSelected ? ' is-selected' : ''}`}
                                            aria-label={`${isSelected ? 'Quitar marca de' : 'Marcar'} elemento ${index + 1} de ${currentCount}: ${activeStep.sense}`}
                                            aria-pressed={isSelected}
                                            onClick={() => toggleItem(index)}
                                        >
                                            {isSelected ? '✓' : index + 1}
                                        </button>
                                    );
                                })}
                            </div>
                            <p className="grounding-exercise__selection" role="status" aria-live="polite">
                                {selectedItems.length} de {currentCount} marcados
                            </p>
                            <div className="grounding-exercise__actions">
                                {currentStep > 0 && (
                                    <button
                                        type="button"
                                        className="grounding-exercise__back"
                                        onClick={() => setCurrentStep((stepIndex) => stepIndex - 1)}
                                    >
                                        Anterior
                                    </button>
                                )}
                                <button
                                    type="button"
                                    className="grounding-exercise__next"
                                    onClick={moveForward}
                                    disabled={selectedItems.length < currentCount}
                                >
                                    {currentStep === steps.length - 1 ? 'Terminar ejercicio' : 'Siguiente paso'}
                                </button>
                            </div>
                        </>
                    ) : (
                        <div className="grounding-exercise__complete">
                            <span aria-hidden="true">🌱</span>
                            <h4 ref={headingRef} tabIndex={-1} aria-live="polite">Has llegado al final. Gracias por darte este momento.</h4>
                            <p>No hay una forma correcta de sentirte. Puedes quedarte aquí un momento o continuar con calma.</p>
                            <label htmlFor="grounding-feeling">
                                Si quieres, registra cómo te sientes ahora
                            </label>
                            <div className="grounding-exercise__feeling">
                                <input
                                    id="grounding-feeling"
                                    type="range"
                                    min="1"
                                    max="10"
                                    step="1"
                                    value={feeling}
                                    aria-valuetext={`${feeling} de 10`}
                                    onChange={(event) => setFeeling(Number(event.target.value))}
                                />
                                <output htmlFor="grounding-feeling">{feeling}/10</output>
                            </div>
                            <p className="grounding-exercise__privacy">
                                Se abrirá tu formulario habitual para revisar y guardar el registro. No se guarda nada sin tu confirmación.
                            </p>
                            <div className="grounding-exercise__actions">
                                <button
                                    type="button"
                                    className="grounding-exercise__back"
                                    onClick={startExercise}
                                >
                                    Repetir ejercicio
                                </button>
                                <button
                                    type="button"
                                    className="grounding-exercise__next"
                                    onClick={() => {
                                        onRecordFeeling(feeling);
                                        setIsOpen(false);
                                    }}
                                >
                                    Registrar cómo me siento
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            )}
        </section>
    );
}

export default GroundingExercise;
