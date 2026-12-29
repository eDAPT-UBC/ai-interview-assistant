import React, { RefObject, use, useEffect, useRef, useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from '../../ui/card'
import { Button } from '../../ui/button'

import { ConfigurationMode, useAuth } from '@/context/AuthContext'

import { FeedbackResponse, AnalysisResponse, TaskType, ModelResponse } from '@/types/TaskResponse'
import { AIEvent } from '@/types/Transcript'
import { getSystemPrompt, getAIFeedbackPrompt, getAIAnalysisPrompt } from '../../../lib/openai/promptUtils'

import ControlsPanel from './ControlsPanel'
import ProtocolPanel from './ProtocolPanel'
import { Protocol } from '@/types/Protocol'
import { useTranscriptLog } from '@/context/TranscriptLogContext'
import { useSearchParams } from 'next/navigation'

type Props = {
    localStream: MediaStream | null;
    remoteAudioStream: MediaStream | null;
    mixedAudioStream: MediaStream | null;
    onShowInstructions: () => void;
}

// Helper function to convert time string (mm:ss) to seconds
const timeStringToSeconds = (timeString: string) => {
    const [minutes, seconds] = timeString.split(':').map(Number);
    return minutes * 60 + seconds;
};

// Function to format time as mm:ss
const formatTime = (seconds: number) => {
    const minutes = Math.floor(seconds / 60);
    const remainingSeconds = seconds % 60;
    return `${minutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`;
};

// Add type definition for TaskResponse
type TaskResponse = {
    type: "feedback" | "analysis";
    summary?: string[];
    probeOpportunity?: string | string[];
    followUp?: string;
}

const RealtimeAssistancePanel = ({ localStream, remoteAudioStream, mixedAudioStream, onShowInstructions }: Props) => {

    const { protocol, configurationMode, setConfigurationMode, protocolString } = useAuth();
    const { transcript, elapsedTime, setTranscript, setElapsedTime, addAudioBlob } = useTranscriptLog();

    // A copy of the protocol to be used for the session, so the original is not modified
    const [sessionProtocol, setSessionProtocol] = useState([...protocol]);
    const [selectedQuestion, setSelectedQuestion] = useState(0);
    // Create a ref to always track the latest selectedQuestion value
    const selectedQuestionRef = useRef<number>(0);
    // Replace state with ref for immediate access
    const pauseStartTimeRef = useRef<number | null>(null);

    // Timer related refs and state
    const timerRef = useRef<NodeJS.Timeout | null>(null);
    const lastTickTimeRef = useRef<number>(0);
    const sessionStartTimeRef = useRef<number | null>(null);

    const [isSessionActive, setIsSessionActive] = useState(false);
    const peerConnection = useRef<RTCPeerConnection>(null);
    const [dataChannel, setDataChannel] = useState<RTCDataChannel | null>(null);
    const combinedStreamRef = useRef<MediaStream | null>(null);


    const [modelResponses, setModelResponses] = useState<ModelResponse[]>([]);
    const [responseInProgress, setResponseInProgress] = useState(false);
    const [responseInProgressId, setResponseInProgressId] = useState<string | null>(null);
    const analysisQuestionIndexRef = useRef<number | null>(null);
    const feedbackQuestionIndexRef = useRef<number | null>(null);


    // Audio recording references
    const [isRecording, setIsRecording] = useState(false);
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const recordedChunksRef = useRef<Blob[]>([]);
    const recordingStartTimeRef = useRef<string>('');



    const searchParams = useSearchParams();
    useEffect(() => {
        const mode = searchParams.get("mode");
        if (mode) setConfigurationMode(mode as ConfigurationMode);
    }, []);

    // Reset timer function
    const resetTimer = () => {
        if (timerRef.current) {
            clearInterval(timerRef.current);
            timerRef.current = null;
        }
        setElapsedTime(0);
        lastTickTimeRef.current = Date.now();
        sessionStartTimeRef.current = Date.now();
    };

    // Update timer function
    const updateTimer = () => {
        const now = Date.now();
        const delta = Math.floor((now - lastTickTimeRef.current) / 1000);
        if (delta > 0) {
            setElapsedTime(prev => prev + delta);
            lastTickTimeRef.current = now;
        }
    };

    // Cleanup timer on unmount
    useEffect(() => {
        return () => {
            if (timerRef.current) {
                clearInterval(timerRef.current);
                timerRef.current = null;
            }
        };
    }, []);

    // Initialize recording when component mounts
    useEffect(() => {
        // Remove automatic recording start
        // We'll only start recording when user clicks start AI button
        
        // Cleanup on unmount
        return () => {
            if (isRecording) {
                stopRecording();
            }
        };
    }, [localStream]);

    // Function to start recording audio
    const startRecording = async () => {
        // Don't start recording in no AI mode
        if (configurationMode === "none") {
            console.log('Recording not needed in no AI mode');
            return;
        }

        // Use the stream that was properly initialized in startSession
        const streamToRecord = combinedStreamRef.current;
        
        if (!streamToRecord) {
            console.error('No recording stream available - stream not initialized');
            return;
        }

        // Get audio tracks from the stream
        const audioTracks = streamToRecord.getAudioTracks();
        if (audioTracks.length === 0) {
            console.error('No audio tracks available for recording');
            return;
        }

        // Ensure the audio track is enabled and has permissions
        for (const track of audioTracks) {
            if (!track.enabled) {
                track.enabled = true;
            }
            if (track.readyState !== 'live') {
                console.error('Audio track is not live:', track.readyState);
                return;
            }
        }

        recordedChunksRef.current = [];
        recordingStartTimeRef.current = formatTime(elapsedTime);

        try {
            // Try different MIME types in order of preference
            const mimeTypes = [
                'audio/webm;codecs=opus',
                'audio/webm',
                'audio/mp4',
                'audio/ogg;codecs=opus',
                'audio/ogg'
            ];

            let mediaRecorder: MediaRecorder | null = null;
            let selectedMimeType = '';

            // Find the first supported MIME type
            for (const mimeType of mimeTypes) {
                if (MediaRecorder.isTypeSupported(mimeType)) {
                    selectedMimeType = mimeType;
                    try {
                        const options = {
                            mimeType: mimeType,
                            audioBitsPerSecond: 128000
                        };
                        console.log('Attempting to create MediaRecorder with options:', options);
                        mediaRecorder = new MediaRecorder(streamToRecord, options);
                        console.log(`Successfully created MediaRecorder with ${mimeType}`);
                        break;
                    } catch (e) {
                        console.warn(`Failed to create MediaRecorder with ${mimeType}:`, e);
                        continue;
                    }
                } else {
                    console.log(`MIME type ${mimeType} is not supported`);
                }
            }

            // If no specific MIME type worked, try without specifying one
            if (!mediaRecorder) {
                try {
                    console.log('Attempting to create MediaRecorder with default settings');
                    mediaRecorder = new MediaRecorder(streamToRecord, {
                        audioBitsPerSecond: 128000
                    });
                    console.log('Created MediaRecorder with default settings');
                } catch (e) {
                    console.error('Failed to create MediaRecorder with default settings:', e);
                    return;
                }
            }

            if (!mediaRecorder) {
                console.error('Failed to create MediaRecorder with any settings');
                return;
            }

            mediaRecorderRef.current = mediaRecorder;

            // Set up event handlers
            mediaRecorder.ondataavailable = (event) => {
                if (event.data.size > 0) {
                    recordedChunksRef.current.push(event.data);
                }
            };

            // Add error handler
            mediaRecorder.onerror = (event) => {
                console.error('MediaRecorder error:', event);
                setIsRecording(false);
            };

            // Start recording with a smaller timeslice for more frequent data chunks
            try {
                mediaRecorder.start(1000);
                setIsRecording(true);
                console.log(`Recording started with MIME type: ${selectedMimeType || 'default'}`);
            } catch (e) {
                console.error('Error starting MediaRecorder:', e);
                setIsRecording(false);
                mediaRecorderRef.current = null;
            }
        } catch (err) {
            console.error('Error in startRecording:', err);
            setIsRecording(false);
            mediaRecorderRef.current = null;
        }
    };

    // Function to stop recording and save the audio to context
    const stopRecording = () => {
        if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
            try {
                // Store the current time before stopping
                const stopTime = formatTime(elapsedTime);

                // Define a callback to run when the recorder stops
                mediaRecorderRef.current.onstop = () => {
                    if (recordedChunksRef.current.length === 0) {
                        console.log('No recorded data available');
                        return;
                    }

                    try {
                        // Create a blob from the recorded chunks
                        const blob = new Blob(recordedChunksRef.current, { type: 'audio/webm' });

                        // Add the blob to the context
                        addAudioBlob(blob);

                        // Add recording stopped event to transcript
                        setTranscript(t => [...t, {
                            timestamp: stopTime,
                            aiEvent: "recording-stopped" as any,
                            aiEventData: JSON.stringify({
                                startTime: recordingStartTimeRef.current,
                                stopTime: stopTime,
                                duration: `${formatTime(elapsedTime - timeStringToSeconds(recordingStartTimeRef.current))}`,
                                blobIndex: transcript.filter(item => item.aiEvent === "recording-stopped").length
                            })
                        }]);

                        console.log('Recording saved to context');
                    } catch (err) {
                        console.error('Error saving recording to context:', err);
                    }
                };

                // Stop the recorder
                mediaRecorderRef.current.stop();
                setIsRecording(false);
                console.log('Recording stopped');
            } catch (err) {
                console.error('Error stopping recording:', err);
                // Force cleanup in case of error
                setIsRecording(false);
                mediaRecorderRef.current = null;
            }
        }
    };

    async function startSession() {
        try {
            // Reset timer at the start of a new session
            resetTimer();
            
            // Set session start time immediately
            sessionStartTimeRef.current = Date.now();
            console.log('Session start time set to:', sessionStartTimeRef.current);

            // Get ephemeral key
            const tokenResponse = await fetch("/api/session", {
                mode: 'cors',
                headers: {
                    "Access-Control-Allow-Origin": "*",
                }
            });
            const data = await tokenResponse.json();
            const EPHEMERAL_KEY = data.client_secret.value;

            // Create a peer connection
            const pc = new RTCPeerConnection();

            // Create Audio Context for mixing
            const audioContext = new AudioContext();
            const destination = audioContext.createMediaStreamDestination();

            // Determine which audio stream to use for recording and processing
            let recordingStream: MediaStream;
            if (mixedAudioStream) {
                // If we have a mixed stream, use it directly
                recordingStream = mixedAudioStream;
                console.log('Using mixed audio stream for recording');
                
                // Add the mixed stream's audio track to the peer connection
                const mixedTrack = mixedAudioStream.getAudioTracks()[0];
                if (mixedTrack) {
                    pc.addTrack(mixedTrack);
                    console.log('Added mixed audio track to peer connection');
                }
            } else if (localStream) {
                // If we only have local stream, use that
                recordingStream = localStream;
                console.log('Using local audio stream for recording');
                
                // Add local audio to the mix for the peer connection
                const localSource = audioContext.createMediaStreamSource(localStream);
                localSource.connect(destination);
                console.log('Added local audio to mix');
                
                // Get the mixed audio track for the peer connection
                const mixedTrack = destination.stream.getAudioTracks()[0];
                if (mixedTrack) {
                    pc.addTrack(mixedTrack);
                    console.log('Added local audio track to peer connection');
                }
            } else {
                console.error('No audio stream available for recording');
                return;
            }

            // Ensure the recording stream is properly initialized
            if (!recordingStream.active) {
                console.error('Recording stream is not active');
                return;
            }

            // Store the recording stream for cleanup
            combinedStreamRef.current = recordingStream;

            // Set up data channel
            const dc = pc.createDataChannel("oai-events");
            setDataChannel(dc);

            // Create and set local description
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);

            // Connect to OpenAI
            const baseUrl = "https://api.openai.com/v1/realtime";
            // ARCHIVAL: study-time model and beta Realtime API, kept as used in the study.
            // Must match the model in app/api/session/route.ts.
            const model = "gpt-4o-realtime-preview-2024-12-17";
            const sdpResponse = await fetch(`${baseUrl}?model=${model}`, {
                method: "POST",
                body: offer.sdp,
                headers: {
                    Authorization: `Bearer ${EPHEMERAL_KEY}`,
                    "Content-Type": "application/sdp",
                    "Access-Control-Allow-Origin": "*",
                },
            });

            const answer: RTCSessionDescriptionInit = {
                type: "answer",
                sdp: await sdpResponse.text(),
            };
            await pc.setRemoteDescription(answer);

            peerConnection.current = pc;
            console.log('OpenAI session started successfully');

            // Start recording after session is established
            await startRecording();

            // Start the timer with a more accurate interval
            timerRef.current = setInterval(updateTimer, 1000);

            setIsSessionActive(true);
        } catch (error) {
            console.error('Error starting OpenAI session:', error);
            // Clean up timer if session start fails
            if (timerRef.current) {
                clearInterval(timerRef.current);
                timerRef.current = null;
            }
            // Reset session state
            setIsSessionActive(false);
            combinedStreamRef.current = null;
        }
    }

    // Stop current session, clean up peer connection and data channel
    function stopSession() {
        // Stop recording
        stopRecording();

        // Clean up data channel
        if (dataChannel) {
            dataChannel.close();
        }

        // Clean up peer connection
        if (peerConnection.current) {
            // Remove only audio tracks before closing
            peerConnection.current.getSenders().forEach((sender) => {
                if (sender.track && sender.track.kind === 'audio') {
                    sender.track.stop();
                    sender.track.enabled = false;
                }
                peerConnection.current?.removeTrack(sender);
            });
            peerConnection.current.close();
        }

        setIsSessionActive(false);
        setDataChannel(null);
        peerConnection.current = null;
        combinedStreamRef.current = null;

        // Clear the timer
        if (timerRef.current) {
            clearInterval(timerRef.current);
            timerRef.current = null;
        }

        console.log('Session closed and cleaned up');

        // Reset the session start time
        sessionStartTimeRef.current = null;
    }

    function setSessionConfig() {
        const message = {
            type: "session.update",
            session: {
                instructions: getSystemPrompt(protocolString),
                turn_detection: {
                    type: "server_vad",
                    create_response: false,
                    interrupt_response: false,
                },
            },
            event_id: crypto.randomUUID()
        }

        if (dataChannel) {
            dataChannel.send(JSON.stringify(message));
        }
    }

    function getTaskResponse(prompt: string, task: TaskType) {

        // Check if a response is alr being generated, if so, wait until it is finished

        console.log('responseInProgess?', responseInProgress)

        const sendResponseSignal = () => {
            setResponseInProgress(true);

            const responseId = crypto.randomUUID();
            setResponseInProgressId(responseId);

            const message = {
                type: "response.create",
                event_id: crypto.randomUUID(),
                response: {
                    modalities: ["text"],
                    metadata: {
                        task: task,
                        response_id: responseId
                    },
                    instructions: prompt
                },
            }

            if (dataChannel) {
                dataChannel.send(JSON.stringify(message));
            }
        }

        if (!responseInProgress) {
            sendResponseSignal();
        } else {
            const interval = setInterval(() => {
                if (!responseInProgress) {
                    sendResponseSignal();
                    clearInterval(interval);
                }
            }, 20);
        }
    }

    const handleResponseDone = (data: any) => {
        if (!data.response.output[0]) {
            setResponseInProgress(false);
            setResponseInProgressId(null);
            console.log('No response output found, reverting');
            return;
        }

        console.log('Current selectedQuestion:', selectedQuestion);
        console.log('Current analysisQuestionIndexRef:', analysisQuestionIndexRef.current);
        console.log('Current feedbackQuestionIndexRef:', feedbackQuestionIndexRef.current);

        try {
            const responseString = data.response.output[0].content[0].text;
            setTimeout(() => { setResponseInProgress(false) }, 100);

            if (!data.response.metadata) {
                console.log("ERROR: No metadata found in response");
                return;
            }

            // Skip if response is "none" for any task type
            if (responseString.toLowerCase().includes("none")) {
                console.log("Response is 'none', skipping");
                setResponseInProgress(false);
                setResponseInProgressId(null);
                return;
            }

            // Validate JSON format before parsing
            if (!responseString.trim().startsWith('{') || !responseString.trim().endsWith('}')) {
                console.error("Invalid response format - not JSON");
                // Send a message to the AI to correct its response format
                if (dataChannel) {
                    const errorMessage = {
                        type: "response.create",
                        event_id: crypto.randomUUID(),
                        response: {
                            modalities: ["text"],
                            metadata: {
                                task: data.response.metadata?.task,
                                response_id: crypto.randomUUID(),
                                error: "Invalid response format - must be JSON"
                            },
                            instructions: "Please provide your response in valid JSON format as specified in the prompt."
                        },
                    };
                    dataChannel.send(JSON.stringify(errorMessage));
                }
                setResponseInProgress(false);
                setResponseInProgressId(null);
                return;
            }

            // Get the target question index based on the task type
            const targetQuestionIndex = data.response.metadata?.task === "feedback" 
                ? feedbackQuestionIndexRef.current 
                : analysisQuestionIndexRef.current;

            if (targetQuestionIndex === null) {
                console.error("No question index stored for response");
                return;
            }

            switch (data.response.metadata?.task) {
                case "feedback":
                    try {
                        const feedbackResponse = JSON.parse(responseString) as FeedbackResponse;
                        console.log('Processing feedback response for question index:', targetQuestionIndex);

                        // Handle empty probe opportunity
                        const probeOpportunity = !feedbackResponse.probeOpportunity || feedbackResponse.probeOpportunity.length === 0
                            ? configurationMode === "interactive"
                                ? ["No probe opportunity identified, proceed to the next protocol questions"]
                                : ["No probe opportunity identified"]
                            : Array.isArray(feedbackResponse.probeOpportunity) 
                                ? feedbackResponse.probeOpportunity 
                                : [feedbackResponse.probeOpportunity];
                        
                        // Update the sessionProtocol with the feedback for the stored question index
                        setSessionProtocol(prev => {
                            console.log('Updating sessionProtocol for question index:', targetQuestionIndex);
                            return prev.map((q, index) => {
                                console.log('Processing question index:', index, 'target index:', targetQuestionIndex);
                                return index === targetQuestionIndex 
                                    ? { 
                                        ...q, 
                                        feedback: {
                                            summary: q.feedback 
                                                ? [...q.feedback.summary, feedbackResponse.summary || []]
                                                : [feedbackResponse.summary || []],
                                            probeOpportunity: q.feedback
                                                ? [...q.feedback.probeOpportunity, probeOpportunity]
                                                : [probeOpportunity],
                                            followUp: q.feedback
                                                ? [...q.feedback.followUp, feedbackResponse.followUp || ""]
                                                : [feedbackResponse.followUp || ""]
                                        } 
                                    } 
                                    : q;
                            });
                        });
                        // Reset the stored index
                        feedbackQuestionIndexRef.current = null;
                    } catch (error) {
                        console.error("Error parsing feedback response:", error);
                    }
                    break;

                case "analysis":
                    try {
                        const analysisResponse = JSON.parse(responseString) as AnalysisResponse;
                        console.log('Processing analysis response for question index:', targetQuestionIndex);
                        
                        // Handle empty probe opportunity for analysis
                        const analysisProbeOpportunity = !analysisResponse.probeOpportunity || analysisResponse.probeOpportunity.length === 0
                            ? ["No probe opportunity identified"]
                            : Array.isArray(analysisResponse.probeOpportunity) 
                                ? analysisResponse.probeOpportunity 
                                : [analysisResponse.probeOpportunity];
                        
                        // Update the sessionProtocol with the analysis feedback for the stored question index
                        setSessionProtocol(prev => {
                            console.log('Updating sessionProtocol for question index:', targetQuestionIndex);
                            return prev.map((q, index) => {
                                console.log('Processing question index:', index, 'target index:', targetQuestionIndex);
                                return index === targetQuestionIndex 
                                    ? { 
                                        ...q, 
                                        feedback: {
                                            summary: q.feedback 
                                                ? [...q.feedback.summary, analysisResponse.summary || []]
                                                : [analysisResponse.summary || []],
                                            probeOpportunity: q.feedback
                                                ? [...q.feedback.probeOpportunity, analysisProbeOpportunity]
                                                : [analysisProbeOpportunity],
                                            followUp: q.feedback
                                                ? [...q.feedback.followUp, analysisResponse.followUp || ""]
                                                : [analysisResponse.followUp || ""]
                                        } 
                                    } 
                                    : q;
                            });
                        });
                        
                        console.log("Analysis response added to question:", targetQuestionIndex);
                        // Reset the stored index
                        analysisQuestionIndexRef.current = null;
                    } catch (err) {
                        console.error("Error parsing analysis response:", err);
                    }
                    break;

                default:
                    console.log("Unknown task type: ", data.response.metadata?.task);
                    break;
            }

            // Only add to transcript if we have meaningful content
            if (responseString && !responseString.toLowerCase().includes("none")) {
                addTranscriptAIResponseEvent(data.response.metadata?.task, responseString);
            }

        } catch (err) {
            // Catches edge cases like cancellations due to interuptions
            console.log("ERROR: Parsing model response failed.");
            console.log(err)
        }
    };

    const addTranscriptSpeechEvent = (text: string) => {
        // Calculate the actual elapsed time since session start
        const actualElapsedTime = sessionStartTimeRef.current
            ? Math.floor((Date.now() - sessionStartTimeRef.current) / 1000)
            : elapsedTime;

        console.log('Adding SPEECH transcript event at actual time:', actualElapsedTime);
        setTranscript(t => [...t, {
            timestamp: formatTime(actualElapsedTime),
            text: text,
            speaker: "interviewee", // TODO: Change to speaker
        }]);
    }

    const addTranscriptPauseEvent = (duration: number) => {
        // Calculate the actual elapsed time since session start
        const actualElapsedTime = sessionStartTimeRef.current
            ? Math.floor((Date.now() - sessionStartTimeRef.current) / 1000)
            : elapsedTime;

        console.log('Adding PAUSE transcript event at actual time:', actualElapsedTime, 'with duration:', duration);
        setTranscript(t => [...t, {
            timestamp: formatTime(actualElapsedTime),
            pauseDuration: duration,
        }]);
    }

    const addTranscriptAIAskEvent = (task: AIEvent) => {
        // Calculate the actual elapsed time since session start
        const actualElapsedTime = sessionStartTimeRef.current
            ? Math.floor((Date.now() - sessionStartTimeRef.current) / 1000)
            : elapsedTime;

        console.log('Adding AI ASK transcript event at actual time:', actualElapsedTime, 'task:', task);
        setTranscript(t => [...t, {
            timestamp: formatTime(actualElapsedTime),
            aiEvent: task,
            aiEventDirection: "ask",
        }]);
    }

    const addTranscriptAIResponseEvent = (task: AIEvent, responseString: string) => {
        // Calculate the actual elapsed time since session start
        const actualElapsedTime = sessionStartTimeRef.current
            ? Math.floor((Date.now() - sessionStartTimeRef.current) / 1000)
            : elapsedTime;

        console.log('Adding AI RESPONSE transcript event at actual time:', actualElapsedTime, 'task:', task);
        setTranscript(t => [...t, {
            timestamp: formatTime(actualElapsedTime),
            aiEvent: task,
            aiEventDirection: "response",
            aiEventData: responseString,
        }]);
    }

    // Update selectedQuestionRef whenever selectedQuestion changes
    useEffect(() => {
        selectedQuestionRef.current = selectedQuestion;
        console.log('selectedQuestionRef updated to:', selectedQuestion);
    }, [selectedQuestion]);

    const handleGetFeedback = () => {
        // Use the ref value instead of the state value to get the most current selection
        const currentSelectedQuestion = selectedQuestionRef.current;
        // Store the current question index for feedback
        feedbackQuestionIndexRef.current = currentSelectedQuestion;
        console.log('Setting feedbackQuestionIndexRef to:', currentSelectedQuestion);
        
        // Get the current question text
        const currentQuestion = sessionProtocol[currentSelectedQuestion].question;
        console.log("Getting feedback for question:", currentSelectedQuestion, "currentQuestion:", currentQuestion);
        
        // Get existing feedback summary if available, otherwise empty string
        const currentInformation = sessionProtocol[currentSelectedQuestion].feedback 
            ? sessionProtocol[currentSelectedQuestion].feedback.summary.join(", ") 
            : "";
          
        // Use the feedback prompt to get feedback focused on the current question
        getTaskResponse(getAIFeedbackPrompt(protocolString, currentQuestion, currentInformation), "feedback");
        
        console.log("(AI TASK: feedback) sent for question:", currentQuestion);
        addTranscriptAIAskEvent("feedback");
    }

    const handleGetAnalysis = () => {
        // Use the ref value instead of the state value
        const currentSelectedQuestion = selectedQuestionRef.current;
        // Store the current question index for analysis
        analysisQuestionIndexRef.current = currentSelectedQuestion;
        console.log('Setting analysisQuestionIndexRef to:', currentSelectedQuestion);
        
        // Get the current question text
        const currentQuestion = sessionProtocol[currentSelectedQuestion].question;
        
        // Get existing feedback summary if available, otherwise empty string
        const currentInformation = sessionProtocol[currentSelectedQuestion].feedback 
            ? sessionProtocol[currentSelectedQuestion].feedback.summary.join(", ") 
            : "";
        
        console.log("Give Me Analysis clicked - selectedQuestion:", currentSelectedQuestion, "currentQuestion:", currentQuestion);
        
        // Use the analysis prompt to get feedback focused on the current question
        getTaskResponse(getAIAnalysisPrompt(protocolString, currentQuestion, currentInformation), "analysis");
        
        console.log("(AI TASK: analysis) sent for question:", currentQuestion);
        addTranscriptAIAskEvent("analysis");
    }

    // Attach event listeners to the data channel when a new one is created
    useEffect(() => {
        if (dataChannel) {
            // Append new server events to the list
            dataChannel.addEventListener("message", (e) => {
                const data = JSON.parse(e.data);

                if (data.type === "response.done") {
                    console.log('Response received, current selectedQuestion:', selectedQuestion);
                    handleResponseDone(data);
                }

                if (data.type === "input_audio_buffer.committed") {
                    if (configurationMode === "responsive") {
                        // Don't set the feedback question index here since we'll use the ref in handleGetFeedback
                        console.log('Auto-triggering feedback for current question:', selectedQuestionRef.current);
                        handleGetFeedback();
                    }
                }

                if (data.type === "conversation.item.input_audio_transcription.completed") {
                    addTranscriptSpeechEvent(data.transcript);
                }

                if (data.type === "input_audio_buffer.speech_started") {
                    // STOP THE PAUSE TIMER & ADD PAUSE DURATION AS A NEW TRANSCRIPT EVENT
                    console.log('PAUSE START TIME', pauseStartTimeRef.current);
                    if (pauseStartTimeRef.current !== null) {
                        const pauseDuration = Date.now() - pauseStartTimeRef.current;
                        const pauseDurationInSeconds = Math.round(pauseDuration / 1000);
                        console.log('PAUSE DURATION', pauseDuration, 'ms,', pauseDurationInSeconds, 'seconds');
                        // Only add pause event if the pause was significant (e.g., more than 0.5 seconds)
                        if (pauseDuration > 500) {
                            addTranscriptPauseEvent(pauseDuration);
                        }
                        // Reset the pause timer
                        pauseStartTimeRef.current = null;
                    }
                }

                if (data.type === "input_audio_buffer.speech_stopped") {
                    // START THE PAUSE TIMER
                    const currentTime = Date.now();
                    pauseStartTimeRef.current = currentTime;
                    console.log('PAUSE START TIME SET TO', currentTime);
                }
            });

            // Set session active when the data channel is opened
            dataChannel.addEventListener("open", () => {
                setIsSessionActive(true);
                setSessionConfig();
            });
        }
    }, [dataChannel]);

    // Check if user is interviewer (interactive, responsive, or none mode)
    const isInterviewer = configurationMode === "interactive" || 
                         configurationMode === "responsive" || 
                         configurationMode === "none";

    // If not an interviewer mode, treat as interviewee
    const isInterviewee = !isInterviewer;

    return (
        <Card className='h-full'>
            {configurationMode === "none" &&
                <CardHeader>
                    <CardTitle>No AI Mode</CardTitle>
                    <CardDescription>This is a traditional interview mode. No AI assistance will be provided.</CardDescription>
                </CardHeader>
            }
            <CardContent className='h-full flex flex-col gap-2'>
                <ControlsPanel
                    configurationMode={configurationMode}
                    isSessionActive={isSessionActive}
                    responseInProgress={responseInProgress}
                    handleGetAnalysis={handleGetAnalysis}
                    stopSession={configurationMode === "none" ? stopRecording : stopSession}
                    startSession={configurationMode === "none" ? startRecording : startSession}
                    elapsedTime={formatTime(elapsedTime)}
                    onShowInstructions={onShowInstructions}
                    isRecording={isRecording}
                />
                <div className='flex-1 overflow-y-auto'>
                    <ProtocolPanel
                        sessionProtocol={sessionProtocol}
                        selectedQuestion={selectedQuestion}
                        setSelectedQuestion={setSelectedQuestion}
                        configurationMode={configurationMode}
                    />
                </div>
            </CardContent>
        </Card>
    )
}

export default RealtimeAssistancePanel
