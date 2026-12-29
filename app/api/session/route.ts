"use server"

export async function GET(req: Request) {
    const r = await fetch("https://api.openai.com/v1/realtime/sessions", {
        method: "POST",
        headers: {
            "Authorization": `Bearer ${process.env.OPENAI_API_KEY}`,
            "Content-Type": "application/json",
            "Access-Control-Allow-Origin": "*", // Allow all origins
        },
        body: JSON.stringify({
            // ARCHIVAL: study-time model and beta Realtime API, kept as used in the study.
            // Must match the model in RealtimeAssistancePanel.tsx.
            model: "gpt-4o-realtime-preview-2024-12-17",
            voice: "verse",
            input_audio_transcription: {
                model: "whisper-1"
            },
        }),
    });

    const data = await r.json();

    // Send back the JSON we received from the OpenAI REST API
    return Response.json(data);
}