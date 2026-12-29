import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { Protocol } from '@/types/Protocol';
import React, { useState, useEffect } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'

type Props = {
    sessionProtocol: Protocol;
    selectedQuestion: number;
    setSelectedQuestion: (question: number) => void;
    configurationMode: string|null;
}

const ProtocolPanel = ({ sessionProtocol, selectedQuestion, setSelectedQuestion, configurationMode }: Props) => {
    const [expandedQuestions, setExpandedQuestions] = useState<Set<number>>(new Set());

    // Automatically expand questions with content
    useEffect(() => {
        const newExpandedQuestions = new Set<number>();
        sessionProtocol.forEach((question, index) => {
            if (question.feedback) {
                newExpandedQuestions.add(index);
            }
        });
        setExpandedQuestions(newExpandedQuestions);
    }, [sessionProtocol]);

    const toggleQuestion = (index: number) => {
        setExpandedQuestions(prev => {
            const newSet = new Set(prev);
            if (newSet.has(index)) {
                newSet.delete(index);
            } else {
                newSet.add(index);
            }
            return newSet;
        });
    };

    const isQuestionExpanded = (index: number) => {
        return expandedQuestions.has(index);
    };

    // Helper function to format bullet points horizontally for a single output
    const formatSingleOutput = (items: string[]) => {
        if (!items || items.length === 0) return null;
        
        return (
            <div className="text-sm text-white/90">
                {items.map((item, index) => (
                    <span key={index}>
                        {index > 0 && '; '}
                        {`- ${item}`}
                    </span>
                ))}
            </div>
        );
    };

    // Helper function to format multiple outputs
    const formatBulletPoints = (items: string[][], limitToLastThree: boolean = true) => {
        if (!items || items.length === 0) return null;
        
        // Take only the last 3 outputs if specified, otherwise show all
        const displayOutputs = limitToLastThree ? items.slice(-3) : items;
        
        return (
            <div className="flex flex-col gap-2">
                {displayOutputs.map((output, outputIndex) => (
                    <div 
                        key={outputIndex}
                        className={`${outputIndex === displayOutputs.length - 1 ? 'font-bold text-base' : ''}`}
                    >
                        {formatSingleOutput(output)}
                    </div>
                ))}
            </div>
        );
    };

    // Helper function to format follow-up suggestions
    const formatFollowUpSuggestions = (followUps: string[]) => {
        if (!followUps || followUps.length === 0) return null;
        
        // Take only the last 3 outputs if there are more
        const displayFollowUps = followUps.slice(-3);
        
        return (
            <div className="flex flex-col gap-2">
                {displayFollowUps.map((followUp, index) => (
                    <div 
                        key={index}
                        className={`text-sm text-white/90 ${index === displayFollowUps.length - 1 ? 'font-bold text-base' : ''}`}
                    >
                        {`- ${followUp}`}
                    </div>
                ))}
            </div>
        );
    };

    return (
        <Card className='h-full flex flex-col'>
            <CardHeader>
                <CardTitle className='text-2xl'>Interview Questions</CardTitle>
            </CardHeader>
            <div className="flex-1 flex flex-col gap-2 box-border overflow-y-scroll px-4 pb-4 pt-6">
                {sessionProtocol.map((question, q_index) => (
                    <div key={q_index} className="flex gap-2">
                        {/* Question block */}
                        <div className="relative flex-1">
                            {/* Current Question indicator */}
                            {q_index === selectedQuestion && (
                                <div className="absolute -top-3 left-2 bg-green-500 text-white text-xs px-2 py-1 rounded">
                                    Current Question
                                </div>
                            )}
                            
                            <Card
                                className={`p-3 flex flex-col justify-start gap-2 hover:cursor-pointer transition-all duration-200 ${
                                    q_index === selectedQuestion 
                                        ? "border-[3px] border-green-500 bg-green-500/30 shadow-lg shadow-green-500/20" 
                                        : configurationMode === "none"
                                        ? "border-none bg-transparent shadow-none"
                                        : "border border-gray-700"
                                }`}
                                onClick={() => {
                                    setSelectedQuestion(q_index);
                                    // Use setTimeout to log after state update
                                    setTimeout(() => {
                                        console.log("Question clicked - q_index:", q_index, "new selectedQuestion:", q_index);
                                    }, 0);
                                }}
                            >
                                <div className="flex justify-between items-center">
                                    <div className="ml-1 flex-1">
                                        <p className={`${
                                            q_index === selectedQuestion 
                                                ? "text-green-400 font-medium" 
                                                : "text-white/90"
                                        }`}>
                                            {question.question}
                                        </p>
                                    </div>
                                    {question.feedback && (
                                        <button 
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                toggleQuestion(q_index);
                                            }}
                                            className="text-white/60 hover:text-white/90 transition-colors"
                                        >
                                            {isQuestionExpanded(q_index) ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                                        </button>
                                    )}
                                </div>

                                {/* Display feedback if available and expanded */}
                                {question.feedback && isQuestionExpanded(q_index) && (
                                    <div className="flex flex-col gap-2 mt-2">
                                        {configurationMode === 'interactive' && (
                                            <div className="flex flex-col gap-2">
                                                {question.feedback.summary && question.feedback.summary.length > 0 && (
                                                    <div className="flex flex-col gap-1">
                                                        <div className="text-sm font-medium text-blue-400">Summary</div>
                                                        {formatBulletPoints(question.feedback.summary, false)}
                                                    </div>
                                                )}
                                                {question.feedback.probeOpportunity && (
                                                    <div className="mt-2">
                                                        <div className="text-sm font-semibold text-purple-400">Probe Opportunities:</div>
                                                        {Array.isArray(question.feedback.probeOpportunity) ? (
                                                            formatBulletPoints(question.feedback.probeOpportunity, true)
                                                        ) : (
                                                            <div className="text-sm text-white/90">{question.feedback.probeOpportunity}</div>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                        {configurationMode === 'responsive' && (
                                            <div className="flex flex-col gap-2">
                                                {question.feedback.followUp && (
                                                    <div className="flex flex-col gap-1">
                                                        <div className="text-sm font-medium text-orange-400">Follow-up Suggestion</div>
                                                        {formatFollowUpSuggestions(question.feedback.followUp)}
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </Card>
                        </div>
                    </div>
                ))}
            </div>
        </Card>
    )
}

export default ProtocolPanel