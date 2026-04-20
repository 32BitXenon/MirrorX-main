import { useState, useEffect, useRef, useCallback } from 'react';

// Extend window object to include the speech recognition APIs
interface IWindow extends Window {
  SpeechRecognition: any;
  webkitSpeechRecognition: any;
}

export type VoiceStatus = 'idle' | 'listening' | 'error' | 'unsupported';

interface UseVoiceAssistantProps {
  onOpenApp: (appName: string) => void;
  onCloseApp: () => void;
  onOpenLauncher: () => void;
  onCloseLauncher: () => void;
  onLogout: () => void;
  onSleep: () => void;
  onWake: () => void;
  onPlayMusic?: () => void;
  onPauseMusic?: () => void;
  onNextTrack?: () => void;
  onPrevTrack?: () => void;
  isActive: boolean; // whether it should act on commands
}

export const useVoiceAssistant = ({
  onOpenApp,
  onCloseApp,
  onOpenLauncher,
  onCloseLauncher,
  onLogout,
  onSleep,
  onWake,
  onPlayMusic,
  onPauseMusic,
  onNextTrack,
  onPrevTrack,
  isActive
}: UseVoiceAssistantProps) => {
  const [status, setStatus] = useState<VoiceStatus>('idle');
  const [transcript, setTranscript] = useState('');
  const [isSpeaking, setIsSpeaking] = useState(false);
  const recognitionRef = useRef<any>(null);
  const synthRef = useRef<SpeechSynthesis | null>(null);

  const speak = useCallback((text: string) => {
    if (synthRef.current) {
      synthRef.current.cancel(); // cancel any ongoing speech
      const utterance = new SpeechSynthesisUtterance(text);
      
      const voices = synthRef.current.getVoices();
      // Look for a high-quality female voice
      const preferredVoice = voices.find(v => 
        v.name.includes('Google UK English Female') || 
        v.name.includes('Microsoft Hazel') || 
        v.name.includes('Samantha') || 
        v.name.includes('Female')
      );
      if (preferredVoice) utterance.voice = preferredVoice;

      utterance.pitch = 1.05;
      utterance.rate = 1.05;
      utterance.onstart = () => setIsSpeaking(true);
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);

      synthRef.current.speak(utterance);
    }
  }, []);

  const processCommand = useCallback((cmd: string) => {
    if (!isActive) return;

    const lowerCmd = cmd.toLowerCase();
    
    // Flag to see if we handled a command
    let handled = false;

    // List of available apps to match
    const apps = ['calendar', 'music', 'weather', 'news', 'notes', 'clock', 'utube', 'fashion', 'browser', 'settings'];

    // Wake / Sleep commands
    if (lowerCmd.includes('hey mirrorx') || lowerCmd.includes('hey mirror') || lowerCmd.includes('hello mirror') || lowerCmd.includes('hi mirror')) {
      onWake();
      const wakePhrases = [
        "How can I help you?",
        "I'm listening.",
        "Yes?",
        "What can I do for you?",
        "I'm here."
      ];
      const randomPhrase = wakePhrases[Math.floor(Math.random() * wakePhrases.length)];
      speak(randomPhrase);
      handled = true;
    }
    
    if (lowerCmd.includes('go to sleep') || lowerCmd.includes('turn off screen') || lowerCmd.includes('hide screen')) {
      onSleep();
      speak("Going to sleep.");
      handled = true;
    }

    // App Navigation
    if (lowerCmd.includes('open') || lowerCmd.includes('launch')) {
      if (lowerCmd.includes('youtube')) {
        onOpenApp('UTube');
        speak("Opening YouTube.");
        handled = true;
      }
      else if (lowerCmd.includes('menu') || lowerCmd.includes('launcher') || lowerCmd.includes('apps')) {
        onOpenLauncher();
        speak("Opening launcher.");
        handled = true;
      }
      else {
        for (const app of apps) {
          if (lowerCmd.includes(app)) {
            const appName = app.charAt(0).toUpperCase() + app.slice(1);
            onOpenApp(appName);
            speak(`Opening ${appName}.`);
            handled = true;
            break;
          }
        }
      }
    }

    // Media Controls
    if (lowerCmd.includes('play music') || lowerCmd.includes('play some music') || lowerCmd.includes('resume music') || lowerCmd.includes('play the music')) {
      if (onPlayMusic) onPlayMusic();
      speak("Playing music.");
      handled = true;
    }

    if (lowerCmd.includes('pause music') || lowerCmd.includes('stop music')) {
      if (onPauseMusic) onPauseMusic();
      speak("Pausing music.");
      handled = true;
    }

    if (lowerCmd.includes('next track') || lowerCmd.includes('next song') || lowerCmd.includes('skip song') || lowerCmd.includes('skip track')) {
      if (onNextTrack) onNextTrack();
      speak("Next track.");
      handled = true;
    }

    if (lowerCmd.includes('previous track') || lowerCmd.includes('previous song')) {
      if (onPrevTrack) onPrevTrack();
      speak("Previous track.");
      handled = true;
    }

    // Close actions
    if (lowerCmd.includes('close app') || lowerCmd.includes('go back') || lowerCmd.includes('go home') || lowerCmd.includes('exit app')) {
      onCloseApp();
      speak("Closing app.");
      handled = true;
    }

    if (lowerCmd.includes('close menu') || lowerCmd.includes('close launcher')) {
      onCloseLauncher();
      speak("Closing menu.");
      handled = true;
    }

    // Authentication actions
    if (lowerCmd.includes('log out') || lowerCmd.includes('sign out') || lowerCmd.includes('lock mirror')) {
      onLogout();
      speak("Logging out. Goodbye.");
      handled = true;
    }

    // Abort recognition to flush interim results and avoid duplicates
    if (handled && recognitionRef.current) {
      console.log("Voice command handled, resetting recognition stream.");
      recognitionRef.current.abort();
    }

  }, [
    isActive, onOpenApp, onCloseApp, onOpenLauncher, onCloseLauncher, 
    onLogout, onSleep, onWake, onPlayMusic, onPauseMusic, onNextTrack, onPrevTrack, speak
  ]);

  useEffect(() => {
    synthRef.current = window.speechSynthesis;

    const { SpeechRecognition, webkitSpeechRecognition } = window as unknown as IWindow;
    const SpeechRecog = SpeechRecognition || webkitSpeechRecognition;

    if (!SpeechRecog) {
      console.warn("Speech Recognition API is not supported in this browser.");
      setStatus('unsupported');
      return;
    }

    const recognition = new SpeechRecog();
    recognition.continuous = true;
    recognition.interimResults = true; // Use interim results for fast response
    recognition.lang = 'en-US';

    recognition.onstart = () => {
      setStatus('listening');
      setTranscript('');
    };

    recognition.onresult = (event: any) => {
      const current = event.resultIndex;
      const resultText = event.results[current][0].transcript;
      setTranscript(resultText);
      processCommand(resultText);
    };

    recognition.onerror = (event: any) => {
      console.error('Speech recognition error', event.error);
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        setStatus('error');
      } else {
        // usually temporary errors like 'no-speech'
        setStatus('idle');
      }
    };

    recognition.onend = () => {
      // In continuous mode, it might stop if there's a long pause. Restart it if we intend to keep listening.
      setStatus('idle');
      setTranscript('');
      // Auto-restart if we want it to be always-on.
      if (isActive) {
        try {
          recognition.start();
        } catch(e) {
          console.error("Failed to restart speech recognition", e);
        }
      }
    };

    recognitionRef.current = recognition;

    if (isActive) {
      try {
        recognition.start();
      } catch (e) {
        console.error("Failed to start speech recognition", e);
      }
    } else {
      setStatus('idle');
    }

    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.onend = null; // Prevent restart on unmount
        recognitionRef.current.abort();
      }
    };
  }, [isActive, processCommand]);

  return {
    status,
    transcript,
    speak,
    isSpeaking
  };
};
