---
title: Grok Skill implementation in desiAgent
date: 2026/3/2, 3:31:54 PM
author: grok
excerpt: Skill implementation in desiAgent
---

### Overview of Implementing a Claude-Like Skills Feature in Your TypeScript AI Agent

Based on what "Claude Codes SKILL.md" refers to, this is a feature from Anthropic's Claude Code tool. It allows extending the AI (Claude) with modular "skills"—reusable workflows or expertise packaged in a folder. Each skill is defined primarily in a `SKILL.md` file, which includes:

- **YAML frontmatter**: Metadata like `name` and `description` (used to decide when to invoke the skill).
- **Markdown body**: Detailed instructions the AI follows when the skill is active.

Skills support progressive disclosure (load minimal info first, then more as needed), composability (multiple skills can work together), and optional extras like scripts, references, or assets. Claude invokes skills automatically (based on query matching the description) or manually (e.g., via `/skill-name`).

For your AI Agent in TypeScript with Bun, we'll implement a similar system. Assumptions:

- Your agent uses an LLM API (e.g., OpenAI, Anthropic, or Grok API) to process queries.
- Skills will be stored in a directory like `~/.myagent/skills/`.
- We'll focus on core functionality: loading/parsing skills, manual invocation (e.g., `/skill-name`), and basic automatic invocation (via a preliminary LLM check to avoid always loading everything).
- For simplicity, we'll stick to instructions in `SKILL.md` (no scripts/references yet—you can extend later).
- Use `js-yaml` for parsing YAML (install with `bun add js-yaml`).

This keeps context efficient and mimics Claude's progressive disclosure.

#### Step 1: Set Up the Skills Directory

Create a skills folder, e.g., at `$HOME/.myagent/skills/`. Each skill is a subfolder (in kebab-case) containing `SKILL.md`.

Example skill folder: `~/.myagent/skills/explain-code/`

- `SKILL.md` content:

  ```
  ---
  name: explain-code
  description: Explains code snippets with diagrams and analogies. Use when user asks to explain code, analyze scripts, or break down programming concepts.
  ---

  # Instructions for Explain Code Skill

  1. Read the code provided by the user.
  2. Break it down into key sections.
  3. Use analogies (e.g., compare loops to conveyor belts).
  4. Generate simple ASCII diagrams if helpful.
  5. Ask clarifying questions if needed.
  ```

#### Step 2: Install Dependencies

Run:

```
bun add js-yaml
bun add @types/js-yaml --dev  # For TypeScript types
```

#### Step 3: Code Implementation

Here's the TypeScript code. Save it in your agent project (e.g., `skills.ts`). It includes:

- A `Skill` interface.
- A function to load all skills from the directory.
- Integration example for your agent's query processing (assumes you have an `callLLM(systemPrompt: string, userInput: string)` function—replace with your actual LLM call).

```typescript
import * as fs from "fs";
import * as path from "path";
import * as yaml from "js-yaml"; // For parsing YAML

interface Skill {
  name: string;
  description: string;
  instructions: string; // The Markdown body
}

// Function to load all skills from a directory
function loadSkills(skillsDir: string): Skill[] {
  const skills: Skill[] = [];

  if (!fs.existsSync(skillsDir)) {
    console.warn(`Skills directory not found: ${skillsDir}. Creating it.`);
    fs.mkdirSync(skillsDir, { recursive: true });
    return skills;
  }

  const subdirs = fs
    .readdirSync(skillsDir, { withFileTypes: true })
    .filter((dirent) => dirent.isDirectory())
    .map((dirent) => dirent.name);

  for (const subdir of subdirs) {
    const skillPath = path.join(skillsDir, subdir, "SKILL.md");
    if (fs.existsSync(skillPath)) {
      const content = fs.readFileSync(skillPath, "utf-8");
      const parts = content.split("---\n").filter((part) => part.trim() !== "");

      if (parts.length < 2) {
        console.warn(`Invalid SKILL.md in ${subdir}: Missing YAML or body.`);
        continue;
      }

      try {
        const frontmatter = yaml.safeLoad(parts[0]) as {
          name: string;
          description: string;
        };
        if (frontmatter.name !== subdir) {
          console.warn(
            `Skill name mismatch in ${subdir}: YAML name "${frontmatter.name}" != folder "${subdir}".`,
          );
          continue;
        }

        const instructions = parts.slice(1).join("---\n").trim(); // Rejoin body
        skills.push({
          name: frontmatter.name,
          description: frontmatter.description,
          instructions,
        });
      } catch (error) {
        console.error(`Error parsing YAML in ${skillPath}:`, error);
      }
    }
  }

  return skills;
}

// Example integration into your AI Agent's query processing
// Assume you have an async function to call your LLM API
async function callLLM(
  systemPrompt: string,
  userInput: string,
): Promise<string> {
  // Replace with your actual LLM API call (e.g., OpenAI or Anthropic)
  // For demo: return a mock response
  return `LLM response to: ${userInput}`;
}

async function processQuery(userInput: string): Promise<string> {
  const skillsDir = path.join(process.env.HOME || "", ".myagent/skills");
  const skills = loadSkills(skillsDir);

  // Build a list of skill summaries for the system prompt (progressive disclosure Level 1)
  const skillSummaries = skills
    .map((s) => `${s.name}: ${s.description}`)
    .join("\n");

  // Base system prompt (customize as needed)
  let systemPrompt = `You are an AI agent. Use skills when relevant.
Available skills:
${skillSummaries}

If a skill is relevant, start your response with <use_skill>name</use_skill> (e.g., <use_skill>explain-code</use_skill>).
Otherwise, respond normally.`;

  // Check for manual invocation (e.g., "/explain-code Some code here")
  const manualMatch = userInput.match(/^\/([a-z-]+)\s*(.*)$/);
  if (manualMatch) {
    const skillName = manualMatch[1];
    const skillQuery = manualMatch[2];
    const skill = skills.find((s) => s.name === skillName);
    if (skill) {
      // Append skill instructions to system prompt (Level 2)
      systemPrompt += `\n\nSkill instructions for ${skill.name}:\n${skill.instructions}`;
      return await callLLM(systemPrompt, skillQuery || userInput);
    } else {
      return `Skill "${skillName}" not found.`;
    }
  }

  // Automatic invocation: Preliminary LLM call to check relevance
  const prelimResponse = await callLLM(systemPrompt, userInput);
  const useSkillMatch = prelimResponse.match(
    /^<use_skill>([a-z-]+)<\/use_skill>/,
  );
  if (useSkillMatch) {
    const skillName = useSkillMatch[1];
    const skill = skills.find((s) => s.name === skillName);
    if (skill) {
      // Re-call LLM with full instructions appended
      systemPrompt += `\n\nSkill instructions for ${skill.name}:\n${skill.instructions}`;
      return await callLLM(systemPrompt, userInput);
    }
  }

  // No skill needed: Return the preliminary response
  return prelimResponse;
}

// Usage example (in your main agent loop)
async function main() {
  const userInput =
    "Explain this TypeScript code: function add(a: number, b: number) { return a + b; }";
  const response = await processQuery(userInput);
  console.log(response);
}

main();
```

#### How This Works

- **Loading Skills**: Scans the directory, parses each `SKILL.md` (YAML + body), and caches them.
- **Manual Invocation**: If input starts with `/skill-name`, directly loads the instructions into the system prompt.
- **Automatic Invocation**: Uses a cheap preliminary LLM call with just summaries (YAML descriptions). If the LLM tags a skill, re-call with full instructions. This optimizes tokens like Claude's progressive disclosure.
- **Extensibility**:
  - **Add Scripts/References**: Extend `Skill` with paths to `scripts/` or `references/`. In instructions, tell the LLM to "execute script X" – your agent can run them via Bun's `child_process` (e.g., `bun run script.ts`).
  - **Semantic Matching**: For better auto-invoke without extra calls, embed descriptions/queries using a library like `@xenova/transformers` (for local embeddings in Bun).
  - **Error Handling**: Add validation for YAML length (<1024 chars for description) and kebab-case names.
  - **Composability**: Modify to load multiple skills if the LLM tags several (e.g., parse multiple `<use_skill>` tags).

#### Best Practices

- Keep descriptions specific (include trigger phrases like "explain code") to improve matching.
- Test triggering: Query something relevant vs. irrelevant.
- Optimize: Cache loaded skills in memory for performance.
- Security: Validate user-added skills to avoid malicious instructions.
- Iterate: Start with 2-3 skills, refine based on usage.

This should get you started. If your agent uses a specific LLM API or has tools, provide more details for tweaks!
