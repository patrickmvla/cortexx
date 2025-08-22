import { StreamController } from "./orchestrator.types";

export interface JinaSearchResult {
  title: string;
  url: string;
  content: string;
  description?: string;
}

export interface JinaSearchResponse {
  data: JinaSearchResult[];
}

class WebSearchService {
  private apiKey: string;
  private searchUrl = "https://s.jina.ai/";
  private deepSearchUrl = "https://deepsearch.jina.ai/v1/chat/completions";

  constructor() {
    if (!process.env.JINA_API_KEY) {
      throw new Error("Missing JINA_API_KEY environment variable");
    }
    this.apiKey = process.env.JINA_API_KEY;
  }

  public async normalSearch(query: string): Promise<JinaSearchResult[]> {
    try {
      const response = await fetch(this.searchUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ q: query }),
      });

      if (!response.ok) {
        const errorBody = await response.text();
        throw new Error(
          `Jina Normal Search API request failed with status ${response.status}: ${errorBody}`
        );
      }

      const data = (await response.json()) as JinaSearchResponse;
      return data.data;
    } catch (error) {
      console.error("Error in normalSearch service:", error);
      throw new Error("Failed to perform normal web search.");
    }
  }

  public async deepSearch(
    query: string,
    stream: StreamController
  ): Promise<void> {
    const payload = {
      model: "jina-deepsearch-v1",
      messages: [{ role: "user", content: query }],
      stream: true,
    };

    try {
      const response = await fetch(this.deepSearchUrl, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.apiKey}`,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        const errorBody = await response.text();
        throw new Error(
          `Jina DeepSearch API request failed with status ${response.status}: ${errorBody}`
        );
      }

      if (response.body) {
        await stream.pipe(response.body);
      }
    } catch (error) {
      console.error("Error performing deep search:", error);
      // This is excellent: send a structured error message down the stream.
      await stream.writeln(
        JSON.stringify({ type: "error", data: "Deep search failed." })
      );
    }
  }
}

export const webSearchService = new WebSearchService();
