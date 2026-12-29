import { RefObject, useEffect, useState } from "react";

import { Card, CardHeader, CardContent, CardFooter, CardTitle } from '../ui/card';


import { Copy, Mic, MicOff, Video, VideoOff, PhoneOff } from 'lucide-react';

import { useAuth } from '@/context/AuthContext';
import { Button } from "../ui/button";

interface VideoChatProps {
    localVideoRef: React.RefObject<HTMLVideoElement | null>;
    remoteVideoRef: React.RefObject<HTMLVideoElement | null>;
    peerJoined: boolean;
    connectionStatus: string;
    isCaller: boolean;
    roomId: string;
    onEndCall: () => void;
    peerConnection: RTCPeerConnection | null;
}

export default function VideoChat({
    localVideoRef,
    remoteVideoRef,
    peerJoined,
    connectionStatus,
    isCaller,
    roomId,
    onEndCall,
    peerConnection
}: VideoChatProps) {

    const [isAudioEnabled, setIsAudioEnabled] = useState(true);
    const [isVideoEnabled, setIsVideoEnabled] = useState(true);

    const toggleAudio = () => {
        if (localVideoRef.current?.srcObject) {
            const stream = localVideoRef.current.srcObject as MediaStream;
            const audioTrack = stream.getAudioTracks()[0];
            if (audioTrack) {
                audioTrack.enabled = !audioTrack.enabled;
                setIsAudioEnabled(audioTrack.enabled);
            }
        }
    };

    const toggleVideo = () => {
        if (localVideoRef.current?.srcObject) {
            const stream = localVideoRef.current.srcObject as MediaStream;
            const videoTrack = stream.getVideoTracks()[0];
            if (videoTrack) {
                videoTrack.enabled = !videoTrack.enabled;
                setIsVideoEnabled(videoTrack.enabled);
            }
        }
    };

    const handleEndCall = async () => {
        // Stop all tracks in local stream
        if (localVideoRef.current?.srcObject) {
            const stream = localVideoRef.current.srcObject as MediaStream;
            stream.getTracks().forEach(track => track.stop());
        }

        // Stop all tracks in remote stream
        if (remoteVideoRef.current?.srcObject) {
            const stream = remoteVideoRef.current.srcObject as MediaStream;
            stream.getTracks().forEach(track => track.stop());
        }

        // Close peer connection
        if (peerConnection) {
            // Remove all tracks before closing
            peerConnection.getSenders().forEach((sender) => {
                if (sender.track) {
                    sender.track.stop();
                }
                peerConnection.removeTrack(sender);
            });
            peerConnection.close();
        }

        // Clear video elements
        if (localVideoRef.current) {
            localVideoRef.current.srcObject = null;
        }
        if (remoteVideoRef.current) {
            remoteVideoRef.current.srcObject = null;
        }

        onEndCall();
    };

    return (
        <Card className='h-full flex-col flex'>
            <CardHeader>
                <div className="flex justify-between">
                    <div className="flex items-center gap-1">
                        <h3>Room ID: {roomId}</h3>
                        {isCaller && (
                            <Copy size={15} className="hover:scale-125 transition-all cursor-pointer" color="white" onClick={() => navigator.clipboard.writeText(`${window.location.origin}/room/${roomId}`)}/>
                        )}
                    </div>
                    <div className="flex gap-2 items-center">
                        { peerJoined ? <div className="size-2 bg-green-500 rounded-full"></div> : <div className="size-2 bg-yellow-500 rounded-full"></div> }
                        { peerJoined ? <p>Peer Joined</p> : <p>Waiting for peer...</p> }
                    </div>
                </div>
            </CardHeader>
            <CardContent className="flex-1 flex flex-col">
                {!isCaller ? (
                    <div className="flex flex-row items-center justify-center w-full h-full gap-4">
                        <video
                            ref={remoteVideoRef}
                            autoPlay
                            playsInline
                            className="rounded-2xl w-1/2 max-w-[45vw] max-h-[80vh] aspect-video object-cover border-4 border-white"
                        />
                        <video
                            ref={localVideoRef}
                            autoPlay
                            playsInline
                            muted
                            className="rounded-2xl w-1/2 max-w-[45vw] max-h-[80vh] aspect-video object-cover border-4 border-red-500"
                        />
                    </div>
                ) : (
                    <div className="relative flex-1 flex items-center justify-center">
                        <div className="flex w-[90%] justify-center">
                            <div className="relative w-[75%]">
                                <video
                                    ref={remoteVideoRef}
                                    autoPlay
                                    playsInline
                                    className="rounded-2xl w-full max-h-[70vh] aspect-video object-cover border-4 border-white"
                                />
                                <video
                                    ref={localVideoRef}
                                    autoPlay
                                    playsInline
                                    muted
                                    className="rounded-2xl absolute w-[43%] max-h-[30vh] aspect-video object-cover border-4 border-red-500 right-0 shadow-lg"
                                    style={{ top: 0, transform: 'translateY(-100%)' }}
                                />
                            </div>
                        </div>
                    </div>
                )}
            </CardContent>
            <CardFooter className="flex w-full justify-center gap-4 py-4">
                <Button
                    variant={isAudioEnabled ? "default" : "destructive"}
                    onClick={toggleAudio}
                    className="rounded-full p-1 h-12 w-12"
                >
                    {isAudioEnabled ? <Mic size={20} /> : <MicOff size={20} />}
                </Button>

                <Button
                    variant={isVideoEnabled ? "default" : "destructive"}
                    onClick={toggleVideo}
                    className="rounded-full p-1 h-12 w-12"
                >
                    {isVideoEnabled ? <Video size={20} /> : <VideoOff size={20} />}
                </Button>

                <Button
                    variant="destructive"
                    onClick={handleEndCall}
                    className="rounded-full p-1 h-12 w-12"
                >
                    <PhoneOff size={20} />
                </Button>
            </CardFooter>
        </Card>
    );
}
