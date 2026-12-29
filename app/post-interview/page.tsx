'use client'
import React from 'react'
import { Button } from '@/components/ui/button'
import { useRouter } from 'next/navigation'
import { useTranscriptLog } from '@/context/TranscriptLogContext'
import { useAuth } from '@/context/AuthContext'
import { ArrowLeft } from 'lucide-react'
import ReportSummary from '@/components/PostInterview/RealtimeReport/ReportSummary'
import DownloadPanel from '@/components/PostInterview/RealtimeReport/DownloadPanel'

export default function PostInterviewPage() {
    const router = useRouter();
    const { resetSession, transcript, audioBlobs } = useTranscriptLog();
    const { configurationMode } = useAuth();

    const handleGoBack = async () => {
        try {
            // Trigger download first
            const downloadPanel = document.querySelector('[data-download-all]');
            if (downloadPanel) {
                const downloadButton = downloadPanel.querySelector('button');
                if (downloadButton) {
                    // Wait for the download to be initiated
                    await downloadButton.click();
                }
            }
        } catch (error) {
            console.error('Error during download:', error);
        } finally {
            resetSession();
            router.push('/');
        }
    };

    // Check if user is interviewer (interactive, responsive, or none mode)
    const isInterviewer = configurationMode === "interactive" || 
                         configurationMode === "responsive" || 
                         configurationMode === "none";

    // If not an interviewer mode, treat as interviewee
    const isInterviewee = !isInterviewer;

    const handleDownloadComplete = () => {
        // Optional: Add any logic you want to execute after download completes
        console.log('Download completed');
    };

    return (
        <div className="min-h-screen bg-black text-white">
            <div className="container mx-auto py-8">
                {isInterviewer ? (
                    // Interviewer view - show transcript and download options
                    <div className="flex flex-col gap-8">
                        {/* Header with back button */}
                        <div className="flex justify-between items-center">
                            <h1 className="text-2xl font-bold">Interview Summary</h1>
                            <Button 
                                onClick={handleGoBack}
                                className="px-8 py-6 text-lg"
                            >
                                <ArrowLeft className="mr-2 h-5 w-5" />
                                Go Back to Main Page
                            </Button>
                        </div>

                        {/* Main content */}
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                            {/* Left column - Report Summary */}
                            <div className="bg-gray-900 rounded-lg p-6">
                                <ReportSummary />
                            </div>

                            {/* Right column - Download Panel */}
                            <div className="bg-gray-900 rounded-lg p-6">
                                <DownloadPanel onDownloadComplete={handleDownloadComplete} />
                            </div>
                        </div>
                    </div>
                ) : (
                    // Interviewee view - show only back button
                    <div className="flex justify-center mt-8">
                        <Button 
                            onClick={handleGoBack}
                            className="px-8 py-6 text-lg"
                        >
                            <ArrowLeft className="mr-2 h-5 w-5" />
                            Go Back to Main Page
                        </Button>
                    </div>
                )}
            </div>
        </div>
    )
}