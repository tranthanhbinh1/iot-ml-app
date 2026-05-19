import * as cdk from "aws-cdk-lib";
import * as lambda from "aws-cdk-lib/aws-lambda";
import * as lambdaNodejs from "aws-cdk-lib/aws-lambda-nodejs";
import * as iam from "aws-cdk-lib/aws-iam";
import * as kinesis from "aws-cdk-lib/aws-kinesis";
import * as sqs from "aws-cdk-lib/aws-sqs";
import * as sns from "aws-cdk-lib/aws-sns";
import * as s3 from "aws-cdk-lib/aws-s3";
import * as path from "path";
import { Construct } from "constructs";

interface ComputeStackProps extends cdk.StackProps {
  stage: string;
  alertStream: kinesis.Stream;
  alertQueue: sqs.Queue;
  alertTopic: sns.Topic;
  snapshotBucket: s3.Bucket;
}

export class ComputeStack extends cdk.Stack {
  readonly alertProcessor: lambda.Function;
  readonly apiHandler: lambda.Function;
  readonly wsHandler: lambda.Function;

  constructor(scope: Construct, id: string, props: ComputeStackProps) {
    super(scope, id, props);

    const commonEnv = {
      STAGE: props.stage,
      ALERT_STREAM_NAME: props.alertStream.streamName,
      ALERT_QUEUE_URL: props.alertQueue.queueUrl,
      ALERT_TOPIC_ARN: props.alertTopic.topicArn,
      SNAPSHOT_BUCKET: props.snapshotBucket.bucketName,
    };

    this.alertProcessor = new lambdaNodejs.NodejsFunction(
      this,
      "AlertProcessor",
      {
        functionName: `rescue-node-alert-processor-${props.stage}`,
        entry: path.join(__dirname, "../lambda/alert-processor/index.ts"),
        handler: "handler",
        runtime: lambda.Runtime.NODEJS_20_X,
        timeout: cdk.Duration.seconds(30),
        environment: commonEnv,
      }
    );

    props.alertStream.grantWrite(this.alertProcessor);
    props.alertQueue.grantSendMessages(this.alertProcessor);
    props.alertTopic.grantPublish(this.alertProcessor);
    props.snapshotBucket.grantPut(this.alertProcessor);

    this.apiHandler = new lambdaNodejs.NodejsFunction(this, "ApiHandler", {
      functionName: `rescue-node-api-handler-${props.stage}`,
      entry: path.join(__dirname, "../lambda/api-handler/index.ts"),
      handler: "handler",
      runtime: lambda.Runtime.NODEJS_20_X,
      timeout: cdk.Duration.seconds(10),
      environment: commonEnv,
    });

    props.snapshotBucket.grantRead(this.apiHandler);

    this.wsHandler = new lambdaNodejs.NodejsFunction(this, "WsHandler", {
      functionName: `rescue-node-ws-handler-${props.stage}`,
      entry: path.join(__dirname, "../lambda/ws-handler/index.ts"),
      handler: "handler",
      runtime: lambda.Runtime.NODEJS_20_X,
      timeout: cdk.Duration.seconds(10),
      environment: {
        ...commonEnv,
        // WS_ENDPOINT injected by api-stack after creation
        WS_ENDPOINT: "",
      },
    });

    // Allow ws-handler to manage WebSocket connections via API Gateway
    this.wsHandler.addToRolePolicy(
      new iam.PolicyStatement({
        actions: ["execute-api:ManageConnections"],
        resources: ["arn:aws:execute-api:*:*:*/@connections/*"],
      })
    );
  }
}
