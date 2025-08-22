// [EXACT FILE PATH FROM CONTEXT - DO NOT MODIFY]
// IMPORTS: [COPY EXACTLY FROM INPUT - ZERO CHANGES]
"use client";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { client } from "@/lib/hono";
import { useAuthStore } from "@/hooks/use-auth-store";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Upload } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

// ======== LOGIC SECTION (DO NOT ALTER) ========
// [ALL STATE/LOGIC MUST MATCH INPUT BYTE-FOR-BYTE]
export function FileUploadCard() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const queryClient = useQueryClient();
  const { token } = useAuthStore();

  const mutation = useMutation({
    mutationFn: async (file: File) => {
      const res = await client.documents.upload.$post(
        { form: { file } },
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );
      if (!res.ok) {
        const errorData = await res.json();

        if ("error" in errorData) {
          throw new Error(errorData.error || "File upload failed");
        }

        throw new Error("An unknown upload error occurred");
      }
      return res.json();
    },
    onSuccess: () => {
      toast.success("File uploaded successfully!", {
        description: "Ingestion has started in the background.",
      });
      queryClient.invalidateQueries({ queryKey: ["documents"] });
      setSelectedFile(null);
      const fileInput = document.getElementById(
        "document-upload"
      ) as HTMLInputElement;
      if (fileInput) {
        fileInput.value = "";
      }
    },
    onError: (error) => {
      toast.error(
        error.message || "An unexpected error occurred during upload."
      );
    },
  });

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) {
      setSelectedFile(event.target.files[0]);
    }
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (selectedFile) {
      mutation.mutate(selectedFile);
    }
  };

  return (
    <Card>
      <form onSubmit={handleSubmit}>
        <CardHeader>
          <CardTitle>Upload Document</CardTitle>
          <CardDescription>
            Upload a PDF or Markdown file to your knowledge base.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Label
            htmlFor="document-upload"
            className="flex h-32 w-full cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-border bg-muted/50 transition-colors hover:border-primary hover:bg-accent"
          >
            <div className="flex flex-col items-center justify-center pt-5 pb-6">
              <Upload className="mb-4 size-8 text-muted-foreground" />
              <p className="mb-2 text-sm text-muted-foreground">
                <span className="font-semibold text-primary">
                  Click to upload
                </span>{" "}
                or drag and drop
              </p>
              <p className="text-xs text-muted-foreground">PDF or MD files</p>
            </div>
            <Input
              id="document-upload"
              type="file"
              className="sr-only"
              onChange={handleFileChange}
              accept=".pdf,.md"
              disabled={mutation.isPending}
            />
          </Label>
          {selectedFile && (
            <div className="mt-4 rounded-md border bg-muted/50 p-3">
              <p className="truncate text-sm font-medium text-foreground">
                Selected: {selectedFile.name}
              </p>
            </div>
          )}
        </CardContent>
        <CardFooter className="flex justify-end border-t px-6 py-4">
          <Button type="submit" disabled={!selectedFile || mutation.isPending}>
            <Upload
              className={
                mutation.isPending ? "mr-2 size-4 animate-pulse" : "mr-2 size-4"
              }
            />
            {mutation.isPending ? "Uploading..." : "Upload File"}
          </Button>
        </CardFooter>
      </form>
    </Card>
  );
}
// =============================================
