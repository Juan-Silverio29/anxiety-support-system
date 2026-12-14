import { useEffect, useRef, useState } from 'react';
import './CalmingBubbles.css';

const INITIAL_BUBBLES = Array.from({ length: 18 }, (_, index) => ({
    id: index + 1,
    popped: false,
}));

function CalmingBubbles() {
    const [bubbles, setBubbles] = useState(INITIAL_BUBBLES);
    const [soundEnabled, setSoundEnabled] = useState(true);
    const [soundMessage, setSoundMessage] = useState('');
    const audioContextRef = useRef(null);
    const resetButtonRef = useRef(null);
    const remaining = bubbles.filter((bubble) => !bubble.popped).length;

    useEffect(() => () => {
        if (audioContextRef.current?.state !== 'closed') {
            void audioContextRef.current?.close();
        }
    }, []);

    useEffect(() => {
        if (remaining === 0) resetButtonRef.current?.focus();
    }, [remaining]);

    const playSoftTone = () => {
        if (!soundEnabled) return;
        if (!window.AudioContext) {
            setSoundMessage('El audio no está disponible en este navegador.');
            return;
        }

        const audioContext = audioContextRef.current || new window.AudioContext();
        audioContextRef.current = audioContext;
        if (audioContext.state === 'suspended') {
            void audioContext.resume().catch(() => {
                setSoundMessage('No fue posible iniciar el sonido. Puedes continuar en silencio.');
            });
        }

        const oscillator = audioContext.createOscillator();
        const volume = audioContext.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.setValueAtTime(520, audioContext.currentTime);
        oscillator.frequency.exponentialRampToValueAtTime(360, audioContext.currentTime + 0.22);
        volume.gain.setValueAtTime(0.0001, audioContext.currentTime);
        volume.gain.exponentialRampToValueAtTime(0.035, audioContext.currentTime + 0.025);
        volume.gain.exponentialRampToValueAtTime(0.0001, audioContext.currentTime + 0.24);
        oscillator.connect(volume);
        volume.connect(audioContext.destination);
        oscillator.start();
        oscillator.stop(audioContext.currentTime + 0.25);
        setSoundMessage('');
    };

    const popBubble = (bubbleId) => {
        setBubbles((current) => current.map((bubble) => (
            bubble.id === bubbleId ? { ...bubble, popped: true } : bubble
        )));
        playSoftTone();
        if (typeof navigator.vibrate === 'function') navigator.vibrate(15);
    };

    const resetBubbles = () => {
        setBubbles(INITIAL_BUBBLES.map((bubble) => ({ ...bubble, popped: false })));
        setSoundMessage('');
    };

    return (
        <section className="calming-bubbles" aria-labelledby="calming-bubbles-title">
            <div className="calming-bubbles__heading">
                <div>
                    <p className="calming-bubbles__eyebrow">Herramienta de calma</p>
                    <h3 id="calming-bubbles-title">Burbujas de Calma</h3>
                    <p>Toca cada burbuja y deja que se desvanezca a tu ritmo.</p>
                </div>
                <button
                    type="button"
                    className="calming-bubbles__sound"
                    aria-pressed={soundEnabled}
                    onClick={() => setSoundEnabled((enabled) => !enabled)}
                >
                    {soundEnabled ? 'Silenciar sonido' : 'Activar sonido'}
                </button>
            </div>

            <div className="calming-bubbles__grid" role="group" aria-label="Burbujas para tocar">
                {bubbles.map((bubble) => (
                    <button
                        key={bubble.id}
                        type="button"
                        className={`calming-bubbles__bubble${bubble.popped ? ' is-popped' : ''}`}
                        aria-label={`Burbujas de calma, burbuja ${bubble.id}`}
                        disabled={bubble.popped}
                        onClick={() => popBubble(bubble.id)}
                    />
                ))}
            </div>

            <p className="calming-bubbles__status" role="status" aria-live="polite">
                {remaining > 0
                    ? `${remaining} ${remaining === 1 ? 'burbuja restante' : 'burbujas restantes'}. ${soundMessage}`
                    : 'Todas las burbujas se han desvanecido. Tómate un momento antes de reiniciar.'}
            </p>

            {remaining === 0 && (
                <button
                    ref={resetButtonRef}
                    type="button"
                    className="calming-bubbles__reset"
                    onClick={resetBubbles}
                >
                    Reiniciar burbujas
                </button>
            )}
        </section>
    );
}

export default CalmingBubbles;
