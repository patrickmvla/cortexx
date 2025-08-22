import { Pinecone, Index } from "@pinecone-database/pinecone";
import { VoyageAIClient, VoyageAI } from "voyageai";
import { v4 as uuidv4 } from "uuid";
import { createSparseVector } from "@/lib/sparse-vector";

export interface MultimodalQuery {
  text: string;
  imageBase64?: string;
}

export interface EnrichedChunk {
  text: string;
  metadata: {
    summary: string;
    keywords: string[];
    sourceUrl: string;
    chunkNumber: number;
  };
}

export interface RagSearchMatch {
  id?: string;
  score?: number;
  metadata: {
    text: string;
    sourceUrl?: string;
    summary?: string;
    keywords?: string[];
    chunkNumber?: number;
    userId?: string;
  };
}

type PineconeRecordMetadata = {
  text: string;
  summary: string;
  keywords: string[];
  sourceUrl: string;
  chunkNumber: number;
  userId: string;
};

interface MultimodalEmbedPayload {
  inputs: Array<{
    content: Array<
      | { type: "text"; text: string }
      | { type: "image_base64"; imageBase64: string }
    >;
  }>;
  model: "voyage-multimodal-3";
  inputType: "query" | "document";
}

class RagService {
  private voyage: VoyageAIClient;
  private pinecone: Pinecone;

  private index: Index<PineconeRecordMetadata>;
  private voyageTextModel: string;

  constructor() {
    if (
      !process.env.VOYAGE_API_KEY ||
      !process.env.PINECONE_API_KEY ||
      !process.env.PINECONE_INDEX_NAME
    ) {
      throw new Error("Missing required environment variables for RAG service");
    }

    this.voyage = new VoyageAIClient({
      apiKey: process.env.VOYAGE_API_KEY,
    });

    this.pinecone = new Pinecone({
      apiKey: process.env.PINECONE_API_KEY,
    });

    this.index = this.pinecone.index<PineconeRecordMetadata>(
      process.env.PINECONE_INDEX_NAME
    );

    this.voyageTextModel = process.env.VOYAGE_TEXT_MODEL || "voyage-2";
  }

  private async getQueryEmbedding({
    text,
    imageBase64,
  }: MultimodalQuery): Promise<number[]> {
    let result;

    if (imageBase64) {
      const multimodalPayload: MultimodalEmbedPayload = {
        inputs: [
          {
            content: [
              { type: "text", text },
              { type: "image_base64", imageBase64: imageBase64 },
            ],
          },
        ],
        model: "voyage-multimodal-3",
        inputType: "query",
      };

      result = (await this.voyage.embed(
        multimodalPayload as any
      )) as VoyageAI.EmbedResponse;
    } else {
      result = await this.voyage.embed({
        input: [text],
        model: this.voyageTextModel,
        inputType: "query",
      });
    }

    const embedding = result?.data?.[0]?.embedding;
    if (!embedding) {
      throw new Error("Failed to get embedding from Voyage AI");
    }

    if (result?.usage?.totalTokens) {
      console.log(
        `Voyage AI embedding usage: ${result.usage.totalTokens} tokens.`
      );
    }

    return embedding;
  }

  private async getDocumentEmbeddings(chunks: string[]): Promise<number[][]> {
    const result = await this.voyage.embed({
      input: chunks,
      model: this.voyageTextModel,
      inputType: "document",
    });

    if (result?.usage?.totalTokens) {
      console.log(
        `Voyage AI document embedding usage: ${result.usage.totalTokens} tokens for ${chunks.length} chunks.`
      );
    }

    const embeddings =
      result?.data
        ?.map((item) => item.embedding)
        .filter((e): e is number[] => e !== undefined) ?? [];

    if (embeddings.length !== chunks.length) {
      throw new Error(
        "Mismatch between number of chunks and embeddings returned"
      );
    }
    return embeddings;
  }

  private async rerank(
    query: string,
    documents: RagSearchMatch[]
  ): Promise<RagSearchMatch[]> {
    if (documents.length === 0) {
      return [];
    }

    const docsToRerank = documents.map((doc) => doc.metadata.text);

    const rerankResult = await this.voyage.rerank({
      query: query,
      documents: docsToRerank,
      model: "rerank-lite-1",
      topK: 3,
    });

    if (!rerankResult.data) {
      return documents;
    }

    const rerankedDocs: RagSearchMatch[] = rerankResult.data
      .filter((result) => result.index !== undefined)
      .map((result) => {
        const originalDoc = documents[result.index!];
        originalDoc.score = result.relevanceScore;
        return originalDoc;
      });

    return rerankedDocs;
  }

  public async search(
    query: MultimodalQuery,
    userId: string,
    deepResearch: boolean = false
  ): Promise<RagSearchMatch[]> {
    const queryEmbedding = await this.getQueryEmbedding(query);
    const sparseVector = createSparseVector(query.text);

    const queryResponse = await this.index.query({
      vector: queryEmbedding,
      sparseVector: sparseVector,
      topK: deepResearch ? 10 : 5,
      includeMetadata: true,
      filter: {
        userId: { $eq: userId },
      },
    });

    const matches = queryResponse.matches ?? [];
    if (deepResearch)
      return this.rerank(query.text, matches as RagSearchMatch[]); // Cast is still useful here as reranker expects it
    return matches as RagSearchMatch[];
  }

  public async embedAndStore(enrichedChunks: EnrichedChunk[], userId: string) {
    const chunksText = enrichedChunks.map((chunk) => chunk.text);
    const embeddings = await this.getDocumentEmbeddings(chunksText);

    const vectors = enrichedChunks.map((chunk, index) => {
      const sparseVector = createSparseVector(chunk.text);
      return {
        id: uuidv4(),
        values: embeddings[index],
        sparseValues: sparseVector,
        metadata: {
          ...chunk.metadata,
          text: chunk.text,
          userId: userId,
        },
      };
    });

    const batchPromises = [];
    for (let i = 0; i < vectors.length; i += 100) {
      const batch = vectors.slice(i, i + 100);
      batchPromises.push(this.index.upsert(batch));
    }

    try {
      await Promise.all(batchPromises);
      console.log(
        `Successfully upserted ${vectors.length} vectors in ${batchPromises.length} batches.`
      );
    } catch (error) {
      console.error("Failed to upsert one or more batches to Pinecone:", error);
      throw new Error("Failed to store all document chunks.");
    }
  }
}

export const ragService = new RagService();
