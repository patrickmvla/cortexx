"use client";

import { FileUploadCard } from "@/components/file-upload-card";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAuthStore } from "@/hooks/use-auth-store";
import { client } from "@/lib/hono";
import { useQuery } from "@tanstack/react-query";
import { InferResponseType } from "hono/client";
import { FileText, Loader2, ServerCrash } from "lucide-react";

type Document = InferResponseType<typeof client.documents.$get, 200>[number];

export default function DocumentsPage() {
  const { token } = useAuthStore();

  const {
    data: documents,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["documents"],
    queryFn: async () => {
      const res = await client.documents.$get(
        {},
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );
      if (!res.ok) {
        throw new Error("Failed to fetch documents");
      }
      return res.json();
    },
    enabled: !!token,
  });

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-3xl font-bold tracking-tight font-heading">
          Document Management
        </h1>
        <p className="text-muted-foreground text-balance">
          Upload new files or manage your existing document library.
        </p>
      </div>

      <FileUploadCard />

      <Card>
        <CardHeader>
          <CardTitle>My Documents</CardTitle>
          <CardDescription>
            A list of all your uploaded documents.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[50%]">Name</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-right">Date Added</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {isLoading && (
                  <TableRow>
                    <TableCell colSpan={3} className="h-48">
                      <div className="flex flex-col items-center justify-center gap-3 text-muted-foreground">
                        <Loader2 className="size-8 animate-spin" />
                        <p className="font-medium">Loading documents...</p>
                      </div>
                    </TableCell>
                  </TableRow>
                )}
                {error && (
                  <TableRow>
                    <TableCell colSpan={3} className="h-48">
                      <div className="flex flex-col items-center justify-center gap-3 text-destructive">
                        <ServerCrash className="size-8" />
                        <p className="font-medium">Error fetching documents.</p>
                        <span className="text-sm">Please try again later.</span>
                      </div>
                    </TableCell>
                  </TableRow>
                )}
                {documents &&
                  documents.map((doc: Document) => (
                    <TableRow key={doc.id} className="hover:bg-muted/50">
                      <TableCell className="font-medium">{doc.title}</TableCell>
                      <TableCell>
                        <span className="inline-block rounded-md bg-muted px-2 py-1 text-xs font-medium text-muted-foreground">
                          {doc.sourceType}
                        </span>
                      </TableCell>
                      <TableCell className="text-right text-muted-foreground">
                        {new Date(doc.createdAt).toLocaleDateString()}
                      </TableCell>
                    </TableRow>
                  ))}
                {documents && documents.length === 0 && !isLoading && (
                  <TableRow>
                    <TableCell colSpan={3} className="h-48 text-center">
                      <div className="flex flex-col items-center justify-center gap-4">
                        <FileText className="size-12 text-muted-foreground/50" />
                        <div className="flex flex-col">
                          <h3 className="text-lg font-semibold">
                            No Documents Found
                          </h3>
                          <p className="text-muted-foreground">
                            Get started by uploading your first document above.
                          </p>
                        </div>
                      </div>
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
