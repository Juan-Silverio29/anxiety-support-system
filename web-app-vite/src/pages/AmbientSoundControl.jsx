import { useEffect, useRef, useState } from 'react';
import './AmbientSoundControl.css';

function AmbientSoundControl() {
    const [isPlaying, setIsPlaying] = useState(false);
    const [isStarting, setIsStarting] = useState(false);
    const [volume, setVolume] = useState(0.08);
    const [errorMessage, setErrorMessage] = useState('');
    const audioContextRef = useRef(null);
    const sourceRef = useRef(null);
    const gainRef = useRef(null);
    const audioSupported = typeof window !== 'undefined' && typeof window.AudioContext === 'function';

    const stopSound = async () => {
        setIsStarting(true);
        const source = sourceRef.current;
        const audioContext = audioContextRef.current;
        sourceRef.current = null;
        gainRef.current = null;
        audioContextRef.current = null;

        try {
            if (audioContext && audioContext.state !== 'closed') {
                await audioContext.close();
            }
            if (source) source.disconnect();
            setErrorMessage('');
        } catch (error) {
            console.error('No se pudo detener el sonido ambiental:', error);
            setErrorMessage('El sonido se detuvo, pero el navegador informó un problema al cerrar el audio.');
        } finally {
            setIsPlaying(false);
            setIsStarting(false);
        }
    };

    const startSound = async () => {
        if (!audioSupported || isStarting) return;
        setIsStarting(true);
        setErrorMessage('');
        let audioContext;

        try {
            audioContext = new window.AudioContext();
            await audioContext.resume();

            const bufferLength = audioContext.sampleRate * 3;
            const buffer = audioContext.createBuffer(1, bufferLength, audioContext.sampleRate);
            const samples = buffer.getChannelData(0);
            let brownNoise = 0;

            for (let index = 0; index < bufferLength; index += 1) {
                const whiteNoise = Math.random() * 2 - 1;
                brownNoise = (brownNoise + (0.02 * whiteNoise)) / 1.02;
                samples[index] = brownNoise * 3.5;
            }

            const fadeLength = Math.floor(audioContext.sampleRate * 0.05);
            for (let index = 0; index < fadeLength; index += 1) {
                const fade = index / fadeLength;
                samples[index] *= fade;
                samples[bufferLength - fadeLength + index] *= 1 - fade;
            }

            const source = audioContext.createBufferSource();
            const filter = audioContext.createBiquadFilter();
            const gain = audioContext.createGain();
            source.buffer = buffer;
            source.loop = true;
            filter.type = 'lowpass';
            filter.frequency.value = 900;
            filter.Q.value = 0.7;
            gain.gain.value = volume;

            source.connect(filter);
            filter.connect(gain);
            gain.connect(audioContext.destination);
            source.start();

            audioContextRef.current = audioContext;
            sourceRef.current = source;
            gainRef.current = gain;
            setIsPlaying(true);
        } catch (error) {
            console.error('No se pudo iniciar el sonido ambiental:', error);
            if (audioContext && audioContext.state !== 'closed') {
                try {
                    await audioContext.close();
                } catch (closeError) {
                    console.error('No se pudo liberar el contexto de audio:', closeError);
                }
            }
            setErrorMessage('No se pudo iniciar el sonido. Puedes continuar con el ejercicio en silencio.');
        } finally {
            setIsStarting(false);
        }
    };

    const handleVolumeChange = (event) => {
        const nextVolume = Number(event.target.value);
        setVolume(nextVolume);
        const audioContext = audioContextRef.current;
        const gain = gainRef.current;
        if (audioContext && gain && audioContext.state === 'running') {
            gain.gain.setTargetAtTime(nextVolume, audioContext.currentTime, 0.05);
        }
    };

    useEffect(() => () => {
        const source = sourceRef.current;
        const audioContext = audioContextRef.current;
        if (source) {
            try {
                source.stop();
            } catch (error) {
                console.error('No se pudo detener el sonido al cerrar la vista:', error);
            }
        }
        if (audioContext && audioContext.state !== 'closed') {
            void audioContext.close().catch((error) => {
                console.error('No se pudo liberar el audio al cerrar la vista:', error);
            });
        }
    }, []);

    return (
        <div className="ambient-sound-control">
            <div className="ambient-sound-control__description">
                <h3>Sonido ambiental suave</h3>
                <p>Ruido marrón generado en tu dispositivo; no usa archivos ni datos móviles.</p>
            </div>
            {!audioSupported && (
                <p className="ambient-sound-control__status" role="status">
                    Tu navegador no admite audio ambiental. Puedes continuar en silencio.
                </p>
            )}
            <button
                type="button"
                className="ambient-sound-control__toggle"
                aria-pressed={isPlaying}
                onClick={isPlaying ? stopSound : startSound}
                disabled={!audioSupported || isStarting}
            >
                {isStarting ? 'Preparando sonido…' : isPlaying ? 'Apagar sonido' : 'Activar sonido suave'}
            </button>
            {isPlaying && (
                <label className="ambient-sound-control__volume" htmlFor="ambient-sound-volume">
                    Volumen suave
                    <input
                        id="ambient-sound-volume"
                        type="range"
                        min="0"
                        max="0.2"
                        step="0.01"
                        value={volume}
                        aria-valuetext={`${Math.round((volume / 0.2) * 100)} por ciento`}
                        onChange={handleVolumeChange}
                    />
                </label>
            )}
            {isPlaying && (
                <p className="ambient-sound-control__status" role="status" aria-live="polite">
                    Sonido ambiental activado.
                </p>
            )}
            {errorMessage && <p className="ambient-sound-control__error" role="alert">{errorMessage}</p>}
        </div>
    );
}

export default AmbientSoundControl;
