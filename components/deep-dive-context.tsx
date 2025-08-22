"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface DeepDiveContextProps {
  isOpen: boolean;
  onClose: () => void;
  context: string;
}

export function DeepDiveContext({
  isOpen,
  onClose,
  context,
}: DeepDiveContextProps) {
  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-2xl lg:max-w-3xl">
        <DialogHeader className="border-b pb-4">
          <DialogTitle className="font-heading text-xl">
            AI Context Analysis
          </DialogTitle>
          <DialogDescription>
            This is the raw contextual information the AI used to formulate its
            response.
          </DialogDescription>
        </DialogHeader>
        <div className="grid max-h-[60vh] gap-4 overflow-y-auto pr-6">
          <pre className="whitespace-pre-wrap font-mono text-sm text-foreground/80">
            {context || (
              <span className="flex h-32 items-center justify-center text-center text-muted-foreground">
                No context was used for this response.
              </span>
            )}
          </pre>
        </div>
      </DialogContent>
    </Dialog>
  );
}
