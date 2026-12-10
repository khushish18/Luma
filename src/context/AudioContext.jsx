import React, { createContext, useContext, useEffect } from 'react';
import { soundSynth } from '../engine/soundSynth';
import { useAccessibility } from './AccessibilityContext';

const AudioContext = createContext();

export function AudioProvider({ children }) {
  const { soundEnabled, volume } = useAccessibility();

  useEffect(() => {
    soundSynth.setMuted(!soundEnabled);
    soundSynth.setVolume(volume);
  }, [soundEnabled, volume]);

  const playTap = () => soundSynth.playTap();
  const playSuccess = (pitchMult = 1) => soundSynth.playSuccess(pitchMult);
  const playGentleNotice = () => soundSynth.playGentleNotice();
  const playPatternTone = (index) => soundSynth.playPatternTone(index);

  return (
    <AudioContext.Provider
      value={{
        playTap,
        playSuccess,
        playGentleNotice,
        playPatternTone,
        isMuted: !soundEnabled
      }}
    >
      {children}
    </AudioContext.Provider>
  );
}

export const useAudio = () => useContext(AudioContext);
