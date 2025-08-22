// [EXACT FILE PATH FROM CONTEXT - DO NOT MODIFY]
// IMPORTS: [COPY EXACTLY FROM INPUT - ZERO CHANGES]
"use client";

import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import React from "react";

// ======== LOGIC SECTION (DO NOT ALTER) ========
// [ALL STATE/LOGIC MUST MATCH INPUT BYTE-FOR-BYTE]
interface Source {
  type: "internal" | "web";
  sourceUrl?: string;
  title?: string;
  content: string;
}

interface InteractiveResponseProps {
  response: string;
  sources: Source[];
  onHighlight: (index: number | null) => void;
}

export function InteractiveResponse({
  response,
  sources,
  onHighlight,
}: InteractiveResponseProps) {
  const parts = response.split(/(\[Source \d+\])/g);

  return (
    <TooltipProvider delayDuration={100}>
      <div className="prose prose-sm dark:prose-invert max-w-none whitespace-pre-wrap leading-relaxed text-foreground">
        {parts.map((part, index) => {
          const match = /\[Source (\d+)\]/.exec(part);
          if (match) {
            const sourceIndex = parseInt(match[1], 10) - 1;
            const source = sources[sourceIndex];
            if (source) {
              return (
                <Tooltip key={index}>
                  <TooltipTrigger asChild>
                    <span
                      className="inline-block cursor-pointer rounded-md bg-primary/10 px-1.5 py-0.5 font-semibold text-primary ring-1 ring-inset ring-primary/20 transition-colors hover:bg-primary/20 hover:text-primary/90"
                      onMouseEnter={() => onHighlight(sourceIndex)}
                      onMouseLeave={() => onHighlight(null)}
                    >
                      Source {sourceIndex + 1}
                    </span>
                  </TooltipTrigger>
                  <TooltipContent className="max-w-sm p-3">
                    <div className="space-y-1.5">
                      <p className="font-semibold text-foreground">
                        {source.title}
                      </p>
                      <p className="text-sm text-muted-foreground">
                        {source.content.substring(0, 150)}...
                      </p>
                    </div>
                  </TooltipContent>
                </Tooltip>
              );
            }
          }
          return <React.Fragment key={index}>{part}</React.Fragment>;
        })}
      </div>
    </TooltipProvider>
  );
}
// =============================================