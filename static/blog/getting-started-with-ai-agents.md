---
title: Getting Started with AI Agents
date: 2026-02-01
author: Sarah Kim
excerpt: Learn how to deploy your first autonomous AI agent in under five minutes and automate repetitive research workflows.
readTime: 5
---

# Getting Started with AI Agents

This is a sample blog post about getting started with AI agents.

## Quick Start

Install the agent SDK with npm:

```bash
npm install @desi/agent-sdk
```

Then create your first agent:

```typescript
import { Agent } from '@desi/agent-sdk';

const agent = new Agent({
  name: 'my-first-agent',
  model: 'gpt-4',
  tools: ['web-search', 'code-exec']
});

await agent.run('Summarize the latest AI news');
```

Configuration is done via a simple JSON file:

```json
{
  "name": "my-agent",
  "schedule": "0 9 * * *",
  "retries": 3
}
```
