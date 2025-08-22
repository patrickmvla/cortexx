"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem } from "@/components/ui/form";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { client } from "@/lib/hono";
import { zodResolver } from "@hookform/resolvers/zod";
import { BookOpen, Paperclip, Send, Sparkles } from "lucide-react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useState } from "react";
import { InteractiveResponse } from "@/components/interactive-response";
import { cn } from "@/lib/utils";
import { DeepDiveContext } from "@/components/deep-dive-context";
import { useAuthStore } from "@/hooks/use-auth-store";

interface Source {
  type: "internal" | "web";
  sourceUrl?: string;
  title?: string;
  content: string;
}

type SourceMessage = {
  type: "source";
  data: Source;
};

type StringMessage = {
  type: "plan" | "response" | "tool-start" | "tool-end" | "context";
  data: string;
};

type FormData = z.infer<typeof formSchema>;

type StreamMessage = SourceMessage | StringMessage;

const formSchema = z.object({
  prompt: z.string().min(1, "Prompt cannot be empty"),
});

export default function DashboardPage() {
  const [plan, setPlan] = useState<string[]>([]);
  const [response, setResponse] = useState("");
  const [sources, setSources] = useState<Source[]>([]);
  const [finalContext, setFinalContext] = useState("");
  const [validationResponse, setValidationResponse] = useState("");
  const [highlightedSourceIndex, setHighlightedSourceIndex] = useState<
    number | null
  >(null);
  const [isContextModalOpen, setIsContextModalOpen] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [isValidating, setIsValidating] = useState(false);
  const [deepResearch, setDeepResearch] = useState(false);
  const { token } = useAuthStore();

  const form = useForm<FormData>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      prompt: "",
    },
  });

  const { watch } = form;
  const currentPrompt = watch("prompt");

  async function handleValidate() {
    setIsValidating(true);
    setValidationResponse("");

    const res = await client.validate.$post(
      {
        json: {
          prompt: currentPrompt,
          context: finalContext,
        },
      },
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    if (!res.body) return;
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let done = false;

    while (!done) {
      const { value, done: readerDone } = await reader.read();
      done = readerDone;
      const chunk = decoder.decode(value, { stream: true });
      setValidationResponse((prev) => prev + chunk);
    }
    setIsValidating(false);
  }

  async function onSubmit(values: FormData) {
    setIsStreaming(true);
    setResponse("");
    setPlan([]);
    setSources([]);
    setFinalContext("");
    setValidationResponse("");

    const res = await client.query.$post(
      {
        json: {
          prompt: values.prompt,
          deepResearch: deepResearch,
        },
      },
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    if (!res.body) return;

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let done = false;
    let buffer = "";

    while (!done) {
      const { value, done: readerDone } = await reader.read();
      done = readerDone;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split("\n");
      buffer = lines.pop() || "";

      for (const line of lines) {
        if (line.trim() === "") continue;
        try {
          const message: StreamMessage = JSON.parse(line);
          if (message.type === "plan") {
            setPlan((prev) => [...prev, message.data]);
          } else if (message.type === "response") {
            setResponse((prev) => prev + message.data);
          } else if (message.type === "context") {
            setFinalContext(message.data);
          } else if (message.type === "source") {
            setSources((prev) => [...prev, message.data]);
          }
        } catch (error) {
          console.error("Failed to parse stream message:", line, error);
        }
      }
    }
    setIsStreaming(false);
  }

  return (
    <>
      <DeepDiveContext
        isOpen={isContextModalOpen}
        onClose={() => setIsContextModalOpen(false)}
        context={finalContext}
      />
      <div className="grid h-full grid-rows-[auto_1fr_auto] gap-6 bg-background p-4 sm:p-6 lg:p-8">
        <header className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <h1 className="font-heading text-3xl font-bold tracking-tight">
            Command Center
          </h1>
          <div className="flex items-center gap-3">
            <Label
              htmlFor="deep-research-mode"
              className="text-sm font-medium text-muted-foreground"
            >
              Deep Research
            </Label>
            <Switch
              id="deep-research-mode"
              checked={deepResearch}
              onCheckedChange={setDeepResearch}
              disabled={isStreaming || isValidating}
            />
          </div>
        </header>

        <main className="grid grid-cols-1 gap-8 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <Card className="flex h-full flex-col">
              <CardHeader className="flex flex-row items-center justify-between border-b p-5">
                <CardTitle className="text-lg">AI Response</CardTitle>
                {!isStreaming && response && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleValidate}
                    disabled={isValidating}
                  >
                    <Sparkles className="mr-2 size-4" />
                    {isValidating ? "Validating..." : "Validate"}
                  </Button>
                )}
              </CardHeader>
              <CardContent className="flex-grow p-5">
                {response ? (
                  <InteractiveResponse
                    response={response}
                    sources={sources}
                    onHighlight={setHighlightedSourceIndex}
                  />
                ) : (
                  <div className="grid h-full place-content-center text-center">
                    <p className="text-sm text-muted-foreground">
                      The AI&apos;s response will appear here.
                    </p>
                  </div>
                )}
                {validationResponse && (
                  <div className="mt-5 border-t pt-5">
                    <h3 className="mb-2 font-semibold text-primary">
                      Validation Response:
                    </h3>
                    <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                      {validationResponse}
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          <aside className="flex flex-col gap-8">
            <Card>
              <CardHeader className="border-b p-5">
                <CardTitle className="text-lg">Execution Plan</CardTitle>
              </CardHeader>
              <CardContent className="p-5">
                {plan.length > 0 ? (
                  <ul className="space-y-3">
                    {plan.map((step, index) => (
                      <li key={index} className="flex items-start gap-3">
                        <div className="mt-1 flex size-4 items-center justify-center rounded-full bg-primary/10 text-primary">
                          <span className="text-xs font-bold">{index + 1}</span>
                        </div>
                        <span className="flex-1 text-sm text-muted-foreground">
                          {step}
                        </span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-center text-sm text-muted-foreground">
                    The AI&apos;s step-by-step plan will be shown here.
                  </p>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="border-b p-5">
                <CardTitle className="text-lg">Sources</CardTitle>
              </CardHeader>
              <CardContent className="p-5">
                {sources.length > 0 ? (
                  <ul className="space-y-2">
                    {sources.map((source, index) => (
                      <li key={index}>
                        <a
                          href={source.sourceUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={cn(
                            "group flex items-start gap-3 rounded-md p-3 text-sm transition-colors hover:bg-accent",
                            highlightedSourceIndex === index && "bg-accent"
                          )}
                          onMouseEnter={() => setHighlightedSourceIndex(index)}
                          onMouseLeave={() => setHighlightedSourceIndex(null)}
                        >
                          <span className="mt-0.5 font-mono text-xs text-muted-foreground">
                            [{index + 1}]
                          </span>
                          <span className="flex-1 font-medium text-primary underline-offset-4 group-hover:underline">
                            {source.title}
                          </span>
                        </a>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-center text-sm text-muted-foreground">
                    Cited sources will be listed here.
                  </p>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between border-b p-5">
                <CardTitle className="text-lg">Context</CardTitle>
                {finalContext && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setIsContextModalOpen(true)}
                  >
                    <BookOpen className="mr-2 size-4" />
                    Explore
                  </Button>
                )}
              </CardHeader>
              <CardContent className="relative p-5">
                <p className="whitespace-pre-wrap text-xs text-muted-foreground line-clamp-5">
                  {finalContext ||
                    "Contextual information will be displayed here."}
                </p>
                {finalContext && (
                  <div className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-card to-transparent" />
                )}
              </CardContent>
            </Card>
          </aside>
        </main>

        <footer className="bg-background">
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="relative">
              <FormField
                control={form.control}
                name="prompt"
                render={({ field }) => (
                  <FormItem>
                    <FormControl>
                      <Textarea
                        placeholder="Ask the AI anything, or attach a file..."
                        className="min-h-14 resize-none rounded-2xl border-border p-4 pr-24 shadow-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                        {...field}
                        disabled={isStreaming || isValidating}
                      />
                    </FormControl>
                  </FormItem>
                )}
              />
              <div className="absolute right-3 top-1/2 flex -translate-y-1/2 gap-2">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  disabled={isStreaming || isValidating}
                  className="text-muted-foreground"
                >
                  <Paperclip className="size-5" />
                  <span className="sr-only">Attach file</span>
                </Button>
                <Button
                  type="submit"
                  size="icon"
                  disabled={isStreaming || isValidating}
                >
                  <Send className="size-5" />
                  <span className="sr-only">Send prompt</span>
                </Button>
              </div>
            </form>
          </Form>
        </footer>
      </div>
    </>
  );
}
