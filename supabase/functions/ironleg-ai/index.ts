const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const MODEL_CHAIN = [
  'gemini-4-hydrogen',
  'gemini-3.8-flash',
  'gemini-3.5-flash-lite',
];

async function callGemini(apiKey: string, model: string, body: Record<string, unknown>) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
  return fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

function extractJsonText(rawText: string) {
  const cleaned = rawText
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
  return JSON.parse(cleaned);
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }

  try {
    const apiKey = Deno.env.get('GEMINI_API_KEY');
    if (!apiKey) {
      return new Response(
        JSON.stringify({ error: 'GEMINI_API_KEY is not configured in Supabase secrets.' }),
        { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
      );
    }

    const payload = await req.json();
    const action = payload?.action;

    let geminiBody: Record<string, unknown>;

    if (action === 'coach') {
      const exerciseCount = Math.max(1, Math.min(12, Number(payload.exerciseCount) || 5));
      const prompt = `You are an expert strength-training coach for the IronLeg gym app.
Analyze the user's muscle recovery readiness and recent workout history below, then recommend today's workout with EXACTLY ${exerciseCount} top exercises targeting the freshest/most rested muscle groups.
Use progressive overload based on their last logged weights and reps. Prefer matching exercise names from their known exercise list when appropriate.

Recovery readiness (last 14 days):
${JSON.stringify(payload.recoverySummary || [])}

Recent workout history (last 14 days):
${JSON.stringify(payload.recentLogs || [])}

Known exercises (custom + library):
${JSON.stringify(payload.knownExercises || [])}

Return ONLY valid JSON with this exact schema:
{
  "focusTitle": "Short title e.g. Upper Push & Arms",
  "rationale": "One concise sentence explaining why these muscles are ready today.",
  "exercises": [
    {
      "name": "Exercise Name",
      "muscleGroup": "Chest|Back|Shoulders|Traps|Biceps|Triceps|Forearms|Quads|Hamstrings|Glutes|Calves|Core|Cardio",
      "equipment": "Barbell|Dumbbell|Machine|Cable|Bodyweight",
      "trackingType": "weight_reps|reps_only|duration_distance",
      "sets": 3,
      "reps": 10,
      "weight": 40,
      "formCues": [
        "Setup: brief body/grip setup cue.",
        "Execution: brief movement path & tempo cue.",
        "Control: brief breathing or lockout cue."
      ]
    }
  ]
}`;

      geminiBody = {
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.4,
          maxOutputTokens: 8192,
          responseMimeType: 'application/json',
        },
      };
    } else if (action === 'scan') {
      const imageBase64 = payload?.imageBase64;
      const mimeType = payload?.mimeType || 'image/jpeg';
      const userDescription = String(payload?.userDescription || '').trim();
      if (!imageBase64 && !userDescription) {
        return new Response(
          JSON.stringify({ error: 'Provide a photo or describe the exercise for scan action.' }),
          { status: 400, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
        );
      }

      const contextInstruction = imageBase64 && userDescription
        ? `Identify the exact gym exercise shown in this photo, taking into account the user's description of how they plan to use the equipment: "${userDescription}". For example, if the photo shows an incline bench and the user says they will lie on their belly and pull dumbbells for their back, advise "Chest-Supported Dumbbell Row".`
        : userDescription
          ? `Based on the user's description of the equipment and movement they plan to do: "${userDescription}", advise the exact gym exercise name, target muscle group, and equipment.`
          : `Identify the gym exercise or gym machine shown in this photo.`;

      const prompt = `${contextInstruction}
Match it to an existing exercise name from the user's library below if it represents the same movement (to avoid creating duplicate exercise names).

Existing exercise names:
${JSON.stringify(payload.knownExerciseNames || [])}

Return ONLY valid JSON with this exact schema:
{
  "exerciseName": "Best exercise name",
  "matchedExistingName": "Exact matching name from existing list or null",
  "muscleGroup": "Chest|Back|Shoulders|Biceps|Triceps|Quads|Hamstrings|Calves|Core|Cardio",
  "equipment": "Barbell|Dumbbell|Machine|Cable|Bodyweight",
  "trackingType": "weight_reps|reps_only|duration_distance",
  "alternatives": ["Alternative Name 1", "Alternative Name 2"],
  "confidenceNote": "Brief 1-line note explaining why this exercise fits the machine/setup"
}`;

      const parts: Array<Record<string, unknown>> = [{ text: prompt }];
      if (imageBase64) {
        parts.push({ inlineData: { mimeType, data: imageBase64 } });
      }

      geminiBody = {
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature: 0.25,
          responseMimeType: 'application/json',
        },
      };
    } else {
      return new Response(
        JSON.stringify({ error: 'Invalid action. Expected "coach" or "scan".' }),
        { status: 400, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
      );
    }

    let modelUsed = MODEL_CHAIN[0];
    let res: Response | null = null;

    for (let i = 0; i < MODEL_CHAIN.length; i++) {
      modelUsed = MODEL_CHAIN[i];
      const modelBody =
        modelUsed === 'gemini-4-hydrogen' && geminiBody?.generationConfig
          ? {
              ...geminiBody,
              generationConfig: {
                ...(geminiBody.generationConfig as Record<string, unknown>),
                thinkingConfig: { thinkingLevel: 'low' },
              },
            }
          : geminiBody;
      res = await callGemini(apiKey, modelUsed, modelBody);
      if (res.ok) break;
      if (i < MODEL_CHAIN.length - 1 && (res.status === 429 || res.status === 503)) {
        await new Promise((r) => setTimeout(r, 500));
      }
    }

    if (!res || !res.ok) {
      const errText = res ? await res.text() : 'No response';
      return new Response(
        JSON.stringify({ error: `Gemini error (${res?.status || 500}): ${errText}` }),
        { status: res?.status || 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
      );
    }

    const data = await res.json();
    const parts = Array.isArray(data?.candidates?.[0]?.content?.parts)
      ? data.candidates[0].content.parts
      : [];
    const answerPart =
      parts.find((p: { thought?: boolean; text?: string }) => !p?.thought && typeof p?.text === 'string' && p.text.trim()) ||
      parts[parts.length - 1];
    const rawText = answerPart?.text || '';
    const parsed = extractJsonText(rawText);

    return new Response(
      JSON.stringify({ ...parsed, modelUsed }),
      { status: 200, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : String(err) }),
      { status: 500, headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' } }
    );
  }
});
