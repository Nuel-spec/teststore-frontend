import { z } from 'zod';
export const plainText = (max: number) =>
  z
    .string()
    .trim()
    .min(1, 'Enter some text.')
    .max(max, `Use at most ${max} characters.`)
    .refine(
      (value) =>
        !/[<>]/u.test(value) &&
        ![...value].some((character) => {
          const code = character.charCodeAt(0);
          return (code < 32 && ![9, 10, 13].includes(code)) || code === 127;
        }),
      'Use plain text without angle brackets or control characters.',
    );
export const subjectSchema = z.object({ subject: plainText(150) });
export const messageInputSchema = z.object({ body: plainText(2000) });
export const threadSchema = z.object({
  id: z.uuid(),
  ownerId: z.uuid(),
  assignedTo: z.uuid().nullable(),
  subject: z.string(),
  status: z.enum(['open', 'closed']),
  version: z.number().int().min(1).max(4294967295),
});
export const sequenceSchema = z
  .string()
  .regex(/^[1-9]\d{0,19}$/)
  .refine(
    (value) =>
      /^[1-9]\d{0,19}$/.test(value) && BigInt(value) <= 18446744073709551615n,
  );
export const messageSchema = z.object({
  id: sequenceSchema,
  threadId: z.uuid(),
  authorId: z.uuid(),
  clientId: z.uuid(),
  body: z.string(),
});
export const threadsSchema = z.object({
  items: z.array(threadSchema).max(50),
  nextCursor: z.uuid().nullable(),
});
export const historySchema = z.object({
  items: z.array(messageSchema).max(50),
  nextCursor: sequenceSchema.nullable(),
});
export type Thread = z.infer<typeof threadSchema>;
export type Message = z.infer<typeof messageSchema>;
export type ThreadOwner = { scope: string; id: string };

/** Decimal IDs are uint64 strings, never JavaScript Numbers. Derived from RTK pages. */
export function orderedMessages(pages: readonly { items: Message[] }[]) {
  const messages = new Map<string, Message>();
  for (const page of pages)
    for (const message of page.items) messages.set(message.id, message);
  return [...messages.values()].sort((left, right) =>
    BigInt(left.id) < BigInt(right.id)
      ? -1
      : BigInt(left.id) > BigInt(right.id)
        ? 1
        : 0,
  );
}
