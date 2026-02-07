---
title: "Mermaid Diagrams Tutorial"
date: "2026-02-06"
author: "desiApp"
excerpt: "Learn how to create beautiful diagrams using Mermaid syntax."
readTime: 4
---

# Mermaid Diagram Features Showcase – Complete Tutorial with Examples

Mermaid is a JavaScript-based diagramming tool that lets you create beautiful diagrams using simple text syntax. Below is a comprehensive tutorial covering the most useful diagram types with live-renderable code and short explanations.

You can test all these examples instantly on https://mermaid.live

### 1. Flowchart (Most Popular)

```mermaid
flowchart TD
    A[Start] --> B{Is it working?}
    B -->|Yes| C[Great!]
    B -->|No| D[Debug]
    D --> B
    C --> E[Deploy]
    E --> F((End))

    %% Styling
    classDef green fill:#f9f9f9,stroke:#28a745,stroke-width:2px,color:#155724;
    classDef red fill:#f8d7da,stroke:#dc3545,stroke-width:2px,color:#721c24;
    class C green
    class D red
```

**Features shown:**

- Nodes with different shapes: rectangle `[ ]`, diamond `{}`, stadium `([ ])`, circle `(())`
- Directed links with labels `-->|text|`
- Styling with `classDef` and `class`

### 2. Sequence Diagram

```mermaid
sequenceDiagram
    participant Alice
    participant Bob
    participant John as John<br>Very Long Name
    Alice->>+John: Hello John, how are you?
    John-->>-Alice: Great!
    Alice->>+Bob: Did you get my email?
    Bob->>Alice: Yes, thanks!
    Note right of Bob: Bob thinks<br/>for a while
    Bob->>Alice: Actually, no 😅
```

**Features shown:**

- Participants with aliases and line breaks `<br/>`
- Activation `+` / deactivation `-`
- Dashed return arrows `-->>`
- Notes (`Note left of`, `right of`, `over`)

### 3. Class Diagram

```mermaid
classDiagram
    class Animal {
        +String name
        +int age
        +makeSound()
        +sleep()
    }
    class Dog {
        +bark()
        +fetch()
    }
    class Cat {
        +meow()
        +purr()
    }
    Animal <|-- Dog : inherits
    Animal <|-- Cat : inherits
    Dog --> Toy : loves
    class Toy {
        +squeak()
    }

    %% Annotations and visibility
    class Bird {
        -int hiddenId
        #float wingspan
        ~packagePrivateMethod()
    }
```

**Features shown:**

- Visibility symbols: `+` public, `-` private, `#` protected, `~` package
- Inheritance `<|--`, association `-->` , composition `*--`, aggregation `o--`

### 4. State Diagram

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Processing : start
    Processing --> Success : done
    Processing --> Failed : error
    Failed --> Idle : retry
    Success --> [*]
    state Processing {
        [*] --> Validating
        Validating --> Computing
        Computing --> Saving
        Saving --> [*]
    }
```

**Features shown:**

- Composite states
- Start/end states `[*]`
- Transitions with labels

### 5. Entity Relationship Diagram (ER)

```mermaid
erDiagram
    CUSTOMER ||--o{ ORDER : places
    ORDER ||--|{ LINE-ITEM : contains
    CUSTOMER }|..|{ DELIVERY-ADDRESS : uses

    CUSTOMER {
        int id PK
        string name
        string email UK
    }
    ORDER {
        int id PK
        date orderDate
        float totalPrice
    }
    LINE-ITEM {
        int id PK
        int quantity
        float price
    }
```

**Features shown:**

- Cardinality notation: `||--o{` (one-to-many), `}|..|{` (many-to-many optional)
- Primary Key (PK), Unique Key (UK)

### 6. User Journey Diagram

```mermaid
journey
    title My working day
    section Morning
      Wake up: 5: Me
      Coffee & News: 4: Me
      Commute: 2: Me, Traffic
    section Work
      Standup: 4: Team
      Coding: 5: Me
      Lunch: 3: Me, Colleagues
    section Evening
      Gym: 4: Me
      Dinner: 5: Family
      Netflix: 3: Me
```

**Features shown:**

- Sections and activities with effort scores (1–5)
- Participants listed after colon

### 7. Gantt Chart

```mermaid
gantt
    title Project Roadmap 2025
    dateFormat  YYYY-MM-DD
    axisFormat %m/%Y

    section Q4 2025
    Planning           :done, 2025-10-01, 2025-11-15
    Design             :active, 2025-11-01, 45d
    section Q1 2026
    Development        :2026-01-01, 90d
    Testing            :milestone, 2026-04-01
    section Q2 2026
    Release            :2026-04-15, 30d
```

**Features shown:**

- Milestones, active tasks, sections
- Flexible date formats and durations (e.g., `45d`)

### 8. Pie Chart

```mermaid
pie title Browser Market Share 2025
    "Chrome" : 58
    "Firefox" : 18
    "Edge" : 12
    "Safari" : 8
    "Others" : 4
```

### 9. Requirement Diagram (Systems Engineering)

```mermaid
requirementDiagram
    requirement Performance {
        id: REQ01
        text: System shall respond in less than 2s
        risk: High
        verifymethod: Test
    }
    requirement Security {
        id: REQ02
        text: All traffic must be encrypted
        risk: High
        verifymethod: Analysis
    }

    element WebApp {
        type: Web Application
    }
    element Database {
        type: Database Server
    }

    WebApp - satisfies -> Performance
    Database - satisfies -> Security
```

### 10. Git Graph (Git branching visualization)

```mermaid
gitGraph
    commit id: "Initial"
    commit id: "Feature A start"
    branch feature/login
    checkout feature/login
    commit id: "Add login form"
    commit id: "Add validation"
    checkout main
    commit id: "Hotfix"
    merge feature/login
    branch release/v1.0
    checkout release/v1.0
    commit id: "Bump version"
    checkout main
    merge release/v1.0
```

### 11. Mindmap (New in Mermaid 10+)

```mermaid
mindmap
  root((Mermaid Features))
    Flowcharts
      Shapes
      Styling
    Sequence Diagrams
      Notes
      Activation
    Class & ER Diagrams
    Gantt & Journey
    Pie Charts
    Git Graphs
    Mindmaps!
```

### 12. Advanced Styling Example

```mermaid
flowchart LR
    subgraph Backend [Backend Services]
        direction TB
        A[API Gateway] --> B[Auth Service]
        A --> C[User Service]
        A --> D[Payment Service]
    end
    subgraph Frontend [Frontend]
        E[React App] --> A
        F[Mobile App] --> A
    end

    style Backend fill:#2d3748,stroke:#4a5568,color:white
    style Frontend fill:#e6fffa,stroke:#38b2ac
    linkStyle default stroke:#718096,stroke-width:2px
```

**Features shown:**

- Subgraphs with custom direction
- Styling entire subgraphs
- `linkStyle` for edges

### 13. Advanced Sankey Example

```mermaid
---
config:
  sankey:
    showValues: false
---
sankey-beta

Agricultural 'waste',Bio-conversion,124.729
Bio-conversion,Liquid,0.597
Bio-conversion,Losses,26.862
Bio-conversion,Solid,280.322
Bio-conversion,Gas,81.144
Biofuel imports,Liquid,35
Biomass imports,Solid,35
Coal imports,Coal,11.606
Coal reserves,Coal,63.965
Coal,Solid,75.571
District heating,Industry,10.639
District heating,Heating and cooling - commercial,22.505
District heating,Heating and cooling - homes,46.184
Electricity grid,Over generation / exports,104.453
Electricity grid,Heating and cooling - homes,113.726
Electricity grid,H2 conversion,27.14
Electricity grid,Industry,342.165
Electricity grid,Road transport,37.797
Electricity grid,Agriculture,4.412
Electricity grid,Heating and cooling - commercial,40.858
Electricity grid,Losses,56.691
Electricity grid,Rail transport,7.863
Electricity grid,Lighting & appliances - commercial,90.008
Electricity grid,Lighting & appliances - homes,93.494
Gas imports,NGas,40.719
Gas reserves,NGas,82.233
Gas,Heating and cooling - commercial,0.129
Gas,Losses,1.401
Gas,Thermal generation,151.891
Gas,Agriculture,2.096
Gas,Industry,48.58
Geothermal,Electricity grid,7.013
H2 conversion,H2,20.897
H2 conversion,Losses,6.242
H2,Road transport,20.897
Hydro,Electricity grid,6.995
Liquid,Industry,121.066
Liquid,International shipping,128.69
Liquid,Road transport,135.835
Liquid,Domestic aviation,14.458
Liquid,International aviation,206.267
Liquid,Agriculture,3.64
Liquid,National navigation,33.218
Liquid,Rail transport,4.413
Marine algae,Bio-conversion,4.375
NGas,Gas,122.952
Nuclear,Thermal generation,839.978
Oil imports,Oil,504.287
Oil reserves,Oil,107.703
Oil,Liquid,611.99
Other waste,Solid,56.587
Other waste,Bio-conversion,77.81
Pumped heat,Heating and cooling - homes,193.026
Pumped heat,Heating and cooling - commercial,70.672
Solar PV,Electricity grid,59.901
Solar Thermal,Heating and cooling - homes,19.263
Solar,Solar Thermal,19.263
Solar,Solar PV,59.901
Solid,Agriculture,0.882
Solid,Thermal generation,400.12
Solid,Industry,46.477
Thermal generation,Electricity grid,525.531
Thermal generation,Losses,787.129
Thermal generation,District heating,79.329
Tidal,Electricity grid,9.452
UK land based bioenergy,Bio-conversion,182.01
Wave,Electricity grid,19.013
Wind,Electricity grid,289.366
```

### Quick Tips

- Use `%%` for comments
- Most editors (Obsidian, Notion, Typora, VS Code + Mermaid plugin) render Mermaid live
- Always test complex diagrams on https://mermaid.live first

That’s it! You now know the major Mermaid diagram types and their key features. Copy any block above into a Mermaid renderer and start creating professional diagrams in seconds. Happy diagramming! 🚀
