import * as cdk from "aws-cdk-lib";
import * as kinesis from "aws-cdk-lib/aws-kinesis";
import * as sqs from "aws-cdk-lib/aws-sqs";
import * as sns from "aws-cdk-lib/aws-sns";
import * as s3 from "aws-cdk-lib/aws-s3";
import { Construct } from "constructs";

interface DataStackProps extends cdk.StackProps {
  stage: string;
}

export class DataStack extends cdk.Stack {
  readonly alertStream: kinesis.Stream;
  readonly alertQueue: sqs.Queue;
  readonly alertDlq: sqs.Queue;
  readonly alertTopic: sns.Topic;
  readonly snapshotBucket: s3.Bucket;

  constructor(scope: Construct, id: string, props: DataStackProps) {
    super(scope, id, props);

    this.alertStream = new kinesis.Stream(this, "AlertStream", {
      streamName: `rescue-node-alerts-${props.stage}`,
      shardCount: 1,
      retentionPeriod: cdk.Duration.hours(24),
    });

    this.alertDlq = new sqs.Queue(this, "AlertDlq", {
      queueName: `rescue-node-alert-dlq-${props.stage}`,
      retentionPeriod: cdk.Duration.days(7),
    });

    this.alertQueue = new sqs.Queue(this, "AlertQueue", {
      queueName: `rescue-node-alerts-${props.stage}`,
      visibilityTimeout: cdk.Duration.seconds(30),
      deadLetterQueue: { queue: this.alertDlq, maxReceiveCount: 3 },
    });

    this.alertTopic = new sns.Topic(this, "AlertTopic", {
      topicName: `rescue-node-alerts-${props.stage}`,
      displayName: "Rescue Node Human Detection Alerts",
    });

    this.snapshotBucket = new s3.Bucket(this, "SnapshotBucket", {
      bucketName: `rescue-node-snapshots-${props.stage}-${this.account}`,
      blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL,
      lifecycleRules: [
        {
          expiration: cdk.Duration.days(30),
          id: "expire-old-snapshots",
        },
      ],
      removalPolicy:
        props.stage === "prod"
          ? cdk.RemovalPolicy.RETAIN
          : cdk.RemovalPolicy.DESTROY,
      autoDeleteObjects: props.stage !== "prod",
    });

    new cdk.CfnOutput(this, "AlertStreamName", {
      value: this.alertStream.streamName,
    });
    new cdk.CfnOutput(this, "SnapshotBucketName", {
      value: this.snapshotBucket.bucketName,
    });
  }
}
