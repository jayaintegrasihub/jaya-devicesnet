# Jaya Water Monitoring API Document

## Interactive documentation (Swagger / OpenAPI)

The API describes itself. When enabled it serves Swagger UI with every endpoint, its parameters, request bodies, responses and the authentication it needs:

| URL | Contents |
| --- | --- |
| `/docs` | The full API, for people who work on the platform. |
| `/docs-integration` | Only what an **API key** can call, for integrators and devices. |
| `/docs-json`, `/docs-yaml`, `/docs-integration-json`, `/docs-integration-yaml` | The raw OpenAPI documents (for client generators). |

The docs are **off by default** and are always protected with HTTP basic auth. Set these environment variables to turn them on:

| Variable | Meaning |
| --- | --- |
| `SWAGGER_ENABLED` | `true` to serve the docs. |
| `SWAGGER_USER`, `SWAGGER_PASSWORD` | Login for the full docs. It also opens `/docs-integration`. Required when enabled: without them nothing is served and an error is logged. |
| `SWAGGER_INTEGRATION_USER`, `SWAGGER_INTEGRATION_PASSWORD` | Optional second login that opens **only** `/docs-integration`, so it can be shared with integrators. |

Serve the API over HTTPS when you enable this: basic auth sends the password with every request.

### Keeping the docs correct

- Use the decorators in `src/swagger/decorators/` on every route instead of `@UseGuards`: `@JwtAuth(Role.ADMIN)`, `@JwtAuth()`, `@ApiKeyAuth()`, `@JwtOrApiKeyAuth()`, `@RefreshTokenAuth()`. Each one installs the guard **and** documents it.
- Describe the route with `@ApiOperation({ summary })` and its result with `@ApiSuccessData({ ... })`, `@ApiSuccessEmpty()`, `@ApiRawResponse(...)` or `@ApiSseResponse(...)`; list the failures with `@ApiErrors(400, 404)`.
- Request bodies and query strings are documented from their Zod DTOs (`createZodDto`). Add `.describe("...")` to a field to document it.
- `npm run openapi:check` builds the spec without needing any service and fails if a route has no tag, summary, success schema or security requirement, or if the document is not valid OpenAPI 3.0. CI runs it on every pull request. `npm run openapi:generate` just writes `openapi.json` and `openapi.integration.json` (git-ignored).
- A route that is meant to be public must be listed in `src/swagger/public-operations.ts`.

## Get Last Data 
  **GET** ```{{url}}telemetry/last/:serialNumber```

  ### Authentication
  API KEY - add to header with key "api-key"

  ### Param
  Using serialNumber device

  ### Query
  List of Query
  - fields *required (Note, if want to get fields data more than one that can use comma as separator ex. TDS,loraRssi,messageId)
  - building *optional
  - floor *optional
  - division *optional
  - tray *optional

  ### Response Message
  ```
  -- If data not empty --
  {
    "status": "success",
    "data": {
      "telemetry": {
        "TDS": {
          "_time": "2024-01-12T13:01:34Z",
          "_value": 0,
          "Building": "Atas",
          "Floor": "1",
          "_field": "TDS",
          "device": "AI3494545BA558",
          "gateway": "MIA744DBD758A68"
        },
        "loraRssi": {
          "_time": "2024-01-12T13:01:34Z",
          "_value": 222,
          "Building": "Atas",
          "Floor": "1",
          "_field": "loraRssi",
          "device": "AI3494545BA558",
          "gateway": "MIA744DBD758A68"
        },
        "messageId": {
          "_time": "2024-01-12T13:01:34Z",
          "_value": 38469,
          "Building": "Atas",
          "Floor": "1",
          "_field": "messageId",
          "device": "AI3494545BA558",
          "gateway": "MIA744DBD758A68"
        }
      }
    }
  }

  -- If data empty --
  {
    "status": "success",
    "data": {
      "telemetry":{}
    }
  }
  ```
<div style="page-break-after: always;"></div>

## Get History Data 
  **GET** ```{{url}}telemetry/last/:serialNumber```

  ### Authentication
  API KEY - add to header with key "api-key"

  ### Param
  Using serialNumber device

  ### Query
  List of Query
  - fields *required (Note, if want to get fields data more than one that can use comma as separator ex. TDS,loraRssi,messageId)
  - startTime *required (Note, using ISO 8601 format with UTC timezone. ex. 2022-01-12T13:01:34Z)
  - endTime *required (Note, using ISO 8601 format with UTC timezone. ex. 2024-01-12T13:01:34Z)
  - building *optional
  - floor *optional
  - division *optional
  - tray *optional
  - aggregate *optional (Duration of windows ex. 1m,2m,10m,1h,2h)

  ### Response Message
  ```
  -- If data not empty --
  {
	"status": "success",
	"data": {
		"telemetries": {
			"TDS": [
				{
					"_time": "2024-01-12T12:37:40Z",
					"_value": 0,
					"Building": "Atas",
					"Floor": "1",
					"_field": "TDS",
					"device": "AI3494545BA558",
					"gateway": "MIA744DBD758A68"
				},
				{
					"_time": "2024-01-12T12:37:45Z",
					"_value": 0,
					"Building": "Atas",
					"Floor": "1",
					"_field": "TDS",
					"device": "AI3494545BA558",
					"gateway": "MIA744DBD758A68"
				}
			],
			"loraRssi": [
				{
					"_time": "2024-01-12T12:37:40Z",
					"_value": 222,
					"Building": "Atas",
					"Floor": "1",
					"_field": "loraRssi",
					"device": "AI3494545BA558",
					"gateway": "MIA744DBD758A68"
				},
				{
					"_time": "2024-01-12T12:37:45Z",
					"_value": 222,
					"Building": "Atas",
					"Floor": "1",
					"_field": "loraRssi",
					"device": "AI3494545BA558",
					"gateway": "MIA744DBD758A68"
				}
			],
			"messageId": [
				{
					"_time": "2024-01-12T12:37:40Z",
					"_value": 38050,
					"Building": "Atas",
					"Floor": "1",
					"_field": "messageId",
					"device": "AI3494545BA558",
					"gateway": "MIA744DBD758A68"
				},
				{
					"_time": "2024-01-12T12:37:45Z",
					"_value": 38051,
					"Building": "Atas",
					"Floor": "1",
					"_field": "messageId",
					"device": "AI3494545BA558",
					"gateway": "MIA744DBD758A68"
        }]
      }
    }
  }

    -- If data empty --
  {
    "status": "success",
    "data": {
      "telemetry":{}
    }
  }
  ```