import { APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type,Authorization",
};

export const handler = async (
  event: APIGatewayProxyEvent
): Promise<APIGatewayProxyResult> => {
  const { path, httpMethod } = event;

  if (httpMethod === "GET" && path === "/alerts") {
    // TODO: query DynamoDB or S3 for recent alerts
    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify({ alerts: [], message: "not yet implemented" }),
    };
  }

  if (httpMethod === "GET" && path === "/devices") {
    // TODO: list registered IoT Things via AWS IoT SDK
    return {
      statusCode: 200,
      headers: corsHeaders,
      body: JSON.stringify({ devices: [], message: "not yet implemented" }),
    };
  }

  return {
    statusCode: 404,
    headers: corsHeaders,
    body: JSON.stringify({ error: "Not found" }),
  };
};
