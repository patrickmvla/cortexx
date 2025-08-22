import Groq from "groq-sdk";
import { OrchestratorInput, StreamController } from "./orchestrator.types";
import { ragService, RagSearchMatch } from "./rag";
import { webSearchService, JinaSearchResult } from "./web-search";

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

const planningSystemPrompt = `
You are an expert AI planner. Your job is to create a clear, step-by-step plan to answer a user's prompt.
The user has access to two tools:
1.  **internal_search**: Searches a private knowledge base of documents.
2.  **web_search**: Searches the public internet.

Based on the user's prompt, create a plan to provide a comprehensive answer.
Respond ONLY with a valid JSON object in the following format:
{
  "plan": [
    {
      "step": "A short, user-facing description of the step.",
      "tool": "internal_search" | "web_search",
      "query": "The specific, optimized search query for this step."
    }
  ]
}
`;

const synthesisSystemPrompt = `
You are an expert AI assistant. Your job is to synthesize a comprehensive, grounded, and cited answer based on the user's prompt and the provided context from internal and web searches.
- Use the provided context to answer the user's prompt.
- Do not make up information. If the context does not provide an answer, state that.
- Cite your sources where appropriate using [Source X] notation, where X is the number of the source.
`;

interface PlanStep {
  step: string;
  tool: "internal_search" | "web_search";
  query: string;
}

interface Source {
  type: "internal" | "web";
  sourceUrl?: string;
  title?: string;
  content: string;
}

class OrchestrationService {
  private async generatePlan(prompt: string): Promise<PlanStep[]> {
    try {
      const chatCompletion = await groq.chat.completions.create({
        messages: [
          { role: "system", content: planningSystemPrompt },
          { role: "user", content: prompt },
        ],
        model: "llama3-8b-8192",
        response_format: { type: "json_object" },
      });
      const content = chatCompletion.choices[0]?.message?.content || "{}";
      const parsed = JSON.parse(content);
      if (!parsed.plan || parsed.plan.length === 0) {
        throw new Error("Planner returned an empty or invalid plan.");
      }
      return parsed.plan;
    } catch (error) {
      console.error("Error generating plan:", error);
      return [
        {
          step: "Search internal documents and the web for an answer.",
          tool: "internal_search",
          query: prompt,
        },
      ];
    }
  }

  private async executeStep(
    step: PlanStep,
    userId: string,
    deepResearch: boolean,
    stream: StreamController
  ): Promise<Source[]> {
    const toolMessages = {
      internal_search: "Performing internal search...",
      web_search: "Performing web search...",
    };

    await stream.writeln(
      JSON.stringify({ type: "tool-start", data: toolMessages[step.tool] })
    );

    let searchResults: (RagSearchMatch | JinaSearchResult)[];

    let sourceType: "internal" | "web";

    switch (step.tool) {
      case "internal_search":
        searchResults = await ragService.search(
          { text: step.query },
          userId,
          deepResearch
        );
        sourceType = "internal";
        break;
      case "web_search":
        searchResults = await webSearchService.normalSearch(step.query);
        sourceType = "web";
        break;
    }

    await stream.writeln(
      JSON.stringify({
        type: "tool-end",
        data: `Found ${searchResults.length} relevant results.`,
      })
    );

    return searchResults.map((match) => ({
      type: sourceType,
      sourceUrl:
        "url" in match
          ? match.url
          : "metadata" in match
          ? match.metadata.sourceUrl
          : undefined,
      title: "title" in match ? match.title : `Internal Document`,
      content:
        "content" in match
          ? match.content
          : "metadata" in match
          ? match.metadata.text
          : "",
    }));
  }

  private async synthesizeAnswer(
    prompt: string,
    sources: Source[],
    stream: StreamController
  ) {
    if (sources.length === 0) {
      await stream.writeln(
        JSON.stringify({
          type: "response",
          data: "I could not find any relevant information to answer your question.",
        })
      );
      return;
    }

    const context = sources
      .map(
        (source, index) =>
          `[Source ${index + 1}: ${source.title}]\n${source.content}`
      )
      .join("\n\n---\n\n");

    const streamResponse = await groq.chat.completions.create({
      messages: [
        { role: "system", content: synthesisSystemPrompt },
        { role: "user", content: `Prompt: ${prompt}\n\nContext:\n${context}` },
      ],
      model: "llama3-8b-8192",
      stream: true,
    });

    for await (const chunk of streamResponse) {
      const content = chunk.choices[0]?.delta?.content || "";
      if (content) {
        await stream.writeln(
          JSON.stringify({ type: "response", data: content })
        );
      }
    }
  }

  async run({ prompt, deepResearch, stream, userId }: OrchestratorInput) {
    try {
      const plan = await this.generatePlan(prompt);

      const allSources: Source[] = [];

      for (const step of plan) {
        await stream.writeln(JSON.stringify({ type: "plan", data: step.step }));
        const sources = await this.executeStep(
          step,
          userId,
          deepResearch,
          stream
        );
        allSources.push(...sources);

        for (const source of sources) {
          await stream.writeln(
            JSON.stringify({ type: "source", data: source })
          );
        }
      }

      await stream.writeln(
        JSON.stringify({
          type: "synthesis-start",
          data: "Synthesizing the final answer...",
        })
      );
      await this.synthesizeAnswer(prompt, allSources, stream);
    } catch (error) {
      console.error("Error in orchestrator run:", error);
      await stream.writeln(
        JSON.stringify({
          type: "error",
          data: "An unexpected error occurred during processing.",
        })
      );
    } finally {
      stream.close();
    }
  }
}

export const orchestrator = new OrchestrationService();
