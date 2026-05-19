import * as cdk from "aws-cdk-lib";
import * as iot from "aws-cdk-lib/aws-iot";
import * as iam from "aws-cdk-lib/aws-iam";
import { Construct } from "constructs";

interface IotStackProps extends cdk.StackProps {
  stage: string;
}

export class IotStack extends cdk.Stack {
  readonly thingPolicy: iot.CfnPolicy;

  constructor(scope: Construct, id: string, props: IotStackProps) {
    super(scope, id, props);

    // Device thing policy — allows publish on alert + status topics
    this.thingPolicy = new iot.CfnPolicy(this, "DevicePolicy", {
      policyName: `rescue-node-device-policy-${props.stage}`,
      policyDocument: {
        Version: "2012-10-17",
        Statement: [
          {
            Effect: "Allow",
            Action: ["iot:Connect"],
            Resource: [
              `arn:aws:iot:${this.region}:${this.account}:client/\${iot:ClientId}`,
            ],
          },
          {
            Effect: "Allow",
            Action: ["iot:Publish"],
            Resource: [
              `arn:aws:iot:${this.region}:${this.account}:topic/rescue/node/*/alert`,
              `arn:aws:iot:${this.region}:${this.account}:topic/rescue/node/*/status`,
            ],
          },
          {
            Effect: "Allow",
            Action: ["iot:Subscribe"],
            Resource: [
              `arn:aws:iot:${this.region}:${this.account}:topicfilter/rescue/node/\${iot:ClientId}/*`,
            ],
          },
          {
            Effect: "Allow",
            Action: ["iot:Receive"],
            Resource: [
              `arn:aws:iot:${this.region}:${this.account}:topic/rescue/node/\${iot:ClientId}/*`,
            ],
          },
        ],
      },
    });

    // IoT Rule role — allows invoking Lambda and writing to Kinesis
    const ruleRole = new iam.Role(this, "IotRuleRole", {
      assumedBy: new iam.ServicePrincipal("iot.amazonaws.com"),
      description: "Allows IoT Rules to invoke Lambda and write to Kinesis",
    });

    // Rule ARNs and Kinesis stream ARN are passed via SSM / stack outputs at deploy time.
    // Attach specific permissions once compute-stack and data-stack ARNs are available.
    ruleRole.addManagedPolicy(
      iam.ManagedPolicy.fromAwsManagedPolicyName("service-role/AWSIoTRuleActions")
    );

    new cdk.CfnOutput(this, "IotEndpoint", {
      description: "MQTT endpoint — burn into firmware NVS",
      // Endpoint is account-scoped; retrieve with: aws iot describe-endpoint --endpoint-type iot:Data-ATS
      value: `<run: aws iot describe-endpoint --endpoint-type iot:Data-ATS --region ${this.region}>`,
    });
  }
}
