#!/usr/bin/env node
import "source-map-support/register";
import * as cdk from "aws-cdk-lib";
import { AuthStack } from "../lib/auth-stack";
import { IotStack } from "../lib/iot-stack";
import { DataStack } from "../lib/data-stack";
import { ComputeStack } from "../lib/compute-stack";
import { ApiStack } from "../lib/api-stack";
import { WebStack } from "../lib/web-stack";

const app = new cdk.App();

const env: cdk.Environment = {
  account: process.env.CDK_DEFAULT_ACCOUNT,
  region: process.env.CDK_DEFAULT_REGION ?? "ap-southeast-1",
};

const stage = app.node.tryGetContext("stage") ?? "dev";

const auth = new AuthStack(app, `RescueNode-Auth-${stage}`, { env, stage });

const iot = new IotStack(app, `RescueNode-Iot-${stage}`, { env, stage });

const data = new DataStack(app, `RescueNode-Data-${stage}`, { env, stage });

const compute = new ComputeStack(app, `RescueNode-Compute-${stage}`, {
  env,
  stage,
  alertTopic: data.alertTopic,
  alertQueue: data.alertQueue,
  alertStream: data.alertStream,
  snapshotBucket: data.snapshotBucket,
});

const api = new ApiStack(app, `RescueNode-Api-${stage}`, {
  env,
  stage,
  userPool: auth.userPool,
  apiHandler: compute.apiHandler,
  wsHandler: compute.wsHandler,
});

new WebStack(app, `RescueNode-Web-${stage}`, {
  env,
  stage,
  apiUrl: api.restApiUrl,
  wsUrl: api.wsApiUrl,
  userPoolId: auth.userPool.userPoolId,
  userPoolClientId: auth.userPoolClient.userPoolClientId,
});
