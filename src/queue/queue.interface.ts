/**
 * Queue interface — abstracts in-memory queue and SQS.
 */
export interface IQueue {
  enqueue(jobType: string, payload: Record<string, unknown>): Promise<void>;
  process(
    jobType: string,
    handler: (payload: Record<string, unknown>) => Promise<void>
  ): void;
  start(): void;
  stop(): void;
}
