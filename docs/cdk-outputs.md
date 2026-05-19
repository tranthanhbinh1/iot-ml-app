# CDK Deploy Outputs

Fill this file after each `cdk deploy --all`. Share with all team members.
Values are consumed by firmware (IoT endpoint, cert config) and frontend (`.env.local`).

**Last updated:** —
**Stage:** dev

## Auth Stack

| Output | Value |
|--------|-------|
| `UserPoolId` | — |
| `UserPoolClientId` | — |

## IoT Stack

| Output | Value |
|--------|-------|
| `IotEndpoint` | — |

Retrieve with:
```bash
aws iot describe-endpoint --endpoint-type iot:Data-ATS --region ap-southeast-1
```

## Data Stack

| Output | Value |
|--------|-------|
| `AlertStreamName` | — |
| `SnapshotBucketName` | — |

## API Stack

| Output | Value |
|--------|-------|
| `RestApiUrl` | — |
| `WsApiUrl` | — |

## Web Stack

| Output | Value |
|--------|-------|
| `CloudFrontUrl` | — |
| `SiteBucketName` | — |

## Frontend .env.local template

Copy the values above into `web/.env.local`:

```env
VITE_USER_POOL_ID=<UserPoolId>
VITE_USER_POOL_CLIENT_ID=<UserPoolClientId>
VITE_API_URL=<RestApiUrl>
VITE_WS_URL=<WsApiUrl>
VITE_CLOUDFRONT_URL=<CloudFrontUrl>
```

## Firmware config (menuconfig / NVS)

| Key | Value |
|-----|-------|
| `MQTT_BROKER_URI` | `mqtts://<IotEndpoint>:8883` |
| `DEVICE_ID` | `node-01` |
