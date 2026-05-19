import {
  APIGatewayProxyWebsocketEventV2,
  APIGatewayProxyResult,
} from "aws-lambda";
import {
  ApiGatewayManagementApiClient,
  PostToConnectionCommand,
} from "@aws-sdk/client-apigatewaymanagementapi";

export const handler = async (
  event: APIGatewayProxyWebsocketEventV2
): Promise<APIGatewayProxyResult> => {
  const { routeKey, connectionId } = event.requestContext;

  if (routeKey === "$connect") {
    // TODO: store connectionId in DynamoDB
    console.log("Client connected:", connectionId);
    return { statusCode: 200, body: "Connected" };
  }

  if (routeKey === "$disconnect") {
    // TODO: remove connectionId from DynamoDB
    console.log("Client disconnected:", connectionId);
    return { statusCode: 200, body: "Disconnected" };
  }

  // Default route — broadcast alert to this connection
  const endpoint = process.env.WS_ENDPOINT!;
  const client = new ApiGatewayManagementApiClient({ endpoint });

  try {
    await client.send(
      new PostToConnectionCommand({
        ConnectionId: connectionId,
        Data: Buffer.from(event.body ?? "{}"),
      })
    );
  } catch (err) {
    console.error("Failed to post to connection:", connectionId, err);
  }

  return { statusCode: 200, body: "OK" };
};
