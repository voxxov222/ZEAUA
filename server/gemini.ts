import { GoogleGenAI, Type } from '@google/genai';

export interface DiscoveredOpportunityCandidate {
  title: string;
  category: string;
  summary: string;
  initialCapital: number;
  timeToFirstRevenueDays: number;
  marketDemand: number;
  competitiveSaturation: number;
  expectedRevenue: number;
  operatingExpenses: number;
  scalability: number;
  automationPotential: number;
  legalRisk: number;
  assignedArchonId: string;
  sources: Array<{ title: string; uri: string }>;
}

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured in environment secrets. Add a valid key in Settings > Secrets to run live Gemini Web Sentinel scans.',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export async function runLiveWebSentinelScan(
  focusDomain?: string,
): Promise<DiscoveredOpportunityCandidate[]> {
  const ai = getAiClient();
  const focus = focusDomain?.trim()
    ? focusDomain.trim()
    : 'low-capital B2B micro-SaaS, developer APIs, automated compliance tools, and recurring affiliate infrastructure';

  // Step 1: Search live web using Google Search Grounding
  const searchResponse = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Research 3 specific, legitimate, low-capital online income and digital product opportunities currently gaining traction in 2026 around: ${focus}. Provide concrete market signals, startup cost estimates, and monetization paths.`,
    config: {
      tools: [{ googleSearch: {} }],
      systemInstruction:
        'You are the Web Sentinel reconnaissance module for ZEAUA. Report only concrete, grounded commercial opportunities with realistic financial metrics.',
    },
  });

  const groundingChunks =
    searchResponse.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const extractedSources: Array<{ title: string; uri: string }> = [];
  for (const chunk of groundingChunks) {
    if (chunk.web?.uri) {
      extractedSources.push({
        title: chunk.web.title || chunk.web.uri,
        uri: chunk.web.uri,
      });
    }
  }

  const researchBrief = searchResponse.text || '';
  if (!researchBrief) {
    throw new Error('Gemini Web Sentinel returned an empty research response.');
  }

  // Step 2: Structure into strict 10-factor JSON schema
  const structuredResponse = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Convert this verified Web Sentinel research brief into exactly 3 structured opportunity records for ZEAUA's 10-Factor Opportunity Engine:\n\n${researchBrief}`,
    config: {
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            category: { type: Type.STRING },
            summary: { type: Type.STRING },
            initialCapital: { type: Type.NUMBER },
            timeToFirstRevenueDays: { type: Type.INTEGER },
            marketDemand: { type: Type.NUMBER },
            competitiveSaturation: { type: Type.NUMBER },
            expectedRevenue: { type: Type.NUMBER },
            operatingExpenses: { type: Type.NUMBER },
            scalability: { type: Type.NUMBER },
            automationPotential: { type: Type.NUMBER },
            legalRisk: { type: Type.NUMBER },
            assignedArchonId: {
              type: Type.STRING,
              description: 'Must be one of archon-A, archon-B, or archon-C',
            },
          },
          required: [
            'title',
            'category',
            'summary',
            'initialCapital',
            'timeToFirstRevenueDays',
            'marketDemand',
            'competitiveSaturation',
            'expectedRevenue',
            'operatingExpenses',
            'scalability',
            'automationPotential',
            'legalRisk',
            'assignedArchonId',
          ],
        },
      },
    },
  });

  const rawJson = (structuredResponse.text ?? '[]').trim();
  const parsed = JSON.parse(rawJson) as Array<Omit<DiscoveredOpportunityCandidate, 'sources'>>;

  return parsed.slice(0, 3).map((item) => ({
    ...item,
    assignedArchonId: ['archon-A', 'archon-B', 'archon-C'].includes(item.assignedArchonId)
      ? item.assignedArchonId
      : 'archon-A',
    sources: extractedSources.slice(0, 4),
  }));
}
