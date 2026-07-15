import { IQueue } from "./queue.interface";
import { InMemoryQueue } from "./in-memory-queue";

// Singleton queue instance — swap with SQS adapter in production
let queueInstance: IQueue | null = null;

export function getQueue(): IQueue {
  if (!queueInstance) {
    queueInstance = new InMemoryQueue();
  }
  return queueInstance;
}

export type { IQueue };
