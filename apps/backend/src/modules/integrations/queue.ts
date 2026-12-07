import { Queue } from "bullmq";
import { Redis } from "ioredis";

export const queueName = "medicore-notifications";

export async function enqueue(url: string, jobId: string) {
  const connection = new Redis(url, {
    lazyConnect: true,
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
    connectTimeout: 1500,
    commandTimeout: 2500,
    retryStrategy: () => null,
  });

  connection.on("error", () => {});

  try {
    await connection.connect();

    const queue = new Queue(queueName, {
      connection,
    });

    queue.on("error", () => {});

    try {
      await queue.waitUntilReady();

      const job = await queue.add(
        "sandbox-delivery",
        { jobId },
        {
          jobId,
          attempts: 3,
          backoff: {
            type: "exponential",
            delay: 1000,
          },
        }
      );

      if (await job.isFailed()) {
        await job.retry();
      }
    } finally {
      await queue.close();
    }
  } finally {
    connection.disconnect();
  }
}
