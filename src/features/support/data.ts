// Staff tools reuse message contracts without relaxing owner-only thread reads.
export { supportApi } from './api';
export {
  threadSchema,
  threadsSchema,
  historySchema,
  messageSchema,
  messageInputSchema,
  orderedMessages,
} from './contracts';
export type { Thread, Message } from './contracts';
