---
title: Clack Prompts Tutorial
date: 2026-02-10
author: Priya Kapoor
excerpt: A practical walkthrough of intro, note, spinner, and confirm prompts for building friendly CLIs with Clack.
readTime: 6
---

# Clack Prompts Tutorial

Clack (`@clack/prompts`) is a beautiful and accessible library for building command-line interfaces (CLIs) in Node.js. It provides spinners, notes, prompts, and more to create polished user experiences. This short tutorial covers the key functions: `intro`, `note`, `spinner`, `confirm`, `isCancel`, and `outro`.

## Installation

```bash
npm install @clack/prompts
```

## Basic Setup

All examples assume you're using ES modules (add `"type": "module"` to `package.json` or use `.mjs` files). Import the functions at the top:

```javascript
import { intro, outro, note, spinner, confirm } from '@clack/prompts'
import { isCancel } from '@clack/prompts'  // For checking cancellations
```

**Important:** Always check for cancellations (e.g., Ctrl+C) using `isCancel()` and exit gracefully with `process.exit(0)`.

## 1. `intro` - Welcome Message

Displays a large, prominent intro message.

```javascript
intro('Welcome to the Clack Tutorial!')
```

Output:
```
┌  Welcome to the Clack Tutorial!
│
└──
```

## 2. `note` - Informational Note

Shows a subtle note with an icon for tips or status updates.

```javascript
note('This is a helpful note.', 'Tip')
```

Output:
```
? Tip This is a helpful note.
```

## 3. `spinner` - Loading Spinner

Creates a spinner for long-running tasks. Use `spinner().stop()` to end it.

```javascript
const spin = spinner()
spin.start('Processing...')

// Simulate work
await new Promise(resolve => setTimeout(resolve, 2000))

spin.stop('Done!')
```

Output (animated):
```
⠹ Processing...
⠸ Processing...
⠼ Processing...
✔ Done!
```

## 4. `confirm` - Yes/No Confirmation

Prompts the user for confirmation. Returns `true`/`false` or triggers cancel.

```javascript
const yes = await confirm({
  message: 'Do you want to continue?'
})
```

Output:
```
? Do you want to continue? › Yes
```

## 5. `isCancel` - Check for Cancellation

Many prompts (like `confirm`) can be cancelled with Ctrl+C or Esc. Use `isCancel(value)` to check and handle gracefully.

```javascript
const yes = await confirm({
  message: 'Do you want to continue?'
})

if (isCancel(yes)) {
  outro('Cancelled by user.')
  process.exit(0)
}

if (yes) {
  note('Proceeding!')
} else {
  note('Skipped.')
}
```

## Complete Example

Here's a full script combining all components:

```javascript
#!/usr/bin/env node

import { intro, outro, note, spinner, confirm } from '@clack/prompts'
import { isCancel } from '@clack/prompts'

intro('Clack Full Demo')

note('Getting ready...', 'Starting')

const spin = spinner()
spin.start('Simulating work...')
await new Promise(r => setTimeout(r, 1500))
spin.stop('Work complete!')

const proceed = await confirm({
  message: 'Continue to outro?'
})

if (isCancel(proceed)) {
  outro('👋 Cancelled!')
  process.exit(0)
}

if (proceed) {
  outro('✅ All done! Thanks for using Clack.')
} else {
  outro('Skipped outro.')
}
```

Run it with `node demo.mjs` for a seamless flow.

## Tips
- Supports TypeScript out-of-the-box.
- Colors and icons work in most terminals (uses ANSI escapes).
- Demo: [StackBlitz](https://stackblitz.com/edit/clack-prompts?file=index.js)
- Full docs: [npm](https://www.npmjs.com/package/@clack/prompts)

Happy CLI building! 🪄
```

## Next Steps
Save this as `clack.md` and share it.
