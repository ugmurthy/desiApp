---
title: Skill implementation in desiAgent
date: 2026/3/2, 3:31:54 PM
author: desiApp
excerpt: Skill implementation in desiAgent
---

# Implementing SKILL.md Feature for TypeScript/Bun AI Agent

## Overview

Replicate Claude Code's SKILL.md persistence and memory pattern in your TypeScript-based AI Agent using Bun. This feature treats skills as modular Markdown files (`SKILL.md`) stored in a `./skills/<skill-name>/` directory structure. Each file contains:

- **YAML Frontmatter**: Metadata like `name`, `description`, `invoke` (controls activation: `'user'`, `'auto'`, or `'both'`), and optional `context`.
- **Instructions**: The skill's prompt/behavior body.

The `SkillManager` class provides:

- **Loading**: Scans directories, parses files synchronously where possible.
- **CRUD Operations**: Read, create, update skills with Bun's fast I/O (`Bun.file()`, `Bun.write()`).
- **Caching**: In-memory `Map` for quick access.
- **Agent Hooks**: Relevance matching for dynamic injection into LLM prompts.
- **Bun Optimizations**: Native fast file APIs, no Node polyfills; sync FS for scanning/parsing.

**Key Benefits**:

- Type-safe, extensible for AI agent workflows.
- Mirrors Claude's pattern: skills as self-contained Markdown bundles.
- Error-resilient with fallbacks.

## Prerequisites

```bash
bun add yaml  # For frontmatter parsing/stringifying (Bun-compatible)
```

Bun's Node.js compatibility provides `fs` and `path` out-of-the-box.

## Directory Structure

```
your-agent/
├── skills/
│   ├── calculator/
│   │   └── SKILL.md
│   └── web-search/
│       └── SKILL.md
└── agent.ts
```

**Example `skills/calculator/SKILL.md`**:

```markdown
---
name: Calculator
description: Handles arithmetic operations
invoke: both
context: ["Use precise math", "No explanations unless asked"]
---

You are a calculator AI. Parse queries like "2+2" or "sqrt(16)" and respond with the result only.
```

## Data Model

```typescript
export interface SkillFrontmatter {
  name: string;
  description: string;
  invoke?: "user" | "auto" | "both"; // Invocation control
  context?: string[]; // Optional dynamic context
}

export interface Skill {
  name: string;
  path: string;
  frontmatter: SkillFrontmatter;
  instructions: string; // Post-frontmatter body
  raw: string; // Full Markdown content
}
```

## Core Implementation: SkillManager Class

```typescript
import fs from "fs";
import path from "path";
import { parse, stringify } from "yaml";
import type { Skill, SkillFrontmatter } from "./types"; // Or inline interfaces

export class SkillManager {
  private skillsDir: string;
  private skills: Map<string, Skill> = new Map();

  constructor(skillsDir: string = "./skills") {
    this.skillsDir = path.resolve(skillsDir);
  }

  /**
   * Initialize by loading all skills from directory.
   */
  async init(): Promise<void> {
    await this.loadSkills();
  }

  /**
   * Load and parse all SKILL.md files.
   */
  private async loadSkills(): Promise<void> {
    if (!fs.existsSync(this.skillsDir)) {
      fs.mkdirSync(this.skillsDir, { recursive: true });
      return;
    }

    const entries = fs.readdirSync(this.skillsDir, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory()) {
        const skillPath = path.join(this.skillsDir, entry.name, "SKILL.md");
        if (fs.existsSync(skillPath)) {
          const raw = fs.readFileSync(skillPath, "utf8");
          const skill = this.parseFromRaw(raw, skillPath);
          if (skill) {
            this.skills.set(skill.name.toLowerCase(), skill);
          }
        }
      }
    }
  }

  /**
   * Parse raw Markdown into Skill (sync for efficiency).
   */
  private parseFromRaw(raw: string, skillPath: string): Skill | null {
    try {
      const lines = raw.split("\n");
      let frontmatter: SkillFrontmatter = { name: "", description: "" };
      let instructions = raw.trim();

      // Extract YAML frontmatter
      if (lines[0]?.trim() === "---") {
        let frontmatterEnd = lines.findIndex(
          (line, i) => i > 0 && line.trim() === "---",
        );
        if (frontmatterEnd > 0) {
          const fmStr = lines.slice(1, frontmatterEnd).join("\n");
          frontmatter = (parse(fmStr) as SkillFrontmatter) || frontmatter;
          instructions = lines
            .slice(frontmatterEnd + 1)
            .join("\n")
            .trim();
        }
      }

      // Fallbacks
      const skillName = path.basename(path.dirname(skillPath));
      frontmatter.name ||= skillName;
      frontmatter.description ||= "No description";
      frontmatter.invoke ??= "both";

      return {
        name: frontmatter.name,
        path: skillPath,
        frontmatter,
        instructions,
        raw,
      };
    } catch (error) {
      console.error(`Parse error for ${skillPath}:`, error);
      return null;
    }
  }

  getSkill(name: string): Skill | undefined {
    return this.skills.get(name.toLowerCase());
  }

  getAllSkills(): Skill[] {
    return Array.from(this.skills.values());
  }

  /**
   * Update an existing skill.
   */
  async updateSkill(skill: Skill): Promise<void> {
    const blob = new Blob([skill.raw], { type: "text/markdown" });
    await Bun.write(skill.path, blob);
    this.skills.set(skill.name.toLowerCase(), skill);
  }

  /**
   * Create a new skill.
   */
  async createSkill(
    name: string,
    frontmatter: SkillFrontmatter,
    instructions: string,
  ): Promise<void> {
    const dir = path.join(this.skillsDir, name);
    fs.mkdirSync(dir, { recursive: true });
    const skillPath = path.join(dir, "SKILL.md");
    const raw = `---\n${stringify(frontmatter)}\n---\n\n${instructions}`;
    const blob = new Blob([raw], { type: "text/markdown" });
    await Bun.write(skillPath, blob);
    const skill = this.parseFromRaw(raw, skillPath);
    if (skill) {
      this.skills.set(name.toLowerCase(), skill);
    }
  }

  /**
   * Simple relevance matcher for agent integration (extend with embeddings).
   */
  getRelevantSkills(query: string, max: number = 3): Skill[] {
    return this.getAllSkills()
      .filter((s) =>
        s.frontmatter.description.toLowerCase().includes(query.toLowerCase()),
      )
      .sort(
        (a, b) =>
          b.frontmatter.description.length - a.frontmatter.description.length,
      )
      .slice(0, max);
  }

  /**
   * Reload skills from disk (e.g., after external changes).
   */
  async reload(): Promise<void> {
    this.skills.clear();
    await this.loadSkills();
  }
}
```

## Usage Examples

```typescript
// agent.ts
import { SkillManager } from "./SkillManager";

const manager = new SkillManager("./skills");
await manager.init();

console.log(
  "Loaded skills:",
  manager.getAllSkills().map((s) => s.frontmatter.name),
);

// Create a skill
await manager.createSkill(
  "weather",
  { name: "Weather", description: "Fetch weather data", invoke: "user" },
  "Query weather APIs and summarize.",
);

// Agent integration example
async function agentQuery(userQuery: string) {
  const relevant = manager.getRelevantSkills(userQuery);
  const skillPrompts = relevant
    .filter(
      (s) => s.frontmatter.invoke === "auto" || s.frontmatter.invoke === "both",
    )
    .map((s) => `**${s.frontmatter.name}**: ${s.instructions}`)
    .join("\n\n");

  const fullPrompt = `${skillPrompts}\n\nUser: ${userQuery}`;
  // Send to LLM...
  console.log(fullPrompt);
}

await agentQuery("What is 2+2?"); // Injects calculator if relevant
```

## Integration Tips

- **Agent Loop**: Before LLM calls, use `getRelevantSkills(userQuery)` to inject skills.
- **Invocation Logic**: Check `frontmatter.invoke` to auto-apply or wait for user mention (e.g., "@calculator").
- **Extensions**: Add embeddings (e.g., via `bun add @xenova/transformers`) for better relevance.
- **Persistence**: Skills auto-save to disk; use `reload()` for hot-reload.
- **Error Handling**: Class swallows parse errors; extend logging as needed.

## Bun-Specific Notes

- **Performance**: `fs.readFileSync`/`readdirSync` for init; `Bun.write` for async writes (zero-copy Blobs).
- **Compatibility**: No extras needed—leverages Bun's full Node APIs + speed.
- **Testing**: `bun test` with temp dirs; create sample skills for validation.

This provides a production-ready, Claude-like skill system. Copy-paste and extend!
