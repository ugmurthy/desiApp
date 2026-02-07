Load prd skill to create a PRD for adding following features:

This app is already using desiClient API SDK `./node_modules/desiClient` to auth users and fetch data from desiClient API.

The user auth has already been implemented in the app. The user can login and logout.

Here are the input / output examples for some methods in the API SDK
Terminlogy:

- dag : directed acyclic graph is same as plan
- exec : execution of a plan
- plan is same as dag and the word plan to be used in the front end.

### dags

#### `dags.list(options?)`

List all plans (dags or directed acyclic graphs)
_input:_
Query parameters:
status: Type:string enum ["pending" ,"active","paused","completed","failed","cancelled"]
createdAfter: date-time as defined in RFC 3339, section 5.6, for example, 2017-07-21T17:32:28Z.
createdBefore: date-time as defined in RFC 3339, section 5.6, for example, 2017-07-21T17:32:28Z.
limit :

_Output:_

{
"dags": [
{
"id": "dag_EbvukFKKz6P4CveL-_sj_",
"dagTitle": "Analyze sales data",
"status": "active",
"createdAt": "2024-01-01T00:00:00Z",
"updatedAt": "2024-01-01T00:00:00Z",
"metadata": {}
}
],
"pagination": {
"total": 50,
"limit": 20,
"offset": 0,
"hasMore": true
}
}

#### `dags.getById(id)`

Retrieve a plan given dagId
_input:_
path parameter : id (dagId example: "dag*EbvukFKKz6P4CveL-\_sj*")

_output:_
{
"id": "dag*EbvukFKKz6P4CveL-\_sj*",
"dagTitle": "Analyze sales data",
"status": "active",
"createdAt": "2024-01-01T00:00:00Z",
"updatedAt": "2024-01-01T00:00:00Z",
"metadata": {}
}

#### `dags.create(body)`

Create a Plan
_input:_
example 1: with the mandatory fields
{
"goalText": "Analyze quarterly sales data and generate insights",
"agentName": "data-analyst",  
}

example 2: with all fields
{
"goalText": "Analyze quarterly sales data and generate insights",
"agentName": "data-analyst",
"provider": "openai",
"model": "gpt-4",
"temperature": 0.7,
"maxTokens": 4096,
"seed": 42,
"cronSchedule": "0 9 \* \* 1",
"scheduleActive": true,
"timezone": "America/New_York"
}

_output:_
{
"status": "success",
"dagId": "dag*EbvukFKKz6P4CveL-\_sj*",
"result": {},
"usage": {},
"generationStats": {},
"attempts": 1
}

or

{
"status": "clarification_required",
"clarificationQuery": "Please specify the date range for the analysis",
"result": {},
"usage": {},
"generationStats": {}
}

#### `dags.createExecute(body)`

Plan and Execute in one step
_input:_
same as `dags.create(body)`

_output:_
{
"status": "success",
"dagId": "dag*EbvukFKKz6P4CveL-\_sj*",
"executionId": "exec*EbvukFKKz6P4CveL-\_sj*"
}

or

{
"status": "clarification_required",
"clarificationQuery": "Please specify the date range for the analysis",
"result": {},
"usage": {},
"generationStats": {}
}

#### `dags.resumeClarification(id, body)`

Resume planning that returned a clarification_required status
_input:_
{
"userResponse": "Use the Q4 2024 data from the sales database"
}

_output:_
{
"status": "success",
"dagId": "dag*EbvukFKKz6P4CveL-\_sj*",
"result": {},
"usage": {},
"generationStats": {},
"attempts": 2
}
or

{
"status": "clarification_required",
"clarificationQuery": "Please specify the date range for the analysis",
"result": {},
"usage": {},
"generationStats": {}
}

#### `dags.execute(id)`

Execute a plan given dagId
_input:_
path parameter : id (dagId example: "dag*EbvukFKKz6P4CveL-\_sj*")
optional body:
{
"provider": "openai",
"model": "gpt-4"
}

_output:_
{
"id": "exec*EbvukFKKz6P4CveL-\_sj*",
"status": "pending"
}

### `dags.delete(id)`

_input: _
path parameter : id (dagId example: "dag*EbvukFKKz6P4CveL-\_sj*")
always provide empty body

output: 204 No Content

Features needed :

- The user should be able to list of plans by date, searchable by title, status
- on clicking a plan, the user should be able to see the plan details and the execution history
- The user should be able to provide clarification to a plan that is in clarification_required status and resume planning
- The user should be able to execute a plan
- the user should be able to delete a plan if there are not executions related to it
- The user should be able to create a plan and execute it in one step
- A modern but simple intuitive UI that is easy to use.

Ask question if this task description is not clear enough to proceed with the implementation
