import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useTranscriptLog } from '@/context/TranscriptLogContext';
import { Download, FileAudio, FileText, FileArchive, Loader2 } from 'lucide-react'
import React, { useState, useEffect } from 'react'
import JSZip from 'jszip';

// Define a type for the FFmpeg module
type FFmpeg = {
    load: () => Promise<void>;
    isLoaded: () => boolean;
    write: (name: string, data: Uint8Array) => Promise<void>;
    exec: (command: string[]) => Promise<number>;
    read: (name: string) => Promise<Uint8Array>;
};

declare global {
    interface Window {
        FFmpeg: {
            createFFmpeg: (options: any) => FFmpeg;
            fetchFile: (file: File | Blob) => Promise<Uint8Array>;
        };
    }
}

type Props = {
    onDownloadComplete: () => void;
}

const DownloadPanel = ({ onDownloadComplete }: Props) => {
    const { transcript, elapsedTime, audioBlobs, participantId, sessionMode } = useTranscriptLog();
    const [isProcessing, setIsProcessing] = useState(false);
    const [ffmpegLoaded, setFfmpegLoaded] = useState(false);
    const [ffmpeg, setFfmpeg] = useState<FFmpeg | null>(null);

    // Helper function to format date as MMDD
    const formatDate = () => {
        const date = new Date();
        const month = (date.getMonth() + 1).toString().padStart(2, '0');
        const day = date.getDate().toString().padStart(2, '0');
        return `${month}${day}`;
    };

    // Helper function to get session mode name
    const getSessionModeName = (mode: string) => {
        switch(mode) {
            case "0": return "None";
            case "1": return "Summary";
            case "2": return "Suggestion";
            default: return "None";
        }
    };

    // Get all recording sessions from the transcript
    const recordingSessions = transcript
        .filter(item => item.aiEvent === "recording-stopped")
        .map((item, index) => {
            if (!item.aiEventData) return null;
            
            try {
                const data = JSON.parse(item.aiEventData);
                return {
                    id: index,
                    startTime: data.startTime,
                    stopTime: data.stopTime,
                    duration: data.duration,
                    blobIndex: data.blobIndex
                };
            } catch (err) {
                console.error('Error parsing recording data:', err);
                return null;
            }
        })
        .filter(Boolean);

    // Function to download a specific recording
    const downloadSingleRecording = async (index: number) => {
        if (index >= audioBlobs.length) {
            console.error('Recording not found');
            return;
        }
        
        const blob = audioBlobs[index];
        const dateStr = formatDate();
        const modeName = getSessionModeName(sessionMode);
        
        if (ffmpegLoaded && ffmpeg) {
            try {
                // Convert to MP3 using FFmpeg
                const inputData = await blob.arrayBuffer();
                await ffmpeg.write('input.webm', new Uint8Array(inputData));
                await ffmpeg.exec(['-i', 'input.webm', '-vn', '-ar', '44100', '-ac', '2', '-b:a', '192k', 'output.mp3']);
                const data = await ffmpeg.read('output.mp3');
                
                // Create and download MP3 file
                const mp3Blob = new Blob([data], { type: 'audio/mp3' });
                const url = URL.createObjectURL(mp3Blob);
                const a = document.createElement('a');
                document.body.appendChild(a);
                a.style.display = 'none';
                a.href = url;
                a.download = `P${participantId}_Mode${modeName}_${dateStr}_Recording.mp3`;
                a.click();
                
                // Clean up
                window.URL.revokeObjectURL(url);
                document.body.removeChild(a);
            } catch (err) {
                console.error('Error converting to MP3:', err);
                // Fallback to original format if conversion fails
                const url = URL.createObjectURL(blob);
                const a = document.createElement('a');
                document.body.appendChild(a);
                a.style.display = 'none';
                a.href = url;
                a.download = `P${participantId}_Mode${modeName}_${dateStr}_Recording.webm`;
                a.click();
                window.URL.revokeObjectURL(url);
                document.body.removeChild(a);
            }
        } else {
            // If FFmpeg is not available, download in original format
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            document.body.appendChild(a);
            a.style.display = 'none';
            a.href = url;
            a.download = `P${participantId}_Mode${modeName}_${dateStr}_Recording.webm`;
            a.click();
            window.URL.revokeObjectURL(url);
            document.body.removeChild(a);
        }
    };

    // Load FFmpeg.wasm when the component mounts
    useEffect(() => {
        const loadFFmpeg = async () => {
            try {
                // Check if SharedArrayBuffer is available
                if (typeof SharedArrayBuffer === 'undefined') {
                    console.warn('SharedArrayBuffer is not available. FFmpeg will use a slower fallback mode.');
                }

                // Load FFmpeg script dynamically
                if (!document.getElementById('ffmpeg-script')) {
                    const script = document.createElement('script');
                    script.id = 'ffmpeg-script';
                    script.src = 'https://unpkg.com/@ffmpeg/ffmpeg@0.11.6/dist/ffmpeg.min.js';
                    script.async = true;
                    script.onload = async () => {
                        try {
                            const { createFFmpeg } = window.FFmpeg;
                            const ffmpegInstance = createFFmpeg({ 
                                log: true,
                                corePath: 'https://unpkg.com/@ffmpeg/core@0.11.0/dist/ffmpeg-core.js',
                                mainName: 'main',
                                sharedMemory: typeof SharedArrayBuffer !== 'undefined', // Only enable if available
                                logger: ({ message }: { message: string }) => console.log(message)
                            });
                            await ffmpegInstance.load();
                            setFfmpeg(ffmpegInstance);
                            setFfmpegLoaded(true);
                            console.log('FFmpeg loaded successfully');
                        } catch (err) {
                            console.error('Error initializing FFmpeg:', err);
                            setFfmpegLoaded(false);
                            // Show a user-friendly error message
                            alert('Unable to initialize audio processing. Downloads will be in WAV format.');
                        }
                    };
                    script.onerror = () => {
                        console.error('Failed to load FFmpeg script');
                        setFfmpegLoaded(false);
                        alert('Unable to load audio processing library. Downloads will be in WAV format.');
                    };
                    document.body.appendChild(script);
                }
            } catch (err) {
                console.error('Error loading FFmpeg script:', err);
                setFfmpegLoaded(false);
                alert('Unable to load audio processing library. Downloads will be in WAV format.');
            }
        };
        
        loadFFmpeg();
        
        // Cleanup
        return () => {
            const script = document.getElementById('ffmpeg-script');
            if (script) {
                document.body.removeChild(script);
            }
        };
    }, []);

    const downloadTranscript = () => {
        const transcriptJson = JSON.stringify(transcript, null, 2);
        const blob = new Blob([transcriptJson], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        const dateStr = formatDate();
        const modeName = getSessionModeName(sessionMode);
        a.download = `P${participantId}_Mode${modeName}_Log.json`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
    };

    const downloadRecording = async () => {
        if (!audioBlobs || audioBlobs.length === 0) {
            alert('No recordings available to download');
            return;
        }
        
        setIsProcessing(true);
        
        try {
            // If there's only one recording, just download it directly
            if (audioBlobs.length === 1) {
                await downloadSingleRecording(0);
                return;
            }

            // Create a new zip file
            const zip = new JSZip();
            const dateStr = formatDate();
            const modeName = getSessionModeName(sessionMode);

            // Add each recording to the zip
            for (let i = 0; i < audioBlobs.length; i++) {
                const blob = audioBlobs[i];
                if (ffmpegLoaded && ffmpeg) {
                    try {
                        const inputData = await blob.arrayBuffer();
                        await ffmpeg.write('input.webm', new Uint8Array(inputData));
                        await ffmpeg.exec(['-i', 'input.webm', '-vn', '-ar', '44100', '-ac', '2', '-b:a', '192k', 'output.mp3']);
                        const data = await ffmpeg.read('output.mp3');
                        zip.file(`P${participantId}_Mode${modeName}_${dateStr}_Recording_${i + 1}.mp3`, data);
                    } catch (err) {
                        console.error('Error converting to MP3:', err);
                        zip.file(`P${participantId}_Mode${modeName}_${dateStr}_Recording_${i + 1}.webm`, blob);
                    }
                } else {
                    zip.file(`P${participantId}_Mode${modeName}_${dateStr}_Recording_${i + 1}.webm`, blob);
                }
            }

            // Generate and download zip
            const content = await zip.generateAsync({ type: 'blob' });
            const url = URL.createObjectURL(content);
            const a = document.createElement('a');
            a.href = url;
            a.download = `P${participantId}_Mode${modeName}_${dateStr}.zip`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        } catch (err) {
            console.error('Error creating download package:', err);
            alert('Error creating download package. Please try downloading files individually.');
        } finally {
            setIsProcessing(false);
        }
    };

    const downloadAll = async (): Promise<void> => {
        setIsProcessing(true);
        try {
            const zip = new JSZip();
            const dateStr = formatDate();
            const modeName = getSessionModeName(sessionMode);

            // Add transcript
            const transcriptJson = JSON.stringify(transcript, null, 2);
            zip.file(`P${participantId}_Mode${modeName}_Log.json`, transcriptJson);

            // Add recordings
            for (let i = 0; i < audioBlobs.length; i++) {
                const blob = audioBlobs[i];
                if (ffmpegLoaded && ffmpeg) {
                    try {
                        // Convert to MP3 using FFmpeg
                        const inputData = await blob.arrayBuffer();
                        await ffmpeg.write('input.webm', new Uint8Array(inputData));
                        await ffmpeg.exec(['-i', 'input.webm', '-vn', '-ar', '44100', '-ac', '2', '-b:a', '192k', 'output.mp3']);
                        const data = await ffmpeg.read('output.mp3');
                        zip.file(`P${participantId}_Mode${modeName}_${dateStr}_Recording_${i + 1}.mp3`, data);
                    } catch (err) {
                        console.error('Error converting to MP3:', err);
                        // Fallback to original format
                        zip.file(`P${participantId}_Mode${modeName}_${dateStr}_Recording_${i + 1}.webm`, blob);
                    }
                } else {
                    // If FFmpeg is not available, use original format
                    zip.file(`P${participantId}_Mode${modeName}_${dateStr}_Recording_${i + 1}.webm`, blob);
                }
            }

            // Generate and download zip
            const content = await zip.generateAsync({ type: "blob" });
            const url = URL.createObjectURL(content);
            const a = document.createElement('a');
            document.body.appendChild(a);
            a.style.display = 'none';
            a.href = url;
            a.download = `P${participantId}_Mode${modeName}_${dateStr}_AllMaterials.zip`;
            
            // Create a promise that resolves when the download is initiated
            return new Promise((resolve) => {
                a.onclick = () => {
                    // Wait for the next tick to ensure the download dialog has appeared
                    setTimeout(() => {
                        // Clean up
                        window.URL.revokeObjectURL(url);
                        document.body.removeChild(a);
                        setIsProcessing(false);
                        resolve();
                    }, 100);
                };
                a.click();
            });
        } catch (error) {
            console.error('Error creating zip file:', error);
            setIsProcessing(false);
            throw error;
        }
    };

    return (
        <Card className="w-full">
            <CardHeader>
                <CardTitle>Download Files</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
                <Button onClick={downloadTranscript} variant="outline" className="flex gap-2 justify-start">
                    <FileText className="h-4 w-4" />
                    Download Transcript
                </Button>
                
                <Button onClick={downloadRecording} variant="outline" className="flex gap-2 justify-start">
                    <FileAudio className="h-4 w-4" />
                    Download Recording
                </Button>
                
                <Button 
                    onClick={downloadAll}
                    disabled={isProcessing}
                    className="w-full"
                    data-download-all
                >
                    {isProcessing ? (
                        <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Processing...
                        </>
                    ) : (
                        <>
                            <FileArchive className="mr-2 h-4 w-4" />
                            Download All Materials
                        </>
                    )}
                </Button>
            </CardContent>
        </Card>
    );
}

export default DownloadPanel 