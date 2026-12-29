import React, { createContext, useContext, useState, ReactNode, useEffect } from 'react';
import { Transcript, TranscriptItem } from '@/types/Transcript';
import { useAuth } from './AuthContext';

interface TranscriptLogContextType {
    transcript: Transcript;
    setTranscript: React.Dispatch<React.SetStateAction<Transcript>>;
    elapsedTime: number;
    setElapsedTime: React.Dispatch<React.SetStateAction<number>>;
    audioBlobs: Blob[];
    setAudioBlobs: React.Dispatch<React.SetStateAction<Blob[]>>;
    addAudioBlob: (blob: Blob) => void;
    resetSession: () => void;
    participantId: string;
    setParticipantId: React.Dispatch<React.SetStateAction<string>>;
    sessionMode: string;
    setSessionMode: React.Dispatch<React.SetStateAction<string>>;
}

const TranscriptLogContext = createContext<TranscriptLogContextType | undefined>(undefined);

export const TranscriptLogProvider = ({ children }: { children: ReactNode }) => {
    const { participantID, configurationMode } = useAuth();
    const [transcript, setTranscript] = useState<Transcript>([]);
    const [elapsedTime, setElapsedTime] = useState<number>(0);
    const [audioBlobs, setAudioBlobs] = useState<Blob[]>([]);
    const [participantId, setParticipantId] = useState<string>('');
    const [sessionMode, setSessionMode] = useState<string>('');

    // Initialize participantId and sessionMode from AuthContext
    useEffect(() => {
        if (participantID) {
            setParticipantId(participantID.toString());
        }
    }, [participantID]);

    useEffect(() => {
        if (configurationMode) {
            // Map configuration mode to session mode
            switch (configurationMode) {
                case 'none':
                    setSessionMode('0');
                    break;
                case 'interactive':
                    setSessionMode('1');
                    break;
                case 'responsive':
                    setSessionMode('2');
                    break;
                default:
                    setSessionMode('0');
            }
        }
    }, [configurationMode]);

    const addAudioBlob = (blob: Blob) => {
        setAudioBlobs(prevBlobs => [...prevBlobs, blob]);
    };

    const resetSession = () => {
        setTranscript([]);
        setElapsedTime(0);
        setAudioBlobs([]);
        // Don't reset participantId and sessionMode as they should persist
    };

    return (
        <TranscriptLogContext.Provider value={{
            transcript,
            setTranscript,
            elapsedTime,
            setElapsedTime,
            audioBlobs,
            setAudioBlobs,
            addAudioBlob,
            resetSession,
            participantId,
            setParticipantId,
            sessionMode,
            setSessionMode
        }}>
            {children}
        </TranscriptLogContext.Provider>
    );
};

export const useTranscriptLog = () => {
    const context = useContext(TranscriptLogContext);
    if (context === undefined) {
        throw new Error('useTranscriptLog must be used within a TranscriptLogProvider');
    }
    return context;
}; 