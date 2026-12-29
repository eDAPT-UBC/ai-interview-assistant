type ProtocolQuestion = {
    id: number;
    question: string;
    feedback?: {
        summary: string[][];  // Array of summary outputs
        probeOpportunity: string[][];  // Array of probe opportunity outputs
        followUp: string[];  // Array of follow-up outputs
    }
}

type Protocol = ProtocolQuestion[];

export { Protocol, ProtocolQuestion };