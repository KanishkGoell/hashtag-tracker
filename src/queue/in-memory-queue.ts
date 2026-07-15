import { IQueue } from "./queue.interface";

interface QueueJob {
  jobType: string;
  payload: Record<string, unknown>;
}

/**
 * Simple in-memory queue implementation.
 * Processes jobs sequentially to avoid overwhelming the Meta API.
 * Can be replaced with SQS in production.
 */
export class InMemoryQueue implements IQueue {
  private jobs: QueueJob[] = [];
  private handlers: Map<
    string,
    (payload: Record<string, unknown>) => Promise<void>
  > = new Map();
  private processing = false;
  private running = false;
  private pollInterval: NodeJS.Timeout | null = null;

  async enqueue(jobType: string, payload: Record<string, unknown>): Promise<void> {
    this.jobs.push({ jobType, payload });
    console.log(`[Queue] Enqueued job: ${jobType}`);

    // Start processing if not already doing so
    if (this.running && !this.processing) {
      this.processNext();
    }
  }

  process(
    jobType: string,
    handler: (payload: Record<string, unknown>) => Promise<void>
  ): void {
    this.handlers.set(jobType, handler);
  }

  start(): void {
    this.running = true;
    // Poll every 1 second for new jobs
    this.pollInterval = setInterval(() => {
      if (!this.processing && this.jobs.length > 0) {
        this.processNext();
      }
    }, 1000);
    console.log("[Queue] Started");
  }

  stop(): void {
    this.running = false;
    if (this.pollInterval) {
      clearInterval(this.pollInterval);
      this.pollInterval = null;
    }
    console.log("[Queue] Stopped");
  }

  private async processNext(): Promise<void> {
    if (this.jobs.length === 0 || this.processing) return;

    this.processing = true;
    const job = this.jobs.shift()!;

    const handler = this.handlers.get(job.jobType);
    if (!handler) {
      console.warn(`[Queue] No handler registered for job type: ${job.jobType}`);
      this.processing = false;
      return;
    }

    try {
      console.log(`[Queue] Processing job: ${job.jobType}`);
      await handler(job.payload);
      console.log(`[Queue] Completed job: ${job.jobType}`);
    } catch (error) {
      console.error(`[Queue] Failed job: ${job.jobType}`, error);
    } finally {
      this.processing = false;
    }
  }
}
