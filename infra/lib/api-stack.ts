import * as cdk from "aws-cdk-lib";
import * as apigw from "aws-cdk-lib/aws-apigateway";
import * as apigwv2 from "aws-cdk-lib/aws-apigatewayv2";
import * as apigwv2integrations from "aws-cdk-lib/aws-apigatewayv2-integrations";
import * as apigwv2authorizers from "aws-cdk-lib/aws-apigatewayv2-authorizers";
import * as cognito from "aws-cdk-lib/aws-cognito";
import * as lambda from "aws-cdk-lib/aws-lambda";
import { Construct } from "constructs";

interface ApiStackProps extends cdk.StackProps {
  stage: string;
  userPool: cognito.UserPool;
  apiHandler: lambda.Function;
  wsHandler: lambda.Function;
}

export class ApiStack extends cdk.Stack {
  readonly restApiUrl: string;
  readonly wsApiUrl: string;

  constructor(scope: Construct, id: string, props: ApiStackProps) {
    super(scope, id, props);

    // --- REST API ---
    const restAuthorizer = new apigw.CognitoUserPoolsAuthorizer(
      this,
      "RestAuthorizer",
      { cognitoUserPools: [props.userPool] }
    );

    const restApi = new apigw.RestApi(this, "RestApi", {
      restApiName: `rescue-node-api-${props.stage}`,
      defaultCorsPreflightOptions: {
        allowOrigins: apigw.Cors.ALL_ORIGINS,
        allowMethods: apigw.Cors.ALL_METHODS,
      },
    });

    const apiLambdaIntegration = new apigw.LambdaIntegration(props.apiHandler);

    const alerts = restApi.root.addResource("alerts");
    alerts.addMethod("GET", apiLambdaIntegration, {
      authorizer: restAuthorizer,
      authorizationType: apigw.AuthorizationType.COGNITO,
    });

    const devices = restApi.root.addResource("devices");
    devices.addMethod("GET", apiLambdaIntegration, {
      authorizer: restAuthorizer,
      authorizationType: apigw.AuthorizationType.COGNITO,
    });

    this.restApiUrl = restApi.url;

    // --- WebSocket API ---
    const wsApi = new apigwv2.WebSocketApi(this, "WsApi", {
      apiName: `rescue-node-ws-${props.stage}`,
      connectRouteOptions: {
        integration: new apigwv2integrations.WebSocketLambdaIntegration(
          "ConnectIntegration",
          props.wsHandler
        ),
        authorizer: new apigwv2authorizers.WebSocketIamAuthorizer(),
      },
      disconnectRouteOptions: {
        integration: new apigwv2integrations.WebSocketLambdaIntegration(
          "DisconnectIntegration",
          props.wsHandler
        ),
      },
      defaultRouteOptions: {
        integration: new apigwv2integrations.WebSocketLambdaIntegration(
          "DefaultIntegration",
          props.wsHandler
        ),
      },
    });

    const wsStage = new apigwv2.WebSocketStage(this, "WsStage", {
      webSocketApi: wsApi,
      stageName: props.stage,
      autoDeploy: true,
    });

    this.wsApiUrl = wsStage.url;

    new cdk.CfnOutput(this, "RestApiUrl", { value: this.restApiUrl });
    new cdk.CfnOutput(this, "WsApiUrl", { value: this.wsApiUrl });
  }
}
