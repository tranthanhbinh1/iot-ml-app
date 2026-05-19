import { IoTRuleEvent } from "aws-lambda";
import {
  KinesisClient,
  PutRecordCommand,
} from "@aws-sdk/client-kinesis";
import { SQSClient, SendMessageCommand } from "@aws-sdk/client-sqs";
import { SNSClient, PublishCommand } from "@aws-sdk/client-sns";

const kinesis = new KinesisClient({});
const sqs = new SQSClient({});
const sns = new SNSClient({});

interface AlertPayload {
  deviceId: string;
  event: string;
  timestamp: string;
  confidence: number;
  inferenceMs: number;
  snapshotUri?: string;
}

export const handler = async (event: AlertPayload): Promise<void> => {
  console.log("Alert received:", JSON.stringify(event));

  if (!event.deviceId || !event.event || !event.timestamp) {
    throw new Error("Invalid alert payload: missing required fields");
  }

  const payload = JSON.stringify(event);

  await Promise.all([
    kinesis.send(
      new PutRecordCommand({
        StreamName: process.env.ALERT_STREAM_NAME!,
        Data: Buffer.from(payload),
        PartitionKey: event.deviceId,
      })
    ),
    sqs.send(
      new SendMessageCommand({
        QueueUrl: process.env.ALERT_QUEUE_URL!,
        MessageBody: payload,
      })
    ),
    sns.send(
      new PublishCommand({
        TopicArn: process.env.ALERT_TOPIC_ARN!,
        Subject: `[RescueNode] Human detected on ${event.deviceId}`,
        Message: `Device ${event.deviceId} detected a human at ${event.timestamp} (confidence: ${event.confidence})`,
      })
    ),
  ]);
};
