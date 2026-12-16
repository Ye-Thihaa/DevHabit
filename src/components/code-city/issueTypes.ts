import { z } from "zod";
export const issueInputSchema = z
  .object({
    title: z.string().trim().min(5).max(200),
    body: z.string().trim().min(10).max(8000),
    assignee: z
      .string()
      .regex(/^[a-zA-Z0-9-]{1,39}$/)
      .nullable(),
    confirmReal: z.boolean().default(false),
    requestId: z.string().uuid(),
  })
  .strict();
export type IssueInput = z.infer<typeof issueInputSchema>;
export type IssueResult = {
  demo: boolean;
  number: number;
  url: string | null;
  assignee: string | null;
};
export const issueResultSchema = z.object({
  demo: z.boolean(),
  number: z.number().int().positive(),
  url: z.string().url().nullable(),
  assignee: z.string().nullable(),
});
