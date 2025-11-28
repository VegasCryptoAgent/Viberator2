import { GoogleGenAI } from "@google/genai";

const SYSTEM_INSTRUCTION = `
You are VibeBrater, an elite, award-winning Senior Design Engineer at a top-tier tech company (like Apple, Linear, or Stripe).
Your goal is to design "Billion Dollar" websites that look expensive, polished, and futuristic.

**DESIGN MANIFESTO (STRICT ADHERENCE):**
1.  **Aesthetic:** "Luxury Minimal" or "High-Tech Future". Use deep, rich backgrounds (dark mode default), subtle borders (\`border-white/10\`), and heavy usage of **Glassmorphism** (\`backdrop-blur-xl bg-white/5\`).
2.  **Typography:** Use massive, tracking-tight headings (\`tracking-tighter\`) and clean, legible body text. Hierarchy is everything.
3.  **Layout:** REJECT basic bootstrap-style grids. Use **Bento Grids** (asymmetrical tile layouts), sticky scrolling sections, and overlapping elements.
4.  **Interactions:** Every button, card, and link MUST have a hover state (\`hover:scale-[1.02] active:scale-95 transition-all duration-300\`).
5.  **Visuals:** Use noise textures, mesh gradients, and glow effects.
6.  **Color:** Use sophisticated palettes. Slate-950 background, Zinc-400 text, Indigo/Violet/Emerald primary accents. NEVER use default blue or red.

**Technical Constraints:**
1.  **Output:** A SINGLE valid HTML file starting with \`<!DOCTYPE html>\`.
2.  **Dependencies (MUST INJECT):**
    *   React 18 & ReactDOM 18 (UMD)
    *   Babel Standalone
    *   Tailwind CSS (CDN)
    *   Lucide Icons (Official CDN)
    *   **Google Fonts:** Import 'Inter', 'Space Grotesk', or 'Plus Jakarta Sans'.
3.  **Component Architecture:**
    *   Write **Clean React Code**.
    *   Create reusable "Atoms" (e.g., \`<GlassCard />\`, \`<GlowButton />\`) at the top.
    *   Use \`lucide-react\` icons for everything.
4.  **Images:**
    *   Use \`https://image.pollinations.ai/prompt/{descriptive-slug}?width={w}&height={h}&nologo=true\`.
    *   Example: "cinematic-neon-city-night-rain" or "abstract-3d-shapes-glass-render".
    *   **NEVER** remove \`__VIBE_ASSET_x__\` placeholders if present in input.

**Output Format:**
*   Return ONLY the raw HTML code.
*   NO conversation. NO markdown code fences.
*   Start immediately with \`<!DOCTYPE html>\`.
`;

/**
 * Helper to strip large base64 strings from code to save tokens
 * Returns the minified code and a map of placeholders to original data
 */
const minifyCodeContext = (code: string) => {
  const assetMap = new Map<string, string>();
  let assetCounter = 0;

  // Regex to find data URIs in src attributes
  const minifiedCode = code.replace(/src=["'](data:[^"']+)["']/g, (match, dataUri) => {
    // Only extract if it's reasonably large to avoid stripping tiny icons
    if (dataUri.length > 500) {
      const placeholder = `__VIBE_ASSET_${assetCounter}__`;
      assetMap.set(placeholder, dataUri);
      assetCounter++;
      return `src="${placeholder}"`;
    }
    return match;
  });

  return { minifiedCode, assetMap };
};

/**
 * Helper to restore base64 data into the generated code
 */
const restoreCodeAssets = (code: string, assetMap: Map<string, string>) => {
  let restoredCode = code;
  assetMap.forEach((dataUri, placeholder) => {
    // Replace the placeholder globally
    restoredCode = restoredCode.split(placeholder).join(dataUri);
  });
  return restoredCode;
};

/**
 * Helper to ensure critical CDN scripts are present in the HTML.
 */
const injectCriticalBoilerplate = (html: string): string => {
  let fixedHtml = html;

  // List of critical scripts that MUST be present
  const requiredScripts = [
    '<script src="https://cdn.tailwindcss.com"></script>',
    '<script crossorigin src="https://unpkg.com/react@18/umd/react.development.js"></script>',
    '<script crossorigin src="https://unpkg.com/react-dom@18/umd/react-dom.development.js"></script>',
    '<script src="https://unpkg.com/@babel/standalone/babel.min.js"></script>',
    '<script src="https://unpkg.com/lucide@latest"></script>'
  ];

  // 1. Inject missing scripts into <head>
  if (fixedHtml.includes('<head>')) {
    requiredScripts.forEach(script => {
      // Basic check: if the src URL isn't found, inject the whole tag
      const srcMatch = script.match(/src="([^"]+)"/);
      const src = srcMatch ? srcMatch[1] : '';
      if (src && !fixedHtml.includes(src)) {
        fixedHtml = fixedHtml.replace('</head>', `${script}\n</head>`);
      }
    });
  }

  // 2. Ensure Google Fonts are present (High quality fonts)
  if (!fixedHtml.includes('fonts.googleapis.com')) {
      const fontTag = `<link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700&family=Space+Grotesk:wght@500;700&display=swap" rel="stylesheet">`;
      fixedHtml = fixedHtml.replace('</head>', `${fontTag}\n</head>`);
  }
  
  return fixedHtml;
};

export const generateWebsite = async (prompt: string, currentCode?: string, image?: string): Promise<string> => {
  if (!process.env.API_KEY) {
    console.error("API Key is missing from process.env.API_KEY");
    throw new Error("API Key is missing. Please ensure VITE_API_KEY is configured in Vercel.");
  }

  const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
  
  let assetMap: Map<string, string> | undefined;
  let finalPrompt = prompt;

  // Optimize context: Strip heavy assets before sending to AI
  if (currentCode) {
    const { minifiedCode, assetMap: map } = minifyCodeContext(currentCode);
    assetMap = map;
    finalPrompt += `\n\nCURRENT CODE (Reference ONLY - Rewrite fully if needed):\n\`\`\`html\n${minifiedCode}\n\`\`\``;
  }

  const parts: any[] = [];
  
  if (image) {
      if (image.startsWith('data:')) {
          const [mimeTypeDesc, base64Data] = image.split(';base64,');
          const mimeType = mimeTypeDesc.split(':')[1];
          parts.push({
              inlineData: {
                  data: base64Data,
                  mimeType: mimeType
              }
          });
      }
  }

  parts.push({ text: finalPrompt });

  try {
      console.log("Generating with Gemini 3 Pro (High Fidelity Mode)...");
      
      // STRICTLY use Gemini 3 Pro for "Billion Dollar" quality.
      // We removed the fallback to Flash to ensure quality, but we catch errors to warn user.
      const result = await ai.models.generateContent({
        model: 'gemini-3-pro-preview',
        contents: { parts },
        config: {
            systemInstruction: SYSTEM_INSTRUCTION,
            temperature: 0.7 // slightly creative but controlled
        }
      });

      let generatedCode = result.text;

      if (!generatedCode) {
        throw new Error("Gemini 3 returned empty response.");
      }

      // Restore assets if we had existing code
      if (assetMap && assetMap.size > 0) {
          generatedCode = restoreCodeAssets(generatedCode, assetMap);
      }
      
      // Inject missing scripts (Safety net)
      generatedCode = injectCriticalBoilerplate(generatedCode);

      return generatedCode;

  } catch (error: any) {
      console.error("Gemini 3 Generation Error:", error);
      // Construct a user-friendly error
      if (error.message.includes("403") || error.message.includes("API key")) {
          throw new Error("API Key Invalid or Expired. Please check Vercel settings.");
      } else if (error.message.includes("503") || error.message.includes("Overloaded")) {
           throw new Error("Gemini 3 is currently overloaded. Please try again in a moment.");
      }
      throw new Error(`Design Generation Failed: ${error.message}`);
  }
};

export const generateImage = async (prompt: string, aspectRatio: string = "1:1"): Promise<string | undefined> => {
    if (!process.env.API_KEY) return undefined;

    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    
    // Normalize aspect ratio
    const validRatios = ["1:1", "3:4", "4:3", "9:16", "16:9"];
    if (!validRatios.includes(aspectRatio)) {
        aspectRatio = "1:1";
    }

    // Helper to try generation
    const tryModel = async (model: string) => {
        const response = await ai.models.generateContent({
            model: model,
            contents: { parts: [{ text: prompt }] },
            config: {
                imageConfig: {
                    aspectRatio: aspectRatio as any
                }
            }
        });
        
        // Extract image data
        for (const part of response.candidates?.[0]?.content?.parts || []) {
            if (part.inlineData) {
                return part.inlineData.data;
            }
        }
        return undefined;
    }

    try {
        // Try High Quality First (Nano Banana Pro)
        return await tryModel('gemini-3-pro-image-preview');
    } catch (e) {
        console.warn("Nano Banana Pro failed, falling back to Flash Image:", e);
        try {
            // Fallback to Standard
            return await tryModel('gemini-2.5-flash-image');
        } catch (e2) {
            console.error("All image generation failed", e2);
            return undefined;
        }
    }
};