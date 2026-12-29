type FeedbackResponse = {
    summary: string[];
    probeOpportunity: string[];
    followUp: string;
}

type AnalysisResponse = {
    summary: string[];
    probeOpportunity: string[];
    followUp: string;
}

type TaskResponse = FeedbackResponse | AnalysisResponse;

type TaskType = "feedback" | "analysis";

type ModelResponse = {
    id: string;
    type: TaskType;
    response: TaskResponse;
}

export { TaskResponse, FeedbackResponse, AnalysisResponse, TaskType, ModelResponse };